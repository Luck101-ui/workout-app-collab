// Real layout, focus and preference ownership in the two Settings families.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'navigation-settings-'));
  const server = spawn('python3', ['-B','server.py','--port','0','--db',path.join(dir,'test.db')], {
    cwd:path.resolve(__dirname,'..'), stdio:['ignore','pipe','ignore']
  });
  let browser;
  try {
    const [message] = await once(server.stdout,'data');
    const url = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({channel:'chrome'});
    const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({
        theme:'graphite',scheme:'dark',coreAnalytics:true,coreDashboard:true,templates:true,
        navigationVersion:2,workspaceStart:'dashboard',resumeLayout:'bar',order:['templates','weekly'],
        visible:{templates:true,weekly:false},templatesExpanded:false,previews:false
      }));
    });
    await page.goto(url);
    await page.locator('#app [data-action=settings]').first().click();
    const sheet=page.locator('#modal-root .settings-page');
    const go=id=>sheet.locator('[data-section="'+id+'"]').filter({visible:true}).click();
    const back=()=>sheet.locator('[data-action=settings-back]').click();
    const prefs=()=>page.evaluate(()=>WorkoutPreferences.get());
    const inline=async(field)=>{
      const select=sheet.locator(field==='guidance'?'[data-guide-choice]':'select[data-setting="'+field+'"]');
      const layout=await select.evaluate(el=>{
        const row=el.closest('.settings-choice'),label=row.querySelector('label').getBoundingClientRect(),box=el.getBoundingClientRect();
        return {height:row.getBoundingClientRect().height,center:Math.abs(label.y+label.height/2-box.y-box.height/2),gap:box.x-label.right};
      });
      assert(layout.height<=54&&layout.center<3&&layout.gap>=5,field+' '+JSON.stringify(layout));
    };
    await go('defaults');await inline('guidance');
    await page.setViewportSize({width:320,height:844});
    await page.evaluate(()=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:150}));
    assert(await sheet.locator('.sheet-content').evaluate(el=>el.scrollWidth<=el.clientWidth));
    const detail=sheet.getByRole('group',{name:'App detail'});
    assert.equal(await detail.evaluate(el=>getComputedStyle(el).flexDirection),'column');
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>WorkoutAppearance.apply(WorkoutPreferences.get()));
    assert.equal(await detail.evaluate(el=>getComputedStyle(el).flexDirection),'row');
    await back();await go('tracking');
    for(const field of ['unitSystem','effortEntry','effortScale'])await inline(field);
    await back();await go('display');
    for(const field of ['theme','scheme','flourishLevel','font'])await inline(field);
    assert.equal(await sheet.locator('[data-section=accessibility]').count(),0);
    if(process.env.QA_OUT){
      fs.mkdirSync(process.env.QA_OUT,{recursive:true});
      await page.screenshot({path:path.join(process.env.QA_OUT,'appearance.png')});
    }
    await back();
    await sheet.getByRole('searchbox').fill('typography');
    await go('type');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'settings-group-type');
    await back();await sheet.getByRole('searchbox').fill('');
    await go('layout');
    for(const field of ['startTab','resumeLayout','workspaceStart'])await inline(field);
    assert.equal(await sheet.locator('[data-template-display],[data-setting=previews],[data-reorder-list=sections]').count(),0);
    assert.equal(await sheet.locator('[data-workspace-key] [data-reorder-handle]').count(),0);
    const training=sheet.getByRole('switch',{name:'Show Dashboard in Training'});
    assert(await training.isChecked());
    if(process.env.QA_OUT){
      fs.mkdirSync(process.env.QA_OUT,{recursive:true});
      await sheet.locator('.sheet-content').evaluate(el=>el.scrollTop=0);
      await page.screenshot({path:path.join(process.env.QA_OUT,'navigation.png')});
      await sheet.getByRole('button',{name:'Reorder training views'}).scrollIntoViewIfNeeded();
      await page.screenshot({path:path.join(process.env.QA_OUT,'training-views.png')});
    }
    await sheet.locator('[data-setting=startTab]').selectOption('history');
    await sheet.locator('[data-setting=resumeLayout]').selectOption('pill');
    await sheet.locator('[data-setting=workspaceStart]').selectOption('templates');
    let saved=await prefs();
    assert.equal(saved.startTab,'history');assert.equal(saved.resumeLayout,'pill');assert.equal(saved.workspaceStart,'templates');
    for(const [width,size,scheme] of [[390,100,'dark'],[390,100,'light'],[320,150,'dark'],[430,150,'light']]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(({size,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),textSize:size,scheme}),{size,scheme});
      assert(await sheet.locator('.sheet-content').evaluate(el=>el.scrollWidth<=el.clientWidth));
      assert(await training.evaluate(el=>{
        const name=el.closest('label').firstElementChild,range=document.createRange();
        range.selectNodeContents(name);return range.getClientRects().length===1;
      }));
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>WorkoutAppearance.apply(WorkoutPreferences.get()));
    await sheet.getByRole('button',{name:'Reset navigation and layout to defaults'}).click();
    saved=await prefs();
    assert.deepEqual(saved.order,['templates','weekly']);assert.equal(saved.visible.weekly,false);assert.equal(saved.previews,false);
    await back();await go('feature-templates');
    const choices=sheet.locator('select[data-template-display]');
    assert.deepEqual(await choices.evaluateAll(es=>es.map(e=>[e.dataset.templateDisplay,e.value])),[['templates','collapsed'],['weekly','hidden']]);
    await sheet.getByRole('button',{name:'Reorder page sections'}).click();
    await sheet.getByRole('button',{name:'Move Weekly plans up',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.closest('[data-reorder-key]')?.dataset.reorderKey),'weekly');
    await sheet.getByRole('button',{name:'Finish reordering page sections'}).click();
    assert.equal(await choices.first().getAttribute('data-template-display'),'weekly');
    await sheet.getByRole('combobox',{name:'Weekly plans'}).selectOption('expanded');
    await sheet.locator('[data-setting=previews]').check();
    if(process.env.QA_OUT){
      await page.waitForFunction(()=>!document.querySelector('#toast.visible'));
      await page.screenshot({path:path.join(process.env.QA_OUT,'templates.png')});
    }
    await page.reload();
    saved=await prefs();assert.deepEqual(saved.order,['weekly','templates']);assert(saved.visible.weekly&&saved.weeklyExpanded&&saved.previews);
    await page.locator('#app [data-action=settings]').first().click();
    await go('layout');await sheet.locator('[data-setting=startTab]').selectOption('history');
    await back();await go('feature-templates');
    await sheet.getByRole('combobox',{name:'Weekly plans'}).selectOption('hidden');
    await sheet.getByRole('button',{name:'Reset template display to defaults'}).click();
    saved=await prefs();assert.equal(saved.startTab,'history');assert(saved.visible.weekly&&saved.weeklyExpanded&&saved.previews);
    assert.deepEqual(errors,[]);
    console.log('Compact rows, narrow and enlarged Graphite layouts, template ownership, separate resets and persisted reorder passed.');
  } finally {
    await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
