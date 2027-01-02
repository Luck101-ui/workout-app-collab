/* Local appearance presets. No remote styles, code imports or data mutations. */
(()=>{
'use strict';
const defaults={scheme:'dark',theme:'graphite',accent:'#32a8ff',font:'system',textSize:100,increaseContrast:false};
const themes={
 graphite:{name:'Graphite',description:'Neutral surfaces with a quiet, minimal feel.',dark:['#202020','#252525','#353535','#191919','#484848','#f3f3f3','#aaaaaa'],light:['#f5f5f5','#ffffff','#e4e4e4','#eeeeee','#c4c4c4','#202020','#626262']},
 midnight:{name:'Midnight (Dev beta)',description:'Cool blue surfaces for a deeper contrast.',dark:['#151d2d','#1c273b','#29374d','#111827','#42526b','#f1f5fb','#a2b2c8'],light:['#f0f4fb','#ffffff','#dfe7f4','#e9eff9','#b8c7df','#1b2b45','#526783']},
 performance:{name:'Performance (Dev beta)',collection:'new',description:'Graphite and crisp white. Precise numbers, strong headings and sharp geometry.',radius:4,cardRadius:6,dialogRadius:8,dark:['#18191b','#222326','#303236','#111214','#56595f','#fafafa','#b8bbc1'],light:['#ffffff','#f5f6f7','#e6e8eb','#f0f1f3','#a5abb3','#14161a','#50565f']},
 typewriter:{name:'Typewriter (Dev beta)',collection:'new',description:'iA Writer lettering on warm paper, with black ink. Light mode only.',locks:{scheme:'light',accent:'#000000'},lockNote:'Typewriter is fixed to light mode and a black accent. Your colour choices are kept for other themes.',radius:5,cardRadius:5,light:['#fcf5e4','#fff9ec','#e4dcc9','#f4edda','#b9b09d','#262626','#595751']},
 axo:{name:'Axo (Dev beta)',collection:'new',description:'Matte white, graphite and soft silver, with a gentle mauve accent. Rounded and welcoming, with Axel as your companion and guide.',locks:{accent:'#a97ca6'},lockNote:'Axo uses a mauve accent. Your accent choice is kept for other themes.',modeLabel:'Light & dark · Mauve accent',radius:14,cardRadius:20,dialogRadius:24,dark:['#1f2126','#292830','#34303a','#18191d','#59505f','#fafafb','#bcb4c0'],light:['#fafafb','#ffffff','#efebf1','#f2f1f5','#d9dce1','#1f2126','#69616e']},
};
const groups=[{name:'Standard themes',keys:['graphite','midnight','performance','typewriter','axo']}];
// Planned entries have metadata only: they cannot be normalized, previewed or equipped.
const plannedThemes={sage:{name:'Sage (Dev beta)',description:'A future theme. Design and preview coming later.',status:'planned'},pastel:{name:'Pastel (Dev beta)',description:'A future theme. Design and preview coming later.',status:'planned'},earth:{name:'Earth (Dev beta)',description:'A future theme. Design and preview coming later.',status:'planned'}};
const catalogue={...Object.fromEntries(Object.entries(themes).map(([key,theme])=>[key,{...theme,status:'available'}])),...plannedThemes};
const fonts={system:'-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',rounded:'ui-rounded,"SF Pro Rounded",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'};
const typewriterFonts={body:'"iA Writer Quattro S",ui-monospace,"SFMono-Regular",Menlo,monospace',mono:'"iA Writer Mono S",ui-monospace,"SFMono-Regular",Menlo,monospace'};
function design(value){const p=normalize(value),t=themes[p.theme],bodyFont=p.theme==='typewriter'?typewriterFonts.body:fonts[p.font];return {radius:t.radius||8,cardRadius:t.cardRadius||10,bodyFont,headingFont:p.theme==='typewriter'?typewriterFonts.body:fonts[p.font],headingWeight:p.theme==='typewriter'?600:p.theme==='performance'?750:650,headingTracking:p.theme==='performance'?'-.035em':p.theme==='typewriter'?'0':'-.025em'};}
// Shared shapes inherit into every app window. "initial" restores each original
// component fallback for Graphite/Midnight, including inside scoped previews.
function shapes(value){const p=normalize(value),t=themes[p.theme],d=design(p),custom=t.collection==='new';return {'control-radius':custom?d.radius+'px':'initial','card-radius':custom?d.cardRadius+'px':'initial','dialog-radius':custom?(t.dialogRadius??d.cardRadius+8)+'px':'initial','chip-radius':custom?d.radius+'px':'initial','catalogue-card-bg':p.theme==='performance'?'var(--deep)':p.theme==='typewriter'?'var(--bg)':'initial','catalogue-card-line':custom?'var(--line)':'initial'};}

const rgb=hex=>hex.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16));
const hex=values=>'#'+values.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>hex(rgb(a).map((v,i)=>v*(1-t)+rgb(b)[i]*t));
const luminance=c=>rgb(c).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
const sizeRange={min:90,max:150};
function textSize(value){
 const n=Number(value);
 return Number.isFinite(n)&&n>=sizeRange.min&&n<=sizeRange.max?Math.round(n):defaults.textSize;
}
// Each half of the track spans 50 positions. The lower half covers 90–100%.
function sizePosition(value){
 const size=textSize(value);
 return size<100?100-(100-size)*5:size;
}
function sliderSize(input){return textSize(input.value<100?100+(Number(input.value)-100)/5:input.value);}
function sizeKeydown(event){
 const input=event.target;
 if(!input.matches?.('.size-control input[type=range]'))return;
 const delta={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[event.key];
 if(!delta)return;
 event.preventDefault();
 input.value=sizePosition(Math.max(sizeRange.min,Math.min(sizeRange.max,sliderSize(input)+delta)));
 input.dispatchEvent(new Event('input',{bubbles:true}));
 input.dispatchEvent(new Event('change',{bubbles:true}));
}
function previewSize(input,setup=false){
 const size=sliderSize(input),root=document.documentElement;
 if(setup)root.style.setProperty('--setup-scale',size/100);
 else applySize(size);
 input.setAttribute('aria-valuenow',String(size));
 input.setAttribute('aria-valuetext',size+'%');
 input.parentElement.querySelector('output').value=size+'%';
 return size;
}
function applySize(size){
 const root=document.documentElement;
 root.style.fontSize=size+'%';
 root.style.setProperty('--icon-scale',size/100);
}
function normalize(value={}){const theme=value.theme==='journal'?'typewriter':value.theme;return {scheme:['dark','light','system'].includes(value.scheme)?value.scheme:defaults.scheme,theme:Object.hasOwn(themes,theme)?theme:defaults.theme,accent:/^#[a-f\d]{6}$/i.test(value.accent)?value.accent.toLowerCase():defaults.accent,font:Object.hasOwn(fonts,value.font)?value.font:defaults.font,increaseContrast:value.increaseContrast===true,textSize:textSize(value.textSize)};}
// Keep stored choices separate from theme-enforced rendering.
function resolve(value={}){const p=normalize(value);return {...p,...themes[p.theme].locks};}
function palette(value,systemDark=true){
 const p=resolve(value),mode=p.scheme==='system'?(systemDark?'dark':'light'):p.scheme,theme=themes[p.theme],colors=[...theme[mode]],target=mode==='dark'?'#ffffff':'#000000',soft=mix(colors[0],p.accent,p.theme==='typewriter'?.045:mode==='dark'?.18:.12);
 const surfaces=p.increaseContrast||theme.collection==='new'?[...colors.slice(0,4),soft]:colors.slice(0,4);
 if(p.increaseContrast){const strengthen=(color,ratio)=>{for(let i=0;i<=100;i++){const candidate=mix(color,target,i/100);if(surfaces.every(bg=>contrast(candidate,bg)>=ratio))return candidate;}return target;};colors[5]=strengthen(colors[5],7);colors[6]=strengthen(colors[6],7);colors[4]=strengthen(colors[4],3);}
 let ink=p.accent;for(let i=0;i<=100;i++){ink=mix(p.accent,target,i/100);if(surfaces.every(bg=>contrast(ink,bg)>=(p.increaseContrast?7:4.5)))break;}
 return {p,mode,colors,ink,onAccent:contrast(p.accent,'#000000')>=contrast(p.accent,'#ffffff')?'#000000':'#ffffff',soft};
}
let current=defaults;const media=window.matchMedia('(prefers-color-scheme: dark)');
function apply(value){const previousTheme=document.documentElement.dataset.appearanceTheme;current=normalize(value);const {p,mode,colors,ink,onAccent,soft}=palette(current,media.matches),root=document.documentElement,d=design(p);root.dataset.colorScheme=mode;root.dataset.increaseContrast=String(p.increaseContrast);root.dataset.appearanceTheme=p.theme;root.dataset.themeCollection=themes[p.theme].collection||'original';root.style.colorScheme=mode;['bg','raised','surface','deep','line','text','muted'].forEach((key,i)=>root.style.setProperty('--'+key,colors[i]));const props={...shapes(p),'blue':ink,'blue-soft':soft,'accent-fill':p.accent,'on-accent':onAccent,'green':mode==='dark'?'#2acb70':'#187d45','red':mode==='dark'?'#ff777b':'#b32838','border':colors[4],'theme-radius':d.radius+'px','theme-card-radius':d.cardRadius+'px','theme-mono-font':typewriterFonts.mono,'theme-heading-font':d.headingFont,'theme-heading-weight':d.headingWeight,'theme-heading-tracking':d.headingTracking};for(const [key,value] of Object.entries(props))root.style.setProperty('--'+key,value);root.style.fontFamily=d.bodyFont;applySize(p.textSize);document.querySelector('meta[name="theme-color"]')?.setAttribute('content',colors[0]);if(previousTheme!==p.theme)document.dispatchEvent(new CustomEvent('workout-appearance-changed',{detail:{theme:p.theme,previousTheme}}));}
media.addEventListener('change',()=>{if(current.scheme==='system')apply(current);});
// Carry only the active visual choices into a separately opened manual.
function manualURL(base){
 const url=new URL(base);
 for(const [key,value] of Object.entries(current))url.searchParams.set(key,String(value));
 return url.href;
}
window.WorkoutAppearance={manualURL,defaults,sizeRange,textSize,sizePosition,sizeKeydown,previewSize,themes,plannedThemes,catalogue,groups,design,shapes,normalize,resolve,palette,contrast,apply};
if(document.currentScript?.hasAttribute('data-manual')){
 const options=new URLSearchParams(location.search);
 apply({theme:options.get('theme'),scheme:options.get('scheme')||'system',font:options.get('font'),accent:options.get('accent'),textSize:options.get('textSize'),increaseContrast:options.get('increaseContrast')==='true'});
}else{
 try{apply(JSON.parse(localStorage.getItem('workout.settings')||'{}'));}catch{apply(defaults);}
}
})();
