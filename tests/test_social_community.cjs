const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../static/avatars.js'),D=require('../static/groups.js'),P=require('../static/profile.js');
const backup=s=>({format:'workout-groups-backup',data:s});
const demo=()=>{const s=D.initial();D.apply(s,'demo');return s;};
test('ten distinct original avatars and raster-only photos',()=>{
 assert.equal(A.presets.length,10);assert.equal(new Set(A.presets.map(p=>p.id)).size,10);
 for(const p of A.presets){assert(A.valid(p.id));assert.match(A.svg(p.id),/^<svg/);assert(!/href=|<script|<image|onload/.test(A.svg(p.id)));}
 assert(A.valid(A.random()));assert.equal(A.fallback('stable-user'),A.fallback('stable-user'));
 for(const unsafe of ['https://example.com/a.png','data:image/svg+xml;base64,PHN2Zz4=','javascript:alert(1)','data:image/png;base64,'+'a'.repeat(500001)])assert.equal(A.photo(unsafe),'');
 assert.equal(A.photo('data:image/png;base64,YQ=='),'data:image/png;base64,YQ==');
});
test('legacy private profiles get one persistent avatar while retaining names, metrics and photos',()=>{
 const old=global.localStorage;const data=new Map([['workout.profile',JSON.stringify({name:'Sam',fullName:'Sam Example',metrics:['sets'],photo:'data:image/png;base64,YQ=='})]]);
 global.localStorage={getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};
 try{const a=P.read(),b=P.read();assert(A.valid(a.avatar));assert.deepEqual(a,b);assert.equal(a.name,'Sam');assert.deepEqual(a.metrics,['sets']);assert.equal(a.photo,'data:image/png;base64,YQ==');P.save({...a,avatar:'owl',photo:''});assert.equal(P.read().avatar,'owl');assert.equal(P.read().photo,'');assert.equal(P.read().fullName,'Sam Example');}finally{global.localStorage=old;}
});
test('expanded community has connected, varied identities and a valid backup',()=>{
 const s=demo();assert.equal(s.groups.length,1);assert.equal(s.members.length,10);assert.equal(s.friends.length,9);assert.equal(s.posts.length,25);assert.equal(new Set(D.people(s).map(p=>p.avatar)).size,9);
 assert.equal(new Set(s.posts.map(p=>p.kind)).size,5);assert.equal(new Set(s.posts.map(p=>p.authorId)).size,9);assert.equal(D.validateBackup(backup(s)).posts.length,25);
 assert(s.posts.filter(p=>p.kind==='workout').every(p=>p.snapshot.sessionId.startsWith('demo-')));
});
test('existing demo upgrades once without replacing identities, photos or user practice posts',()=>{
 const s=demo(),g=s.groups[0],j=s.members.find(m=>m.name==='Jess'),originalJess=j.userId;
 s.posts=s.posts.filter(p=>!p.demoKey);s.members=s.members.filter(m=>['You','Jess','Luis'].includes(m.name));s.goals=s.goals.slice(0,1);s.participations=s.participations.slice(0,1);s.friends=[j.userId];delete g.demoVersion;delete g.challenge;
 j.photo='data:image/png;base64,YQ==';delete j.avatar;const originalPosts=s.posts.map(p=>p.id);s.posts.push({...structuredClone(s.posts[0]),id:'practice',authorId:s.actorId,title:'My practice post'});
 D.migrate(s);assert.equal(g.challenge.kind,'total');assert.equal(g.challenge.members.length,10);assert.equal(s.posts.length,26);assert.equal(s.members.find(m=>m.name==='Jess').userId,originalJess);assert.equal(s.members.find(m=>m.name==='Jess').photo,j.photo);assert(originalPosts.every(id=>s.posts.some(p=>p.id===id)));assert(s.posts.some(p=>p.id==='practice'));
 D.apply(s,'friend-remove',{id:j.userId});D.apply(s,'post-delete',{id:s.posts.find(p=>p.demoKey).id});const before=JSON.stringify(s);D.migrate(s);D.apply(s,'demo');assert.equal(JSON.stringify(s),before);assert.equal(D.validateBackup(backup(s)).posts.length,25);
});
test('legacy member avatars persist and malformed avatar imports fail safely',()=>{
 const s=demo();for(const m of s.members)delete m.avatar;
 assert.doesNotThrow(()=>D.validateBackup(backup(s)));D.ensureAvatars(s);const before=JSON.stringify(s);D.ensureAvatars(s);assert.equal(JSON.stringify(s),before);
 s.members[1].avatar='<script>';assert.throws(()=>D.validateBackup(backup(s)),/Invalid avatar/);
});
test('removing the demo keeps unrelated groups, posts, friends and personal goals',()=>{
 const s=demo(),demoId=s.groups[0].id,real=D.apply(s,'group-save',{title:'My group',theme:'mountains'});
 s.members.push({groupId:real,userId:'real-friend',role:'member',name:'Pat',avatar:'owl'});s.friends.push('real-friend');
 const post=D.apply(s,'post-create',{groupId:real,kind:'discussion',title:'Keep me',body:'A real post'}),goal=D.apply(s,'goal-save',{title:'Personal',kind:'manual',target:4,unit:'walks',startDay:'2026-12-01'});
 D.apply(s,'demo-remove',{id:demoId});D.migrate(s);assert.equal(s.groups.length,1);assert.equal(s.groups[0].id,real);assert.deepEqual(s.posts.map(p=>p.id),[post]);assert.deepEqual(s.goals.map(g=>g.id),[goal]);assert.deepEqual(s.friends,['real-friend']);assert.equal(s.members.length,2);assert.doesNotThrow(()=>D.validateBackup(backup(s)));assert.throws(()=>D.apply(s,'demo-remove',{id:real}));
});

test('axolotl replaces assigned defaults while preserving stored choices and safe photo priority',()=>{
 const legacy={avatar:'owl',name:'Sam',photo:'data:image/png;base64,YQ=='},before=JSON.stringify(legacy);
 assert.equal(A.displayId(legacy),'axolotl');assert.match(A.markup(legacy),/avatar-neutral/);assert.match(A.markup(legacy),/<img src="data:image\/png;base64,YQ=="/);assert.equal(JSON.stringify(legacy),before);
 assert.equal(A.displayId({...legacy,avatarChosen:true}),'owl');assert.equal(A.displayId({avatar:'invalid',avatarChosen:true}),'axolotl');
 assert.match(A.svg('axolotl'),/currentColor/);assert(!/#[0-9a-f]{3,8}/i.test(A.svg('axolotl')));
});
