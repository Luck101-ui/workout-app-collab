"""Static interaction inventory: declarations + helper literals + UI handler alternatives."""
import re
from collections import defaultdict
from pathlib import Path
SKIP_FILES={'manual-data.js','manual-reader.js'}
META={'focus-action','focus','id','key','context','field','ex','set','ex-id','set-id','import-row','row-field','source','target','help-id','help-context','action','setting','weekly-action','plan-action','import-action','alpha','active','basic-key','chart','equipment-id','help-copy','help-topic','kind','name','setup-key','template','theme','theme-card','theme-status'}
SOURCE_FAMILY={'group-modules-ui.js':('action','groups-module-'),'workout-jam.js':('action','share-together-jam-'),'train-together.js':('action','share-together-'),'record-book-ui.js':('needs',''),'needs-widgets.js':('needs',''),'nutrition-ui.js':('action','nutrition-'),'focus-widgets.js':('focus',''),'setup-preview.js':('action','onboarding-v2-'),'weekly-ui.js':('weekly',''),'planner-ui.js':('plan',''),'import-ui.js':('import',''),'onboarding.js':('action','onboarding-'),'library-browser.js':('action','library-browser-'),'dashboard-browser.js':('action','dashboard-browser-'),'dashboard-presets.js':('action','dashboard-preset-')}
def camel(value):return re.sub(r'-([a-z])',lambda m:m[1].upper(),value)
def inventory(root):
    rows=defaultdict(set)
    def add(key,p,offset): rows[key].add(f'static/{p.relative_to(root).as_posix()}:{p.read_text().count(chr(10),0,offset)+1}')
    for p in sorted(root.rglob('*.js')):
        if any(v in p.parts for v in ('releases','vendor')) or p.name in SKIP_FILES:continue
        source=p.read_text();family,prefix=SOURCE_FAMILY.get(p.name,('action',''))
        # These helpers emit actual controls; their static arguments are the action identities.
        for m in re.finditer(r'\b(?:button|iconButton|btn|ib|b|ic)\(\s*[\'\"]([\w-]+)[\'\"]',source):add(family+'.'+prefix+m[1],p,m.start())
        for attr,fam in [('focus-action','focus'),('action','action'),('weekly-action','weekly'),('plan-action','plan'),('import-action','import'),('setting','setting'),('alpha','alpha')]:
            for m in re.finditer(r'data-'+attr+r'=["\']([\w.-]+)["\']',source):add(fam+'.'+m[1],p,m.start())
        if p.name=='focus-widgets.js':
            for m in re.finditer(r"\baction\(['\"]([\w-]+)['\"]",source):add('focus.'+m[1],p,m.start())
            for m in re.finditer(r"\bselect\(['\"]([\w-]+)['\"]",source):add('attribute.focusSetting.'+m[1],p,m.start())
        # Menu arrays and ternaries may hide the emitted literal from helper parsing.
        if p.name in {'app.js','groups-ui.js','friend-profile.js','mapping-ui.js','planner-ui.js','weekly-ui.js','library-browser.js','import-ui.js','onboarding.js','dashboard-browser.js'}:
            for m in re.finditer(r'case [\'\"]([\w-]+)[\'\"]|(?<![\w.])(?:action|a)===[\'\"]([\w-]+)[\'\"]',source):
                name=m[1] or m[2]
                # Prefixed helpers use unprefixed local handlers.
                add(family+'.'+(prefix if not name.startswith(prefix) else '')+name,p,m.start())
        for m in re.finditer(r'<(?:input|select|textarea|button|summary|a|canvas)\b[^>]*>',source):
            tag=m[0]
            name=re.search(r'\bname=["\']([\w.-]+)["\']',tag)
            if name:add('attribute.name.'+name[1],p,m.start())
            for a in re.finditer(r'\bdata-([\w-]+)(?:=["\']([^"\']*)["\'])?',tag):
                key,value=a[1],a[2]
                if key in META:continue
                key=camel(key)
                variant=value if value and re.fullmatch(r'[\w.-]+',value) else ''
                add('attribute.'+key+('.'+variant if variant else ''),p,m.start())
        for m in re.finditer(r'<form\b[^>]*\bid=["\']([\w-]+)["\']',source):add('form.'+m[1],p,m.start())
        # ID-only form controls and reusable data-attribute control constructors.
        for m in re.finditer(r'<(?:input|select|textarea)\b[^>]*>',source):
            if re.search(r'\b(?:data-[\w-]+|name)=',m[0]):continue
            ident=re.search(r'\bid=["\']([\w-]+)["\']',m[0])
            if ident:add('attribute.id.'+ident[1],p,m.start())
        for m in re.finditer(r'\bcontrol\([`\'\"]data-([\w-]+)',source):add('attribute.'+camel(m[1]),p,m.start())
        # Dynamic import controls are generated through attr()/select(); record each field.
        if p.name=='import-ui.js':
            for m in re.finditer(r'\b(?:attr|select)\([\'\"]([\w-]+)[\'\"]',source):add('attribute.importField.'+m[1],p,m.start())
    return {key:sorted(values) for key,values in sorted(rows.items())}
def resolve(key,by_id,overrides):
    if key in by_id:return key,'not-currently-exposed' if by_id[key].get('availability') else 'self-evident' if by_id[key]['help'] is False else 'covered'
    if key in overrides:return overrides[key]['entry'],overrides[key]['disposition']
    parts=key.split('.')
    while len(parts)>2:
        parts.pop();base='.'.join(parts)
        if base in by_id:return base,'shared'
    return None,'needs-review'
def ledger(rows,entries,overrides):
    by_id={e['id']:e for e in entries};missing=[];counts=defaultdict(int)
    lines=['# Interaction coverage inventory','','Generated by `build_manual.py`; edit the linked canonical entry, not this table.','','This source review inventories static control identities, including reusable helpers and handler alternatives. It is not a claim that every runtime state or physical-device gesture was exercised. Repeated records and dynamically generated values share the listed function entry. Every identity below has an explicit disposition.','','| Control identity | Disposition | Manual entry | Source |','|---|---|---|---|']
    for key,paths in rows.items():
        entry,status=resolve(key,by_id,overrides);counts[status]+=1
        if not entry or entry not in by_id:missing.append(key)
        target=f'[{entry}](entries/{entry}.md)' if entry else 'Missing'
        lines.append(f'| `{key}` | {status} | {target} | '+', '.join(f'`{p}`' for p in paths)+' |')
    lines[4:4]=[f'{len(rows)} interaction identities; '+', '.join(f'{v} {k}' for k,v in sorted(counts.items()))+'.','']
    return '\n'.join(lines)+'\n',missing,dict(counts)
