// Held-out questions exercise the shipped resolver and real local model.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{chromium}=require('playwright');
const cases=[
 ['Where can I start?','start'],
 ['I don’t know where to begin with this app.','start'],
 ['What should I do first?','start'],
 ["I've just opened this. What do I do first?",'start'],
 ['Where can I switch the app to pounds?','measurement-units','where'],
 ['Where do I start a workout?','start-workout','where'],
 ['How can I begin tracking the lifts in this session?','start-workout','how'],
 ['How do I include another lift while I am training?','add-movement','how'],
 ['How do I check off a set I just did?','log-set','how'],
 ['How can I end the session when I am done lifting?','finish-workout','how'],
 ['Where can I look up the sets I did yesterday?','past-session','where'],
 ['How can I repeat the workout I just did another day?','save-template','how'],
 ['I want to start one of my previously saved routines','choose-template','how'],
 ['Where is the option to increase the size of the writing?','text-size','where'],
 ['How can I switch from kilograms to pounds?','measurement-units','how'],
 ['Why is my estimated 1RM blank?','estimated','missing'],
 ['What does RIR mean?','rir','meaning'],
 ['Where is the microphone for dictating my question?','dictate','where'],
 ['How do I add an exercise?','add-movement|create-exercise'],
 ['Can I buy a train ticket to Paris here?','referral'],
 ['What will the weather be tomorrow?','referral']
];
// Independent paraphrases of the tasks added in edition 6, plus near misses.
const coverage=[
 ['How do I keep a saved routine near the top?', 'pin-template'],
 ['How do I move the last lift up in my workout?', 'reorder'],
 ['How do I reset the filters on my exercise list?', 'clear-library'],
 ['How can I undo filters on my collection?', 'clear-collection'],
 ['How can I pick a file for exercise collections?', 'collection-file'],
 ['Can I get another name for this template folder?', 'folder-rename'],
 ['How do I rename a preset?', 'preset-rename'],
 ['How can I remove one template from its folder?', 'move-template'],
 ['How do I delete a template from a folder?', 'clarify'],
 ['How do I remove an exercise from a folder?', 'clarify'],
 ['How do I turn off rest for one exercise?', 'rest','how'],
 ['Can I search for a friend by name?', 'friend-search'],
 ['How can I find friends?', 'clarify'],
 ['How do I remove a tracked record from the record book?', 'book-remove'],
 ['How do I see my archived training groups?', 'archived-groups'],
 ['Which name on my profile is visible to a group?', 'profile-name','meaning'],
 ['How do I look up a preference in Settings?', 'settings-search'],
 ['Where can I leave demo mode?', 'my-profile'],
 ['How do I make rest longer after each set?', 'rest','how'],
 ['How do I silence that countdown?', 'rest-audio','how'],
 ['How do I change the length of a break?', 'clarify'],
 ['How can I reset my filters?', 'clarify'],
 ['How do I remove the picture?', 'clarify'],
 ['How can I find someone?', 'clarify'],
 ['Can you delete my folder?', 'referral'],
 ['Please pin my template', 'referral'],
 ['Should I put curls before squats?', 'referral'],
 ['Could you vote for me in a poll?', 'referral']
];
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'axo-guide-retrieval-'));
 const server=spawn('python3',['-B','server.py','--port','0','--db',path.join(dir,'qa.db')]);
 let browser;
 try{
  const [line]=await once(server.stdout,'data');
  const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const page=await browser.newPage();
  await page.goto(url);
  const failures=[];
  for(const [q,id,facet] of [...cases,...coverage]){
   const result=await page.evaluate(async q=>{
    const g=WorkoutAxoGuide;
    let node=g.resolve(q,null,true);
    if(!node||node.page==='search'&&!node.ids.length)node=await g.semantic(q);
    return node;
   },q);
   const actual=result?.page==='suggestions'?'suggestions':result?.id||result?.ids?.join('|')||result?.page||'none';
   if(actual!==id||(facet&&result?.facet!==facet))failures.push({q,id,facet,result});
  }
  assert.deepEqual(failures,[]);
  const chat=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const screen=await chat.newPage();
  screen.setDefaultTimeout(6000);
  const modelRequests=[];
  chat.on('request',request=>{
    if(request.url().includes('/axo-search/'))modelRequests.push(request.url());
  });
  await screen.goto(url);
  await screen.waitForFunction(()=>window.WorkoutStore?.getState().initialized && navigator.serviceWorker.controller);
  await screen.evaluate(async()=>{
    const starter=WorkoutPresetCatalogue.starter.id;
    await WorkoutStore.saveBatch(WorkoutSplitLibrary.prepare(starter,WorkoutStore.getState()));
    await WorkoutStore.sync();
  });
  await screen.locator('.bottom-nav [data-tab=axo]').click();
  const input=screen.getByRole('textbox',{name:'Search the app guide',exact:true});
  const send=async text=>{await input.fill(text);await input.press('Enter');};
  await send('What should I do today?');
  await screen.locator('.axo-training-card').waitFor();
  await send('What weight should I lift today?');
  await screen.getByRole('button',{name:'Explore Axo Pro'}).waitFor();
  await chat.setOffline(true);
  const card=screen.locator('[data-axo-guide]');
  for(const prompt of ['Where do I start','Where to begin','Not sure where to start','How should I get started here?']){
    await send(prompt);
    await screen.locator('.ask-answer').getByText(prompt,{exact:true}).last().waitFor();
    assert.equal(await card.locator('[data-guide-prompt]').textContent(),'Would you like to start a workout or take a quick tour?',prompt);
    await card.getByRole('button',{name:'Start a workout',exact:true}).waitFor();
  }
  assert.deepEqual(modelRequests,[]);
  await card.getByRole('button',{name:'Take a quick tour',exact:true}).click();
  for(const title of ['Add an exercise to a workout','Log a completed set','Finish a workout','Find a previous workout','Reuse a completed workout']){
    await card.getByRole('button',{name:'Next · '+title,exact:true}).click();
    assert.equal(await card.locator('[data-guide-prompt]').textContent(),title);
  }
  await card.getByRole('button',{name:'Finish walkthrough',exact:true}).click();
  await card.getByRole('button',{name:'Show me around',exact:true}).waitFor();
  // No model has loaded in this context. A short query still ranks the bundled terms.
  await send('wifi connection');
  await card.locator('[data-guide-results]').waitFor();
  const sync=card.getByRole('button',{name:'Understand pending sync changes',exact:true});
  await sync.click();
  await card.getByRole('link',{name:'Read the manual entry'}).waitFor();
  assert.equal(await card.locator('[data-guide-prompt]').textContent(),'Understand pending sync changes');
  await card.getByRole('button',{name:'Back to results',exact:true}).click();
  await sync.waitFor();
  await send('Will they show up when I’m back on wifi?');
  await sync.click();
  assert.equal(await card.locator('[data-guide-prompt]').textContent(),'Understand pending sync changes');
  // Corrections, recipients and restrictions must make sense in the actual offline chat.
  for(const [question,title,detail] of [
    ['I need to fix the reps in set two.', 'Correct a set during a workout', /check/i],
    ['Sorry, the one from yesterday.', 'Correct a finished workout', /Save/],
    ['How can I send a split to my training partner?', 'Send a reusable routine to a friend', /Messages/],
    ['How do they accept it?', 'Open and save a routine from a friend', /Add to My/],
    ['I forgot to press finish before bed.', 'Fix an overlong workout', /Duration/],
    ['I train with no reception. Can I log sets?', 'Log a workout offline', /private server|pending changes/i],
    ['Where is the importer for the Strong app?', 'Import workout history from Strong', /Choose Strong CSV/],
    ['How can I record the duration of a plank?', 'Set duration', /Seconds.*45-second plank/s],
    ['How can I extend the active countdown?', 'Extend a running rest timer', /\+15s/],
    ['What about every set?', 'Rest interval', /Save Timer/],
    ['How can I shorten the current break?', 'Shorten a running rest timer', /−15s/],
    ['Can I stop it?', 'Stop a running rest timer', /×/],
    ['How can I stop the timer permanently?', 'Rest timer', /Turn off Rest timer/],
    ['How can I make a new template folder?', 'Create a template folder', /New folder/],
    ['Can I rename it?', 'Rename a template folder', /Rename Folder/],
    ['Can I remove it and keep the templates?', 'Remove a folder and keep its templates', /Move Templates to My Templates/],
    ['What if I want to move just one?', 'Move one template to another folder', /erase the folder name/],
    ['How can I filter my saved friends?', 'Find a saved friend', /Search friends/],
    ['Can I give them a picture?', 'Save a contact photo', /Upload my image/],
    ['Who sees it?', 'Save a contact photo', /private to this device/],
    ['How can I remove my profile picture?', 'Remove your profile photo', /Save avatar/],
    ['How do I make a poll?', 'Create a group poll', /Feed options/],
    ['How many answers?', 'Enter answers for a group poll', /two to six.*one per line/],
    ['How do they vote?', 'Vote in a group poll', /tap a different answer/],
    ['How can I switch dashboard presets?', 'Switch dashboard presets', /saved layout/],
    ['How do I switch back?', 'Undo a dashboard switch', /previous preset manually/]
  ]){
    await send(question);
    await screen.locator('.ask-answer').getByText(question,{exact:true}).last().waitFor();
    const result=card.getByRole('button',{name:title,exact:true});
    assert(await result.isVisible(),question+'\n'+await card.innerText());
    await result.click();
    await card.locator('[data-guide-prompt]').filter({hasText:title}).waitFor();
    assert.match(await card.innerText(),detail,question);
  }
  // Old chats store either an empty guide result or an unresolved non-guide turn.
  for(const old of ['guide','today']){
    await screen.evaluate(old=>{
      const prompt='wifi connection', id='older-chat';
      const thread={topic:old,id,time:Date.now()};
      if(old==='guide'){
        thread.guideTrail=[{node:{page:'home'}},{prompt,node:{page:'search',ids:[]}}];
        thread.guideLog=[{prompt,title:'I couldn’t match that question.',lines:[]}];
      }else thread.unclear=prompt;
      localStorage.setItem('workout.askAxo.v1',JSON.stringify({open:id,threads:[thread]}));
    },old);
    await screen.reload();
    await screen.locator('.bottom-nav [data-tab=axo]').click();
    await card.getByText('Related help topics',{exact:true}).waitFor();
    await sync.click();
    await card.getByRole('link',{name:'Read the manual entry'}).waitFor();
    assert.equal(await card.locator('[data-guide-prompt]').textContent(),'Understand pending sync changes');
  }
  console.log('Passed',cases.length,'original questions,',coverage.length,'additional cases and offline follow-ups.');
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1});
