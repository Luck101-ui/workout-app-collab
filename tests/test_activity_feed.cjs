const test=require('node:test'),assert=require('node:assert/strict'),D=require('../static/groups.js');
const at=offset=>new Date(Date.now()+offset*60000).toISOString();
function workout(id,load=60,extra={}){return {id,name:'Lower body',status:'completed',started_at:at(-60),ended_at:at(-10),notes:'PRIVATE NOTE',exercises:[{exercise_id:'squat',name:'Squat',measurement:'weight_reps',sets:[{weight:load,reps:5,type:'normal',completed:true,setup:{equipment_id:'PRIVATE EQUIPMENT',adjustments:[]}}]}],...extra};}
function fixture(){const s=D.initial(),group=D.apply(s,'group-save',{title:'Training group',theme:'mountains'});s.contacts.push({id:'friend',name:'Friend'},{id:'member',name:'Member'});s.friends.push('friend');s.members.push({groupId:group,userId:'member',name:'Member',role:'member'});return {s,group};}
function post(s,fields={}){const p={id:crypto.randomUUID(),groupId:null,audience:'friends',authorId:'friend',kind:'workout',snapshot:D.snapshot(workout(crypto.randomUUID()),[]),title:'Workout',body:'Hello',createdAt:at(-5),reactions:[],replies:[],...fields};s.posts.push(p);return p;}
test('workout feed accepts friends without groups and non-friends in joined groups, never outside-group posts',()=>{const {s,group}=fixture(),direct=post(s),member=post(s,{groupId:group,authorId:'member'}),outside=post(s,{groupId:'unjoined'}),stranger=post(s,{authorId:'stranger'});for(const kind of ['discussion','poll','conversation','achievement'])for(const groupId of [null,group])post(s,{kind,groupId,snapshot:undefined});assert.deepEqual(new Set(D.activityFeed(s).map(p=>p.id)),new Set([direct.id,member.id]));assert(!D.canViewPost(s,outside));assert(!D.canViewPost(s,stranger));s.friends=[];assert.deepEqual(D.activityFeed(s).map(p=>p.id),[member.id]);});
test('group mute affects Activity only; revoking membership removes detail and interaction access',()=>{const {s,group}=fixture(),p=post(s,{groupId:group,authorId:'member'});D.apply(s,'feed-group',{id:group,show:false});assert.equal(D.activityFeed(s).length,0);assert(D.canViewPost(s,p));D.apply(s,'reply',{id:p.id,body:'A group reply'});s.members.find(m=>m.userId===s.actorId).active=false;assert(!D.canViewPost(s,p));assert.throws(()=>D.apply(s,'reply',{id:p.id,body:'Not allowed'}));});
test('one workout card for Friends and multiple groups, with separate replies and repeatable updates',()=>{const {s,group}=fixture(),second=D.apply(s,'group-save',{title:'Another',theme:'forest'}),w=workout('one'),rows=[w],before=JSON.stringify(rows);D.apply(s,'workout-post',{sessionId:w.id,friends:true,groupIds:[group,second],body:'Strong finish',highlight:'Five clean reps'},rows);assert.equal(s.posts.length,3);assert.equal(D.activityFeed(s).length,0);
  assert(s.posts.every(p=>D.canViewPost(s,p)));
  const reader={...s,actorId:'member',friends:[s.actorId]};
  assert.equal(D.activityFeed(reader).length,1);
  D.apply(s,'reply',{id:s.posts[0].id,body:'Friends thread'},rows);assert.equal(s.posts[1].replies.length,0);D.apply(s,'workout-post',{sessionId:w.id,friends:true,groupIds:[group,second],body:'Updated'},rows);assert.equal(s.posts.length,3);assert.equal(s.posts[0].replies.length,1);assert.equal(JSON.stringify(rows),before);assert(!JSON.stringify(s.posts).includes('PRIVATE'));});
