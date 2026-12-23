/* Presentation-only configuration. Axo decorations require the active Axo theme. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.WorkoutFlourishes=api;})(typeof globalThis!=='undefined'?globalThis:this,root=>{
'use strict';
const levels=Object.freeze(['none','minimal','high']);
const defaults=Object.freeze({flourishLevel:'none'});
// Every element declares all three levels explicitly. null disables its decoration.
// High is independent: it never inherits Minimal. Components own neutral fallbacks.
const registry=Object.freeze({
 defaultAvatar:Object.freeze({none:null,minimal:'axolotl',high:'axolotl'}),
 placedIllustrations:Object.freeze({none:null,minimal:null,high:'placed'}),
 screenHelp:Object.freeze({none:null,minimal:'axo-face',high:null}),
 helpDialog:Object.freeze({none:null,minimal:'axo-guide',high:null})
});
const normalize=value=>levels.includes(value)?value:defaults.flourishLevel;
const activeTheme=()=>root.document?.documentElement?.dataset.appearanceTheme;
let readPreference=()=>defaults.flourishLevel,readTheme=activeTheme,appliedLevel,appliedTheme,connected=false;
const resolveLevel=(level,theme)=>theme==='axo'?normalize(level):'none';
const getLevel=()=>resolveLevel(readPreference(),readTheme());
function variant(id,level=getLevel()){return Object.hasOwn(registry,id)?registry[id][resolveLevel(level,readTheme())]??null:null;}
function enabled(id,level=getLevel()){return variant(id,level)!==null;}
function refresh(){
 const level=getLevel(),theme=readTheme(),previous=appliedLevel,previousTheme=appliedTheme;appliedLevel=level;appliedTheme=theme;
 if(root.document){root.document.documentElement.dataset.flourishLevel=level;if(level!==previous||theme!==previousTheme)root.document.dispatchEvent(new root.CustomEvent('workout-flourish-changed',{detail:{level,previous,theme,previousTheme}}));}
 return level;
}
function init(getPreference,getTheme=activeTheme){
 readPreference=getPreference;readTheme=getTheme;
 if(root.document&&!connected){connected=true;root.document.addEventListener('workout-preferences-changed',refresh);root.document.addEventListener('workout-appearance-changed',refresh);root.addEventListener('storage',event=>{if(event.key==='workout.settings'||event.key===null)refresh();});}
 return refresh();
}
function subscribe(listener){if(!root.document)return ()=>{};const handler=event=>listener(event.detail);root.document.addEventListener('workout-flourish-changed',handler);return ()=>root.document.removeEventListener('workout-flourish-changed',handler);}
return Object.freeze({levels,defaults,registry,normalize,resolveLevel,getLevel,variant,enabled,init,refresh,subscribe});
});
