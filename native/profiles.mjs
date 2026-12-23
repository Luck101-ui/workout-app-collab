// Local profile metadata only. Each demo has its own SQLite file and browser namespace.
export const PROFILE_KEY='workout.native.profiles.v1';
const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const clone=value=>JSON.parse(JSON.stringify(value));
export function decodeProfiles(raw){
 if(raw===null)return {version:1,active:'owner',demos:[]};
 const value=JSON.parse(raw);
 if(value?.version!==1||!Array.isArray(value.demos)||value.demos.length>20)throw Error('Local demo list needs recovery. Existing profile data has not been changed.');
 const ids=new Set();
 for(const p of value.demos){if(!validId(p.id)||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>60||!Number.isSafeInteger(p.generation)||p.generation<1)throw Error('Invalid local demo metadata. Existing data has been retained.');ids.add(p.id);}
 if(value.active!=='owner'&&!ids.has(value.active))throw Error('The selected local demo is missing. Existing data has been retained.');
 return value;
}
export function describeProfile(value,id=value.active){
 if(id==='owner')return Object.freeze({id:'owner',name:'My personal profile',demo:false,prefix:'',database:'workout'});
 const p=value.demos.find(p=>p.id===id);if(!p)throw Error('Choose an available demo profile.');
 return Object.freeze({...p,demo:true,prefix:`native-demo:${p.id}:${p.generation}:`,database:`workout_demo_${p.id}_${p.generation}`});
}
export function createProfileRegistry(storage,uuid=()=>crypto.randomUUID()){
 const read=()=>decodeProfiles(storage.getItem(PROFILE_KEY));
 const write=value=>{storage.setItem(PROFILE_KEY,JSON.stringify(value));return clone(value);};
 const planSwitch=id=>{const next=read();describeProfile(next,id);next.active=id;return next;};
 return {
  read,current:()=>describeProfile(read()),list:()=>[describeProfile(read(),'owner'),...read().demos.map(p=>describeProfile(read(),p.id))],
  create(name){name=String(name||'').trim();if(!name||name.length>60)throw Error('Enter a demo name between 1 and 60 characters.');const next=read();if(next.demos.length>=20)throw Error('Up to 20 demos are supported. Reset an existing demo to try a fresh setup.');if(next.demos.some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('Choose a different demo name.');const id=uuid().replaceAll('-','');if(!validId(id)||next.demos.some(p=>p.id===id))throw Error('Could not create a unique demo identity.');next.demos.push({id,name,generation:1});write(next);return id;},
  planSwitch,
  planReset(id){if(id==='owner')throw Error('Only demo profiles can be reset.');const next=read(),p=next.demos.find(p=>p.id===id);if(!p)throw Error('Choose an available demo.');if(p.generation>=Number.MAX_SAFE_INTEGER)throw Error('Create another demo.');p.generation++;next.active=id;return next;},
  commit(next){decodeProfiles(JSON.stringify(next));return write(next);}
 };
}
// A WKWebView reload keeps the native plugin's connection registry alive.
export async function openProfileDatabase(sqlite,database){
 let exists=false,isOpen=false;
 try{isOpen=(await sqlite.isDBOpen({database,readonly:false})).result===true;exists=true;}catch{}
 if(!exists)await sqlite.createConnection({database,version:1,encrypted:false,mode:'no-encryption',readonly:false});
 if(!isOpen)await sqlite.open({database,readonly:false});
}
