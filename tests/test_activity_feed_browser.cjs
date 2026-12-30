const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
(async()=>{const tmp=fs.mkdtempSync('/tmp/activity-feed-'),out=process.env.SOCIAL_QA||path.join(require('node:path').resolve(__dirname,'..'),'../evidence');fs.mkdirSync(out,{recursive:true});const server=spawn('python3',['-B',path.join(require('node:path').resolve(__dirname,'..'),'server.py'),'--port','18928','--db',tmp+'/test.db']);let browser,p;
try{let stderr='';server.stderr.on('data',v=>stderr+=v);await new Promise((ok,no)=>{server.stdout.once('data',ok);server.once('exit',c=>no(Error('server '+c+' '+stderr)));});browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});p=await context.newPage();p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:18928');await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get()&&navigator.serviceWorker.controller);
const close=async()=>{await p.locator('#modal-root [data-action=close-modal]').last().click();},go=async view=>{await p.locator('[data-tab=groups]').click();await p.locator(`[data-action=groups-section][data-view=${view}]`).click();if(view==='activity'&&await p.locator('[data-action=groups-activity-new]').isVisible())await p.locator('[data-action=groups-activity-new]').click();},social=()=>p.evaluate(()=>WorkoutGroupsStore.get()),records=()=>p.evaluate(()=>JSON.stringify(WorkoutStore.getState().sessions));
await p.evaluate(async()=>{const e=WorkoutStore.getState().exercises.find(e=>e.id==='ex-bench-press-barbell');for(let i=0;i<2;i++){const start=new Date(Date.now()-(2-i)*86400000).toISOString();await WorkoutStore.save('session',{id:'feed-workout-'+i,name:i?'Upper body progress':'Previous session',notes:'PRIVATE WORKOUT NOTES',status:'completed',template_id:null,started_at:start,ended_at:new Date(Date.parse(start)+3000000).toISOString(),exercises:[{id:'exercise-'+i,exercise_id:e.id,name:e.name,body_part:e.body_part,category:e.category,measurement:e.measurement,notes:'PRIVATE EXERCISE NOTES',rest_seconds:90,superset_id:null,sets:[{id:'set-'+i,type:'normal',weight:50+i*10,reps:5,duration:null,distance:null,completed:true,completed_at:start}]}]});}await WorkoutStore.sync();});await p.waitForFunction(()=>!WorkoutStore.getState().pending&&!WorkoutStore.getState().syncing);const baseline=await records();await go('activity');assert(await p.getByText('No shared workouts yet',{exact:true}).isVisible());
const editOwnPost=async()=>{
  await p.locator('[data-tab=history]').click();
  await p.locator('[data-action=history-options][data-id=feed-workout-1]').click();
  await p.locator('#modal-root [data-action=groups-share]').click();
};
// Friends needs no groups. Edit through History workout options and upload a raster image.
await editOwnPost();await p.locator('#groups-share-form [name=friends]').check();await p.locator('[name=body]').fill('Finally got five clean reps!');await p.locator('[name=averageBpm]').fill('97');await p.locator('[name=highlight]').fill('A patient return to training');const img=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=900;c.height=600;const ctx=c.getContext('2d');ctx.fillStyle='#315b67';ctx.fillRect(0,0,900,600);ctx.fillStyle='#d5bb85';ctx.fillRect(140,100,620,400);ctx.fillStyle='#293138';ctx.fillRect(180,260,540,80);return c.toDataURL('image/png').split(',')[1];});await p.locator('[data-workout-photo]').setInputFiles({name:'training.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')});await p.locator('.workout-photo-editor img').waitFor();assert.equal(await p.locator('[name=body]').inputValue(),'Finally got five clean reps!');await p.screenshot({path:out+'/workout-post-editor.png',fullPage:true});await p.locator('#groups-share-form [type=submit]').click();await p.locator('#modal-root [data-action=close-modal]').last().click();await go('activity');
assert.equal((await social()).posts.length,1);
assert.equal(await p.locator('[data-activity]').count(),0);
assert(await p.getByText('No shared workouts yet',{exact:true}).isVisible());
await p.evaluate(async()=>{
  const backup=WorkoutGroupsStore.backup(),s=backup.data;
  const friend=structuredClone(s.posts[0]);
  Object.assign(friend,{id:'peer-friends',authorId:'peer',origin:'peer-friends'});
  s.contacts.push({id:'peer',name:'Robin'});
  s.friends.push('peer');
  s.posts.push(friend);
  await WorkoutGroupsStore.restore(backup);
});
await go('activity');
await p.locator('[data-activity=peer-friends]').waitFor();
assert.equal((await social()).groups.length,0);
assert.equal(await p.locator('[data-activity]').count(),1);
const card=()=>p.locator('.friend-activity-card').filter({hasText:'Upper body progress'});assert.deepEqual(await card().locator('.activity-stats dd').allInnerTexts(),['50 min','300 kg','1','97']);assert.equal(await card().locator('.activity-context').count(),0);
// A photo-free post uses the feed width and only the overview's natural height.
const withPhoto=await p.evaluate(()=>WorkoutGroupsStore.backup());
await p.evaluate(async()=>{const backup=WorkoutGroupsStore.backup();delete backup.data.posts.find(post=>post.id==='peer-friends').photo;await WorkoutGroupsStore.restore(backup);});
await go('activity');
for(const width of [320,390,430]){
 await p.setViewportSize({width,height:844});
 const media=card().locator('.activity-media'),overview=media.locator('.friend-activity-open');
 assert.equal(await media.locator('.activity-pages,.activity-page-controls,img').count(),0);
 const box=await media.boundingBox(),rows=await overview.boundingBox();
 assert.equal(box.x,0);assert.equal(box.width,width);assert.equal(box.height,rows.height);
}
await p.setViewportSize({width:390,height:844});
await p.evaluate(backup=>WorkoutGroupsStore.restore(backup),withPhoto);await go('activity');
const marker=card().locator('.activity-exercise-tile').first();
assert.equal(await marker.innerText(),'BP');
assert(await marker.evaluate(el=>{const box=el.getBoundingClientRect(),style=getComputedStyle(el);return box.width===36&&box.height===36&&style.borderRadius==='50%'&&box.right<=el.nextElementSibling.getBoundingClientRect().left&&style.backgroundColor!==getComputedStyle(el.closest('article')).backgroundColor;}));
const caption=card().locator('.activity-description');assert.equal(await caption.getAttribute('open'),null);await caption.locator('summary').click();assert(await caption.locator('.activity-less').isVisible());assert.match(await caption.innerText(),/A patient return/);await caption.locator('summary').click();
const gallery=card().locator('.activity-pages');await gallery.scrollIntoViewIfNeeded();const bounds=await gallery.boundingBox();assert.equal(bounds.height,(await gallery.locator(".friend-activity-open").boundingBox()).height);assert.equal(bounds.x,0);assert.equal(bounds.width,390);assert(await gallery.locator(':scope > div').first().locator('.friend-activity-open').count());assert.equal(await gallery.evaluate(e=>e.scrollLeft),0);const cdp=await context.newCDPSession(p);
const point=(fraction)=>({x:bounds.x+bounds.width*fraction,y:bounds.y+bounds.height/2});
await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(.85)]});
for(const fraction of [.65,.45,.25,.1])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(fraction)]});
await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
await p.waitForFunction(()=>{const e=document.querySelector('.activity-pages');return e&&Math.abs(e.scrollLeft-e.clientWidth)<2;});
assert.equal(await p.locator('.social-section[aria-current=page]').innerText(),'Activity');
await card().getByRole('button',{name:'Photo',exact:true}).click();assert.equal((await gallery.locator('img').boundingBox()).width,390);
await card().getByRole('button',{name:'Workout overview',exact:true}).click();await p.waitForFunction(()=>document.querySelector('[data-page="0"][aria-pressed="true"]'));
assert.match(await card().locator('.activity-exercise').innerText(),/1 set.*Bench Press/s);assert.equal(await card().locator('.activity-media .activity-record').count(),0);assert.equal(await card().locator('.activity-exercise').evaluate(e=>getComputedStyle(e).borderTopWidth),'0px');await card().locator('.friend-activity-open').click();assert.deepEqual(await p.locator('.history-results tbody tr:first-child td').allTextContents(),['60 kg','5']);assert.match(await p.locator('.history-set-annotation').innerText(),/Load PR/);assert.equal(await p.locator('#groups-reply-form').count(),0);await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('visible'));await p.locator('#toast').waitFor({state:'hidden',timeout:500}).catch(()=>{});await p.screenshot({path:out+'/shared-workout.png'});await close();await p.waitForFunction(()=>{const e=document.querySelector('.activity-pages');return e&&Math.abs(e.scrollLeft)<2;});assert.equal(await card().locator('img.activity-photo').count(),1);assert(await card().locator('img.activity-photo').evaluate(async e=>{await e.decode();return e.naturalWidth>0}));assert(!(await p.locator('.activity-page').innerText()).includes('PRIVATE'));await p.waitForFunction(()=>!document.querySelector('#toast').classList.contains('visible'));await p.waitForTimeout(400);await p.waitForFunction(()=>{const e=document.querySelector('.activity-pages');return e&&Math.abs(e.scrollLeft)<2;});await p.screenshot({path:out+'/workout-feed-dark.png'});
// Reactions and comments attach to the selected audience.
await card().locator('[data-action=groups-react]').click();await p.waitForFunction(()=>WorkoutGroupsStore.get().posts.find(p=>p.id==='peer-friends').reactions.length===1);await card().getByRole('button',{name:'Comment · 0 comments',exact:true}).click();await p.locator('#groups-reply-form textarea').fill('Great work');await p.locator('#groups-reply-form [type=submit]').click();await p.getByText('Great work',{exact:true}).waitFor();await close();
const group=await p.evaluate(()=>WorkoutGroupsStore.command('group-save',{title:'Trail training',theme:'forest'},WorkoutStore.getState().sessions));await editOwnPost();await p.locator(`#groups-share-form [name=group][value="${group}"]`).check();await p.locator('#groups-share-form [type=submit]').click();await close();
assert.equal((await social()).posts.filter(post=>post.authorId!=='peer').length,2);
await p.evaluate(async group=>{
  const backup=WorkoutGroupsStore.backup(),s=backup.data;
  const post=structuredClone(s.posts.find(p=>p.id==='peer-friends'));
  Object.assign(post,{id:'peer-group',origin:'peer-group',groupId:group,replies:[],reactions:[]});
  s.members.push({groupId:group,userId:'peer',name:'Robin',role:'member'});
  s.posts.push(post);
  await WorkoutGroupsStore.restore(backup);
},group);
await go('activity');assert.equal(await p.locator('.friend-activity-card').count(),1);assert.equal(await card().locator('.activity-context').count(),0);await card().locator('[data-action=groups-post-open]').click();assert.equal(await p.locator('#modal-root .activity-context').count(),2);await p.getByRole('button',{name:'Open Trail training conversation',exact:true}).click();assert.equal(await p.getByText('Great work',{exact:true}).count(),0);await p.locator('#groups-reply-form textarea').fill('Group-only reply');await p.locator('#groups-reply-form [type=submit]').click();await close();await p.getByRole('button',{name:'Open Friends conversation',exact:true}).click();assert.equal(await p.getByText('Group-only reply',{exact:true}).count(),0);assert(await p.getByText('Great work',{exact:true}).isVisible());await close();await close();
// Non-friend group author appears; muting hides only the group context.
await p.evaluate(async group=>{const b=WorkoutGroupsStore.backup(),s=b.data;s.members.push({groupId:group,userId:'member-other',name:'Morgan',role:'member'});s.posts.push({id:'member-discussion',groupId:group,authorId:'member-other',kind:'discussion',title:'Saturday trail plans',body:'Meet at the trailhead at eight?',createdAt:new Date().toISOString(),reactions:[],replies:[]});await WorkoutGroupsStore.restore(b);},group);assert.equal(await p.locator('[data-activity=member-discussion]').count(),0);await p.evaluate(id=>WorkoutGroupsStore.command('feed-group',{id,show:false},WorkoutStore.getState().sessions),group);assert.equal(await p.locator('[data-activity=member-discussion]').count(),0);assert.equal(await card().count(),1);assert.equal(await card().locator('.activity-context').count(),0);await card().locator('[data-action=groups-post-open]').click();assert.equal(await p.locator('#modal-root .activity-context').count(),1);await close();await go('groups');await p.locator('[data-action=groups-open]').first().click();await p.locator('[data-action=groups-page][data-page=activity]').click();assert(await p.getByText('Saturday trail plans',{exact:true}).isVisible());
const groupPost=p.locator('[data-post=peer-group]');
assert.equal(await groupPost.locator('.activity-exercise-tile').first().innerText(),'BP');
assert.equal((await groupPost.boundingBox()).width,390);
assert.equal((await groupPost.locator('.activity-pages').boundingBox()).width,390);
assert(await groupPost.evaluate(el=>getComputedStyle(el.parentElement).rowGap===getComputedStyle(el).getPropertyValue('--dashboard-widget-gap').trim()));
await groupPost.getByRole('button',{name:'Photo',exact:true}).click();
await groupPost.locator('[data-page="1"][aria-pressed="true"]').waitFor();
await groupPost.getByRole('button',{name:'Workout overview',exact:true}).click();
await groupPost.locator('[data-page="0"][aria-pressed="true"]').waitFor();
await groupPost.locator('.friend-activity-open').click();assert.deepEqual(await p.locator('.history-summary-stats dd').allTextContents(),['50 min','300','1']);await close();await p.locator('[data-action=groups-back]').click();await go('activity');
// Retrying failed saves preserves the editor and the previous post.
await editOwnPost();await p.locator('[name=body]').fill('Draft survives failed save');await p.evaluate(()=>{window.savedSocialCommand=WorkoutGroupsStore.command;WorkoutGroupsStore.command=async(name,...args)=>{if(name==='workout-post')throw Error('Simulated social storage failure');return window.savedSocialCommand(name,...args);};});await p.locator('#groups-share-form [type=submit]').click();await p.getByText('Simulated social storage failure',{exact:true}).waitFor();assert.equal(await p.locator('[name=body]').inputValue(),'Draft survives failed save');await p.evaluate(()=>WorkoutGroupsStore.command=window.savedSocialCommand);await p.locator('#groups-share-form [name=friends]').uncheck();await p.locator('#groups-share-form [name=group]').uncheck();await p.locator('#groups-share-form [type=submit]').click();await close();const remaining=await social();assert.equal(remaining.posts.filter(p=>p.kind==='workout'&&p.authorId===remaining.actorId).length,0);assert.equal(await records(),baseline);
// Finish on a fresh profile without first opting into automatic posting.
for(const [audience,title] of [['private','Private finish'],['friends','Automatic finish']]){
 await p.locator('[data-tab=start]').click();if(audience==='private')await p.locator('[data-action=quick-start]').first().click();
 else{
  await p.evaluate(async()=>{
   const copy=structuredClone(WorkoutStore.getState().sessions.find(s=>s.id==='feed-workout-1'));
   const started_at=new Date(Date.now()-48*60000).toISOString();
   Object.assign(copy,{id:'app-finish',name:'Evening Workout',started_at,ended_at:null,status:'active',version:0});
   copy.exercises[0].id='finish-ex';Object.assign(copy.exercises[0].sets[0],{id:'finish-set',completed_at:started_at});
   await WorkoutStore.save('session',copy);
  });
  await p.locator('[data-action=resume]').first().click();
 }
 await p.locator('[data-action=finish-prompt]').click();
 const frame=p.locator('.workout-card'),selection=p.locator('[name=social_audience]');
 const bounds=()=>frame.evaluate(e=>{const r=e.getBoundingClientRect();return [r.width,r.height,r.top,r.left,innerWidth,innerHeight];});
 await frame.waitFor();
 const layouts=async()=>{
  const boxes=[];
  for(const [width,height] of [[320,568],[430,932],[844,390],[390,844]]){
   await p.setViewportSize({width,height});
   const box=await bounds();boxes.push(box);
   assert(Math.abs(box[1]+2*box[2]-height)<2&&Math.abs(box[0]+2*box[3]-width)<2);
   assert(await frame.evaluate(e=>[e,e.querySelector('.sheet-content')].every(n=>n.scrollWidth<=n.clientWidth+1)));
  }
  return boxes;
 };
 const before=await layouts();

 assert.equal(await selection.inputValue(),'friends');
 await p.locator('#finish-form [name=name]').fill(title);
 if(audience==='private')await selection.selectOption(audience);
 assert(await frame.locator('.sheet-content').evaluate(e=>e.scrollHeight<=e.clientHeight+1));
 await p.screenshot({path:out+'/'+audience+'-finish.png'});
 await p.locator('#finish-form [type=submit]').click();await frame.getByRole('heading',{name:title,exact:true}).waitFor();
 assert.deepEqual(await layouts(),before);assert.deepEqual(await frame.locator('button:visible').allTextContents(),['Done']);
 if(audience==='friends')assert.deepEqual(await frame.locator('.summary-grid strong').allTextContents(),['48','1','300']);
 await p.screenshot({path:out+'/'+audience+'-completed.png'});
 await p.locator('[data-action=show-history]').click();
}
await go('activity');assert.equal(await p.locator('.friend-activity-card').filter({hasText:'Private finish'}).count(),0);assert.equal(await p.locator('.friend-activity-card').filter({hasText:'Automatic finish'}).count(),0);
const finished=await social();assert(finished.posts.some(p=>p.authorId===finished.actorId&&p.title==='Automatic finish'));
// Complete Help binding, responsive cards and composer, then offline persistence.
async function checkBandShade(){
 const colors=await card().evaluate(el=>{
  const ctx=document.createElement('canvas').getContext('2d');
  function lum(color){
   ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
   const [r,g,b]=Array.from(ctx.getImageData(0,0,1,1).data,value=>value/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
   return .2126*r+.7152*g+.0722*b;
  }
  const style=getComputedStyle(el);
  const reference=document.createElement('div');
  reference.className='history-card history-menu-card';
  document.body.append(reference);
  const history=getComputedStyle(reference);
  const matches=style.backgroundColor===history.backgroundColor&&style.borderRadius===history.borderRadius;
  reference.remove();
  const icons=[...el.querySelectorAll('.activity-stats .icon')].map(e=>getComputedStyle(e).color);
  const gap=getComputedStyle(el.parentElement).rowGap;
  const overview=el.querySelector('.friend-activity-open');
  return {band:lum(style.backgroundColor),ink:lum(style.color),matches,icons,gap,widgetGap:style.getPropertyValue('--dashboard-widget-gap').trim(),border:style.borderBottomWidth,rule:getComputedStyle(overview).borderTopWidth,label:overview.textContent};
 });
 assert(colors.matches);
 assert.equal(new Set(colors.icons).size,1);
 assert.equal(colors.gap,colors.widgetGap);
 assert.equal(colors.border,'0px');assert.equal(colors.rule,'0px');
 assert(!colors.label.includes('View workout'));
 assert((Math.max(colors.band,colors.ink)+.05)/(Math.min(colors.band,colors.ink)+.05)>=4.5);
}
let layouts=0;for(const scheme of ['dark','light'])for(const width of [320,390,430,960]){await p.setViewportSize({width,height:844});await p.evaluate(v=>WorkoutAppearance.apply({...WorkoutPreferences.get(),...v,textSize:120}),{scheme});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await p.locator('.activity-feed .group-post-actions button').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=32&&e.getBoundingClientRect().height<=36&&e.getBoundingClientRect().width>=44)));await checkBandShade();layouts++;if(width===390)await p.screenshot({path:out+'/feed-'+scheme+'.png',fullPage:true});}
await p.setViewportSize({width:390,height:844});assert.equal(await p.locator('.activity-page [data-action=groups-share-pick]').count(),0);const savedSocial=JSON.stringify(await social());await context.setOffline(true);await p.reload();await p.waitForFunction(()=>WorkoutStore.getState().initialized&&WorkoutGroupsStore.get());await go('activity');assert.equal(JSON.stringify(await social()),savedSocial);assert.equal(await p.locator('.friend-activity-card').count(),1);assert.equal((await p.evaluate(()=>WorkoutStore.getState().sessions)).length,4);assert.deepEqual(errors,[]);fs.writeFileSync(out+'/browser-verification.json',JSON.stringify({passed:true,layouts,photos:true,separateThreads:true,privateFinish:true,automaticFinish:true,offline:true,pageErrors:errors},null,2));console.log('PASS workout-only Activity, Friends without groups, photo/caption/PR post, audience changes, separate comments, reactions, group mute, nonfriend group authors, save-failure retry, actual private/automatic completion, updates, eight layouts and offline persistence.');
}catch(e){if(p){await p.screenshot({path:out+'/failure.png',fullPage:true}).catch(()=>{});fs.writeFileSync(out+'/failure.txt',(await p.locator('body').innerText().catch(()=>''))+'\n'+e.stack);}throw e;}finally{server.kill('SIGKILL');await browser?.close();fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
