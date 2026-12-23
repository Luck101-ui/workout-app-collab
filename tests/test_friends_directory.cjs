const {test}=require('node:test'),assert=require('node:assert/strict'),D=require('../static/groups.js');
function demo(){const s=D.initial();D.apply(s,'demo');return s;}
test('contacts group by displayed name and support accent-insensitive search without changing records',()=>{
 const s=demo(),gid=s.groups[0].id;
 for(const [id,name] of [['accent','Élodie'],['other','7 Club'],['long','Alexandra Alexandra'],['escape','<script>']]){s.members.push({groupId:gid,userId:id,name,role:'member',avatar:'owl'});s.friends.push(id);}
 const before=JSON.stringify(s),d=D.friendDirectory(s);assert.equal(d.total,13);assert.equal(d.sections.at(-1).letter,'#');assert.equal(d.sections.find(x=>x.letter==='A').people[0].name,'Alexandra Alexandra');assert.equal(D.friendDirectory(s,'elodie').count,1);assert.equal(D.friendDirectory(s,' ELO ').sections[0].people[0].name,'Élodie');assert.equal(D.friendDirectory(s,'missing').count,0);assert.equal(JSON.stringify(s),before);
});
test('activity uses explicit friends and actual memberships in active shared groups only',()=>{
 const s=demo(),j=s.members.find(m=>m.name==='Jess'),before=JSON.stringify(s);assert.equal(D.friendActivity(s).length,20);assert(D.friendActivity(s).every(p=>p.authorId!==s.actorId));assert.equal(JSON.stringify(s),before);
 s.friends=[j.userId];assert(D.friendActivity(s).every(p=>p.authorId===j.userId));assert(D.friendActivity(s).length>0);
 const post=s.posts.find(p=>p.authorId===j.userId);s.posts.push({...post,id:'own',authorId:s.actorId});assert(!D.friendActivity(s).some(p=>p.id==='own'));
 s.groups[0].archived=true;assert.deepEqual(D.friendActivity(s),[]);s.groups[0].archived=false;s.members=s.members.filter(m=>m.userId!==s.actorId);assert.deepEqual(D.friendActivity(s),[]);
});
test('activity is newest-first, bounded and deduplicates the same shared workout across groups',()=>{
 const s=demo(),w=s.posts.find(p=>p.kind==='workout');s.posts.push({...structuredClone(w),id:'newer-copy',createdAt:new Date(Date.now()+1000).toISOString()});
 const activity=D.friendActivity(s,100);assert(activity.some(p=>p.id==='newer-copy'));assert(activity.every((p,i)=>!i||Date.parse(D.activityTime(activity[i-1]))>=Date.parse(D.activityTime(p))));assert.equal(activity.filter(p=>p.kind==='workout'&&p.snapshot.sessionId===w.snapshot.sessionId&&p.authorId===w.authorId).length,1);assert.equal(D.friendActivity(s,3).length,3);assert.equal(D.friendActivity(s,0).length,0);assert.deepEqual(D.friendDirectory(D.initial()).sections,[]);assert.deepEqual(D.friendActivity(D.initial()),[]);
});

test('completed activity uses workout finish time, falls back safely and paginates beyond 100 without mutating data',()=>{
 const s=demo(),w=s.posts.find(p=>p.kind==='workout');
 assert.equal(D.activityTime({...w,snapshot:{...w.snapshot,startedAt:'2026-12-14T10:00:00Z',minutes:42}}),'2026-12-14T10:42:00.000Z');
 for(const minutes of [null,undefined,-1,Infinity,'42'])assert.equal(D.activityTime({...w,snapshot:{...w.snapshot,minutes}}),w.createdAt);
 assert.equal(D.activityTime({...w,snapshot:{...w.snapshot,startedAt:'invalid'}}),w.createdAt);
 for(let i=0;i<125;i++)s.posts.push({...structuredClone(w),id:'older-'+i,createdAt:new Date(Date.parse(w.createdAt)-i*86400000).toISOString(),snapshot:{...structuredClone(w.snapshot),sessionId:'session-'+i,startedAt:new Date(Date.parse(w.snapshot.startedAt)-i*86400000).toISOString()}});
 const before=JSON.stringify(s),first=D.friendActivity(s,20),more=D.friendActivity(s,40),all=D.friendActivity(s,160);
 assert.equal(first.length,20);assert.equal(more.length,40);assert.deepEqual(more.slice(0,20),first);assert(all.length>100);assert.equal(JSON.stringify(s),before);
});
