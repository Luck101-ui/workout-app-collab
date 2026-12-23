"""Bind the selected catalogue to a pinned anatomical asset; no workout writes."""
from pathlib import Path
import json,re,argparse
p=Path(__file__).parent
catalogue=json.loads((p/'attribution/review_catalogue.json').read_text());source=json.loads((p/'static/anatomy/assets/structures.json').read_text());nodes={n['id']:n for n in catalogue['entities']}
base=lambda name:re.sub(r'\b(left|right)\s+','',name.lower()).removesuffix(' (2)')
selectors={
 'region.pectoralis_major.clavicular':['clavicular part of pectoralis major'],
 'region.pectoralis_major.sternocostal':['sternocostal part of pectoralis major','abdominal part of pectoralis major'],
 'region.deltoid.anterior':['clavicular part of deltoid'],
 'region.deltoid.lateral':['acromial part of deltoid'],
 'region.deltoid.posterior':['spinal part of deltoid'],
 'region.trapezius.upper':['descending part of trapezius'],
 'region.trapezius.middle':['transverse part of trapezius'],
 'region.trapezius.lower':['ascending part of trapezius'],
 'collection.rhomboids':['rhomboid major','rhomboid minor'],
 'muscle.biceps_brachii':['long head of biceps brachii','short head of biceps brachii'],
 'muscle.triceps_brachii':['long head of triceps brachii','lateral head of triceps brachii','medial head of triceps brachii'],
 'muscle.biceps_femoris':['long head of biceps femoris','short head of biceps femoris'],
 'muscle.gastrocnemius':['lateral head of gastrocnemius','medial head of gastrocnemius'],
 'collection.wrist_flexors':['flexor carpi radialis','humeral head of flexor carpi ulnaris','ulnar head of flexor carpi ulnaris','palmaris longus'],
 'collection.wrist_extensors':['extensor carpi radialis longus','extensor carpi radialis brevis','extensor carpi ulnaris'],
 'collection.obliques':['external oblique','internal oblique'],
 'collection.erector_spinae':['iliocostalis cervicis','iliocostalis thoracis','iliocostalis lumborum','longissimus capitis','longissimus cervicis','longissimus thoracis','spinalis thoracis'],
 'collection.vasti':['vastus lateralis','vastus medialis','vastus intermedius'],
 'collection.hip_adductors':['adductor magnus','adductor longus','adductor brevis','gracilis','pectineus'],
 'collection.neck_flexors':['sternocleidomastoid','scalenus anterior','scalenus medius','scalenus posterior'],
 'collection.neck_extensors':['splenius capitis','splenius cervicis','semispinalis capitis','semispinalis cervicis','longissimus capitis','longissimus cervicis','rectus capitis posterior major','rectus capitis posterior minor','obliquus capitis superior']
}
selectors.update({
 'muscle.infraspinatus':['infraspinatus muscle'],
 'muscle.flexor_carpi_ulnaris':['humeral head of flexor carpi ulnaris','ulnar head of flexor carpi ulnaris'],
 'muscle.anterior_scalene':['scalenus anterior'],'muscle.middle_scalene':['scalenus medius'],'muscle.posterior_scalene':['scalenus posterior'],
 'muscle.iliocostalis':['iliocostalis cervicis','iliocostalis thoracis','iliocostalis lumborum'],
 'muscle.longissimus':['longissimus capitis','longissimus cervicis','longissimus thoracis'],
 'muscle.spinalis':['spinalis thoracis'],
})
missing={
 'collection.neck_flexors':['Longus colli','Longus capitis','Rectus capitis anterior'],
 'collection.neck_extensors':['Spinalis capitis','Spinalis cervicis'],
 'collection.erector_spinae':['Spinalis capitis','Spinalis cervicis']
}
targets=[]
for t in catalogue['profile']['targets']:
 key=t['entity_id'];patterns=selectors.get(key,[key.split('.')[1].replace('_',' ')])
 names=[n['name'] for n in source if base(n['name']) in patterns]
 found={base(n) for n in names}
 absent=set(patterns)-found
 if absent:missing[key]=sorted(absent)
 targets.append({**t,'label':nodes[key]['label'],'names':names,'coverage':'unavailable' if not names else 'partial' if key in missing else 'mapped','missing':missing.get(key,[])})
for key in sorted({t['fallback_entity_id'] for t in targets if t.get('fallback_entity_id')}):
 children=[t for t in targets if t.get('fallback_entity_id')==key]
 targets.append({'entity_id':key,'label':nodes[key]['label']+' — region unspecified','display_group':children[0]['display_group'],'names':sorted({n for t in children for n in t['names']}),'coverage':'mapped','missing':[],'fallback':True})
d={'schema_version':1,'mapping_version':'1.1.0','catalogue_id':catalogue['catalogue_id'],'catalogue_version':catalogue['catalogue_version'],'source_commit':json.loads((p/'anatomy/source.json').read_text())['commit'],'targets':targets,'notes':['Sternocostal display includes the asset’s separately named abdominal pectoralis part.','Collection highlights show the available constituent surfaces, not equal individual stimulus.','Region-unspecified highlights cover the whole muscle without allocating exposure to its regions.','Erector spinae and neck extensor display memberships overlap; shared surfaces are drawn once.']}
s=json.dumps(d,ensure_ascii=False,indent=2)+'\n';f=p/'static/anatomy/mapping.json'
a=argparse.ArgumentParser();a.add_argument('--check',action='store_true');args=a.parse_args()
if args.check:assert f.read_text()==s,'Rebuild anatomy mapping'
else:f.write_text(s)
print('Validated',len(targets),'display targets; partial coverage:',', '.join(missing))
