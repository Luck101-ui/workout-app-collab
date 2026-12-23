"""Validate UI ownership/contracts and generate an agent-readable usage inventory.

This is a literal source audit, not a JavaScript/CSS parser or runtime reachability
proof. Dynamic classes and geometry still require the listed browser checks.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SKIP = {'vendor', 'releases'}


def dump(value):
    return json.dumps(value, indent=2, sort_keys=True) + '\n'


def sources(root, suffixes):
    return sorted(p for p in (root / 'static').rglob('*')
                  if p.suffix in suffixes and not SKIP.intersection(p.parts)
                  and p.name not in {'manual-data.js', 'ui-contracts.js'})


def css_classes(root):
    result = defaultdict(list)
    for path in sources(root, {'.css'}):
        source = re.sub(r'/\*.*?\*/', '', path.read_text(), flags=re.S)
        for selector in re.findall(r'(?:^|[{}])\s*([^{}]+)\{', source):
            selector = re.sub(r'\[[^\]]*\]', '', selector)
            for name in set(re.findall(r'\.(-?[_a-zA-Z]+[_a-zA-Z0-9-]*)', selector)):
                result[name].append(str(path.relative_to(root)))
    return {key: sorted(set(value)) for key, value in sorted(result.items())}


def legacy_markup(root):
    result = {}
    for path in sources(root, {'.js', '.html'}):
        if path.name == 'ui-components.js':
            continue
        source = path.read_text()
        patterns = {'button': r'<button\b[^>]*>',
                    'sheet': r'<section\b[^>]*class=["\'][^"\']*\b(?:sheet|planner-modal)\b[^>]*>'}
        for kind, pattern in patterns.items():
            for match in re.finditer(pattern, source):
                markup = re.sub(r'\s+', ' ', match[0]).strip()
                digest = hashlib.sha256(markup.encode()).hexdigest()[:20]
                key = f'{path.relative_to(root)}:{kind}:{digest}'
                if key not in result:
                    result[key] = {'path': str(path.relative_to(root)), 'kind': kind,
                                   'markup': markup, 'count': 0}
                result[key]['count'] += 1
    return result


def contracts_source(registry):
    data = json.dumps(registry['runtime'], separators=(',', ':'))
    return ('/* Generated from ui/registry.json by ui/audit.py. */\n'
            '(()=>{const freeze=v=>{Object.values(v).forEach(x=>{if(x&&typeof x==="object")freeze(x);});return Object.freeze(v);};'
            'window.WorkoutUIContracts=freeze(' + data + ');})();\n')


def audit(root):
    registry = json.loads((root / 'ui/registry.json').read_text())
    owners = json.loads((root / 'ui/classes.json').read_text())
    exceptions = json.loads((root / 'ui/legacy-markup.json').read_text())
    errors = []
    components = registry['components']
    ids = [c['id'] for c in components]
    if len(ids) != len(set(ids)) or registry.get('schemaVersion') != 1:
        errors.append('Invalid registry schema or duplicate component IDs')
    for c in components:
        if c['status'] not in {'enforced', 'catalogued', 'legacy'} or not c.get('contract'):
            errors.append('Missing component status/contract: ' + c['id'])
        for name in c['sources'] + c['tests']:
            p = root / name
            if not p.is_file() or not p.resolve().is_relative_to(root.resolve()):
                errors.append('Missing/unsafe component reference: ' + name)
    classes = css_classes(root)
    for name in sorted(set(classes) - set(owners)):
        errors.append('Unowned CSS class: ' + name + '; register it in ui/classes.json')
    for name in sorted(set(owners) - set(classes)):
        errors.append('Retired CSS class still registered: ' + name)
    for name, owner in owners.items():
        if owner not in ids:
            errors.append('Unknown class owner: ' + name + ' -> ' + owner)
    for c in components:
        for name in c['classes']:
            if owners.get(name) != c['id']:
                errors.append('Component class ownership mismatch: ' + c['id'] + ' / ' + name)
    for group in ('adapters', 'sheetAdapters'):
        for name, declaration in registry[group].items():
            if declaration not in (root / name).read_text():
                errors.append('Shared renderer adapter changed: ' + name + ' (' + group + ')')
    runtime = registry['runtime']
    for value in list(runtime['button']['variants'].values()) + runtime['button']['modifiers']:
        for name in value.split():
            if name not in classes:
                errors.append('Button contract references unknown class: ' + name)
    for variant, shape in runtime['sheet']['variants'].items():
        for key in ('overlay', 'panel', 'handle', 'heading', 'body', 'footer'):
            if shape[key] not in classes:
                errors.append('Sheet contract references unknown class: ' + shape[key])
        if shape['namespace'] not in runtime['button']['namespaces'] or shape['headingTag'] not in {'div','header'} or shape['footerTag'] not in {'div','footer'}:
            errors.append('Invalid sheet contract: ' + variant)
    current = legacy_markup(root)
    for key, value in current.items():
        old = exceptions.get(key)
        if not old or old.get('count', 0) < value['count'] or not old.get('reason'):
            errors.append('Unreviewed legacy markup: ' + key + '; use WorkoutUI or document a specific exception')
    for key in exceptions.keys() - current.keys():
        errors.append('Remove retired legacy markup exception: ' + key)
    for key in current.keys() & exceptions.keys():
        if current[key]['count'] != exceptions[key]['count']:
            errors.append('Update retired legacy markup count: ' + key)
    if errors:
        raise ValueError('\n'.join(errors))
    uses = defaultdict(set)
    tokens = defaultdict(set)
    for path in sources(root, {'.js', '.html', '.css'}):
        source = path.read_text()
        relative = str(path.relative_to(root))
        # Candidate literal references, including selectors/conditional class strings.
        for name in set(re.findall(r'(?<![\w-])([_a-zA-Z][\w-]*)', source)) & classes.keys():
            uses[name].add(relative)
        for token in set(re.findall(r'--[a-zA-Z][\w-]*', source)):
            tokens[token].add(relative)
    inventory = {
        'schemaVersion': 1,
        'scope': 'Literal CSS definitions and candidate references in authored JS/HTML/CSS; excludes generated releases/vendor code. Not runtime reachability.',
        'components': {c['id']: {**c, 'consumers': sorted(set().union(*(uses[name] for name in owners if owners[name] == c['id']))),
                                'classCount': sum(v == c['id'] for v in owners.values())} for c in components},
        'classes': {name: {'owner': owners[name], 'definitions': definitions,
                           'references': sorted(uses[name])} for name, definitions in classes.items()},
        'tokens': {key: sorted(paths) for key, paths in sorted(tokens.items())},
        'legacyMarkupCount': sum(v['count'] for v in current.values()),
        'legacyExceptions': len(current),
    }
    return registry, inventory


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Validate generated files without writing')
    parser.add_argument('--component', help='Print compact component context and test commands without writing')
    parser.add_argument('--root', type=Path, default=ROOT, help=argparse.SUPPRESS)
    args = parser.parse_args()
    try:
        registry, inventory = audit(args.root)
        if args.component:
            component = inventory['components'].get(args.component)
            if component is None:
                raise ValueError('Unknown component: ' + args.component)
            print(dump({**component, 'runtime': registry['runtime'].get(args.component.removeprefix('ui.'))}))
            return
        outputs = {'ui/inventory.json': dump(inventory), 'static/ui-contracts.js': contracts_source(registry)}
        for name, text in outputs.items():
            path = args.root / name
            if args.check:
                if not path.is_file() or path.read_text() != text:
                    raise ValueError('UI generated output drift: ' + name + '; run python3 -B ui/audit.py')
            else:
                path.write_text(text)
        print(f"UI: {len(registry['components'])} families, {len(inventory['classes'])} owned classes, {inventory['legacyMarkupCount']} explicit legacy markup occurrences; " + ('verified' if args.check else 'generated'))
    except (ValueError, KeyError, OSError) as error:
        parser.exit(1, str(error) + '\n')


if __name__ == '__main__':
    main()
