"""Compile shared routes into the reader and the existing content-only guide contract."""
import json
import re

IDENTIFIER = re.compile(r'[a-z][a-z0-9-]*')
TOKEN = re.compile(r'\{\{(steps|path|parent|label):([a-z][a-z0-9-]*)\}\}')
SHORTCUTS = {'dashboard', 'layout', 'accessibility', 'tracking', 'history', 'style'}


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f'Duplicate navigation key: {key}')
        result[key] = value
    return result


def valid_text(field, value):
    if not isinstance(value, str) or not value.strip():
        return False
    if field in ('step', 'name'):
        value = value.replace('{label}', '')
    if field == 'requires':
        value = TOKEN.sub('', value) if '{{steps:' not in value else value
    return not re.search(r'[{}<>\n]', value)


class Navigation:
    def __init__(self, folder):
        self.controls = json.loads((folder / 'navigation.json').read_text(), object_pairs_hook=unique)
        self.bank = json.loads((folder / 'axo-catalogue.json').read_text(), object_pairs_hook=unique)
        self.routes = {}
        self.sections = {}
        self.used = set()
        self.destinations = {}
        for key, node in self.controls.items():
            allowed = {'label', 'selector', 'name', 'parent', 'requires', 'step', 'shortcut', 'join'}
            if (not IDENTIFIER.fullmatch(key) or not isinstance(node, dict) or set(node) - allowed
                    or not {'label', 'selector'} <= node.keys()
                    or not all(valid_text(k, v) for k, v in node.items())):
                raise ValueError(f'Invalid navigation control: {key}')
            if node.get('join', 'next') != 'next':
                raise ValueError(f'Invalid navigation grouping: {key}')
            if 'shortcut' in node and node['shortcut'] not in SHORTCUTS:
                raise ValueError(f'Invalid navigation shortcut: {key}')
        for key in self.controls:
            path = []
            current = key
            while current:
                if current in path:
                    raise ValueError(f'Navigation cycle at {current}')
                if current not in self.controls:
                    raise ValueError(f'Unknown parent {current} for {key}')
                path.insert(0, current)
                current = self.controls[current].get('parent')
            self.routes[key] = path

    def route(self, key):
        if key not in self.routes:
            raise ValueError(f'Unknown navigation route: {key}')
        self.used.update(self.routes[key])
        return [self.controls[item] for item in self.routes[key]]

    def expand(self, text):
        def substitute(match):
            kind, key = match.groups()
            nodes = self.route(key)
            if kind == 'label':
                return nodes[-1]['label']
            if kind == 'parent':
                if len(nodes) < 2:
                    raise ValueError(f'No parent for {key}')
                return ' → '.join(n['label'] for n in nodes[:-1])
            if kind == 'path':
                return ' → '.join(n['label'] for n in nodes)
            result = ''
            for node in nodes:
                result += node.get('step', 'Tap {label}.').format(label=node['label'])
                result += ' ' if node.get('join') else '\n\n'
            return result.strip()
        value = TOKEN.sub(substitute, text)
        if '{{' in value or '}}' in value:
            raise ValueError(f'Malformed navigation reference in {text[:80]}')
        return value

    def section(self, meta, heading, text):
        # Store the shared copy before adding the prerequisite. Chat shows it separately.
        steps = [key for kind, key in TOKEN.findall(text) if kind == 'steps']
        content = self.expand(text)
        if not steps:
            return content
        key = steps[0]
        pair = meta['id'], key
        if len(steps) != 1 or pair in self.sections or meta.get('aliasOf'):
            raise ValueError(f'Ambiguous navigation section: {pair}')
        requires = ' '.join(self.expand(n['requires']) for n in self.route(key) if 'requires' in n)
        self.sections[pair] = (heading, content, requires)
        return requires + '\n\n' + content if requires else content

    def finish(self):
        for topic in self.bank['topics']:
            for field in ('shortAnswer', 'where', 'how', 'missing', 'requires'):
                if field in topic:
                    topic[field] = self.expand(topic[field])
            if 'route' not in topic:
                continue
            key = topic.pop('route')
            pair = topic['entry'], key
            if pair not in self.sections:
                raise ValueError(f'Missing manual steps for {pair}')
            if {'where', 'how', 'requires'} & topic.keys():
                raise ValueError(f'Duplicate route instructions for {pair}')
            _, text, requires = self.sections[pair]
            topic['where'] = self.expand('{{path:' + key + '}}')
            topic['how'] = '\n'.join(text.replace('**', '').split('\n\n'))
            if requires:
                topic['requires'] = requires
            for node in reversed(self.route(key)):
                if 'shortcut' in node:
                    label = node['label']
                    if node['shortcut'] == 'dashboard':
                        label = self.controls[self.routes[key][0]]['label'] + ' ' + label.lower()
                    self.destinations[topic['id']] = ['Open ' + label, node['shortcut']]
                    break
        unused = set(self.controls) - self.used
        if unused:
            raise ValueError(f'Unused navigation controls: {sorted(unused)}')

    def public(self):
        # Selectors and test fixture names have no role in the app or downloadable guide.
        return {'labels': {k: n['label'] for k, n in self.controls.items()},
                'destinations': self.destinations,
                'sections': {key: heading for (entry, key), (heading, _, _) in self.sections.items()
                             if entry == 'screen.axo'}}
