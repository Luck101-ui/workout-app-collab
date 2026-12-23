"""Recover only known immutable preset prescriptions for old weekly placements.

Library copies (including archived customizations) always take precedence. This
fallback never restores a deleted library item or fabricates a custom workout.
"""
import copy
import json
import re
from functools import lru_cache
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

ROOT = Path(__file__).parent


@lru_cache(maxsize=1)
def catalogue():
    packs = {}
    for path in sorted((ROOT / 'static/preset-packs').glob('v*/*.json')):
        pack = json.loads(path.read_text())
        packs[(pack['id'], pack['version'])] = pack
    seeds = {e['id']: e for e in json.loads((ROOT / 'seed_exercises.json').read_text())}
    return packs, seeds


def recover_preset(template_id):
    match = re.fullmatch(r'split-([a-z0-9-]+)-v([0-9]+)-(?:day|single)-([0-9]+)', template_id)
    if not match:
        return None
    packs, seeds = catalogue()
    pack = packs.get((match[1], int(match[2])))
    index = int(match[3])
    if not pack or index >= len(pack['days']):
        return None
    day = pack['days'][index]
    key = lambda suffix: str(uuid5(NAMESPACE_URL, template_id + ':' + suffix))
    exercises = []
    for i, spec in enumerate(day['exercises']):
        source = seeds.get(spec['key'])
        if source is None:
            return None
        exercise = {field: copy.deepcopy(source[field]) for field in
                    ('name', 'body_part', 'category', 'measurement', 'muscle_roles', 'muscle_attribution') if field in source}
        exercise.update(id=key(f'exercise:{i}'), exercise_id=source['id'],
                        notes=f"Working sets only. Warm up as needed. Choose your own load; keep {spec['rir']} reps in reserve.",
                        rest_seconds=spec['rest'], setup=None, superset_id=None,
                        sets=[{'id': key(f'exercise:{i}:set:{n}'), 'type': 'normal',
                               'weight': None, 'reps': None, 'duration': None, 'distance': None,
                               'effort': None, 'target_effort': {'scale': 'rir', 'value': spec['rir']},
                               'target_reps': {'min': spec['min'], 'max': spec['max']},
                               'setup': None, 'completed': False, 'completed_at': None}
                              for n in range(spec['sets'])])
        exercises.append(exercise)
    notes = '\n'.join([pack['name'], pack['description'], pack.get('guidance', ''), pack['progression'],
                       'Sources: ' + ' ; '.join(s['url'] for s in pack['sources'])])
    return {'id': template_id, 'name': day['name'], 'notes': notes, 'folder': '',
            'archived': False, 'pinned': False, 'exercises': exercises}
