"""Preview or explicitly apply curated parent links to existing imported variants.

No sessions, source rows, comparison consent or accepted mappings are changed.
Batch parent/body-region metadata and version guards are kept consistent.
Explicit null means the user removed the link and is never overwritten.
"""
import argparse,json
from pathlib import Path
from database import Database,validate_entity,encode,now_iso
from import_matcher import normalize

def plan(exercises):
 catalogue=json.loads((Path(__file__).parent/'static/import-catalogue.json').read_text())
 rules={r['create']['name']:r for r in catalogue['strong_matching'] if r.get('create',{}).get('muscle_parent_id')}
 result=[]
 for e in exercises:
  source=e.get('import_source') or {};rule=rules.get(e['name'])
  if 'muscle_parent_id' in e or e.get('archived') or source.get('status')!='create' or not rule:continue
  if normalize(source.get('source_name','')) not in {normalize(a) for a in rule['aliases']}:continue
  child=dict(e);child['muscle_parent_id']=rule['create']['muscle_parent_id']
  if child['body_part']=='Other':child['body_part']=rule['create']['body_part']
  result.append((e,child))
 return result

def apply(db):
 with db.connect() as con:
  con.execute('BEGIN IMMEDIATE')
  changes=plan([json.loads(r[0]) for r in con.execute('SELECT snapshot FROM exercises')])
  receipt=[]
  batches={r[0]:json.loads(r[1]) for r in con.execute("SELECT id,snapshot FROM history_imports")}
  batch_before={}
  for before,after in changes:
   clean=validate_entity('exercise',after);clean.update(version=before['version']+1,updated_at=now_iso())
   db._write(con,'exercise',clean)
   bid=(clean.get('import_source') or {}).get('batch_id');batch=batches.get(bid)
   if batch and batch.get('exercise_versions',{}).get(clean['id'])==before['version']:
    if bid not in batch_before:batch_before[bid]=json.loads(encode(batch))
    for decision in batch['decisions'].values():
     if decision.get('action')=='create' and decision.get('name')==clean['name']:
      decision['muscle_parent_id']=clean['muscle_parent_id'];decision['body_part']=clean['body_part']
    batch['exercise_versions'][clean['id']]=clean['version']
   receipt.append({'id':clean['id'],'name':clean['name'],'parent':clean['muscle_parent_id'],'before':before,'after':clean})
  for bid,before in batch_before.items():
   batch=batches[bid];batch['decision_history']=batch.get('decision_history',[])+[{'at':now_iso(),'options':before['options'],'decisions':before['decisions'],'overrides':before['overrides']}]
   batch.update(version=before['version']+1,updated_at=now_iso())
   con.execute('UPDATE history_imports SET snapshot=?,updated_at=? WHERE id=?',(encode(batch),batch['updated_at'],bid))
   receipt.append({'batch_id':bid,'before':before,'after':batch})
 return receipt

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--db',type=Path,required=True);parser.add_argument('--apply',action='store_true');parser.add_argument('--receipt',type=Path);args=parser.parse_args()
 if args.apply and not args.receipt:parser.error('--apply requires --receipt; take a consistent database backup first')
 if not args.db.is_file():parser.error('Choose an existing database')
 if args.receipt and args.receipt.exists():parser.error('Choose a new receipt path')
 if not args.apply:
  import sqlite3
  with sqlite3.connect('file:'+str(args.db.resolve())+'?mode=ro',uri=True) as con:changes=plan([json.loads(r[0]) for r in con.execute('SELECT snapshot FROM exercises')])
  print(json.dumps([{'id':a['id'],'name':a['name'],'parent':b['muscle_parent_id']} for a,b in changes],indent=2));return
 db=Database(args.db);receipt=apply(db);args.receipt.write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+'\n');print(json.dumps({'updated_exercises':sum('id' in r for r in receipt),'updated_batches':sum('batch_id' in r for r in receipt),'receipt':str(args.receipt)}))

if __name__=='__main__':main()
