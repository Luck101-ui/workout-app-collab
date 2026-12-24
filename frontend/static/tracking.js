/* Entry preferences, unit conversion and structured set annotations. Stored units remain kg/km. */
(function(root,factory){const api=factory();if(typeof module==='object')module.exports=api;if(root)root.WorkoutTracking=api;})(typeof window==='undefined'?null:window,()=>{
'use strict';
const defaults=Object.freeze({unitSystem:'metric',effortScale:'rpe',effortEntry:'logged',restTimer:true,restSound:true,rpeEnabled:true,rirEnabled:true,warmupEnabled:true,dropEnabled:true,failureEnabled:true,advancedSetMeasures:true,tempoEnabled:true,executionEnabled:true,supersetsEnabled:true});
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function normalize(value={},legacy={}){const advanced=typeof value.advancedSetMeasures==='boolean'?value.advancedSetMeasures:value.tempoEnabled===true||value.executionEnabled!==false;return {effortEntry:value.effortEntry==='target'?'target':'logged',supersetsEnabled:value.supersetsEnabled!==false,rpeEnabled:value.rpeEnabled!==false,rirEnabled:value.rirEnabled!==false,warmupEnabled:value.warmupEnabled!==false,dropEnabled:value.dropEnabled!==false,failureEnabled:value.failureEnabled!==false,advancedSetMeasures:advanced,tempoEnabled:advanced,executionEnabled:advanced,unitSystem:value.unitSystem==='imperial'?'imperial':'metric',effortScale:['rpe','rir'].includes(value.effortScale)?value.effortScale:legacy.effortScale==='rir'?'rir':'rpe',restTimer:value.restTimer!==false,restSound:typeof value.restSound==='boolean'?value.restSound:legacy.sound!==false};}
function preferences(){return normalize(read('workout.settings',{}),{effortScale:read('workout.effortScale','rpe'),sound:read('workout.sound',true)});}
function scales(){const p=preferences();return ['rpe','rir'].filter(s=>p[s+'Enabled']);}
function scale(value){const enabled=scales();return enabled.includes(value)?value:enabled.includes(preferences().effortScale)?preferences().effortScale:enabled[0];}
function setTypes(){const p=preferences();return ['normal','warmup','drop','failure'].filter(t=>t==='normal'||p[t+'Enabled']);}
function tempo(value){if(value==null||String(value).trim()==='')return null;const text=String(value).trim().toUpperCase();if(!/^(?:[0-9]{1,2}|X)(?:-(?:[0-9]{1,2}|X)){3}$/.test(text))throw Error('Use four tempo parts, for example 3-1-X-0.');return text;}
const executionRanges=Object.freeze({full:'Full ROM',lengthened_partial:'Lengthened partials',shortened_partial:'Shortened partials',mid_range_partial:'Mid-range partials',partial:'Partials · region unspecified',mixed:'Mixed ROM'});
const executionControls=Object.freeze({strict:'Strict control',max_force:'Max force',explosive:'Explosive'});
function execution(value){
 if(value==null)return null;
 if(typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['range','pulses','control','note'].includes(k)))throw Error('Invalid execution focus.');
 const range=value.range??null,control=value.control??null,pulses=value.pulses===undefined?false:value.pulses,note=value.note===undefined?'':value.note;
 if(range!==null&&(typeof range!=='string'||!Object.hasOwn(executionRanges,range)))throw Error('Choose a range of motion.');
 if(control!==null&&(typeof control!=='string'||!Object.hasOwn(executionControls,control)))throw Error('Choose a valid control cue.');
 if(typeof pulses!=='boolean'||typeof note!=='string'||note.length>240||note.includes('\0'))throw Error('Use a short execution note (up to 240 characters).');
 if(pulses&&(!range||range==='full'))throw Error('For pulses, choose a partial range or Mixed ROM for full reps plus pulses.');
 const clean={range,pulses,control,note:note.trim()};return range||pulses||control||clean.note?clean:null;
}
function executionLabel(value,includeNote=false){if(!value)return '';return [executionRanges[value.range],value.pulses?'Pulses':'',executionControls[value.control],includeNote?value.note:''].filter(Boolean).join(' · ')||'Custom cue';}
function factor(field,system=preferences().unitSystem){return system==='imperial'?(field==='weight'?0.45359237:field==='distance'?1.609344:1):1;}
function unit(field,system=preferences().unitSystem){return field==='weight'?(system==='imperial'?'lb':'kg'):field==='distance'?(system==='imperial'?'mi':'km'):'';}
function toDisplay(value,field,system){return value==null?null:Number(value)/factor(field,system);}
function toStored(value,field,system){return value==null||value===''?null:Number((Number(value)*factor(field,system)).toFixed(10));}
function input(value,field,system){return value==null?'':Number(toDisplay(value,field,system).toFixed(2));}
function entered(value,field,current,system){if(value===''||value==null)return null;return current!=null&&Number(value)===input(current,field,system)?current:toStored(value,field,system);}
function format(value,field,system){return value==null?'—':toDisplay(value,field,system).toLocaleString(undefined,{maximumFractionDigits:2});}
return Object.freeze({defaults,normalize,preferences,scales,scale,setTypes,tempo,executionRanges,executionControls,execution,executionLabel,factor,unit,toDisplay,toStored,input,entered,format});
});
