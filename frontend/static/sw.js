/* Static shell cache only. IndexedDB owns personal data and pending changes. */
const VERSION='20270102-axo-settings-3';
const CACHE='workout-shell-'+VERSION;
const ASSETS=["subscriptions.js","axo-bank.js", "axo-replies.js", "axo-manual.js", "axo-guide.js", "axo-language.js","axo-drawer.js","axo-dictation.js","axo-calendar.js","axo-intents.js","axo-actions.js","axo-drafts.js","axo-training.js", "ask-axo.js","ask-axo.css","ui-contracts.js","ui-components.js","ui-overlays.js",'time-periods.js','needs-model.js','needs-widgets.js','needs-widgets.css','startup.js', 'setup-previews/distribution.svg','setup-previews/monthly.svg','setup-previews/weekly.svg','setup-previews/templates.svg','app-icons.js','anatomy-preview.webp','widget-previews/explore.png','widget-previews/sets.png','widget-previews/recent.png','widget-previews/ATTRIBUTION.md','adaptive.js','adaptive-ui.js','reorder.js', 'widget-editor.js', 'gestures.js','exercise-identity.js','disciplines.js','exercise-collections.js','manual-data.js','manual-reader.js','manual.css','manual.html','accounts.js','accounts.css','flourish-model.js','flourish-studio.js','flourish-studio.css','import-sources.js','import-model.js','import-ui.js','import-catalogue.json','nutrition-model.js', 'nutrition-ui.js', 'nutrition.css', 'focus-model.js', 'focus-widgets.js', 'focus-widgets.css', 'widget-inspector.js', 'widget-inspector.css', 'exercise-analytics.js', 'flourishes.js','contact-photos.js','sharing.js','friend-presence.js','friend-profile.js','friend-profile.css','avatars.js','avatars.css','social-demo.js', 'workout-jam.js','train-together.js','library-browser.js','library-browser.css','setup-application.js','setup-preview.js','onboarding.js','onboarding.css','group-proposals.js','taxonomy.js','muscle-accounting.js','analytics/basic.js','analytics/basic-ui.js','group-modules.js','group-modules-ui.js','groups.js','groups-store.js','activity-feed.js','vendor/friend-qr/qr.js','friend-invites.js','groups-ui.js','groups.css','profile.js','profile-ui.js','profile-widgets.js','setting-catalogue.js','tracking.js', 'set-keypad.js', 'chat-viewport.js','setup-context.js','mapping.js','mapping-ui.js','anatomy-settings.js','split-catalogue.js','split-library.js','dashboard.js','dashboard-browser.js','dashboard-presets.js','analytics/core.js','appearance.js','typewriter-fonts.css', 'iAWriterQuattroS-Regular.woff2', 'iAWriterQuattroS-Bold.woff2', 'iAWriterMonoS-Regular.woff2','themes.css','exercise-details.js','exercise-records.js','record-book.js','record-book-ui.js','anatomy-launcher.js','classification.js','style.css','effort.css', 'set-keypad.css','motion.css','planner.css','store.js','updates.js','motion.js','planner.js','planner-ui.js', 'weekly-ui.js','setup.js', 'app.js','analytics/shared.js','analytics/progression.js','analytics/volume.js','analytics/ui.js','analytics/style.css'];
const ANATOMY_CACHE='workout-anatomy-';
const anatomyRequests=new Map();
const STARTUP_IMAGES=["/startup-images/v1/640x1136.png","/startup-images/v1/1136x640.png","/startup-images/v1/750x1334.png","/startup-images/v1/1334x750.png","/startup-images/v1/1242x2208.png","/startup-images/v1/2208x1242.png","/startup-images/v1/1125x2436.png","/startup-images/v1/2436x1125.png","/startup-images/v1/1170x2532.png","/startup-images/v1/2532x1170.png","/startup-images/v1/828x1792.png","/startup-images/v1/1792x828.png","/startup-images/v1/1242x2688.png","/startup-images/v1/2688x1242.png","/startup-images/v1/1179x2556.png","/startup-images/v1/2556x1179.png","/startup-images/v1/1206x2622.png","/startup-images/v1/2622x1206.png","/startup-images/v1/1260x2736.png","/startup-images/v1/2736x1260.png","/startup-images/v1/1284x2778.png","/startup-images/v1/2778x1284.png","/startup-images/v1/1290x2796.png","/startup-images/v1/2796x1290.png","/startup-images/v1/1320x2868.png","/startup-images/v1/2868x1320.png","/startup-images/v1/1536x2048.png","/startup-images/v1/2048x1536.png","/startup-images/v1/1620x2160.png","/startup-images/v1/2160x1620.png","/startup-images/v1/1640x2360.png","/startup-images/v1/2360x1640.png","/startup-images/v1/1668x2388.png","/startup-images/v1/2388x1668.png","/startup-images/v1/1668x2224.png","/startup-images/v1/2224x1668.png","/startup-images/v1/1488x2266.png","/startup-images/v1/2266x1488.png","/startup-images/v1/2048x2732.png","/startup-images/v1/2732x2048.png","/startup-images/v1/2064x2752.png","/startup-images/v1/2752x2064.png","/startup-images/v1/1668x2420.png","/startup-images/v1/2420x1668.png"];
const FILES=['/','/index.html',...STARTUP_IMAGES,...ASSETS.map(file=>'/releases/'+VERSION+'/'+file),'/manifest.webmanifest','/icon.svg','/icon-192.png','/icon-512.png','/app-icons/v3/muscle-192.png','/app-icons/v3/muscle-512.png','/app-icons/v1/dumbbell-192.png','/app-icons/v1/dumbbell-512.png','/axo-guide/releases/20261210-guide-1/reader.png'];

