/* Home Screen artwork is independent of interface themes and account data. */
(()=>{
'use strict';
const catalogue=[
 {id:'muscle',name:'Muscle',description:'Open ends with fibres flowing toward the attachments.',image:'/app-icons/v3/muscle-512.png'},
 {id:'dumbbell',name:'Dumbbell',description:'A minimal outline of a classic dumbbell.',image:'/app-icons/v1/dumbbell-512.png'},
 {id:'original',name:'Original W',description:'The original blue Workout mark.',image:'/icon-512.png'}
];
const valid=id=>catalogue.some(icon=>icon.id===id),normalize=id=>valid(id)?id:'original';
const base=()=>/^\/space\/[a-z0-9-]+\/\d+\/$/.test(location.pathname)?location.pathname:'/';
function setupURL(id){const url=new URL('/api/app-icon',location.origin);url.searchParams.set('icon',normalize(id));url.searchParams.set('space',base());return url.href;}
function apply(id){
 const selected=normalize(id),icon=catalogue.find(item=>item.id===selected);
 const set=(node,name,value)=>{if(node&&node.getAttribute(name)!==value)node.setAttribute(name,value);};
 const touch=document.querySelector('link[rel="apple-touch-icon"]');set(touch,'href',selected==='original'?'/icon-192.png':icon.image.replace('512','192'));
 const manifest=document.querySelector('link[rel="manifest"]');if(manifest){const url=new URL(setupURL(selected));url.pathname='/api/app-icon-manifest';set(manifest,'href',selected==='original'?base()+'manifest.webmanifest':url.href);}
 const favicon=document.querySelector('link[rel="icon"]');set(favicon,'href',selected==='original'?'/icon.svg':icon.image);set(favicon,'type',selected==='original'?'image/svg+xml':'image/png');
}
function launchChoice(){
 if(location.pathname!=='/'&&!/^\/space\/[a-z0-9-]+\/\d+\/$/.test(location.pathname))return null;
 const url=new URL(location.href),value=url.searchParams.get('appIcon');
 return valid(value)?value:null;
}
function finishLaunchChoice(){const url=new URL(location.href);url.searchParams.delete('appIcon');history.replaceState(null,'',url.pathname+url.search+url.hash);}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function markup(id){
 const selected=normalize(id),icon=catalogue.find(item=>item.id===selected),url=esc(setupURL(selected));
 return `<p class="sheet-note settings-purpose">Choose how Workout looks on your Home Screen. This choice is separate from your app theme.</p>
 <div class="app-icon-gallery" role="group" aria-label="Home Screen icon designs">${catalogue.map(item=>`<button type="button" class="app-icon-card" data-action="app-icon-select" data-key="${item.id}" aria-pressed="${item.id===selected}" aria-label="${item.name}" data-help-id="action.app-icon-select"><img src="${item.image}" width="80" height="80" alt=""><strong>${item.name}</strong><span>${item.id===selected?'Selected':'Choose'}</span></button>`).join('')}</div>
 <div class="app-icon-preview"><img src="${icon.image}" width="76" height="76" alt="${icon.name} Home Screen preview"><div><strong>${icon.name}</strong><p>${icon.description}</p><span class="small muted">Selected for your next Home Screen setup.</span></div></div>
 <details class="app-icon-instructions"><summary data-help-id="action.app-icon-setup">Set up on Home Screen</summary><div class="app-icon-steps">
 <p>iPhone keeps the icon chosen when you add a web app. Selecting a design here does not replace an existing Home Screen icon.</p>
 <ol><li>Sync your workouts in App &amp; data before replacing your existing app. Keep the old app until the new one opens the right account and shows your workouts.</li><li>Copy the setup link below and paste it into Safari. If you are already in Safari, open the setup page.</li><li>In Safari, tap Share → Add to Home Screen. Keep Open as Web App on if shown, then tap Add.</li></ol>
 <p class="small muted">The new app may ask for your account access code. Device preferences may need setting again. Keep your access code separately; it is never included in this link.</p>
 <label class="field">Setup link<input id="app-icon-setup-link" type="text" inputmode="url" readonly value="${url}" data-help-id="action.app-icon-copy"></label>
 <div class="app-icon-link-actions"><button type="button" data-action="app-icon-copy">Copy setup link</button><a class="button secondary" href="${url}" target="_blank" rel="noopener" data-help-id="action.app-icon-setup">Open setup page</a><button type="button" class="text-button" data-action="settings-data">App &amp; data</button></div>
 </div></details>`;
}
window.WorkoutAppIcons={catalogue,valid,normalize,setupURL,apply,launchChoice,finishLaunchChoice,markup};
})();
