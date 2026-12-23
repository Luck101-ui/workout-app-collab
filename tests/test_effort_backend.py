"""Effort validation, version-1 migration and old-client compatibility fixtures."""
import copy
import hashlib
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import database
from database import APIError, Database, SCHEMA, encode, validate_entity
from test_backend import workout, mutation


def plan():
    entry = {"id": "plan-one", "name": "Push plan", "notes": "Keep original plan", "exercises": workout()["exercises"]}
    for one in entry["exercises"][0]["sets"]:
        one.update(completed=False, completed_at=None)
    return entry


def without_effort(entity):
    result = copy.deepcopy(entity)
    for exercise in result.get("exercises", []):
        for one in exercise["sets"]:
            one.pop("effort", None)
            one.pop("target_effort", None)
    return result


def create_v1(path):
    """Build the actual v1 table/view shape and a lost-response replay record."""
    request = mutation(workout(), "session", op="legacy-op")
    session = without_effort(validate_entity("session", request["entity"]))
    template = without_effort(validate_entity("template", plan()))
    for row in (session, template):
        row.update(version=1, updated_at="2026-11-22T01:00:00.000Z")
    with sqlite3.connect(path) as con:
        con.executescript(SCHEMA)
        con.execute("INSERT INTO schema_migrations VALUES (1,?)", (session["updated_at"],))
        con.execute("INSERT INTO sessions VALUES (?,?,?,?,?,?,?,?,?)", (session["id"], session["name"], session["template_id"], session["started_at"], session["ended_at"], session["status"], session["version"], session["updated_at"], encode(session)))
        con.execute("INSERT INTO templates VALUES (?,?,?,?,?,?,?)", (template["id"], template["name"], template["folder"], template["archived"], template["version"], template["updated_at"], encode(template)))
        for position, exercise in enumerate(session["exercises"]):
            con.execute("INSERT INTO session_exercises VALUES (?,?,?,?,?,?,?,?,?,?,?)", (session["id"], exercise["id"], exercise["exercise_id"], position, exercise["name"], exercise["body_part"], exercise["category"], exercise["measurement"], exercise["notes"], exercise["rest_seconds"], exercise["superset_id"]))
            for index, one in enumerate(exercise["sets"]):
                con.execute("INSERT INTO session_sets VALUES (?,?,?,?,?,?,?,?,?,?,?)", (session["id"], exercise["id"], one["id"], index, one["type"], one["weight"], one["reps"], one["duration"], one["distance"], one["completed"], one["completed_at"]))
        con.execute("INSERT INTO mutation_log VALUES (?,?,?,?,?,?)", (request["op_id"], hashlib.sha256(encode(request).encode()).hexdigest(), "session", session["id"], session["updated_at"], encode(session)))
    return request, session, template


class EffortTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="workout-effort-")
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "effort.sqlite3"
        self.db = Database(self.path, seed_path=False)

    def test_uncertain_rating_roundtrip_and_numeric_exclusion(self):
        for scale in ['rir','rpe']:
            record=workout('uncertain-'+scale)
            rating={'scale':scale,'value':None,'status':'uncertain'}
            record['exercises'][0]['sets'][0]['effort']=rating
            saved=self.db.mutate(mutation(record,'session',op='uncertain-'+scale))['entity']
            self.assertEqual(saved['exercises'][0]['sets'][0]['effort'],rating)
            self.assertEqual(next(s for s in self.db.export()['sessions'] if s['id']==record['id'])['exercises'][0]['sets'][0]['effort'],rating)
            with self.db.connect() as con:
                row=con.execute('SELECT effort_scale,effort_value FROM session_sets WHERE session_id=? AND id=?',(record['id'],'set-1')).fetchone()
                self.assertEqual(tuple(row),(scale,None))
            invalid_record=copy.deepcopy(record);invalid_record['exercises'][0]['sets'][0]['target_effort']=rating
            with self.assertRaises(APIError):validate_entity('session',invalid_record)
            invalid_record=copy.deepcopy(record);invalid_record['exercises'][0]['sets'][0]['effort']['value']=3
            with self.assertRaises(APIError):validate_entity('session',invalid_record)
            legacy=copy.deepcopy(saved);legacy['exercises'][0]['sets'][0].pop('effort')
            kept=self.db.mutate(mutation(legacy,'session',base=saved['version'],op='legacy-'+scale))['entity']
            self.assertEqual(kept['exercises'][0]['sets'][0]['effort'],rating)

    def test_actual_and_target_round_trip_independently_into_sql_and_export(self):
        record = workout()
        record["exercises"][0]["sets"][0].update(effort={"scale": "rpe", "value": 9.5}, target_effort={"scale": "rir", "value": 2})
        record["exercises"][0]["sets"][2]["effort"] = {"scale": "rir", "value": 0}
        saved = self.db.mutate(mutation(record, "session"))["entity"]
        self.assertEqual(saved["exercises"][0]["sets"][0]["effort"], {"scale": "rpe", "value": 9.5})
        self.assertEqual(saved["exercises"][0]["sets"][0]["target_effort"], {"scale": "rir", "value": 2})
        self.assertEqual(self.db.export()["sessions"][0], saved)
        self.assertEqual(Database(self.path, seed_path=False).state()["sessions"][0], saved)
        with self.db.connect() as con:
            row = con.execute("SELECT * FROM completed_workout_sets WHERE set_id='set-1'").fetchone()
            self.assertEqual(tuple(row[name] for name in database.EFFORT_COLUMNS), ("rpe", 9.5, "rir", 2))
            pending = con.execute("SELECT * FROM session_sets WHERE id='set-3'").fetchone()
            self.assertEqual((pending["effort_scale"], pending["effort_value"]), ("rir", 0))
            self.assertEqual(con.execute("SELECT COUNT(*) FROM completed_workout_sets").fetchone()[0], 2)

    def test_scales_accept_boundaries_and_half_steps_without_conversion(self):
        for scale, values in (("rpe", (1, 1.5, 9.5, 10)), ("rir", (0, 0.5, 9.5, 10))):
            for value in values:
                with self.subTest(scale=scale, value=value):
                    record = workout(f"w-{scale}-{value}")
                    record["exercises"][0]["sets"][0]["effort"] = {"scale": scale, "value": value}
                    saved = self.db.mutate(mutation(record, "session", op=f"op-{scale}-{value}"))["entity"]
                    self.assertEqual(saved["exercises"][0]["sets"][0]["effort"], {"scale": scale, "value": value})

    def test_malformed_effort_rejected_atomically(self):
        bad_values = [0, "8", [], {}, {"scale": "rpe"}, {"value": 8}, {"scale": "RPE", "value": 8},
                      {"scale": "rpe", "value": 0}, {"scale": "rir", "value": -0.5},
                      {"scale": "rpe", "value": 10.5}, {"scale": "rir", "value": 10.5},
                      {"scale": "rpe", "value": 8.25}, {"scale": "rir", "value": 1.25},
                      {"scale": "rpe", "value": True}, {"scale": "rir", "value": "2"},
                      {"scale": "rpe", "value": float("nan")}, {"scale": "rpe", "value": float("inf")},
                      {"scale": "rpe", "value": 8, "unexpected": 1}]
        for field in ("effort", "target_effort"):
            for bad in bad_values:
                with self.subTest(field=field, value=bad):
                    record = workout()
                    record["exercises"][0]["sets"][0][field] = bad
                    with self.assertRaises(APIError) as error:
                        self.db.mutate(mutation(record, "session"))
                    self.assertEqual(error.exception.payload["error"], "validation")
        with self.db.connect() as con:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 0)
            self.assertEqual(con.execute("SELECT COUNT(*) FROM mutation_log").fetchone()[0], 0)

    def test_templates_allow_targets_and_reject_logged_effort(self):
        item = plan()
        item["exercises"][0]["sets"][0]["target_effort"] = {"scale": "rpe", "value": 8}
        saved = self.db.mutate(mutation(item, "template"))["entity"]
        self.assertIsNone(saved["exercises"][0]["sets"][0]["effort"])
        self.assertEqual(saved["exercises"][0]["sets"][0]["target_effort"], {"scale": "rpe", "value": 8})
        item = copy.deepcopy(saved)
        item["exercises"][0]["sets"][0]["effort"] = {"scale": "rir", "value": 2}
        with self.assertRaises(APIError):
            self.db.mutate(mutation(item, "template", base=1, op="bad-plan"))
        self.assertEqual(self.db.state()["templates"][0], saved)

    def test_legacy_omission_preserves_effort_but_explicit_null_clears(self):
        record = workout()
        record["exercises"][0]["sets"][0].update(effort={"scale": "rpe", "value": 9}, target_effort={"scale": "rir", "value": 2})
        first = self.db.mutate(mutation(record, "session"))["entity"]
        legacy = without_effort(first)
        legacy["notes"] = "Edited by an old client"
        kept = self.db.mutate(mutation(legacy, "session", base=1, op="legacy-edit"))["entity"]
        self.assertEqual(kept["exercises"][0]["sets"][0], first["exercises"][0]["sets"][0])
        self.assertEqual(kept["notes"], legacy["notes"])
        with self.assertRaises(APIError) as conflict:
            self.db.mutate(mutation(legacy, "session", base=1, op="stale-edit"))
        self.assertEqual(conflict.exception.payload["error"], "conflict")
        kept["exercises"][0]["sets"][0]["effort"] = None
        cleared = self.db.mutate(mutation(kept, "session", base=2, op="clear-actual"))["entity"]
        self.assertIsNone(cleared["exercises"][0]["sets"][0]["effort"])
        self.assertEqual(cleared["exercises"][0]["sets"][0]["target_effort"], {"scale": "rir", "value": 2})
        cleared["exercises"][0]["sets"][0]["target_effort"] = None
        self.db.mutate(mutation(cleared, "session", base=3, op="clear-target"))
        with self.db.connect() as con:
            row = con.execute("SELECT effort_scale,effort_value,target_effort_scale,target_effort_value FROM session_sets WHERE id='set-1'").fetchone()
            self.assertEqual(tuple(row), (None, None, None, None))

    def test_replaced_set_does_not_inherit_old_effort(self):
        record = workout()
        record["exercises"][0]["sets"][0]["effort"] = {"scale": "rpe", "value": 9}
        saved = self.db.mutate(mutation(record, "session"))["entity"]
        legacy = without_effort(saved)
        legacy["exercises"][0]["sets"][0]["id"] = "different-set"
        changed = self.db.mutate(mutation(legacy, "session", base=1, op="replace-set"))["entity"]
        self.assertIsNone(changed["exercises"][0]["sets"][0]["effort"])

    def test_replay_preserves_original_effort_response_after_later_edit(self):
        record = workout()
        record["exercises"][0]["sets"][0]["effort"] = {"scale": "rpe", "value": 9}
        request = mutation(record, "session")
        first = self.db.mutate(request)
        edited = copy.deepcopy(first["entity"])
        edited["exercises"][0]["sets"][0]["effort"] = {"scale": "rir", "value": 1}
        self.db.mutate(mutation(edited, "session", base=1, op="later"))
        replay = self.db.mutate(request)
        self.assertTrue(replay["replayed"])
        self.assertEqual(replay["entity"], first["entity"])
        self.assertEqual(self.db.state()["sessions"][0]["exercises"][0]["sets"][0]["effort"], {"scale": "rir", "value": 1})


class MigrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="workout-v1-")
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "v1.sqlite3"
        self.request, self.original, self.plan = create_v1(self.path)

    def test_v1_migrates_without_record_or_replay_loss_and_reopens_idempotently(self):
        with sqlite3.connect(self.path) as con:
            self.assertNotIn("effort_value", {row[1] for row in con.execute("PRAGMA table_info(session_sets)")})
            log_before = con.execute("SELECT * FROM mutation_log").fetchall()
        db = Database(self.path, seed_path=False)
        state = db.state()
        self.assertEqual(without_effort(state["sessions"][0]), self.original)
        self.assertEqual(without_effort(state["templates"][0]), self.plan)
        for item in (state["sessions"][0], state["templates"][0]):
            for one in item["exercises"][0]["sets"]:
                self.assertIsNone(one["effort"])
                self.assertIsNone(one["target_effort"])
        self.assertEqual(db.health(), {"ok": True, "schema_version": 8})
        with db.connect() as con:
            self.assertEqual(con.execute("SELECT * FROM mutation_log").fetchall()[0][:], log_before[0])
            self.assertEqual(con.execute("SELECT COUNT(*) FROM session_sets").fetchone()[0], 3)
            self.assertEqual(con.execute("SELECT COUNT(*) FROM completed_workout_sets").fetchone()[0], 2)
            self.assertEqual(con.execute("SELECT effort_scale,effort_value,target_effort_scale,target_effort_value FROM completed_workout_sets LIMIT 1").fetchone()[:], (None, None, None, None))
            self.assertEqual([r[0] for r in con.execute("SELECT version FROM schema_migrations ORDER BY version")], [1, 2, 3, 4, 5, 6, 7, 8])
            self.assertEqual(con.execute("PRAGMA foreign_key_check").fetchall(), [])
        replay = db.mutate(self.request)
        self.assertTrue(replay["replayed"])
        self.assertEqual(replay["entity"], self.original)
        self.assertEqual(Database(self.path, seed_path=False).state(), state)

    def test_failed_migration_rolls_back_columns_snapshots_and_version_together(self):
        with patch.object(database, "COMPLETED_SETS_V2", "CREATE VIEW broken AS SELECT FROM"):
            with self.assertRaises(sqlite3.OperationalError):
                Database(self.path, seed_path=False)
        with sqlite3.connect(self.path) as con:
            self.assertNotIn("effort_value", {row[1] for row in con.execute("PRAGMA table_info(session_sets)")})
            self.assertEqual(json.loads(con.execute("SELECT snapshot FROM sessions").fetchone()[0]), self.original)
            self.assertEqual(con.execute("SELECT version FROM schema_migrations").fetchall(), [(1,)])
            self.assertEqual(con.execute("SELECT COUNT(*) FROM completed_workout_sets").fetchone()[0], 2)
        self.assertEqual(Database(self.path, seed_path=False).health()["schema_version"], 8)

    def test_newer_schema_is_rejected_before_migration(self):
        with sqlite3.connect(self.path) as con:
            con.execute("INSERT INTO schema_migrations VALUES (9,'future')")
        with self.assertRaisesRegex(RuntimeError, "newer"):
            Database(self.path, seed_path=False)
        with sqlite3.connect(self.path) as con:
            self.assertNotIn("effort_value", {row[1] for row in con.execute("PRAGMA table_info(session_sets)")})


if __name__ == '__main__':
    unittest.main()
