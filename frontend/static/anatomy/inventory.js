/* Display anatomy only: never imports or changes exercise attribution. */
const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const rules=[
 ['Associated tissues',/tendon|\bfascia\b|retinaculum|linea alba|iliotibial tract/,'connective tissue'],
 ['Feet',/of foot|halluc|digitorum brevis/,'foot feet toes'],
 ['Hands',/of hand|(?:abductor|flexor) pollicis brevis|opponens pollicis|adductor pollicis/,'hand hands fingers thumb'],
 ['Head & neck',/capitis|cervicis|scalen|sternocleidomastoid|hyoid|sternothyroid|masseter|pterygoid|temporalis|frontalis|oculi|\boris\b|labii|anguli|zygomatic|mentalis|risorius|procerus|nasalis|corrugator/,'head neck face jaw'],
 ['Chest',/pectoralis|intercostal|subclavius/,'chest ribs'],
 ['Shoulders',/deltoid|supraspinatus|infraspinatus|subscapularis|teres minor/,'shoulder shoulders'],
 ['Back',/trapezius|rhomboid|latissimus|teres major|levator scapulae|iliocostalis|longissimus|spinalis|multifidus|rotatores|serratus posterior/,'back'],
 ['Upper arms',/biceps brachii|triceps|brachialis|coracobrachialis|anconeus/,'arms upper arm'],
 ['Forearms',/carpi|pronator|supinator|brachioradialis|palmaris|digitorum superficialis|digitorum profundus|extensor digitorum$|extensor indicis|extensor digiti minimi|pollicis longus|extensor pollicis brevis/,'forearm forearms wrist fingers grip'],
 ['Abdomen & side',/abdominis|oblique|quadratus lumborum|serratus anterior/,'abdomen abdominal abs core trunk side'],
 ['Hips & glutes',/gluteus|iliacus|psoas|piriformis|obturator|gemellus|quadratus femoris|tensor fasciae latae/,'hips hip buttocks'],
 ['Thighs',/rectus femoris|vastus|biceps femoris|semitendinosus|semimembranosus|adductor|pectineus|gracilis|sartorius/,'thigh thighs legs'],
 ['Lower legs',/gastrocnemius|soleus|plantaris|popliteus|tibialis|fibularis|digitorum longus/,'lower leg legs shins ankles']
];
export function anatomicalInventory(structures){
 const groups=new Map();
 for(const s of structures.filter(s=>s.layer!=='skeleton')){
  const id=s.name.toLowerCase().replace(/\b(left|right)\s+/g,'').replace(/\s*\(2\)$/,'').trim();
  let t=groups.get(id);if(!t){
   // Long toe tendons originate in the lower leg, not intrinsic foot muscles.
   const match=/hallucis longus/.test(id)?rules.find(r=>r[0]==='Lower legs'):rules.find(([,re])=>re.test(id));
   if(!match)throw Error('Missing anatomical browsing region: '+id);
   let name=id.replace(/^(.*?) (head|part) of (.+)$/,(_,part,type,muscle)=>`${muscle} — ${part} ${type}`);name=name[0].toUpperCase()+name.slice(1);
   const aliases=[match[2],/pectoralis/.test(id)?'pec pecs pectorals':'',/deltoid/.test(id)?'delt delts':'',/gluteus/.test(id)?'glute glutes':'',/clavicular part of deltoid/.test(id)?'front anterior delt':'',/acromial part of deltoid/.test(id)?'side lateral delt':'',/spinal part of deltoid/.test(id)?'rear posterior delt':'',/descending part of trapezius/.test(id)?'upper traps':'',/transverse part of trapezius/.test(id)?'middle mid traps':'',/ascending part of trapezius/.test(id)?'lower traps':'',/supraspinatus|infraspinatus|subscapularis|teres minor/.test(id)?'rotator cuff':'',/rectus femoris|vastus/.test(id)?'quads quadriceps':'',/biceps femoris|semitendinosus|semimembranosus/.test(id)?'hamstrings':'',/gastrocnemius|soleus|plantaris/.test(id)?'calf calves':'',/latissimus/.test(id)?'lats':'',/trapezius/.test(id)?'traps':'',/fibularis/.test(id)?'peroneal peroneus':''];
   t={id,name,region:match[0],kind:match[0]==='Associated tissues'?'Associated tissue':'Muscle structure',names:[],layers:[],sources:[],search:clean(name+' '+id+' '+aliases.join(' '))};groups.set(id,t);
  }
  t.names.push(s.name);if(!t.layers.includes(s.layer))t.layers.push(s.layer);if(!t.sources.includes(s.source))t.sources.push(s.source);
 }
 return [...groups.values()].sort((a,b)=>a.region.localeCompare(b.region)||a.name.localeCompare(b.name));
}
export const SUPERFICIAL_REGION='__superficial__';
// Keep the collection ID and its surface-view settings. The combined Head & neck
// region contributes only these neck structures from the source superficial layer.
const visibleNeckMuscles=new Set(['omohyoid','splenius capitis','sternocleidomastoid','sternohyoid','sternothyroid','thyrohyoid']);
export function searchAnatomy(inventory,query='',region='',includeTissues=false){
 const q=clean(query),tokens=q.split(' ').filter(Boolean);
 return inventory.filter(s=>(region===SUPERFICIAL_REGION?s.kind!=='Associated tissue'&&s.layers.length>0&&s.layers.every(layer=>layer==='superficial muscles')&&s.region!=='Feet'&&(s.region!=='Head & neck'||visibleNeckMuscles.has(s.id)):(includeTissues||s.kind!=='Associated tissue')&&(!region||s.region===region))&&tokens.every(t=>s.search.includes(t))).sort((a,b)=>{
  const score=s=>clean(s.name)===q?0:clean(s.name).startsWith(q)?1:2;
  return (q?score(a)-score(b):0)||a.region.localeCompare(b.region)||a.name.localeCompare(b.name);
 });
}
