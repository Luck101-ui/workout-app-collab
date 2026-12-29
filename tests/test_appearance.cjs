const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const appearanceEvents=[];const context={CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},window:{matchMedia:()=>({matches:true,addEventListener(){}})},document:{dispatchEvent:e=>appearanceEvents.push(e),documentElement:{dataset:{},style:{setProperty(){}}},querySelector:()=>null},localStorage:{getItem:()=>null}};vm.createContext(context);vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/appearance.js','utf8'),context);const A=context.window.WorkoutAppearance;
test('appearance validates stored values and uses the dark Graphite default',()=>{assert.equal(A.normalize({scheme:'bad',theme:'unknown',accent:'red',textSize:999,font:'evil'}).scheme,'dark');assert.equal(A.normalize({}).theme,'graphite');assert.equal(A.normalize({accent:'#FFC0FF',textSize:'120'}).accent,'#ffc0ff');assert.equal(A.normalize({textSize:'120'}).textSize,120);assert.equal(A.palette({scheme:'system'},false).mode,'light');assert.equal(A.palette({scheme:'system'},true).mode,'dark');});
test('accent text and button labels remain legible for pale, dark and saturated choices on every preset',()=>{for(const theme of Object.keys(A.themes))for(const scheme of ['dark','light'])for(const accent of ['#000000','#ffffff','#eec5ff','#32a8ff','#ffff00','#008000']){const p=A.palette({theme,scheme,accent});for(const surface of p.colors.slice(0,4))assert(A.contrast(p.ink,surface)>=4.5,JSON.stringify({theme,scheme,accent}));assert(A.contrast(p.p.accent,p.onAccent)>=4.5);if(A.themes[theme].collection==='new'){assert(A.contrast(p.ink,p.soft)>=4.5);for(const surface of p.colors.slice(0,4))assert(A.contrast(p.colors[6],surface)>=4.5);}}});

test('action surfaces retain label contrast across accents, themes and contrast settings',()=>{
 for(const theme of Object.keys(A.themes))for(const scheme of ['dark','light'])
  for(const accent of ['#000000','#ffffff','#32a8ff','#ffff00','#002040','#dddddd'])for(const increaseContrast of [false,true]){
   const {colors,actionColors}=A.palette({theme,scheme,accent,increaseContrast}),ratio=increaseContrast?7:4.5;
   for(const [ink,bg] of [[colors[5],actionColors['action-primary-bg']],[actionColors['action-secondary-ink'],actionColors['action-secondary-bg']]]){
    assert(A.contrast(ink,bg)>=ratio,JSON.stringify({theme,scheme,accent,increaseContrast,ink,bg}));
   }
  }
});

test('saved Journal selections become Typewriter without changing the other appearance preferences',()=>{const p=A.normalize({theme:'journal',scheme:'system',font:'rounded',textSize:120,accent:'#b451d7'});assert.equal(p.theme,'typewriter');assert.equal(p.scheme,'system');assert.equal(p.font,'rounded');assert.equal(p.textSize,120);assert.equal(p.accent,'#b451d7');assert.equal(A.themes.typewriter.name,'Typewriter (Dev beta)');assert(!Object.hasOwn(A.themes,'journal'));assert.match(A.design(p).bodyFont,/iA Writer Quattro S/);assert(!A.design({...p,theme:'workout'}).bodyFont.includes('iA Writer'));});

test('increased contrast strengthens text and boundaries without replacing the selected theme or mutating palettes',()=>{const before=JSON.stringify(A.themes);for(const theme of Object.keys(A.themes))for(const scheme of ['dark','light'])for(const accent of ['#000000','#ffffff','#32a8ff','#ffff00']){const p=A.palette({theme,scheme,accent,increaseContrast:true});assert.equal(p.p.theme,theme);assert.equal(p.p.accent,A.themes[theme].locks?.accent||accent);for(const bg of [...p.colors.slice(0,4),p.soft]){assert(A.contrast(p.colors[5],bg)>=7,theme+' main');assert(A.contrast(p.colors[6],bg)>=7,theme+' secondary');assert(A.contrast(p.colors[4],bg)>=3,theme+' boundary');assert(A.contrast(p.ink,bg)>=7,theme+' action');}}assert.equal(JSON.stringify(A.themes),before);assert.equal(A.normalize({increaseContrast:'true'}).increaseContrast,false);assert.equal(A.normalize({increaseContrast:true}).increaseContrast,true);});

