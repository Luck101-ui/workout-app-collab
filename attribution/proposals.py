"""Validated, versioned proposals. Loading never assigns them to exercises."""
import json
from pathlib import Path
from .catalogue import load_catalogue


def load_proposals():
    data = json.loads(Path(__file__).with_name('proposals.json').read_text())
    catalogue = load_catalogue()
    assert data['schema_version'] == 1 and data['version'] == '1.0.0'
    assert all(data[k] == catalogue[k] for k in ('catalogue_id', 'catalogue_version'))
    targets = catalogue['profile']['targets']
    allowed = {t['entity_id'] for t in targets} | {t.get('fallback_entity_id') for t in targets}
    allowed.discard(None)
    for profile in data['profiles'].values():
        ids = [r['target_id'] for r in profile['roles']]
        assert ids and len(ids) == len(set(ids)) and set(ids) <= allowed
        assert all(r['role'] in {'direct', 'assisting'} for r in profile['roles'])
        assert not any(t['entity_id'] in ids and t.get('fallback_entity_id') in ids for t in targets)
        assert all(profile.get(k) for k in ('label', 'basis', 'assumptions', 'limits', 'sources'))
        assert set(profile['sources']) <= data['sources'].keys()
    assert all(s['url'].startswith('https://') for s in data['sources'].values())
    for entry in data['exercises'].values():
        assert entry['name']
        assert entry['profile_id'] in data['profiles'] or (entry['profile_id'] is None and entry['needs_detail'])
    return data


def proposal_roles(data, reference):
    """Return the original immutable roles for a valid proposal reference."""
    if reference.get('version') != data['version']:
        return None
    entry = data['exercises'].get(reference.get('id'))
    profile = data['profiles'].get(entry['profile_id']) if entry else None
    return profile['roles'] if profile else None
