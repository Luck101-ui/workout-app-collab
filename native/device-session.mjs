// Exchange an existing credential only for its already verified workspace.
// Old servers continue to use the original key until their next upgrade.
export async function enrollDevice(http,target,binding,context){
  const {base,space,generation,code}=target;
  if(code.startsWith('ws1.'))return code;
  const headers={Authorization:'Bearer '+code,'X-Workout-Space':space,
    'X-Workout-Generation':generation,'X-Workout-Workspace':binding,Origin:base};
  const request={disableRedirects:true,connectTimeout:10000,readTimeout:15000};
  if(!context){
    const result=await http.get({...request,url:base+'/api/accounts/context',headers});
    if(result.status!==200)throw Object.assign(Error('Reconnect to the original account.'),{status:result.status});
    context=result.data;
  }
  if(!binding||context?.sync_id!==binding||context.account?.id!==space||
     String(context.account.generation)!==generation||!context.account.active||context.account.kind==='demo')
    throw Error('Check the linked profile before reconnecting.');
  if(context.device_sessions!==true)return code;
  const response=await http.request({...request,url:base+'/api/accounts/devices',method:'POST',
    headers:{...headers,'Content-Type':'application/json','X-Workout-Client':'workout-web'},
    data:{action:'register',name:'iPhone · Workout',client:'ios'}});
  if(response.status!==200||!response.data?.credential?.startsWith('ws1.'))
    throw Object.assign(Error('Device sign-in failed. Reconnect using your private code.'),{status:response.status});
  return response.data.credential;
}
