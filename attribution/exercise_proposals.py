"""Validate independent exercise proposals and keep each evidence version addressable."""
import json
from pathlib import Path
from .portion_proposals import load_portion_data
from .catalogue import load_catalogue

P = Path(__file__).parent


def _validate(data, catalogue):
    assert data['schema_version'] == 2 and 'profiles' not in data
    assert all(data[k] == catalogue[k] for k in ('catalogue_id', 'catalogue_version', 'taxonomy_version'))
    allowed = {g['id'] for g in catalogue['groups']} | set(catalogue['specific_targets'])
    nodes = {n['id']: n for n in load_catalogue(P / 'review_catalogue.json')['entities']}

    def descendants(key, seen=None):
        if seen is None:
            seen = set()
        if key in seen:
            return seen
        seen.add(key)
        for child in nodes.get(key, {}).get('members', []):
            descendants(child, seen)
        for node in nodes.values():
            if node.get('part_of') == key:
                descendants(node['id'], seen)
        return seen

    for ident, proposal in data['exercises'].items():
        assert 'profile_id' not in proposal and proposal['name']
        ids = [r['target_id'] for r in proposal['roles']]
        assert len(ids) == len(set(ids)) and set(ids) <= allowed, ident
        assert set(proposal['justifications']) == set(proposal['assessments']) == set(ids)
        assert all(proposal['justifications'].values())
        for role in proposal['roles']:
            assert set(role) == {'target_id', 'role', 'volume'}
            assert role['role'] in {'direct', 'assisting', 'stabilizing'}
            assert role['volume'] in {'direct', 'indirect', 'none'}
        assert not any(g['id'] in ids and set(g['targets']) & set(ids) for g in catalogue['groups'])
        assert not any((descendants(key) - {key}) & set(ids) for key in ids)
        assert all(proposal.get(k) for k in ('basis', 'assumptions', 'exercise_note', 'limits', 'sources', 'reviewed_on'))
        assert ids or proposal.get('attention')
        assert set(proposal['sources']) <= data['sources'].keys()
        for assessment in proposal['assessments'].values():
            assert assessment['anatomy'] in {'high', 'moderate', 'low'}
            assert assessment['accounting'] in {'high', 'moderate', 'low'}
            assert assessment['basis'] and assessment['evidence_ids']
            assert set(assessment['evidence_ids']) <= data['sources'].keys()
    assert all(s['url'].startswith('https://') and s['label'] and s['kind'] and s['summary']
               for s in data['sources'].values())


def load_exercise_proposals():
    catalogue, previous = load_portion_data()
    base = json.loads((P / 'exercise_proposals_v3.json').read_text())
    assert base['version'] == '3.0.0'
    assert set(base['exercises']) == set(previous['exercises'])
    assert all(p['name'] == previous['exercises'][key]['name'] for key, p in base['exercises'].items())
    _validate(base, catalogue)
    # Additive evidence. Leave the original IDs, parent registry and role
    # definitions intact so old reviews and queued decisions still validate.
    extra = {k: base[k] for k in ('schema_version', 'catalogue_id', 'catalogue_version', 'taxonomy_version', 'policy')}
    extra.update(version='3.1.0', reviewed_on='2026-12-29', exercises={}, sources=dict(base['sources']))
    for filename in ('olympic.json', 'variants.json'):
        part = json.loads((P / 'guidance' / filename).read_text())
        for key in ('sources', 'exercises'):
            if extra[key].keys() & part[key].keys():
                raise ValueError(f'Duplicate {key} in {filename}')
            extra[key].update(part[key])
    if len(extra['exercises']) != 14 or base['exercises'].keys() & extra['exercises'].keys():
        raise ValueError('Expected fourteen distinct new exercise proposals')
    _validate(extra, catalogue)
    return {**base, 'supplement': extra}


def exercise_reference(data, ref):
    if isinstance(ref, dict) and isinstance(ref.get('id'), str):
        for edition in (data, data.get('supplement')):
            if edition and ref.get('version') == edition['version']:
                return edition['exercises'].get(ref['id'])
    return None
