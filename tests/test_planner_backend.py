"""Planner schema, rule validation, immutable targets and legacy-device fixtures."""
import copy
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from database import APIError, Database, encode, validate_entity
from test_backend import workout, mutation


def rule(**changes):
    return dict(volume_enabled=True, volume_min=8, volume_max=12,
                frequency_enabled=True, frequency=3, spacing_enabled=True,
                spacing_hours=48, effort_enabled=True, effort_scale='rir',
                effort_min=2, effort_max=3, **changes)


def phase(identifier='build', start='2026-11-16', end='2026-11-22'):
    return dict(id=identifier, name='Build', notes='', start_date=start,
                end_date=end, archived=False, rules={'chest': rule()})


def plan(day='2026-11-16'):
    entry = copy.deepcopy(workout()['exercises'][0])
    entry['muscle_roles'] = [{'muscle': 'chest', 'role': 'direct'}, {'muscle': 'triceps', 'role': 'assisting'}]
    for item in entry['sets']:
        item.update(completed=False, completed_at=None, effort=None,
                    target_effort={'scale': 'rir', 'value': 2}, target_reps={'min': 8, 'max': 10})
    return dict(id='plan-'+day, date=day, time='18:00', utc_offset_minutes=480,
                name='Monday', notes='', archived=False, exercises=[entry])


def planned_session():
    record = workout()
    record.update(source_plan_id='plan-2026-11-16', plan_snapshot={'plan': plan(), 'phase': phase()})
    return record


class PlannerBackendTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='workout-planning-')
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'db.sqlite3'
        self.db = Database(self.path, seed_path=False)

    def save(self, kind, entity, base=0, op=None):
        return self.db.mutate(mutation(entity, kind, base=base, op=op or kind+'-'+str(base)))['entity']

    def test_plan_and_phase_roundtrip_replay_conflict_and_export(self):
        saved_phase = self.save('phase', phase())
        request = mutation(plan(), 'plan', op='plan-first')
        reply = self.db.mutate(request)
        self.assertEqual(self.db.mutate(request), dict(entity=reply['entity'], replayed=True))
        saved = reply['entity']
        self.assertEqual(saved['exercises'][0]['sets'][0]['target_reps'], {'min': 8, 'max': 10})
        changed = copy.deepcopy(saved)
        changed['time'] = None
        self.save('plan', changed, base=1)
        with self.assertRaises(APIError) as caught:
            self.save('plan', changed, base=1, op='stale')
        self.assertEqual(caught.exception.status, 409)
        exported = self.db.export()
        self.assertEqual(exported['phases'], [saved_phase])
        self.assertIsNone(exported['plans'][0]['time'])
        self.assertEqual(Database(self.path, seed_path=False).state(), self.db.state())

    def test_invalid_dates_times_ids_offsets_and_reps_leave_no_rows(self):
        cases = [('date', '2026-02-30'), ('date', '2026-2-01'), ('id', 'unrelated'),
                 ('time', '24:00'), ('time', '6:00'), ('time', ''), ('time', 1800),
                 ('utc_offset_minutes', 841), ('utc_offset_minutes', -841), ('utc_offset_minutes', True)]
        for key, value in cases:
            item = plan()
            item[key] = value
            with self.subTest(key=key, value=value), self.assertRaises(APIError):
                self.save('plan', item)
        for value in ({'min': 0, 'max': 2}, {'min': 9, 'max': 8}, {'min': 8.5, 'max': 10}, {'min': 8}, '8-10', {'min': 8, 'max': 10, 'extra': 1}):
            item = plan()
            item['exercises'][0]['sets'][0]['target_reps'] = value
            with self.subTest(target=value), self.assertRaises(APIError):
                self.save('plan', item)
        self.assertEqual(self.db.state()['plans'], [])

    def test_plans_reject_actuals_and_completed_sets(self):
        for field, value in [('effort', {'scale': 'rir', 'value': 0}), ('completed', True), ('completed_at', '2026-11-16T10:00:00Z')]:
            item = plan()
            item['exercises'][0]['sets'][0][field] = value
            with self.subTest(field=field), self.assertRaises(APIError):
                self.save('plan', item)

    def test_invalid_roles_unknown_duplicate_and_stimulus_rejected(self):
        bad = [[{'muscle': 'unknown', 'role': 'direct'}],
               [{'muscle': 'chest', 'role': 'secondary'}],
               [{'muscle': 'chest', 'role': 'direct'}, {'muscle': 'chest', 'role': 'assisting'}],
               {'chest': 'direct'}, [{'muscle': 'chest', 'role': 'direct', 'factor': 0.5}]]
        for value in bad:
            item = plan()
            item['exercises'][0]['muscle_roles'] = value
            with self.subTest(roles=value), self.assertRaises(APIError):
                self.save('plan', item)
        item = plan()
        item['exercises'][0]['muscle_roles'] = []
        self.assertEqual(self.save('plan', item)['exercises'][0]['muscle_roles'], [])

    def test_invalid_rules_rejected_and_rir_zero_allowed(self):
        cases = [('volume_min', -1), ('volume_max', 7), ('frequency', 8), ('frequency', 1.5),
                 ('spacing_hours', float('inf')), ('spacing_hours', None), ('spacing_hours', 721),
                 ('effort_scale', 'RPE'), ('effort_min', 2.25), ('effort_max', 1), ('volume_enabled', 1)]
        for key, value in cases:
            item = phase()
            item['rules']['chest'][key] = value
            with self.subTest(key=key), self.assertRaises(APIError):
                self.save('phase', item)
        item = phase()
        item['rules']['chest'].update(effort_min=0, effort_max=0.5)
        self.assertEqual(self.save('phase', item)['rules']['chest']['effort_min'], 0)
        item = phase('other')
        item['rules'] = {'invented': rule()}
        with self.assertRaises(APIError):
            self.save('phase', item, op='unknown-muscle')

    def test_phase_overlap_rejected_inclusive_dates_archive_allows_replacement(self):
        build = self.save('phase', phase())
        for start, end in [('2026-11-22', '2026-11-29'), ('2026-11-01', '2026-12-01'), ('2026-11-18', '2026-11-19')]:
            with self.subTest(start=start), self.assertRaises(APIError):
                self.save('phase', phase('overlap', start, end), op='overlap-'+start)
        self.save('phase', phase('deload', '2026-11-23', '2026-11-29'), op='deload')
        build['archived'] = True
        self.save('phase', build, base=1)
        self.save('phase', phase('replacement'), op='replacement')
        self.assertEqual(len(self.db.state()['phases']), 3)

    def test_original_plan_and_phase_snapshot_cannot_change(self):
        first = self.save('session', planned_session())
        changed = copy.deepcopy(first)
        changed['plan_snapshot']['plan']['exercises'][0]['sets'][0]['target_effort']['value'] = 4
        with self.assertRaisesRegex(APIError, 'cannot be changed'):
            self.save('session', changed, base=1, op='tamper-plan')
        changed = copy.deepcopy(first)
        changed['plan_snapshot']['phase']['rules']['chest']['frequency'] = 1
        with self.assertRaisesRegex(APIError, 'cannot be changed'):
            self.save('session', changed, base=1, op='tamper-rule')
        changed = copy.deepcopy(first)
        changed.update(source_plan_id=None, plan_snapshot=None)
        with self.assertRaisesRegex(APIError, 'cannot be changed'):
            self.save('session', changed, base=1, op='clear-source')
        legacy = copy.deepcopy(first)
        legacy.pop('source_plan_id')
        legacy.pop('plan_snapshot')
        legacy['notes'] = 'Old client changed notes'
        saved = self.save('session', legacy, base=1)
        self.assertEqual(saved['plan_snapshot'], first['plan_snapshot'])
        self.assertEqual(saved['source_plan_id'], first['source_plan_id'])
        partial_omission = copy.deepcopy(saved)
        partial_omission.pop('source_plan_id')
        saved_again = self.save('session', partial_omission, base=2)
        self.assertEqual(saved_again['source_plan_id'], first['source_plan_id'])

    def test_new_session_source_and_snapshot_must_match(self):
        for source, snapshot in [('plan-2026-11-16', None), ('plan-2026-11-17', {'plan': plan(), 'phase': phase()}), (None, {'plan': plan(), 'phase': phase()})]:
            item = workout()
            item.update(source_plan_id=source, plan_snapshot=snapshot)
            with self.subTest(source=source), self.assertRaises(APIError):
                self.save('session', item)
        item = planned_session()
        item['plan_snapshot']['phase']['start_date'] = '2026-11-17'
        with self.assertRaises(APIError):
            self.save('session', item)

    def test_old_clients_preserve_roles_and_reps_only_for_stable_ids(self):
        item = planned_session()
        item['exercises'][0]['muscle_roles'] = [{'muscle': 'chest', 'role': 'direct'}]
        item['exercises'][0]['sets'][0]['target_reps'] = {'min': 8, 'max': 10}
        first = self.save('session', item)
        legacy = copy.deepcopy(first)
        legacy['exercises'][0].pop('muscle_roles')
        legacy['exercises'][0]['sets'][0].pop('target_reps')
        saved = self.save('session', legacy, base=1)
        self.assertEqual(saved['exercises'][0]['muscle_roles'], item['exercises'][0]['muscle_roles'])
        self.assertEqual(saved['exercises'][0]['sets'][0]['target_reps'], {'min': 8, 'max': 10})
        legacy = copy.deepcopy(saved)
        legacy['exercises'][0].pop('muscle_roles')
        legacy['exercises'][0]['sets'][0].pop('target_reps')
        legacy['exercises'][0]['id'] = 'replacement'
        changed = self.save('session', legacy, base=2)
        self.assertIsNone(changed['exercises'][0]['muscle_roles'])
        self.assertIsNone(changed['exercises'][0]['sets'][0]['target_reps'])


class PlannerMigrationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='workout-schema2-')
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'db.sqlite3'
        with patch.object(Database, '_migrate_planner', lambda *_: None), patch.object(Database, '_migrate_setups', lambda *_: None), patch.object(Database, '_migrate_weekly_plans', lambda *_: None), patch.object(Database, '_migrate_gyms', lambda *_: None):
            db = Database(self.path, seed_path=False)
            record = db.mutate(mutation(workout(), 'session'))['entity']
        # Emulate the deployed v2 payload, which has no planner fields.
        record.pop('source_plan_id')
        record.pop('plan_snapshot')
        for exercise in record['exercises']:
            exercise.pop('muscle_roles')
            for item in exercise['sets']:
                item.pop('target_reps')
        with sqlite3.connect(self.path) as con:
            # Versions 7 and 8 were added after this schema-2 fixture was written.
            con.execute('DELETE FROM schema_migrations WHERE version IN (7, 8)')
            con.execute('UPDATE sessions SET snapshot=?', (encode(record),))
            self.rows = con.execute('SELECT * FROM session_sets').fetchall()
            self.logs = con.execute('SELECT * FROM mutation_log').fetchall()
        self.record = record

    def test_schema2_upgrade_preserves_sql_values_ids_versions_and_logs(self):
        db = Database(self.path, seed_path=False)
        saved = db.state()['sessions'][0]
        self.assertIsNone(saved.pop('source_plan_id'))
        self.assertIsNone(saved.pop('plan_snapshot'))
        for exercise in saved['exercises']:
            self.assertIsNone(exercise.pop('muscle_roles'))
            for item in exercise['sets']:
                self.assertIsNone(item.pop('target_reps'))
        self.assertEqual(saved, self.record)
        self.assertEqual(db.state()['plans'], [])
        self.assertEqual(db.state()['phases'], [])
        with db.connect() as con:
            self.assertEqual([tuple(x) for x in con.execute('SELECT * FROM session_sets')], self.rows)
            self.assertEqual([tuple(x) for x in con.execute('SELECT * FROM mutation_log')], self.logs)
            self.assertEqual([x[0] for x in con.execute('SELECT version FROM schema_migrations ORDER BY version')], [1, 2, 3, 4, 5, 6, 7, 8])
        self.assertEqual(Database(self.path, seed_path=False).state(), db.state())

    def test_failed_schema3_upgrade_rolls_back_tables_and_snapshots(self):
        original = Database._migrate_planner
        def broken(instance, con):
            original(instance, con)
            raise RuntimeError('injected migration failure')
        with patch.object(Database, '_migrate_planner', broken), self.assertRaises(RuntimeError):
            Database(self.path, seed_path=False)
        with sqlite3.connect(self.path) as con:
            self.assertEqual(json.loads(con.execute('SELECT snapshot FROM sessions').fetchone()[0]), self.record)
            self.assertEqual(con.execute("SELECT name FROM sqlite_master WHERE name IN ('plans','phases')").fetchall(), [])
            self.assertEqual(con.execute('SELECT version FROM schema_migrations ORDER BY version').fetchall(), [(1,), (2,)])


if __name__ == '__main__':
    unittest.main()
