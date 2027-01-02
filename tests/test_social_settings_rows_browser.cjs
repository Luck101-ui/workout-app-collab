// Exercise the Social settings rows with a disposable bridged account and local records.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'social-settings-'));
  const server = spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'test.db')]);
  let browser;
  try {
    const [line] = await once(server.stdout,'data');
    const url = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    browser = await chromium.launch({channel:'chrome'});
    const page = await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844},reducedMotion:'reduce'});
    page.setDefaultTimeout(7000);
    const mutations=[], errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/accounts/context',r=>r.fulfill({json:{
      account:{id:'owner',kind:'owner',name:'Test',url:'/'},sync_id:'fixture',community:true,social_bridge:true
    }}));
    await page.route('**/api/community',async r=>{
      const {command}=r.request().postDataJSON();
      if(!['state','reconcile'].includes(command))mutations.push(command);
      const state=await page.evaluate(()=>({...WorkoutGroups.initial(),connected:true,actorId:'presence:test'}));
      await r.fulfill({json:{state}});
    });
    const start=()=>page.waitForFunction(()=>window.WorkoutGroupsStore?.get()&&!document.querySelector('#app-launch'));
    const settings=async()=>{
      await page.locator('#app [data-action=settings]').first().click();
      await page.locator('.settings-page [data-section=groups]').click();
    };
    await page.route('**/api/friends',route=>route.fulfill({json:{token:'test'.repeat(8),expires:new Date(Date.now()+86400000).toISOString()}}));
    const demo=page.getByRole('switch',{name:'Show demo friends'});
    const source=page.getByRole('combobox',{name:'Social view'});
    await page.goto(url);await start();await settings();
    assert.equal(await source.inputValue(),'shared');
    for(const [width,size,scheme] of [[390,100,'dark'],[320,150,'dark'],[430,150,'light']]){
      await page.setViewportSize({width,height:844});
      await page.evaluate(({size,scheme})=>WorkoutAppearance.apply({...WorkoutPreferences.get(),theme:'graphite',textSize:size,scheme}),{size,scheme});
      if(process.env.QA_OUT){
        fs.mkdirSync(process.env.QA_OUT,{recursive:true});
        await page.screenshot({path:path.join(process.env.QA_OUT,`social-${width}-${scheme}.png`)});
      }
      for(const el of await page.locator('.settings-page .settings-link').all()){
        const good=await el.evaluate(row=>{
          const [icon,label,chevron]=[...row.children].map(c=>c.getBoundingClientRect());
          return row.getBoundingClientRect().height>=44 && icon.right<=label.left && label.right<=chevron.left && row.scrollWidth<=row.clientWidth+1;
        });
        assert(good,await el.innerText());
      }
      assert(await page.locator('[data-action=share-partner]').evaluate(el=>{
        const [label,value]=[...el.querySelector('.settings-value-pair').children].map(c=>c.getBoundingClientRect());
        return label.right<=value.left+1||label.bottom<=value.top+1;
      }));
    }
    await page.getByRole('button',{name:'Groups & goals backup'}).click();
    await page.locator('[data-action=groups-backup]').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await demo.isChecked(),false);
    await demo.check();
    await page.waitForFunction(()=>WorkoutGroupsStore.demoFriendsShown()&&WorkoutGroupsStore.get().friends.length===9);
    const friends=await page.evaluate(()=>WorkoutGroupsStore.get().friends);
    const closeSettings=()=>page.locator('.settings-page [data-action=settings-close]').first().click();
    const openFriends=async()=>{
      await page.locator('[data-tab=groups]').click();
      await page.locator('[data-view=friends][data-action=groups-section]').click();
    };
    const invite=async()=>{
      await page.locator('[data-action=groups-find-friends]').first().click();
      await page.locator('[data-friend-qr]').waitFor();
      assert(await page.getByRole('button',{name:'Share link'}).isVisible());
      assert(await page.getByRole('button',{name:'Scan code'}).isVisible());
      assert.equal(await page.getByText('No more people to add').count(),0);
      await page.locator('.sheet-grabber').click();
    };
    await closeSettings();await openFriends();await invite();
    await page.reload();await start();await settings();
    assert(await demo.isChecked());
    await demo.uncheck();
    await page.waitForFunction(()=>WorkoutGroupsStore.connected()&&WorkoutGroupsStore.get().friends.length===0);
    assert.deepEqual(await page.evaluate(()=>WorkoutGroupsStore.backup().data.friends),friends);
    await closeSettings();await openFriends();await invite();
    await settings();await source.selectOption('device');
    assert.equal(await demo.isChecked(),false);
    assert.equal(await page.evaluate(()=>WorkoutGroupsStore.get().groups.length),0);
    await demo.check();await page.waitForFunction(()=>WorkoutGroupsStore.get().friends.length===9);
    assert.deepEqual(await page.evaluate(()=>WorkoutGroupsStore.get().friends),friends);
    await demo.uncheck();await page.reload();await start();
    assert.equal(await page.evaluate(()=>WorkoutGroupsStore.get().friends.length),0);
    assert.deepEqual(await page.evaluate(()=>WorkoutGroupsStore.backup().data.friends),friends);
    // An existing v442 profile has the preview saved without a visibility preference.
    await page.evaluate(()=>{
      localStorage.removeItem('workout.social.showDemoFriends');localStorage.removeItem('workout.social.source');
      localStorage.setItem('workout.social.view','device');
    });
    await page.reload();await start();await settings();
    assert(await demo.isChecked());await demo.uncheck();
    await page.waitForFunction(()=>WorkoutGroupsStore.get().friends.length===0);
    await demo.check();await page.waitForFunction(()=>WorkoutGroupsStore.demoFriendsShown());
    const samplePost=await page.evaluate(async()=>{
      const groupId=WorkoutGroupsStore.get().groups.find(g=>g.demo).id;
      await WorkoutGroupsStore.command('presence-contact',{id:'presence:00000000-0000-4000-8000-000000000001',name:'Local contact'});
      return WorkoutGroupsStore.command('post-create',{groupId,kind:'discussion',title:'Practice',body:'Sample post'});
    });
    await demo.uncheck();await page.waitForFunction(()=>WorkoutGroupsStore.get().friends.length===1);
    assert.equal(await page.evaluate(()=>WorkoutGroups.people(WorkoutGroupsStore.get())[0].name),'Local contact');
    assert.equal(await page.evaluate(id=>WorkoutGroupsStore.get().posts.some(p=>p.id===id),samplePost),false);
    await demo.check();await page.waitForFunction(id=>WorkoutGroupsStore.get().posts.some(p=>p.id===id),samplePost);
    assert.deepEqual(mutations,[]);assert.deepEqual(errors,[]);
    console.log('Phone rows, backup access, demo entry points, source persistence and legacy device view passed.');
  }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