test('Only me removes social copies and suppresses automatic reposting across all audiences',()=>{const {s,group}=fixture(),w=workout('private');s.autoFriendsSince=at(-90);s.groups[0].autoSince=at(-90);D.reconcile(s,[w]);assert.equal(s.posts.length,2);D.apply(s,'workout-post',{sessionId:w.id,friends:false,groupIds:[]},[w]);D.reconcile(s,[w]);assert.equal(s.posts.length,0);assert.equal(w.status,'completed');});
test('finish audience is stored before completion and overrides auto sharing',()=>{const {s,group}=fixture();s.autoFriendsSince=at(-90);s.groups[0].autoSince=at(-90);const active=workout('finishing',60,{status:'active'});D.apply(s,'workout-audience',{sessionId:active.id,friends:false,groupIds:[]},[active]);D.reconcile(s,[{...active,status:'completed'}]);assert.equal(s.posts.length,0);D.apply(s,'workout-audience',{sessionId:active.id,friends:true,groupIds:[]},[active]);D.reconcile(s,[{...active,status:'completed'}]);assert.equal(s.posts.length,1);assert.equal(s.posts[0].groupId,null);});
test('automatic Friends posting is opt in, excludes old/imported/future workouts, and is idempotent',()=>{const s=D.initial(),now=workout('recent'),old=workout('old',60,{ended_at:at(-180)}),imported=workout('imported',60,{import_source:'csv'}),future=workout('future',60,{ended_at:at(10)}),rows=[now,old,imported,future];D.reconcile(s,rows);assert.equal(s.posts.length,0);s.autoFriendsSince=at(-90);D.reconcile(s,rows);D.reconcile(s,rows);assert.equal(s.posts.length,1);assert.equal(s.posts[0].snapshot.sessionId,'recent');D.apply(s,'post-delete',{id:s.posts[0].id},rows);D.reconcile(s,rows);assert.equal(s.posts.length,0);});
test('Friends-only workout details appear on a friend profile and disappear when friendship ends',()=>{const {s}=fixture(),w=workout('friend-session'),p=post(s,{kind:'workout',snapshot:D.snapshot(w,[w])});assert.equal(D.sharedProfile(s,'friend').workouts.length,1);s.friends=[];assert.equal(D.sharedProfile(s,'friend').workouts.length,0);assert.throws(()=>D.apply(s,'react',{id:p.id}));});
test('PR visibility and photos are explicit; unsafe image URLs and SVG are rejected',()=>{const s=D.initial(),first=workout('baseline',40,{started_at:at(-180),ended_at:at(-150)}),w=workout('new'),rows=[first,w];D.apply(s,'workout-post',{sessionId:w.id,friends:true,groupIds:[],includeRecords:false,photo:'data:image/png;base64,AAAA'},rows);assert.equal(s.posts[0].snapshot.records.length,0);D.apply(s,'workout-post',{sessionId:w.id,friends:true,groupIds:[],includeRecords:true},rows);assert.equal(s.posts[0].snapshot.records.length,1);for(const photo of ['https://example.com/track.jpg','data:image/svg+xml;base64,AAAA','data:image/jpeg;base64,'+'A'.repeat(500001)])assert.throws(()=>D.apply(s,'workout-post',{sessionId:w.id,friends:true,groupIds:[],photo},rows));});
test('backup round trip preserves posts, images and mute preferences but disables automatic and pending shares',()=>{const {s,group}=fixture(),w=workout('saved');D.apply(s,'workout-post',{sessionId:w.id,friends:true,groupIds:[group],photo:'data:image/png;base64,AAAA'},[w]);D.apply(s,'feed-group',{id:group,show:false},[w]);s.autoFriendsSince=at(-90);const restored=D.validateBackup({format:'workout-groups-backup',data:s});assert.equal(restored.posts.length,2);assert.equal(restored.posts[0].photo,s.posts[0].photo);assert.deepEqual(restored.feedHiddenGroups,[group]);assert.equal(restored.autoFriendsSince,null);D.reconcile(restored,[w,workout('unshared')]);assert.equal(restored.posts.length,2);});
test('pagination is stable, newest first, and does not mutate source state',()=>{const {s}=fixture();for(let i=0;i<125;i++)post(s,{createdAt:at(-i)});const before=JSON.stringify(s);assert.equal(D.activityFeed(s,200).length,125);assert.deepEqual(D.activityFeed(s,40).slice(0,20),D.activityFeed(s,20));assert.equal(JSON.stringify(s),before);});
test('shared load record identifies the winning working set among repeated exercises',()=>{
 const previous=workout('baseline',40,{started_at:at(-180),ended_at:at(-150)});
 const session=workout('record',60),exercise=session.exercises[0];
 const differentSetup=structuredClone(exercise);
 differentSetup.sets[0].setup={equipment_id:'other',adjustments:[]};
 exercise.sets.unshift({...exercise.sets[0],weight:45});
 session.exercises=[differentSetup,exercise];
 const shared=D.snapshot(session,[previous,session]);
 assert.equal(shared.records.length,1);
 const [record]=shared.records;
 assert.deepEqual([record.exerciseIndex,record.setIndex],[1,1]);
 assert.equal(shared.exercises[record.exerciseIndex].sets[record.setIndex].weight,record.weight);
 assert.equal(Object.hasOwn(record,'setup'),false);
});
test('a measured average BPM is optional, survives edits and backup, and can be removed',()=>{
 const {s,group}=fixture(),session=workout('measured'),rows=[session];
 const share={sessionId:session.id,friends:true,groupIds:[group]};
 D.apply(s,'workout-post',share,rows);
 assert.equal(D.workoutSharing(s,session.id).averageBpm,null);
 D.apply(s,'workout-post',{...share,averageBpm:'97'},rows);
 assert(s.posts.every(post=>post.averageBpm===97));
 D.apply(s,'workout-post',{...share,body:'Edited'},rows);
 const restored=D.validateBackup({format:'workout-groups-backup',data:s});
 assert.equal(D.workoutSharing(restored,session.id).averageBpm,97);
 for(const bpm of [0,-10,1.5,1000,'invalid'])assert.throws(()=>D.apply(s,'workout-post',{...share,averageBpm:bpm},rows));
 assert(s.posts.every(post=>post.averageBpm===97));
 D.apply(s,'workout-post',{...share,averageBpm:''},rows);
 assert(s.posts.every(post=>post.averageBpm===null));
 assert.equal(session.averageBpm,undefined);
});
