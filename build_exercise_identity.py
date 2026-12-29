"""Validate the shared reference catalogue and bundle it for offline lookups."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from backend.catalogue_additions import ADDITION_IDS, normalised_name as lookup_key

ROOT = Path(__file__).resolve().parent
SEEDS = ROOT / 'database' / 'seeds'
REFERENCE = SEEDS / 'exercise_identity.json'
VERSIONS = SEEDS / 'exercise_identity_versions.json'
REVIEW = ROOT / 'database' / 'alias_sources.json'


def text(value):
    return (isinstance(value, str) and 0 < len(value) <= 200
            and value == value.strip() and value.isprintable())


def require(condition, message):
    if not condition:
        raise ValueError(message)


def validate(data, seeds):
    require(set(data) == {'schema', 'version', 'families', 'equipment', 'exercises', 'aliases'}
            and type(data['schema']) is int and data['schema'] == 1
            and type(data['version']) is int and 0 < data['version'] < 2**53,
            'Invalid exercise identity format or version')
    for key in ('families', 'equipment', 'exercises', 'aliases'):
        require(isinstance(data[key], list), 'Expected list for ' + key)
    for field, key in [('family_id', 'families'), ('equipment_id', 'equipment')]:
        ids = set()
        for row in data[key]:
            require(set(row) == {'id', 'label'} and text(row['label']) and text(row['id'])
                    and re.fullmatch('[a-z][a-z0-9_]*', row['id']) and row['id'] not in ids,
                    'Invalid or duplicate ' + key + ' entry')
            ids.add(row['id'])
        for row in data['exercises']:
            require(row.get(field) in ids, 'Unknown ' + field + ' for ' + str(row.get('id')))

    supplied = {e['id']: e for e in seeds}
    require(len(supplied) == len(seeds) == len(data['exercises']) > 0, 'Seed coverage mismatch')
    seen = set()
    # Display choices are unique across variants. Historical and broad terms
    # may point to multiple IDs. They cannot replace the ID for verification.
    displayed = {}
    for row in data['exercises']:
        ident = row['id']
        require(set(row) == {'id', 'family_id', 'name', 'equipment_id', 'category', 'measurement'}
                and ident not in seen and ident in supplied and text(row['name'])
                and all(row[k] == supplied[ident][k] for k in ('name', 'category', 'measurement')),
                'Duplicate or incompatible supplied exercise ' + ident)
        seen.add(ident)
        key = lookup_key(row['name'])
        require(key and key not in displayed, 'Duplicate canonical label ' + row['name'])
        displayed[key] = ident

    unique = set()
    for alias in data['aliases']:
        require(set(alias) == {'exercise_id', 'label', 'key', 'locale', 'scope', 'source'},
                'Unknown alias fields')
        ident, label, scope = alias['exercise_id'], alias['label'], alias['scope']
        require(ident in supplied and text(label) and text(alias['locale'])
                and scope in ('display', 'search', 'historical', 'import')
                and (text(alias['source']) or (scope != 'import' and alias['source'] == '')),
                'Invalid alias identity, label, scope or provenance')
        key = lookup_key(label)
        require(key and alias['key'] == key, 'Invalid alias lookup key for ' + label)
        pk = (ident, scope, alias['locale'], alias['source'], label)
        require(pk not in unique, 'Duplicate alias ' + label)
        unique.add(pk)
        if scope == 'display':
            require(displayed.setdefault(key, ident) == ident, 'Ambiguous display alias ' + label)


def validate_review(data, review):
    """Keep the attribution ledger out of runtime storage, with stable source IDs on the device."""
    require(review['edition'] == data['version'], 'Alias review and catalogue editions differ')
    sources = review['sources']
    require(set(sources) == {a['source'] for a in data['aliases']},
            'Missing or unused alias source')
    for key, source in sources.items():
        ref = source['reference']
        require(text(key) and text(source['term']) and text(source['note']) and
                (ref in ('database/seeds/exercise_identity_versions.json', 'frontend/static/import-catalogue.json')
                 or re.fullmatch(r'https://[^/\s]+/\S*', ref)), 'Invalid alias source ' + key)

    # A common abbreviation may be safe for search, even if one variant once
    # held the unqualified name. Only the original ID can use that history.
    public = {lookup_key(e['name']): {e['id']} for e in data['exercises']}
    displays = set()
    imports = set()
    for alias in data['aliases']:
        ident, key = alias['exercise_id'], alias['key']
        require(alias['locale'] == 'en', 'Review shared keys separately before adding a locale')
        if alias['scope'] == 'import':
            candidate = (alias['source'], key, ident)
            require(candidate not in imports, 'Duplicate import candidate ' + key)
            imports.add(candidate)
            continue
        require(alias['source'] != 'strong', 'Strong labels require import scope')
        ids = public.setdefault(key, set())
        require(ident not in ids, 'Repeated lookup key for the same exercise ' + key)
        ids.add(ident)
        if alias['scope'] == 'display':
            displays.add(key)
    shared = {key for key, ids in public.items() if len(ids) > 1}
    require(not shared & displays, 'Display label is also a candidate for another exercise')
    require(sorted(shared) == review['shared_keys'], 'Review changed shared alias keys')


def digest(data):
    stable = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(stable.encode()).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    data = json.loads(REFERENCE.read_text())
    seeds = json.loads((SEEDS / 'seed_exercises.json').read_text())
    validate(data, seeds)
    validate_review(data, json.loads(REVIEW.read_text()))
    additions = [e for e in seeds if e['id'] in ADDITION_IDS]
    require(len(additions) == len(ADDITION_IDS) == len(set(ADDITION_IDS)), 'Invalid catalogue additions')
    versions = json.loads(VERSIONS.read_text())
    require(list(versions) == [str(i) for i in range(1, len(versions) + 1)]
            and data['version'] == len(versions) and versions[str(data['version'])] == digest(data),
            'Catalogue changed. Increment version and append its digest before packaging.')
    packed = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    template = (ROOT / 'database' / 'exercise-identity.template.js').read_text()
    require(template.count('__CATALOGUE__') == 1, 'Missing catalogue placeholder')
    require(template.count('__ADDITIONS__') == 1, 'Missing additions placeholder')
    bundle = template.replace('__CATALOGUE__', packed).replace(
        '__ADDITIONS__', json.dumps(additions, ensure_ascii=False, separators=(',', ':')))
    target = ROOT / 'static' / 'exercise-identity.js'
    if args.check:
        require(target.read_text() == bundle, 'Rebuild exercise identity bundle')
    else:
        target.write_text(bundle)
    print(f"Exercise catalogue {data['version']} · {len(data['exercises'])} exercises, "
          f"{len(data['families'])} families, {len(data['equipment'])} equipment entries, "
          f"{len(data['aliases'])} aliases")


if __name__ == '__main__':
    main()
