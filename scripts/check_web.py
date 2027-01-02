"""Shared web release checks. Add browser regressions specific to the change."""
from pathlib import Path
import os
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
env = os.environ.copy()
env['PYTHONPATH'] = os.pathsep.join(str(root / folder) for folder in ('.', 'backend', 'tests'))
python = (sys.executable, '-B')
for command in [
    (*python, 'scripts/audit.py'),
    ('npm', 'run', 'build:web'),
    (*python, 'build_shell.py', '--check'),
    (*python, 'build_anatomy.py', '--check'),
    (*python, 'ui/check.py'),
    (*python, 'manual/test_manual.py'),
    ('node', 'tests/test_axo_manual.cjs'),
    ('node', 'tests/test_navigation_routes_browser.cjs'),
    ('node', 'tests/test_axo_training_cards_browser.cjs'),
    ('node', 'tests/test_axo_plan_dates_browser.cjs'),
    ('node', 'tests/test_axo_actions_browser.cjs'),
    ('node', 'tests/test_axo_settings_browser.cjs'),
    ('node', 'tests/test_axo_guided_drafts_browser.cjs'),
    (*python, 'build_group_proposals.py', '--check'),
    (*python, 'build_classification.py', '--check'),
    (*python, 'build_exercise_descriptions.py', '--check'),
    (*python, '-m', 'unittest', 'test_exercise_identity', 'test_guidance_backend', 'test_movement_guidance', 'test_axo_help_publication', 'test_axo_tool_selection', 'test_axo_key_cache', 'test_static_delivery', 'test_direct_update', 'test_backend', 'test_accounts', 'test_presence', 'test_plan_sharing'),
    ('node', '--test', 'tests/test_axo_calendar.cjs', 'tests/test_exercise_identity.cjs', 'tests/test_collection_store.cjs', 'tests/test_axo_aliases.cjs', 'tests/test_mapping_aliases.cjs', 'tests/test_import_aliases.cjs', 'tests/test_guidance.cjs', 'tests/test_exercise_identity_lookups.cjs', 'tests/test_direct_update.cjs', 'tests/test_updates.cjs', 'tests/test_store_http.cjs'),
]:
    subprocess.run(command, cwd=root, env=env, check=True)
