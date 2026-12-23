"""Independent exercise browsing classifications; no muscle or history inference."""
import json
from pathlib import Path
CATALOGUE=json.loads((Path(__file__).parent/'attribution/disciplines.json').read_text())
DEFINITIONS={d['id']:d for d in CATALOGUE['definitions']}

def validate_fields(value):
 if 'disciplines' not in value:
  if 'discipline_roles' in value:raise ValueError('Choose disciplines together with their roles')
  return {}
 selected=value['disciplines'];roles=value.get('discipline_roles')
 if selected is None:
  if roles not in (None,{}):raise ValueError('Catalogue defaults cannot have separate custom discipline roles')
  return {'disciplines':None,'discipline_roles':None}
 if not isinstance(selected,list) or len(selected)>len(DEFINITIONS) or any(not isinstance(x,str) or x not in DEFINITIONS for x in selected) or len(set(selected))!=len(selected):raise ValueError('Choose each known training discipline at most once')
 if roles is None:roles={}
 if not isinstance(roles,dict) or any(k not in selected or not isinstance(v,str) or v not in DEFINITIONS[k]['roles'] for k,v in roles.items()):raise ValueError('Choose a valid role for a selected training discipline')
 return {'disciplines':[k for k in DEFINITIONS if k in selected],'discipline_roles':{k:roles[k] for k in DEFINITIONS if k in roles}}
