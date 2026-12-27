/* Fictional community fixtures. Never reads or writes real workout history. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WorkoutSocialDemo=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const roster=[
 ['Jess','fox','Training for longer trails, one steady week at a time.'],['Luis','bear','Weekend walks, coffee stops and a little strength work.'],['Maya','otter','Early starts, lakeside loops and a good trail snack.'],['Theo','owl','The evening-session member of the group.'],['Amara','koala','Building a hiking habit and cheering everyone on.'],['Ben','rabbit','Short sessions during the week, longer walks on Sunday.'],['Zoe','frog','Here for forest trails and finding a comfortable pace.'],['Kai','penguin','A fan of cooler mornings and practical packing lists.'],['Nora','cat','Exploring new routes with friends. No rush to the top.']
];
// Fictional sessions start partway through a workout each time the app opens.
const demoOpened=Date.now()/1000;
const sessions=new Map([
 ['Jess',{minutes:24,gym:'Revo Innaloo',exercise:'Step-ups',plannedSets:3,completedReps:[12,10]}],
 ['Maya',{minutes:12,gym:'Goodlife Malawa',exercise:'Leg press',plannedSets:4,completedReps:[10]}],
 ['Theo',{minutes:68,gym:'Revo Scarborough',exercise:'Cable row',plannedSets:3,completedReps:[12,12]}]
]);
function demoSession(person){
 return person?.demo===true&&!person.id?.startsWith('presence:')?sessions.get(person.name):null;
}
function liveWorkout(person,partnerId){
 const session=demoSession(person);
 if(!session||person.id!==partnerId)return null;
 const load=person.name==='Jess'?12:person.name==='Maya'?60:24;
 const sets=Array.from({length:session.plannedSets},(_,i)=>({
  type:i===0?'warmup':'normal',weight:i===0?load/2:load,reps:session.completedReps[i]??10,
  completed:i<session.completedReps.length,effort_scale:i<session.completedReps.length?'rir':null,
  effort_value:i<session.completedReps.length?3-i:null,previous:{weight:i===0?load/2:load,reps:10}
 }));
 return {name:session.exercise,measurement:'weight_reps',planned:sets.length,completed:session.completedReps.length,sets};
}
const activityDays=new Map([['Jess',null],['Luis',0],['Maya',null],['Theo',null],['Amara',1],['Ben',2],['Zoe',3],['Kai',5],['Nora',7]]);
function presence(person){
 if(!person?.demo)return null;
 const days=activityDays.has(person.name)?activityDays.get(person.name):2;
 const session=demoSession(person);
 return session?{kind:'training',demo:true,startedAt:demoOpened-session.minutes*60,
  gymName:session.gym}:{kind:'past',demo:true,days};
}
function expand(s,g,addPost,uuid){
 if(!g.demo||g.demoVersion>=2)return;
 const ids={};for(const [name,avatar,bio] of roster){let m=s.members.find(m=>m.groupId===g.id&&m.demo&&m.name===name);if(!m){m={groupId:g.id,userId:uuid(),role:'member',name,demo:true};s.members.push(m);}if(!m.avatar)m.avatar=avatar;if(!m.bio)m.bio=bio;ids[name]=m.userId;}
 const at=minutes=>new Date(Date.now()-minutes*60000).toISOString();
 const entries=[
 ['Maya','discussion','What is one thing you always pack?','Mine is an extra pair of socks. I learned that lesson on a very muddy walk! What earns a spot in your day pack?',12,['Kai','A light rain jacket, even when the forecast looks clear.'],['Nora','A small bag for any rubbish we find along the way.']],
 ['Theo','workout','A little stronger on the stairs','Kept today short and steady. The last set felt smoother than last week.',38,['Jess','That consistency is adding up!']],
 ['Amara','achievement','Three weeks of showing up','Three weeks with a little movement on each planned day. Proud of the habit, even on the short-session days.',74,['Luis','The short days count too. Well done!']],
 ['Ben','poll','How long should our next easy walk be?','Let’s choose a route that leaves room for a snack stop.',115],
 ['Zoe','conversation','Small wins this week','I finally found a pace where I can chat comfortably. What has felt a little easier for you?',190,['Nora','Getting out the door has been easier when I pack the night before.'],['Maya','My usual hill needed one fewer pause.']],
 ['Kai','discussion','Saturday plan: meet by the trail map','Meet at the main trail map at 8 am. We will choose the shorter loop if anyone wants an easier morning. Bring your own water; we can decide on coffee afterwards.',260,['Luis','I’ll be there a little early.']],
 ['Nora','workout','Back to the basics','A simple full-body session, with enough energy left for tomorrow’s walk.',360,['Amara','A good way to finish the afternoon.']],
 ['Jess','discussion','A route idea for a quieter weekend','There is a shaded loop with a few benches along the way. It could be a nice change from our usual hill. Happy to bring a map and let the group decide on the day. There is also a shorter return path if we feel like taking it easy, so nobody needs to commit to the full loop before we start. I can share the meeting point after we have chosen a time.',480,['Zoe','Shade and benches sounds lovely.'],['Kai','Let’s keep the meeting point easy to find.']],
 ['Luis','poll','Coffee, breakfast, or straight home?','A very important post-walk decision.',610],
 ['Maya','workout','Steady legs, steady progress','A comfortable session today. I kept the weights the same and focused on smooth reps.',840,['Ben','That sounds like a good session.']],
 ['Theo','conversation','Evening crew check-in','Anyone else training after work this week? I’m aiming for a quick session on Thursday.',1120,['Ben','Thursday works for me too.'],['Jess','I might join for the first half.']],
 ['Amara','discussion','A reminder for our practice group','We all have different starting points. Walking part of the route, taking a pause, or choosing the shorter loop is welcome here.',1450,['Nora','This is why I like walking with this group.'],['Zoe','Thanks for saying it.']],
 ['Ben','workout','A short session between busy days','Twenty-five minutes was what I had today. Glad I made some time.',1690,['Theo','That is still a session in the bank.']],
 ['Zoe','achievement','My first five trail walks','Five walks completed, and I’m starting to recognize the turns without checking the map.',1930,['Maya','Next time you can lead the easy loop!']],
 ['Kai','poll','What would make the group more useful?','Pick the thing you would enjoy seeing more often.',2200],
 ['Nora','discussion','An unexpected favourite part','The conversation on the way down has become my favourite bit. The view is a good bonus.',2480,['Luis','And the conversation over coffee afterwards.']],
 ['Jess','workout','Leg strength for the next trail','A few familiar exercises and one extra working set. Keeping the rest of the day easy.',2800,['Theo','Nice work, Jess.']],
 ['Luis','conversation','Any questions before the weekend?','Meeting point, route length, what to bring—ask here so we can sort it out together.',3100,['Amara','Is there an easy place to refill water before we start?'],['Kai','I’ll check the meeting spot and report back.']],
 ['Maya','discussion','The weather changed our plan','We swapped the hill for a short local loop and still had a good morning. Happy we kept the plan flexible.',3500,['Zoe','The shorter route was exactly what I needed.']],
 ['Nora','achievement','A month of weekend walks','Four weekends, four different routes, and lots of good company.',4100,['Jess','Here’s to the next four.'],['Ben','Great effort, Nora!']]
 ];
 const pollOptions=[['45 minutes','About an hour','90 minutes with a break'],['Coffee','Breakfast','Straight home'],['Route ideas','Training check-ins','Packing tips','More weekend polls']];let pollIndex=0,workoutIndex=0;
 for(const [i,e] of entries.entries()){
  const [who,kind,title,body,minutes,...replies]=e,key='community-2-'+i;if(s.posts.some(p=>p.groupId===g.id&&p.demoKey===key))continue;
  const fields={authorId:ids[who],kind,title,body,createdAt:at(minutes),demoKey:key,reactions:roster.filter((r,j)=>r[0]!==who&&(j+i)%3===0).map(r=>ids[r[0]]),replies:replies.map(([author,body],j)=>({id:uuid(),authorId:ids[author],body,createdAt:at(Math.max(1,minutes-5-j*3))}))};
  if(kind==='poll'){fields.options=pollOptions[pollIndex++];fields.votes=Object.fromEntries(roster.slice(0,5+i%3).map((r,j)=>[ids[r[0]],j%fields.options.length]));}
  if(kind==='workout'){
   const n=workoutIndex++,weight=20+n*5,exercises=[{exerciseId:'demo-goblet',name:'Goblet Squat',measurement:'weight_reps',sets:[{weight,reps:8},{weight,reps:8},{weight,reps:8}]},{exerciseId:'demo-row',name:'Seated Row',measurement:'weight_reps',sets:[{weight:25+n*5,reps:10},{weight:25+n*5,reps:10},{weight:25+n*5,reps:10}]}];
   fields.snapshot={sessionId:'demo-community-'+i,name:title,startedAt:at(minutes+45),minutes:n===3?25:35+n*4,sets:6,exercises,records:n%2===0?[{name:'Goblet Squat',weight,reps:8,previous:weight-2,setup:'demo'}]:[]};
  }
  if(kind==='achievement'){
   const goal={id:uuid(),groupId:g.id,authorId:s.actorId,title,kind:'manual',target:who==='Amara'?3:who==='Zoe'?5:4,unit:who==='Amara'?'weeks':'walks',startDay:at(minutes+43200).slice(0,10),createdAt:at(minutes+43200),archived:false,demo:true,minReps:1,exerciseId:null};s.goals.push(goal);s.participations.push({goalId:goal.id,userId:ids[who],manual:goal.target,value:goal.target,met:true,achievedAt:at(minutes)});fields.goalId=goal.id;
  }
  addPost(s,g,fields);
 }
 s.friends=[...new Set([...(s.friends||[]),...Object.values(ids)])];g.demoVersion=2;
}
return {roster:roster.map(([name,avatar,bio])=>({name,avatar,bio})),expand,presence,liveWorkout};
});
