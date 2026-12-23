"""Read and validate the catalogue without connecting it to legacy muscle roles."""
import json
import re
from pathlib import Path


def validate_catalogue(data):
    def require(condition, message):
        if not condition:
            raise ValueError(message)

    require(data.get('schema_version') == 1, 'Unsupported schema_version')
    require(bool(re.fullmatch(r'\d+\.\d+\.\d+', data.get('catalogue_version', ''))), 'Invalid catalogue_version')
    rows = data['entities']
    require(isinstance(rows, list) and bool(rows), 'entities must be a nonempty list')
    nodes = {}
    for row in rows:
        key = row['id']
        require(bool(re.fullmatch(r'(muscle|region|collection)\.[a-z0-9_.]+', key)), 'Invalid entity ID')
        require(key not in nodes, 'Duplicate entity ID: '+key)
        require(row['kind'] == key.split('.')[0], 'ID/kind mismatch: '+key)
        require(isinstance(row.get('label'), str) and bool(row['label'].strip()), 'Missing label: '+key)
        nodes[key] = row
    graph = {key: [] for key in nodes}
    for key, row in nodes.items():
        if row['kind'] == 'collection':
            members = row.get('members', [])
            require(bool(members) and len(members) == len(set(members)), 'Empty/duplicate members: '+key)
            require(row.get('basis') in {'anatomical','functional'}, 'Missing collection basis')
            for member in members:
                require(member in nodes, 'Unknown collection member: '+member)
                graph[key].append(member)
        else:
            require('members' not in row, 'Only collections have members')
        parent = row.get('part_of')
        if row['kind'] == 'region':
            require(parent is not None, 'Region requires part_of')
        if parent is not None:
            require(parent in nodes and nodes[parent]['kind'] != 'collection', 'Invalid anatomical parent')
            graph[parent].append(key)
    visiting, visited = set(), set()
    def visit(key):
        require(key not in visiting, 'Cyclic anatomical/collection relationship')
        if key in visited:
            return
        visiting.add(key)
        for child in graph[key]:
            visit(child)
        visiting.remove(key)
        visited.add(key)
    for key in nodes:
        visit(key)
    profile = data['profile']
    active = set()
    for target in profile['targets']:
        key = target['entity_id']
        require(key in nodes and key not in active, 'Unknown/duplicate target: '+key)
        active.add(key)
        require(bool(target.get('display_group')), 'Missing display group')
        fallback = target.get('fallback_entity_id')
        if fallback is not None:
            ancestors, current = set(), nodes[key].get('part_of')
            while current:
                ancestors.add(current)
                current = nodes[current].get('part_of')
            require(fallback in ancestors, 'Fallback is not an anatomical ancestor')
    inactive = profile['inactive_entity_ids']
    require(len(inactive) == len(set(inactive)), 'Duplicate inactive entity')
    require(set(inactive) <= nodes.keys(), 'Unknown inactive entity')
    require(not active.intersection(inactive), 'Target is both active and inactive')
    return data


def load_catalogue(path=None):
    """Return a fresh validated document; callers cannot mutate a shared cache."""
    path = Path(path) if path is not None else Path(__file__).with_name('catalogue.json')
    return validate_catalogue(json.loads(path.read_text(encoding='utf-8')))


if __name__ == '__main__':
    catalogue = load_catalogue()
    print(f"{catalogue['catalogue_id']} {catalogue['catalogue_version']}: "
          f"{len(catalogue['entities'])} entities, {len(catalogue['profile']['targets'])} targets; valid")