self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 // Bypass the browser HTTP cache as well as old worker caches. The release's
 // HTML and immutable assets must all finish before this worker can take over.
 await cache.addAll(FILES.map(path=>new Request(new URL(path,self.location.origin),{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 // Keep earlier static shells: an open document may still reference its own
 // immutable release after takeover. Removing them by age can break that page
 // offline. These caches never contain /api responses or workout records.
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{
 if(event.data?.type==='WORKOUT_VERSION_REQUEST')event.source?.postMessage({type:'WORKOUT_VERSION',version:VERSION});
});
async function currentDocument(){return (await caches.open(CACHE)).match('/index.html');}
async function releaseAsset(version,path){
 const name='workout-shell-'+version;
 const exists=typeof caches.has==='function'?await caches.has(name):(await caches.keys()).includes(name);
 if(!exists)return undefined;
 return (await caches.open(name)).match(path);
}
async function freshDocument(request){
 try{
  const response=await fetch(request,{cache:'no-store'});
  if(!response.ok)throw new Error('Fresh app document is unavailable');
  return response;
 }catch(error){
  const cached=await currentDocument();
  if(cached)return cached;
  throw error;
 }
}
// A private clip comes only from the requesting tab's open entry. Never cache media.
async function groupEntryMedia(clientId,token,range){
 const client=clientId&&await self.clients.get(clientId);
 if(!client)return new Response(null,{status:404});
 const channel=new MessageChannel();
 const clip=await new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(null),3000);
  channel.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data);};
  client.postMessage({type:'group-entry-media',token},[channel.port2]);
 });
 channel.port1.close();
 if(!(clip instanceof Blob)||!['video/mp4','video/webm','video/quicktime'].includes(clip.type))return new Response(null,{status:404});
 const headers={'Content-Type':clip.type,'Cache-Control':'no-store','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
 if(!range)return new Response(clip,{headers});
 const match=/^bytes=(\d*)-(\d*)$/.exec(range);
 const first=match?.[1]?Number(match[1]):Math.max(0,clip.size-Number(match?.[2]));
 const last=match?.[1]&&match[2]?Math.min(Number(match[2]),clip.size-1):clip.size-1;
 if(!match||!(match[1]||match[2])||first>last||first>=clip.size)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+clip.size}});
 return new Response(clip.slice(first,last+1),{status:206,headers:{...headers,'Content-Range':'bytes '+first+'-'+last+'/'+clip.size,'Content-Length':String(last-first+1)}});
}
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin)return;
 const media=/^\/group-entry-media\/([a-f0-9-]{36})$/.exec(url.pathname);
 if(media){event.respondWith(groupEntryMedia(event.clientId,media[1],request.headers.get('Range')));return;}
 // This document contains only the application shell. It is the explicit
 // network-first recovery launch; all data/recovery API requests still bypass.
 if(url.pathname==='/api/open-workout'&&request.mode==='navigate'){
  event.respondWith(freshDocument(request));return;
 }
 if(url.pathname.startsWith('/api/'))return;
 // Each document keeps its own optional release, even after a newer core worker
 // takes over. Content-addressed geometry is shared across viewer releases.
 const anatomyRelease=url.pathname.match(/^\/anatomy\/releases\/([A-Za-z0-9._-]+)\//);
 const anatomyModel=/^\/anatomy\/models\/[a-f0-9]{64}\.glb\.gz$/.test(url.pathname);
 const axoPack=url.pathname.match(/^\/axo-search\/(minilm-v[0-9]+|engine-v[0-9]+|edition-[0-9]+)\//);
 const voicePack=url.pathname.match(/^\/axo-voice\/(whisper-v[0-9]+)\//);
 if(anatomyRelease||anatomyModel||axoPack||voicePack){
  const key=url.href,cacheName=voicePack?'workout-axo-voice-'+voicePack[1]:axoPack?'workout-axo-search-'+axoPack[1]:anatomyModel?'workout-anatomy-models-v1':ANATOMY_CACHE+anatomyRelease[1];
  if(anatomyRequests.has(key)){event.respondWith(anatomyRequests.get(key).then(response=>response.clone()));return;}
  let savedWork=Promise.resolve();
  const result=(async()=>{
   let cache,saved;
   try{cache=await caches.open(cacheName);saved=await cache.match(request);}catch{/* Optional storage can be unavailable while online viewing still works. */}
   if(saved)return saved;
   const response=await fetch(request);
   if(response.ok&&cache)savedWork=cache.put(request,response.clone()).catch(()=>{/* Optional quota must not block online rendering. */});
   return response;
  })();
  anatomyRequests.set(key,result);
  event.respondWith(result.then(response=>response.clone()));
  event.waitUntil(result.then(()=>savedWork).catch(()=>{}).finally(()=>anatomyRequests.delete(key)));return;
 }
 // Manuals are release-matched documents, not application navigation.
 const manual=url.pathname.match(/^\/releases\/([A-Za-z0-9._-]+)\/manual\.html$/);
 if(manual){event.respondWith(releaseAsset(manual[1],url.pathname).then(cached=>cached||fetch(request)));return;}
 if(request.mode==='navigate'){
  event.respondWith(currentDocument().then(cached=>cached||fetch(request)));return;
 }
 const release=url.pathname.match(/^\/releases\/([A-Za-z0-9._-]+)\/([^/]+)$/);
 if(release&&ASSETS.includes(release[2])){
  // Never substitute today's code for a different document's release.
  event.respondWith(releaseAsset(release[1],url.pathname).then(cached=>cached||fetch(request)));return;
 }
 if(FILES.includes(url.pathname)){
  event.respondWith(caches.open(CACHE).then(cache=>cache.match(url.pathname)).then(cached=>cached||fetch(request)));
 }
});
