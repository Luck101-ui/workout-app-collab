const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync('/tmp/weekly-owned-'),port=18785,origin=`http://127.0.0.1:${port}`,db=path.join(dir,'qa.db'),qa=process.env.WEEKLY_QA||'/tmp/weekly-owned-qa';fs.mkdirSync(qa,{recursive:true});
 const seed=spawnSync('python3',['-B','-c',`from database import Database\nimport sys\ndb=Database(sys.argv[1])\nw={'id':'split-bench-strength-v1','name':'Bench press specialization','notes':'Existing plan','week_start':None,'phase_id':None,'archived':False,'pinned':False,'version':1,'updated_at':'2026-12-01T00:00:00Z','slots':[{'id':'day-'+str(i),'weekday':d,'template_id':'split-bench-strength-v1-day-'+str(i)} for i,d in enumerate([0,1,3,5])]}\nwith db.connect() as con: db._write(con,'weekly_plan',w)`,db],{cwd:require('node:path').resolve(__dirname,'..'),encoding:'utf8'});assert.equal(seed.status,0,seed.stderr);
 const server=spawn('python3',['-B',path.join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port',String(port),'--db',db]);let browser,page;
 const errors=[];
 try{
 await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c)));});
 browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});page=await context.newPage();page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{if(!localStorage.getItem('workout.settings'))localStorage.setItem('workout.settings',JSON.stringify({navigationVersion:2,workspaceStart:'templates',weeklyExpanded:true,templatesExpanded:true,coreDashboard:true}));});
 const ready=()=>page.waitForFunction(()=>WorkoutStore.getState().initialized&&navigator.serviceWorker.controller&&document.querySelector('.bottom-nav'));
 const state=()=>page.evaluate(()=>WorkoutStore.getState()),sync=async()=>{await page.evaluate(()=>WorkoutStore.sync());await page.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);};
 const wk=(action)=>page.locator(`[data-weekly-action="${action}"]`),act=action=>page.locator(`[data-action="${action}"]`).last();
 const open=async id=>{await page.evaluate(id=>WorkoutWeeklyUI.openPlan(id),id);await page.waitForSelector('.wk-detail');};
 await page.goto(origin);await ready();await sync();
 assert.equal((await state()).templates.length,0);assert(await page.locator('[data-library-week] .focus-day-preview').isHidden());
 for(const button of await wk('edit-template').all())assert(await button.isEnabled());
 await open('split-bench-strength-v1');await page.waitForSelector('.wk-detail');assert.equal(await wk('edit-template').count(),4);
 await wk('edit-template').first().click();await page.waitForSelector('.editor');assert.equal(await page.locator('.center-title').textContent(),'Weekly workout');
 await page.getByRole('textbox',{name:'Template name',exact:true}).fill('My bench heavy');await page.getByRole('textbox',{name:'Template name',exact:true}).blur();await act('save-editor').click();await page.waitForSelector('.wk-detail');
 let s=await state();assert.equal(s.templates.length,0);assert.equal(s.weekly_plans[0].slots[0].template.name,'My bench heavy');assert.equal(s.weekly_plans[0].slots[1].template.name,'Lower strength');
 await wk('start').first().click();await page.waitForSelector('.editor');s=await state();const session=s.sessions.find(s=>s.status==='active');assert.equal(session.template_id,null);assert.equal(session.name,'My bench heavy');assert(session.exercises.length>0);assert(session.exercises[0].sets[0].target_reps);const frozen=structuredClone(session.plan_snapshot);
 await act('finish-prompt').click();assert.equal(await page.locator('[name="template_action"]').count(),0);await page.locator('#finish-form [type="submit"]').click();await page.waitForFunction(()=>!WorkoutStore.getState().sessions.some(s=>s.status==='active'));await page.getByRole('button',{name:'Done',exact:true}).click();await open('split-bench-strength-v1');
 // Copy a library template; deleting it must not change the plan or history.
 await page.evaluate(async()=>{const t=structuredClone(WorkoutStore.getState().weekly_plans[0].slots[0].template);t.id='library-bench';t.name='Library bench';t.version=0;await WorkoutStore.save('template',t);});
 await wk('assign').first().click();await page.locator('[data-weekly-action="choose-template"][data-template="library-bench"]').click();await page.locator('#weekly-assignment-form [name="weekday"]').selectOption('2');await page.locator('#weekly-assignment-form [type="submit"]').click();await page.waitForSelector('#weekly-assignment-form',{state:'detached'});await page.waitForSelector('.wk-detail');
 s=await state();const copied=s.weekly_plans[0].slots.find(s=>s.template_id==='library-bench');assert(copied.template);
 await page.evaluate(async()=>{const t=WorkoutStore.getState().templates.find(t=>t.id==='library-bench');await WorkoutStore.save('template',{...t,name:'Wednesday session'});});
 await page.getByRole('button',{name:'Wednesday session',exact:true}).waitFor();
 await wk('back').click();
 const widget=page.locator('[data-library-week="split-bench-strength-v1"]');
 await widget.locator('[data-day="2"]').click();assert(await widget.getByRole('heading',{name:'Wednesday session'}).isVisible());
 const remove=async()=>{await page.locator('[data-action="template-options"][data-id="library-bench"]').click();await act('delete-template-prompt').click();await page.locator('.notice').filter({hasText:'Bench press specialization'}).waitFor();};
 await remove();await page.getByRole('button',{name:'Cancel',exact:true}).click();
 assert((await state()).weekly_plans[0].slots.some(slot=>slot.id===copied.id));
 if(await act('close-modal').count())await act('close-modal').click();
 await remove();await act('library-delete-apply').click();await page.waitForFunction(()=>!WorkoutStore.getState().templates.length);
 assert(!(await state()).weekly_plans[0].slots.some(slot=>slot.id===copied.id));
 await page.locator('#modal-root [data-action="close-modal"]').first().click();
 await open('split-bench-strength-v1');
 // A brand-new workout can be created with an empty library.
 await wk('assign').first().click();await wk('create-workout').click();await page.waitForSelector('.editor');await page.getByRole('textbox',{name:'Template name',exact:true}).fill('Plan only workout');await page.getByRole('textbox',{name:'Template name',exact:true}).blur();await act('save-editor').click();await page.waitForSelector('.wk-detail');assert.equal((await state()).templates.length,0);
 // A full download creates the plan and all of its library templates.
 await page.evaluate(async()=>{await WorkoutStore.saveBatch(WorkoutSplitLibrary.prepare('functional-strength',WorkoutStore.getState()));});assert.equal((await state()).templates.length,(await state()).weekly_plans.find(p=>p.id.startsWith('split-functional')).slots.length);
 await wk('back').click();
 assert.equal(await wk('link-days').count(),0);
 assert(!(await state()).templates.some(t=>t.name==='My bench heavy'));
 const oldWidget=page.locator('[data-library-week="split-bench-strength-v1"]');
 await oldWidget.locator('[data-day="0"]').click();
 await oldWidget.getByRole('heading',{name:'My bench heavy'}).waitFor();
 const panel=oldWidget.locator('.focus-planned-workout').first();
 const rows=panel.locator('.week-exercise-toggle');
 assert.equal(await panel.locator('[data-week-row][aria-expanded=true]').count(),0);
 await rows.first().click();assert(await panel.locator('dt').first().isVisible());
 const lastRow=await rows.last().boundingBox(),completion=await panel.getByText(/^Done /).boundingBox();
 assert(completion.y>=lastRow.y+lastRow.height);
 assert(await oldWidget.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
 if(process.env.WEEK_PREVIEW)await oldWidget.locator('..').screenshot({path:process.env.WEEK_PREVIEW});
 await sync();assert.deepEqual((await state()).sessions.find(x=>x.id===session.id).plan_snapshot,frozen);
 await context.setOffline(true);await page.reload();await ready();await open('split-bench-strength-v1');assert(await wk('edit-template').filter({hasText:'My bench heavy'}).isEnabled());
 const layouts=[];
 for(const width of [320,390,430])for(const scheme of ['light','dark']){await page.setViewportSize({width,height:844});await page.evaluate(scheme=>WorkoutAppearance.apply({scheme,textSize:120}),scheme);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(qa,`weekly-${width}-${scheme}.png`)});layouts.push({width,scheme});}
 await page.setViewportSize({width:390,height:844});await wk('start').filter({hasText:'Start'}).first().click();await page.waitForSelector('.editor');assert.equal((await state()).sessions.filter(s=>s.status==='active').length,1);assert((await state()).pending>0);
 await context.setOffline(false);await sync();const other=await browser.newContext(),second=await other.newPage();await second.goto(origin);await second.waitForFunction(()=>WorkoutStore.getState().initialized);assert.equal(await second.evaluate(()=>WorkoutStore.getState().templates.length),(await state()).templates.length);assert.equal(await second.evaluate(()=>WorkoutStore.getState().weekly_plans.find(p=>p.id==='split-bench-strength-v1').slots[0].template.name),'My bench heavy');
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(qa,'results.json'),JSON.stringify({passed:true,layouts,checks:['legacy bench recovery','plan-local editing','independent library copy','library deletion','move retained workout','direct creation','preset import isolation','frozen history','offline reload and start','second-device sync','no page errors']},null,2));console.log('PASS self-contained weekly browser flow, six layouts, offline, history and second device');
 }catch(e){if(page){await page.screenshot({path:path.join(qa,'failure.png')}).catch(()=>{});fs.writeFileSync(path.join(qa,'failure.txt'),await page.locator('body').innerText());console.error(await page.evaluate(()=>{const s=WorkoutStore.getState();return{pending:s.pending,error:s.error,conflict:s.conflict}}));}throw e;}finally{await browser?.close();server.kill();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