test('five standard themes are equipable; planned entries and retired preferences fall back safely',()=>{assert.deepEqual(Object.keys(A.themes),['graphite','midnight','performance','typewriter','axo']);assert.deepEqual(Object.keys(A.plannedThemes),['sage','pastel','earth']);assert.equal(Object.keys(A.catalogue).length,8);for(const theme of ['workout','classic','soft','pulse','sage','pastel','earth']){const value={theme,scheme:'light',accent:'#b451d7',font:'rounded',textSize:120,increaseContrast:true};assert.deepEqual(JSON.parse(JSON.stringify(A.normalize(value))),{...value,theme:'graphite'});assert.equal(value.theme,theme);}for(const key of Object.keys(A.plannedThemes)){assert.equal(A.catalogue[key].status,'planned');assert(!A.catalogue[key].dark&&!A.catalogue[key].light);}});

test('Typewriter resolves to light and black without overwriting the saved choices used by other themes',()=>{for(const theme of ['typewriter','journal'])for(const scheme of ['light','dark','system'])for(const systemDark of [true,false]){const value={theme,scheme,accent:'#b451d7',font:'rounded',textSize:120,increaseContrast:true},before=JSON.stringify(value),p=A.palette(value,systemDark);assert.equal(p.mode,'light');assert.equal(p.p.scheme,'light');assert.equal(p.p.accent,'#000000');assert.equal(p.ink,'#000000');assert.equal(p.onAccent,'#ffffff');assert.equal(A.normalize(value).scheme,scheme);assert.equal(A.normalize(value).accent,'#b451d7');assert.equal(JSON.stringify(value),before);const other=A.palette({...value,theme:'midnight'},systemDark);assert.equal(other.p.accent,'#b451d7');assert.equal(other.mode,scheme==='system'?(systemDark?'dark':'light'):scheme);}assert(!Object.hasOwn(A.themes.typewriter,'dark'));});

test('shared shape tokens follow Performance and Typewriter and release all overrides for original themes',()=>{for(const [theme,control,card,dialog] of [['performance','4px','6px','8px'],['typewriter','5px','5px','13px']]){const shapes=A.shapes({theme});assert.equal(shapes['control-radius'],control);assert.equal(shapes['card-radius'],card);assert.equal(shapes['dialog-radius'],dialog);assert.equal(shapes['catalogue-card-bg'],theme==='performance'?'var(--deep)':'var(--bg)');}for(const theme of ['graphite','midnight'])assert(Object.values(A.shapes({theme})).every(value=>value==='initial'));});

test('Axo keeps the reference palette, rounded shapes and fixed mauve without changing stored choices',()=>{
 for(const scheme of ['light','dark','system'])for(const systemDark of [false,true]){
  const saved={theme:'axo',scheme,accent:'#32a8ff',flourishLevel:'none',textSize:120},before=JSON.stringify(saved),v=A.palette(saved,systemDark);
  assert.equal(v.p.accent,'#a97ca6');assert.equal(v.mode,scheme==='system'?(systemDark?'dark':'light'):scheme);assert.equal(A.normalize(saved).accent,'#32a8ff');assert.equal(JSON.stringify(saved),before);
  assert.equal(A.palette({...saved,theme:'graphite'},systemDark).p.accent,'#32a8ff');
 }
 assert.equal(A.palette({theme:'axo',scheme:'light'}).colors[0],'#fafafb');assert.equal(A.palette({theme:'axo',scheme:'dark'}).colors[0],'#1f2126');
 assert.equal(A.shapes({theme:'axo'})['control-radius'],'14px');assert.equal(A.shapes({theme:'axo'})['card-radius'],'20px');assert.equal(A.shapes({theme:'axo'})['dialog-radius'],'24px');
});

test('applying a different active theme notifies flourish consumers once; scheme-only updates do not',()=>{
 A.apply({theme:'graphite'});appearanceEvents.length=0;
 A.apply({theme:'axo'});assert.equal(appearanceEvents.length,1);assert.equal(appearanceEvents[0].type,'workout-appearance-changed');assert.equal(appearanceEvents[0].detail.theme,'axo');assert.equal(appearanceEvents[0].detail.previousTheme,'graphite');
 A.apply({theme:'axo',scheme:'light'});assert.equal(appearanceEvents.length,1);
 A.apply({theme:'performance'});assert.equal(appearanceEvents.length,2);assert.equal(appearanceEvents[1].detail.theme,'performance');
});
