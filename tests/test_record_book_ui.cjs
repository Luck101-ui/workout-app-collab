const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const B=require('../static/record-book.js'),T=require('../static/tracking.js');
const source=fs.readFileSync(require.resolve('../static/record-book-ui.js'),'utf8');
function render(measurement,{system='metric',day='2026-12-05',now='2026-12-17T12:00:00Z'}={}){
 const data={exercises:[{id:'example',name:'Exercise <name>',measurement}],sessions:[{id:'history',status:'completed',started_at:day+'T00:00:00+08:00',exercises:[{exercise_id:'example',measurement,sets:[{type:'normal',completed:true,weight:30,reps:10,distance:1.25,duration:90}]}]}]};
 const choice=B.choices(data,'example',null,Date.parse(now)).find(c=>c.row);assert(choice);
 const entry={id:'entry',exerciseId:'example',measurement,key:choice.key,setups:null};
 class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));}static now(){return Date.parse(now);}}
 const window={WorkoutRecordBook:{...B,resolve:(d,e)=>B.resolve(d,e,Date.parse(now))},WorkoutTracking:{...T,format:(v,f)=>T.format(v,f,system),unit:f=>T.unit(f,system)}};
 for(const file of ['ui-contracts.js','ui-components.js'])vm.runInNewContext(fs.readFileSync(require('node:path').resolve(__dirname,'..')+'/static/'+file,'utf8'),{window});
 vm.runInNewContext(source,{window,Intl,Date:Clock,document:{addEventListener(){}}});
 window.WorkoutRecordBookUI.init({data:()=>data,prefs:()=>({dashboard:{}})});
 const before=JSON.stringify(data),html=window.WorkoutRecordBookUI.render({records:[entry]});assert.equal(JSON.stringify(data),before);return html;
}
const result=html=>html.match(/<strong class="record-book-result">(.*?)<\/strong>/)[1].replace(/<[^>]+>/g,'');
test('record typography preserves actual results, signs and units for every measurement and unit system',()=>{
 for(const system of ['metric','imperial']){
  const weight=T.format(30,'weight',system)+' '+T.unit('weight',system),distance=T.format(1.25,'distance',system)+' '+T.unit('distance',system);
  for(const [measurement,expected] of [['weight_reps',weight+' × 10'],['weighted_bodyweight','+'+weight+' × 10'],['assisted_bodyweight',weight+' assistance × 10'],['reps','10 reps'],['duration','1:30'],['distance_duration',distance+' · 1:30']]){
   const html=render(measurement,{system});assert.equal(result(html),expected);assert(html.includes('Exercise &lt;name&gt;'));assert(!html.includes('<name>'));
   if(measurement!=='duration')assert(html.includes('class="record-book-unit"'));
  }
 }
});
test('short dates omit only the current Perth year while preserving full accessible dates',()=>{
 for(const [day,now,showYear] of [['2026-12-05','2026-12-17T12:00:00Z',false],['2025-12-05','2026-12-17T12:00:00Z',true],['2026-12-31','2026-12-31T16:30:00Z',true],['2027-01-01','2026-12-31T16:30:00Z',false]]){
  const html=render('weight_reps',{day,now}),match=html.match(/<time datetime="([^"]+)" aria-label="([^"]+)">([^<]+)<\/time>/);assert(match);assert.equal(match[1],day);assert(match[2].includes(day.slice(0,4)));assert.equal(match[3].includes(day.slice(0,4)),showYear);
 }
});
