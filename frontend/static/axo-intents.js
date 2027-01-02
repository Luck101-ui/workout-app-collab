// Intent examples describe capabilities. Records and action arguments stay in the app.
(() => {
 'use strict';
 const examples={
  history:['What did I bench last time?','Show the weight and repetitions from my previous lift','Remind me what I got on squats before','Pull up my last numbers for deadlift'],
  records:['What is my bench press max?','What is my personal best for squats?','What is the heaviest deadlift I have logged?','Show my estimated one rep max on bench press'],
  active:['Where was I in my workout?','How many sets do I still have to go?','Pick up where I left off in this session','What have I got left to finish at the gym?'],
  adherence:['Did I do my Wednesday upper body workout?','Did I actually finish the workout I had planned?','Check whether my scheduled session got logged','Did I make up the training day I missed?'],
  find:['Find my saved Push A template','Pull up the lower body routine from my library','Take me to my goals page','Open the weekly plan I saved called Foundation'],
  goals:['How close am I to my bench goal?','Am I making headway toward my target?','How far off is my personal milestone?','How many sessions count towards my consistency goal?'],
  timer:['Start a rest timer for ninety seconds','Give me another thirty seconds of rest','How much longer is my break?','Hold the countdown between my sets'],
  'week-view':['What does my upcoming week in the gym look like?','Which workouts are on the books this week?','Lay out my training schedule for the week'],
  other:['Explain how to do a bench press','How should I train to reach my goals?','What does a rest timer do?','What is my schedule for work or school?','Why does my shoulder hurt?','Write me a new workout routine','How do I edit a template?']
 };
 // The same versioned script is loaded as a worker only for unresolved questions.
 if(typeof document==='undefined'&&typeof self!=='undefined'&&typeof self.postMessage==='function'){
  let encoder,reference;
  self.onmessage=async({data:{id,text,allowRecords}})=>{
   try{
    encoder||=import('/axo-search/minilm-v1/encoder.js');
    const {encode}=await encoder,labels=Object.keys(examples);
    reference||=(async()=>{
     const rows=[];
     for(const label of labels)rows.push((await encode(examples[label])).data);
     return rows;
    })();
    const rows=await reference,query=(await encode([text])).data;
    const ranked=rows.map((row,i)=>{
     let score=-1;
     for(let offset=0;offset<row.length;offset+=query.length){
      let similarity=0;
      for(let j=0;j<query.length;j++)similarity+=row[offset+j]*query[j];
      score=Math.max(score,similarity);
     }
     return {tool:labels[i],score};
    }).filter(match=>allowRecords||match.tool!=='records').sort((a,b)=>b.score-a.score);
    const [best,second]=ranked;
    self.postMessage({id,tool:best.tool!=='other'&&best.score>=0.52&&best.score-second.score>=0.05?best.tool:null});
   }catch{reference=null;encoder=null;self.postMessage({id,tool:null});}
  };
  return;
 }
 const workerURL=document.currentScript.src;
 let worker,expiry;
 const words=text=>String(text||'').normalize('NFKD').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const goal=/\b(goals?|targets?|milestones?|objectives?)\b/;
 const item=/\b(templates?|plans?|routines?|splits?|library|goals?)\b/;
 const navigation=/\b(open|find|locate|retrieve|bring up|pull up|take me to|look up|show|display)\b/;
 const past=/\b(last time|last (?:set|session|workout)|previous|previously|histor(?:y|ical)|most recent|used to|last lifted|last used|how (?:much|heavy|many).* did i|what (?:weight|load|reps|numbers) (?:was|were|did)|what did i (?:lift|use|hit|get|bench|squat|deadlift|press|row|curl))\b/;
 const rest=/\b(timer|countdown|rest|break)\b/;
 const continuation=/^(?:(?:and|what about|show me|the|go|one|session|workout|time|that|one more) )*(?:before|earlier|previous|older|back)(?: (?:that|one|time|session|workout|please))*$/;
 function excluded(q){
  return /\b(how (?:do|can) i|how (?:do|does) .* work|how to|how should|should i|should my|recommend|what is a|what does a|explain|i want to (?:get|build|lose|gain|become)|technique|injur\w*|pain|hurts?|dont|do not|never|instead of)\b/.test(q);
 }
 const recordTerms=/\b(?:max(?:imum)?|personal (?:best|record)|all time best|best (?:ever|set|lift)|most (?:i|ive|weight)|heaviest|biggest (?:lift|load|bench|squat|deadlift)|(?:one|1) rep max|(?:e?1\s?rm)|pr|pb)\b/;
 function outsideRecordScope(q){
  return /\b(?:world|olympic|his|hers?|their|friend|partner|heart|calories|timer|budget|speed limit|recommended|should|ideal|potential|predict my future|could i|this week|last week|last month|this month)\b/.test(q)||goal.test(q);
 }
 function recordQuery(text){
  const q=words(text);
  if(excluded(q)||outsideRecordScope(q)||!recordTerms.test(q))return false;
  return /\b(?:my|mine|i|ive|me)\b/.test(q)||/\b(?:pr|pb|e?1rm)$/.test(q)&&q.split(' ').length<=6;
 }
 function direct(text,last,timerActive=false){
  const q=words(text);
  if(!q||excluded(q))return null;
  if(recordQuery(text))return 'records';
  if(last?.tool==='history'&&continuation.test(q))return 'history-before';
  if(last?.awaiting==='date'&&window.WorkoutAxoCalendar.dateOnly(text))return 'answer';
  if(last?.awaiting&&q.length<=120&&!/[?]/.test(text)&&!/\b(open|start|find|did i|what|how|show|stop|goal|timer)\b/.test(q))return 'answer';
  if(rest.test(q)&&/\b(start|set|add|give|count|time|longer|left|remaining|pause|hold|freeze|resume|continue|stop|cancel|extend|another|take|status)\b/.test(q)&&!/\b(should|day|days|sleep|week)\b/.test(q))return 'timer';
  if(timerActive&&/^(?:please )?(?:add|extend by|give me another) \d+\s*(?:seconds?|minutes?|secs?|mins?)\b/.test(q))return 'timer';
  if(last?.tool==='timer'&&/\b(add|another|extend|pause|resume|cancel|stop|hold|continue)\b/.test(q))return 'timer';
  if(goal.test(q)&&/\b(progress|closer?|distance|far|off|reach\w*|toward\w*|doing|headway|track|going|met|achiev\w*|hit|away|left|remaining|count|meet)\b/.test(q))return 'goals';
  if(/\b(did i|have i|was .* (?:logged|completed)|check whether|check if|make up|made up)\b/.test(q)&&/\b(do|done|log\w*|complete\w*|finish\w*|miss\w*|attend\w*|make|made|train\w*)\b/.test(q)&&/\b(planned|plan|scheduled|session|workout|training|day|upper|lower|push|pull|legs|yesterday|today|mon\w*|tue\w*|wed\w*|thu\w*|fri\w*|sat\w*|sun\w*)\b/.test(q)&&!past.test(q))return 'adherence';
  if(/\b(where (?:was|am) i|left off|whats left|what is left|what have i got left|whats next in my workout|how many .* (?:left|remaining|to go)|remaining sets|unfinished sets|in progress|active workout|resume my workout|current session|what.* left (?:in|to)|pick up where)\b/.test(q))return 'active';
  if(/\b(history|last|previous|before)\b/.test(q)&&/\b(reps|weights|lifted|loads|numbers)\b/.test(q)&&!goal.test(q))return 'history';
  if(past.test(q)&&!/\b(plan|scheduled|goals?|timers?|templates?|week|what day|what date)\b/.test(q))return 'history';
  if(item.test(q)&&navigation.test(q)&&(!/\b(weekly|week|training plan|my plan|my schedule)\b/.test(q)||/\b(named|called|saved|library|open|find)\b/.test(q))&&!/\b(what was|today|tomorrow|yesterday|this week|next week|last week)\b/.test(q))return 'find';
  return null;
 }
 function candidate(text){
  const q=words(text);
  return q.length>=8&&q.length<=400&&!excluded(q)&&!/\b(create|build|draft|design|delete|archive|share|reschedule|remind me to|notify|tomorrow at|weather|school|meeting|meal|email)\b/.test(q)
   &&/\b(open|retrieve|pull up|countdown|mine|my|me|myself|i|our|gym|workout|session|sets?|reps?|lifts?|weights?|routine|break|countdown|timer|training)\b/.test(q);
 }
 function semantic(text){
  if(!candidate(text)||typeof Worker==='undefined')return Promise.resolve(null);
  clearTimeout(expiry);
  return new Promise(resolve=>{
   let active;
   try{active=worker||=new Worker(workerURL);}catch{return resolve(null);}
   const id=crypto.randomUUID();
   const finish=tool=>{
    clearTimeout(timeout);active.removeEventListener('message',receive);active.removeEventListener('error',fail);
    expiry=setTimeout(()=>{worker?.terminate();worker=null;},60000);
    resolve(tool);
   };
   const receive=({data})=>{if(data.id===id)finish(data.tool);};
   const fail=()=>finish(null);
   const timeout=setTimeout(fail,8000);
   active.addEventListener('message',receive);active.addEventListener('error',fail);
   const q=words(text);
   // Only compare record examples for performance comparisons. This keeps a plain
   // past-session or attendance question in its existing set of candidate tools.
   const comparison=recordTerms.test(q)||/\b(ever|strongest|peak|highest|biggest|best|top)\b/.test(q);
   const allowRecords=comparison&&!outsideRecordScope(q);
   active.postMessage({id,text,allowRecords});
  });
 }
 window.WorkoutAxoIntents={direct,candidate,semantic,words,recordQuery};
})();
