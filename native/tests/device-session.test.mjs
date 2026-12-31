import test from 'node:test';
import assert from 'node:assert/strict';
import {enrollDevice} from '../device-session.mjs';

const target={base:'https://workout.example',space:'personal',generation:'2',code:'private-example'};
const account={id:'personal',kind:'real',generation:2,active:true};
const profile={device_sessions:true,sync_id:'space-two',account};

test('upgrade checks binding before exchanging a legacy Keychain credential',async()=>{
  const requests=[];
  const http={
    get:async req=>{requests.push(req);return {status:200,data:profile};},
    request:async req=>{requests.push(req);return {status:200,data:{credential:'ws1.sample'}};}
  };
  assert.equal(await enrollDevice(http,target,'space-two'),'ws1.sample');
  assert.deepEqual(requests.map(r=>r.url),['context','devices'].map(p=>target.base+'/api/accounts/'+p));
  for(const request of requests){
    assert.equal(request.disableRedirects,true);
    assert.equal(request.headers.Authorization,'Bearer '+target.code);
    assert.equal(request.headers['X-Workout-Generation'],'2');
    assert.equal(request.headers['X-Workout-Space'],'personal');
    assert.equal(request.headers['X-Workout-Workspace'],'space-two');
  }
  assert.equal(requests[1].method,'POST');
  assert.equal(requests[1].headers.Origin,target.base);
  assert.deepEqual(requests[1].data,{action:'register',name:'iPhone · Workout',client:'ios'});
  assert.equal(await enrollDevice({}, {...target,code:'ws1.sample'},'space-two'),'ws1.sample');
});

test('reject stale workspaces, demos, changed account and suspended profiles before enrollment',async()=>{
  for(const override of [{generation:3},{id:'other'},{active:false},{kind:'demo'}]){
    await assert.rejects(enrollDevice({},target,'space-two',{...profile,account:{...account,...override}}),/linked profile/);
  }
  for(const binding of ['','other'])await assert.rejects(enrollDevice({},target,binding,profile),/linked profile/);
});

test('allow legacy servers but never fall back to a master code after enrollment fails',async()=>{
  assert.equal(await enrollDevice({},target,'space-two',{...profile,device_sessions:undefined}),target.code);
  await assert.rejects(enrollDevice({get:async()=>({status:401})},target,'space-two'),{status:401});
  for(const status of [200,401,403,500]){
    const http={request:async()=>({status,data:{credential:'wrong-format'}})};
    await assert.rejects(enrollDevice(http,target,'space-two',profile),/sign-in failed/);
  }
});
