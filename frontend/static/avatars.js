/* Theme-aware axolotl defaults and optional characters. Images stay local. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WorkoutAvatars=api;})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const F=typeof module==='object'&&module.exports?require('./flourishes.js'):globalThis.WorkoutFlourishes;
const eyes=(y=39,gap=12)=>`<g fill="#202a35"><ellipse cx="${40-gap}" cy="${y}" rx="2.6" ry="3.2"/><ellipse cx="${40+gap}" cy="${y}" rx="2.6" ry="3.2"/></g>`,smile='<path d="M34 53q6 6 12 0" fill="none" stroke="#202a35" stroke-width="2.5" stroke-linecap="round"/>',nose='<path d="M36 46q4-3 8 0l-4 4Z" fill="#202a35"/>';
const defaultId='axolotl';
// Simple rounded head and three unbranched gills per side; no outline around the avatar.
const axolotlArt=`<g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M24 35q-7-2-10-8M22 42H12M24 49q-7 1-10 6M56 35q7-2 10-8M58 42h10M56 49q7 1 10 6"/><path d="M59 43c0 10-8 17-19 17S21 53 21 43s8-18 19-18 19 8 19 18Z"/><path d="M33 51q7 5 14 0"/></g><g fill="currentColor"><circle cx="32" cy="43" r="2"/><circle cx="48" cy="43" r="2"/></g>`;
const presets=[
 {id:defaultId,name:'Axolotl',color:'var(--raised)',art:axolotlArt},
 {id:'fox',name:'Trail Fox',color:'#e8aa76',art:`<path d="M15 39 14 12 33 25h14l19-13-1 27-8 24H23Z" fill="#cb663c"/><path d="m18 20 3 17 10-10Zm44 0-13 7 10 10" fill="#ffe4c6"/><path d="M19 40q11-6 21 5 10-11 21-5l-4 17q-17 18-34 0Z" fill="#fff0d8"/>${eyes(38,13)}${nose}${smile}`},
 {id:'bear',name:'Summit Bear',color:'#b9c6e7',art:`<g fill="#855d48"><circle cx="20" cy="24" r="12"/><circle cx="60" cy="24" r="12"/><rect x="17" y="20" width="46" height="45" rx="21"/></g><g fill="#c89777"><circle cx="20" cy="24" r="6"/><circle cx="60" cy="24" r="6"/></g><ellipse cx="40" cy="49" rx="15" ry="14" fill="#e7c6a0"/>${eyes(37,11)}${nose}${smile}`},
 {id:'otter',name:'River Otter',color:'#8dccca',art:`<g fill="#8d6b51"><circle cx="18" cy="33" r="8"/><circle cx="62" cy="33" r="8"/><ellipse cx="40" cy="42" rx="25" ry="26"/></g><path d="M19 45q9-10 21-1 12-9 21 1-3 21-21 21T19 45" fill="#f3ddba"/>${eyes(35,10)}${nose}${smile}<path d="m16 48 10 2m-9 6 10-2m37-6-10 2m9 6-10-2" stroke="#624735" stroke-width="2" stroke-linecap="round"/>`},
 {id:'owl',name:'Night Owl',color:'#bea9d4',art:`<path d="m16 18 15 6q9-4 18 0l15-6-3 22q7 28-21 29T19 40Z" fill="#68517b"/><path d="M40 32C13 15 12 56 29 56q9 0 11-9 2 9 11 9c17 0 16-41-11-24" fill="#f6e8d1"/>${eyes(39,12)}<path d="m35 48 5 8 5-8Z" fill="#d89a3c"/><path d="m31 61 3 3m6-3 3 3m6-3 3 3" stroke="#b9a2ca" stroke-width="3" stroke-linecap="round"/>`},
 {id:'koala',name:'Cloud Koala',color:'#efb6bf',art:`<g fill="#7b8b99"><circle cx="16" cy="32" r="13"/><circle cx="64" cy="32" r="13"/></g><g fill="#c9d7dd"><circle cx="16" cy="32" r="8"/><circle cx="64" cy="32" r="8"/></g><rect x="18" y="19" width="44" height="48" rx="21" fill="#a6b7c0"/>${eyes(39,12)}<ellipse cx="40" cy="45" rx="6" ry="9" fill="#263846"/>${smile}`},
 {id:'rabbit',name:'Sprint Rabbit',color:'#a9c4e9',art:`<g fill="#fff1d9"><ellipse cx="29" cy="22" rx="8" ry="20" transform="rotate(-10 29 22)"/><ellipse cx="51" cy="22" rx="8" ry="20" transform="rotate(10 51 22)"/><ellipse cx="40" cy="48" rx="23" ry="23"/></g><path d="m27 9 4 18m22-18-4 18" stroke="#dfa2a3" stroke-width="5" stroke-linecap="round"/>${eyes(45,10)}<path d="m36 51 4 5 4-5" fill="#c97986"/><path d="M35 59q5 4 10 0" fill="none" stroke="#202a35" stroke-width="2.3" stroke-linecap="round"/>`},
 {id:'frog',name:'Forest Frog',color:'#e2d17e',art:`<g fill="#69a77f"><circle cx="24" cy="28" r="13"/><circle cx="56" cy="28" r="13"/><ellipse cx="40" cy="46" rx="28" ry="22"/></g><g fill="#fff8df"><circle cx="24" cy="28" r="8"/><circle cx="56" cy="28" r="8"/></g>${eyes(28,16)}<ellipse cx="40" cy="55" rx="17" ry="10" fill="#a7d5a1"/><path d="M28 47q12 13 24 0" fill="none" stroke="#244d3d" stroke-width="3" stroke-linecap="round"/>`},
 {id:'penguin',name:'Snow Penguin',color:'#a5cbd5',art:`<ellipse cx="40" cy="43" rx="25" ry="29" fill="#314456"/><path d="M40 31c-25-20-31 32-11 34h22c20-2 14-54-11-34" fill="#fff4df"/>${eyes(40,10)}<path d="m33 48 7 7 7-7q-7-5-14 0" fill="#e4a84d"/><path d="M20 59q20 16 40 0l-2 9H22Z" fill="#cc6f61"/>`},
 {id:'cat',name:'Curious Cat',color:'#d7b889',art:`<path d="m16 33-1-20 19 12h12l19-12-1 20q13 34-24 35T16 33" fill="#d6d9d3"/><path d="m20 21 2 12 10-6m28-6-2 12-10-6" fill="#d99591"/><path d="m35 27 2 9m8-9-2 9" stroke="#879997" stroke-width="3" stroke-linecap="round"/>${eyes(41,12)}${nose}${smile}<path d="m12 46 12 3m-11 7 11-3m44-7-12 3m11 7-11-3" stroke="#536866" stroke-width="2" stroke-linecap="round"/>`}
];
const valid=id=>presets.some(p=>p.id===id);
function random(){const values=new Uint32Array(1);if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(values);else values[0]=Math.floor(Math.random()*4294967296);return presets[values[0]%presets.length].id;}
function fallback(){return defaultId;}
// Earlier versions assigned characters automatically without recording a choice.
// Keep those stored IDs; use the mascot until a character is explicitly selected.
const displayId=person=>person?.avatarChosen===true&&valid(person.avatar)?person.avatar:defaultId;
const photo=value=>typeof value==='string'&&value.length<=500000&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)?value:'';
const neutralSVG='<svg class="avatar-illustration avatar-neutral" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="40" cy="40" r="40" fill="var(--raised)"/><g fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="40" cy="30" r="9"/><path d="M23 60v-5c0-10 7-16 17-16s17 6 17 16v5"/></g></svg>';
const defaultVariant=()=>{const id=F.variant('defaultAvatar');return valid(id)?id:'neutral';};
function svg(id){if(id==='neutral')return neutralSVG;const p=presets.find(p=>p.id===id)||presets[0];if(p.id===defaultId)return `<svg class="avatar-illustration avatar-axolotl" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="40" cy="40" r="40" fill="var(--raised)"/>${p.art}</svg>`;return `<svg class="avatar-illustration" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><circle cx="40" cy="40" r="40" fill="${p.color}"/>${p.art}</svg>`;}
function markup(person={},cls='person-avatar'){
 const chosen=person.avatarChosen===true&&valid(person.avatar),id=chosen?person.avatar:defaultVariant(),src=photo(person.photo);
 return `<span class="person-avatar ${cls}" aria-hidden="true"${chosen?'':` data-flourish="defaultAvatar" data-flourish-variant="${id}"`}>${svg(id)}${src?`<img src="${src}" alt="" decoding="async">`:''}</span>`;
}
// Keep the wrapper, uploaded image, interactive parent, focus and layout intact.
F.subscribe(()=>{const id=defaultVariant();document.querySelectorAll('[data-flourish="defaultAvatar"]').forEach(el=>{if(el.dataset.flourishVariant===id)return;const illustration=el.querySelector(':scope > .avatar-illustration');if(illustration)illustration.outerHTML=svg(id);el.dataset.flourishVariant=id;});});
return {defaultId,displayId,presets:presets.map(({id,name,color})=>({id,name,color})),valid,random,fallback,photo,svg,markup};
});
