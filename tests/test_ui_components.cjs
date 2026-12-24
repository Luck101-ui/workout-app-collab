const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={window:{}};vm.createContext(context);
for(const name of ['ui-contracts.js','ui-components.js'])vm.runInContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/'+name,'utf8'),context);
const U=context.window.WorkoutUI,C=context.window.WorkoutUIContracts;
const fixtures=JSON.parse(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/ui/compatibility-fixtures.json'));
test('migrated adapters retain baseline markup, action namespaces and escaping',()=>{
 for(const f of fixtures.cases){const lines=fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/'+f.path,'utf8').split('\n');const definition=lines.find(l=>f.fn==='sheet'?l.startsWith('function sheet('):new RegExp('const '+f.fn+'\\s*=').test(l));const c={window:context.window,busy:f.busy};vm.createContext(c);vm.runInContext(definition+'; result='+f.fn+'(...'+JSON.stringify(f.args)+');',c);assert.equal(c.result,f.expected,f.path+' '+JSON.stringify(f.args));}
});
test('registered variants and modifiers are explicit and immutable',()=>{
 for(const [variant,classes]of Object.entries(C.button.variants))assert.match(U.button({action:'test',html:'Test',variant}),new RegExp('class="'+classes+'"'));
 assert.match(U.button({action:'test',html:'Test',variant:'primary',modifiers:['full']}),/class="primary full"/);
 assert(Object.isFrozen(C.sheet.variants.app));assert(Object.isFrozen(U));
 assert.throws(()=>U.button({variant:'new-variant'}),/Unknown button variant/);assert.throws(()=>U.button({modifiers:['mystery']}),/Unknown button modifier/);assert.throws(()=>U.button({namespace:'custom'}),/namespace/);assert.throws(()=>U.sheet({variant:'custom'}),/sheet variant/);
});
test('untrusted attribute values and sheet titles are escaped; caller markup is preserved',()=>{
 assert.match(U.button({action:'"<>&',html:'<strong>Safe markup</strong>',className:'a"b'}),/class="a&quot;b" data-action="&quot;&lt;&gt;&amp;"/);
 const sheet=U.sheet({title:'<img src=x>',body:'<p>Body</p>'});assert(!sheet.includes('<img'));assert(sheet.includes('<h2>&lt;img src=x&gt;</h2>'));assert(sheet.includes('<p>Body</p>'));assert(!sheet.includes('class="sheet-footer"'));
});

test('quick sheets retain dialog semantics without a grabber or visible title when requested',()=>{
 const html=U.sheet({variant:'quick',title:'Set 2 options',body:'<p>Choices</p>',className:'set-options-sheet',headingHidden:true});
 assert(html.includes('role="dialog" aria-modal="true" aria-label="Set 2 options"'));
 assert(html.includes('class="sheet quick-card set-options-sheet"'));
 assert(html.includes('class="sr-only"'));assert(!html.includes('sheet-grabber'));assert(!html.includes('sheet-footer'));
});

test('a native quick card leaves focus and backdrop handling to the dialog',()=>{
 const html=U.sheet({variant:'quick',nativeDialog:true,title:'Add attachment',headingHidden:true,body:'Choices'});
 assert(html.startsWith('<dialog class="quick-card" aria-label="Add attachment">'));
 assert(html.includes('<div class="sheet-content">Choices</div>'));
 assert(!html.includes('data-action="backdrop"'));
});
