// Billing and the paid destinations below exist only in this disposable browser.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {mkdtempSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'workout-subscriptions-'));
  const server = spawn('python3', ['-B','server.py','--port','0','--db',path.join(dir,'workout.db')], {
    cwd:path.resolve(__dirname,'..'), stdio:['ignore','pipe','ignore']
  });
  let browser;
  try {
    const origin = await new Promise((resolve,reject) => {
      server.stdout.once('data', data => resolve(data.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]));
      server.once('exit', code => reject(Error('Disposable server exited '+code)));
    });
    browser = await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,coreAnalytics:true,
        workspaceStart:'core-analytics',startTab:'start',axoEnabled:true,anatomyBackgroundLoad:false}));
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.WorkoutStore?.getState().initialized && !document.querySelector('#app-launch'));
    const modal = page.locator('#modal-root');
    const tab = name => page.locator('.bottom-nav [data-tab="'+name+'"]').click();
    const openSettings = async () => {
      await page.locator('#app [data-action=settings]').click();
      await modal.locator('[data-section=subscriptions]').click();
    };
    const closeSettings = () => modal.locator('[data-action=settings-close]').click();
    const planCard = id => modal.locator('[data-plan-card="'+id+'"]');
    await openSettings();
    assert.deepEqual(await modal.locator('[data-plan-card] h3').allTextContents(),['Stats Pro','Social Pro','Axo Pro']);
    assert.equal(await modal.getByText('Coming soon',{exact:true}).count(),3);
    assert.equal(await modal.locator('[data-action=subscription-account]').count(),0);
    await closeSettings();

    await tab('axo');
    const row=page.locator('.ask-footer > [data-action=view-subscription]');
    for(const width of [320,390,430]){
      await page.setViewportSize({width,height:844});
      const {height}=await row.boundingBox();
      assert.equal(await row.evaluate(el=>el.nextElementSibling.matches('.ask-composer')&&Math.abs(el.getBoundingClientRect().bottom-el.nextElementSibling.getBoundingClientRect().top)<1),true);
      assert.doesNotMatch(await row.innerText(),/Coming soon|Open-ended/);
      assert(height>=44 && height<=76, 'Compact Pro row at '+width+'px: '+height);
    }
    await page.setViewportSize({width:390,height:844});
    if(process.env.AXO_DOCK_PREVIEW)await page.screenshot({path:process.env.AXO_DOCK_PREVIEW});
    await row.focus();
    await page.keyboard.press('Enter');
    await modal.getByText('Which Pro plan fits me?',{exact:true}).click();
    for(const [goal,name] of [['Understand my progress','Stats'],['Train with others','Social'],['Ask a training question','Axo']]){
      await modal.getByText(goal,{exact:true}).click();
      await modal.getByText(name+' Pro · Coming soon',{exact:true}).waitFor();
    }
    await modal.getByRole('button',{name:'Close sheet'}).click();
    const field=page.getByRole('textbox',{name:'Search the app guide'});
    await field.fill('Why Stats Pro?');
    await field.press('Enter');
    await page.locator('.ask-turn').getByText('Stats Pro · Coming soon',{exact:true}).waitFor();
    await page.reload();
    await tab('axo');
    await page.locator('.ask-turn').getByText('Stats Pro · Coming soon',{exact:true}).waitFor();
    await page.locator('[data-kind=history]').click();
    await page.locator('.ask-drawer [data-kind=new]').click();
    await tab('start');

    await page.evaluate(() => {
      const confirmed = {}, receipts = {};
      window.testBilling = {receipts, failNext:false, pendingOnly:false, opened:0};
      window.WorkoutProFeatures = {
        available:() => true, render:id => '<p data-paid-feature="'+id+'">Sample paid feature</p>',
        openAxo:() => { window.testBilling.opened++; }
      };
      window.WorkoutBilling = {
        membership:id => confirmed[id],
        price:() => 'Test price / month',
        purchase:async id => {
          if(window.testBilling.failNext){window.testBilling.failNext=false;throw Error('Canceled');}
          if(window.testBilling.pendingOnly)return;
          receipts[id]={status:'active',renews:true,periodEnd:'2099-04-01T00:00:00Z'};
        },
        manage:async id => { receipts[id].renews=false; },
        refresh:async () => Object.assign(confirmed,structuredClone(receipts))
      };
    });
    const offer = id => page.locator('#app [data-action=view-subscription][data-plan='+id+']').click();
    const buy = id => planCard(id).getByRole('button',{name:'Subscribe',exact:true}).click();
    await offer('stats');
    await buy('stats');
    await page.locator('#app [data-paid-feature=stats]').waitFor();
    await openSettings();
    assert.match(await planCard('stats').innerText(),/Active[\s\S]*Renews on/);
    assert.match(await planCard('social').innerText(),/Available/);
    assert.match(await planCard('axo').innerText(),/Available/);
    await planCard('stats').getByRole('button',{name:'Manage subscription'}).click();
    await planCard('stats').getByText(/Access until/).waitFor();
    await closeSettings();
    await page.locator('#app [data-paid-feature=stats]').waitFor();
    await tab('axo');
    const input=page.locator('.ask-composer textarea');
    await input.fill('Keep my draft');
    await offer('axo');
    await page.evaluate(() => {window.testBilling.failNext=true;});
    await buy('axo');
    await planCard('axo').getByText('Available').waitFor();
    await page.evaluate(() => {window.testBilling.pendingOnly=true;});
    await buy('axo');
    await planCard('axo').getByText('Available').waitFor();
    await page.evaluate(() => {window.testBilling.pendingOnly=false;});
    await buy('axo');
    await page.locator('[data-action=open-intelligent-axo]').click();
    assert.equal(await page.evaluate(() => window.testBilling.opened),1);
    assert.equal(await input.inputValue(),'Keep my draft');
    await tab('groups');
    await page.locator('.activity-page').waitFor();
    assert.equal(await page.locator('.activity-page .subscription-card').count(),0);
    await openSettings();
    await buy('social');
    await planCard('social').getByText('Active',{exact:true}).waitFor();
    await closeSettings();
    await page.locator('#app [data-paid-feature=social]').waitFor();
    await page.evaluate(async () => {
      window.testBilling.receipts.stats.periodEnd='2020-04-01T00:00:00Z';
      await WorkoutBilling.refresh();
    });
    await openSettings();
    assert.match(await planCard('stats').innerText(),/Expired[\s\S]*Resubscribe/);
    assert.match(await planCard('social').innerText(),/Active/);
    assert.match(await planCard('axo').innerText(),/Active/);
    await planCard('stats').getByRole('button',{name:'Resubscribe'}).click();
    await planCard('stats').getByText('Active',{exact:true}).waitFor();
    await closeSettings();
    await page.evaluate(()=>WorkoutStore.save('session',{id:'axo-dock-workout',name:'Dock check',status:'active',started_at:new Date().toISOString(),ended_at:null,version:0,exercises:[]}));
    await tab('axo');
    const resume=page.locator('#app > .active-bar');
    await resume.waitFor();
    const composer=page.locator('.ask-composer'),pro=page.locator('.ask-footer > [data-plan=axo]');
    const inputBox=await composer.boundingBox(),proBox=await pro.boundingBox(),resumeBox=await resume.boundingBox();
    assert(Math.abs(proBox.y+proBox.height-inputBox.y)<1);
    assert(inputBox.y+inputBox.height<=resumeBox.y);
    assert.deepEqual(errors,[]);
    console.log('Passed independent plan states, unconfigured and pending purchases, cancellation, expiry, resubscribe, feature return and Axo draft preservation.');
  } finally {
    if(browser)await browser.close();
    server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
