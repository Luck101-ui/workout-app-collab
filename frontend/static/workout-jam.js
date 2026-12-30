/* A Jam invite is a device-local link. Spotify owns membership and playback. */
(()=>{
'use strict';
const guestKey='workout.spotifyJam.guestRoom';
const inviteKey=c=>c.guest?'workout.spotifyJam.guestInvite':'workout.spotifyJam.hostInvite';
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,html,variant='text',attributes='')=>window.WorkoutUI.button({
 action:'share-together-jam-'+action,html,variant,attributes
});
function inviteUrl(text){
 try{
  const u=new URL(text);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.href.length>2048)return '';
  if(u.hostname==='spotify.link'&&/^\/[\w-]+\/?$/.test(u.pathname))return u.href;
  if(u.hostname==='open.spotify.com'&&/^\/(?:socialsession|jam)\/[\w-]+\/?$/.test(u.pathname))return u.href;
 }catch{}
 return '';
}
function context(session,room,demoGuest){
 const guest=room&&(demoGuest||room.state==='waiting'||sessionStorage.getItem(guestKey)===room.token);
 return {session,room:guest?room.token||String(room.started):'',guest:!!guest};
}
function saved(c){
 try{
  const record=JSON.parse(sessionStorage.getItem(inviteKey(c)));
  if(record?.session===c.session&&record.room===c.room)return inviteUrl(record.url);
 }catch{}
 return '';
}
const note='<span data-jam-note aria-hidden="true">♫</span>';
function link(url,label){
 return '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+label+' <span aria-hidden="true">↗</span></a>';
}
function row(c,compact=false){
 const url=saved(c);
 if(compact){
  const label=c.guest?(url?'Open Jam':'Join Jam'):(url?'Manage Jam':'Add Jam');
  return '<div data-jam-row>'+ (c.guest&&url?link(url,note+' '+label):button('edit',note+' '+label,'text','aria-haspopup="dialog"'))+'</div>';
 }
 if(c.guest&&url)return '<div data-jam-row>'+link(url,note+' Join Spotify Jam')+button('edit','Edit','text','aria-label="Edit Jam invite"')+'</div>';
 const label=c.guest?'Join Spotify Jam':url?'Jam link added':'Add Spotify Jam';
 return '<div data-jam-row>'+button('edit',note+' '+label,'text','aria-haspopup="dialog"')+'</div>';
}
function saveLabel(value){
 return !value.trim()&&navigator.clipboard?.readText?'Paste Jam link':'Save link';
}
document.addEventListener('input',event=>{
 if(!event.target.matches?.('[data-jam-input]'))return;
 const sheet=event.target.closest('.sheet');
 sheet.querySelector('[data-jam-submit]').textContent=saveLabel(event.target.value);
 sheet.querySelector('[data-jam-error]').textContent='';
 const share=sheet.querySelector('[data-action="share-together-jam-share"]');
 if(share)share.disabled=event.target.value!==event.target.defaultValue;
});
function sheet(m){
 const url=saved(m),title=m.guest?'Join Spotify Jam':url?'Spotify Jam':'Add Spotify Jam';
 const prompt=url?'This invite is saved on this device.':m.guest?'Paste the invite your partner shared with you.':'Start a Jam in Spotify, then copy its invite link.';
 const body='<p class="sheet-note">'+prompt+'</p>'+(!m.guest&&!url?'<div data-jam-open>'+link('https://open.spotify.com/','Open Spotify')+'</div>':'')+
  '<label class="field">Jam invite link<input data-jam-input type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="2048" placeholder="Paste Spotify link" value="'+esc(url)+'"></label>'+
  '<p class="sheet-note" data-jam-error role="status"></p>';
 const actions=button('save',saveLabel(url),'primary','data-jam-submit');
 const manage=url?'<div class="row">'+(!m.guest?button('share',navigator.share?'Share invite':'Copy invite'):'')+button('remove','Remove link')+'</div>':'';
 return window.WorkoutUI.sheet({title,body:body+manage,footer:'<div class="row">'+actions+'</div>'});
}
async function handle(op,api,getContext,m){
 const c=getContext();
 if(op==='edit'){
  api.openModal({type:'share-together-jam',...c});
  return true;
 }
 const current=()=>m?.type==='share-together-jam'&&api.getModal()===m&&api.editorSession()?.id===m.session&&getContext().room===m.room;
 if(!current())throw Error('Reopen the Jam invite in your active workout.');
 const field=document.querySelector('[data-jam-input]');
 const error=message=>{document.querySelector('[data-jam-error]').textContent=message;field.focus();};
 if(op==='remove')sessionStorage.removeItem(inviteKey(c));
 else if(op==='share'){
  const url=saved(c);
  if(!url||field.value!==url)throw Error('Save the Jam invite first.');
  try{
   if(navigator.share)await navigator.share({title:'Spotify Jam',url});
   else{await navigator.clipboard.writeText(url);api.toast('Jam invite copied');}
  }catch(e){if(e.name!=='AbortError'&&current()){error('Select the invite link and copy it to share.');field.select();}}
  return true;
 }else if(op==='save'){
  let value=field.value;
  if(!value.trim()&&navigator.clipboard?.readText){
   try{value=await navigator.clipboard.readText();}
   catch{if(current())error('Paste the invite into the field, then tap Save link.');return true;}
   if(!current())return true;
  }
  const url=inviteUrl(value);
  if(!url){error('Use the invite link from the Jam’s Share link option in Spotify.');return true;}
  sessionStorage.setItem(inviteKey(c),JSON.stringify({session:c.session,room:c.room,url}));
 }else return false;
 api.closeModal();api.toast(op==='remove'?'Jam link removed':'Jam link saved on this device');
 return true;
}
window.WorkoutJam={context,row,sheet,handle,rememberGuest:token=>sessionStorage.setItem(guestKey,token)};
})();
