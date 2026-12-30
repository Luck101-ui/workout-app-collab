"""Behavior and security tests. Every database lives in a TemporaryDirectory."""
import copy
import http.client
import json
import sqlite3
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from database import APIError, Database
from server import MAX_BODY, WorkoutServer


def exercise(identifier="custom-row", **changes):
    result = {"id": identifier, "name": "Custom Row", "body_part": "Back", "category": "Cable", "measurement": "weight_reps", "notes": "", "archived": False}
    return {**result, **changes}


def workout(identifier="workout-1", status="completed"):
    return {
        "id": identifier, "name": "Morning Workout", "template_id": None,
        "started_at": "2026-11-22T08:00:00+08:00", "ended_at": "2026-11-22T09:00:00+08:00" if status == "completed" else None,
        "status": status, "notes": "Workout notes",
        "exercises": [{"id": "instance-1", "exercise_id": "ex-bench-press-barbell", "name": "Bench Press (Barbell)", "body_part": "Chest", "category": "Barbell", "measurement": "weight_reps", "notes": "Exercise notes", "rest_seconds": 90, "superset_id": None, "sets": [
            {"id": "set-1", "type": "normal", "weight": 50, "reps": 8, "duration": None, "distance": None, "completed": True, "completed_at": "2026-11-22T08:10:00+08:00"},
            {"id": "set-2", "type": "warmup", "weight": 20, "reps": 10, "duration": None, "distance": None, "completed": True, "completed_at": None},
            {"id": "set-3", "type": "normal", "weight": 50, "reps": None, "duration": None, "distance": None, "completed": False, "completed_at": None},
        ]}],
    }


def mutation(entity, kind="exercise", base=0, op="op-1"):
    return {"op_id": op, "kind": kind, "base_version": base, "entity": entity}


class DatabaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="workout-test-")
        self.addCleanup(self.temp.cleanup)
        self.db = Database(Path(self.temp.name) / "test.sqlite3")

    def assertAPI(self, error, call):
        with self.assertRaises(APIError) as raised:
            call()
        self.assertEqual(raised.exception.payload["error"], error)
        return raised.exception

    def test_opposite_duplicate_decisions_preserve_a_completed_workout(self):
        first, second = workout("a"), workout("b")
        for row in (first, second):
            self.db.mutate(mutation(row, "session", op="add-"+row["id"]))
        def archive(row):
            return mutation(dict(row, status="discarded"), "session", 1, "review-archive-"+row["id"])
        self.db.mutate(archive(first))
        self.assertTrue(self.db.mutate(archive(first))["replayed"])
        self.assertAPI("conflict", lambda: self.db.mutate(archive(second)))
        self.assertEqual([s["id"] for s in self.db.state()["sessions"] if s["status"]=="completed"], ["b"])

    def test_seed_does_not_create_workout_history_or_overwrite_edits(self):
        state = self.db.state()
        self.assertGreaterEqual(len(state["exercises"]), 50)
        self.assertEqual(state["sessions"], [])
        self.assertEqual(state["templates"], [])
        seeded = state["exercises"][0]
        seeded["name"] = "Personal name"
        self.db.mutate(mutation(seeded, base=seeded["version"]))
        reopened = Database(self.db.path)
        self.assertEqual(next(e for e in reopened.state()["exercises"] if e["id"] == seeded["id"])["name"], "Personal name")

    def test_replay_returns_original_result_even_after_later_update(self):
        request = mutation(exercise())
        first = self.db.mutate(request)
        self.assertEqual(first["entity"]["version"], 1)
        changed = copy.deepcopy(first["entity"])
        changed["name"] = "Renamed Row"
        self.db.mutate(mutation(changed, base=1, op="op-2"))
        replay = self.db.mutate(request)
        self.assertTrue(replay["replayed"])
        self.assertEqual(replay["entity"], first["entity"])
        self.assertEqual(next(e for e in self.db.state()["exercises"] if e["id"] == changed["id"])["version"], 2)

    def test_operation_reuse_and_version_conflict_do_not_overwrite(self):
        self.db.mutate(mutation(exercise()))
        self.assertAPI("operation_reused", lambda: self.db.mutate(mutation(exercise(name="Different"))))
        error = self.assertAPI("conflict", lambda: self.db.mutate(mutation(exercise(name="Different"), op="op-2")))
        self.assertEqual(error.status, 409)
        self.assertEqual(error.payload["current"]["name"], "Custom Row")
        with self.db.connect() as con:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM mutation_log").fetchone()[0], 1)

    def test_concurrent_retries_apply_once(self):
        request = mutation(exercise())
        with ThreadPoolExecutor(max_workers=6) as pool:
            results = list(pool.map(lambda _: self.db.mutate(request), range(12)))
        self.assertEqual(sum(not result["replayed"] for result in results), 1)
        self.assertTrue(all(result["entity"]["version"] == 1 for result in results))

    def test_conflicting_concurrent_edits_allow_one_winner(self):
        self.db.mutate(mutation(exercise()))
        def update(index):
            try:
                return self.db.mutate(mutation(exercise(name=f"Edit {index}"), base=1, op=f"update-{index}"))
            except APIError as exc:
                return exc.payload
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(update, range(2)))
        self.assertEqual(sum("entity" in result for result in results), 1)
        self.assertEqual(sum(result.get("error") == "conflict" for result in results), 1)

    def test_sql_rows_match_snapshot_and_history_survives_library_edits(self):
        result = self.db.mutate(mutation(workout(), "session"))["entity"]
        self.assertEqual(result["started_at"], "2026-11-22T00:00:00.000Z")
        with self.db.connect() as con:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM session_exercises").fetchone()[0], 1)
            self.assertEqual(con.execute("SELECT COUNT(*) FROM session_sets").fetchone()[0], 3)
            rows = list(con.execute("SELECT * FROM completed_workout_sets WHERE set_type!='warmup'"))
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["weight"], 50)
        library = next(e for e in self.db.state()["exercises"] if e["id"] == "ex-bench-press-barbell")
        library["name"] = "Renamed library item"
        self.db.mutate(mutation(library, base=library["version"], op="library-edit"))
        self.assertEqual(self.db.state()["sessions"][0]["exercises"][0]["name"], "Bench Press (Barbell)")
        result["exercises"][0]["sets"].pop()
        self.db.mutate(mutation(result, "session", base=1, op="session-edit"))
        with self.db.connect() as con:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM session_sets").fetchone()[0], 2)
            self.assertEqual(con.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_validation_rejects_bad_values_and_leaves_no_partial_sql(self):
        variants = []
        for bad in (float("nan"), float("inf"), -1, True):
            record = workout()
            record["exercises"][0]["sets"][0]["weight"] = bad
            variants.append(record)
        for key, bad in (("reps", None), ("reps", 0), ("reps", 1.5)):
            record = workout()
            record["exercises"][0]["sets"][0][key] = bad
            variants.append(record)
        record = workout()
        record["ended_at"] = "2026-11-21T00:00:00Z"
        variants.append(record)
        record = workout()
        record["exercises"][0]["sets"][1]["id"] = "set-1"
        variants.append(record)
        record = workout()
        record["started_at"] = "2026-11-22T08:00:00"
        variants.append(record)
        for record in variants:
            self.assertAPI("validation", lambda record=record: self.db.mutate(mutation(record, "session")))
        with self.db.connect() as con:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM sessions").fetchone()[0], 0)
            self.assertEqual(con.execute("SELECT COUNT(*) FROM mutation_log").fetchone()[0], 0)

    def test_invalid_kinds_and_extra_fields_are_validation_errors(self):
        for kind in ({}, [], None, "invalid"):
            self.assertAPI("validation", lambda kind=kind: self.db.mutate(mutation(exercise(), kind=kind)))
        self.assertAPI("validation", lambda: self.db.mutate(mutation(exercise(secret="bad"))))

    def test_templates_cannot_contain_completed_sets(self):
        item = {"id": "template-1", "name": "Push", "exercises": workout()["exercises"]}
        self.assertAPI("validation", lambda: self.db.mutate(mutation(item, "template")))
        for one in item["exercises"][0]["sets"]:
            one.update(completed=False, completed_at=None)
        result = self.db.mutate(mutation(item, "template"))
        self.assertEqual(result["entity"]["folder"], "My Templates")

    def test_export_and_online_backup_recover_records(self):
        self.db.mutate(mutation(workout(), "session"))
        exported = self.db.export()
        self.assertEqual(exported["format"], "workout-export")
        self.assertEqual(len(exported["sessions"]), 1)
        destination = Path(self.temp.name) / "backup.sqlite3"
        self.db.backup(destination)
        restored = Database(destination, seed_path=False)
        self.assertEqual(restored.state(), self.db.state())
        self.assertRaises(FileExistsError, lambda: self.db.backup(destination))


class HTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="workout-http-test-")
        cls.root = Path(cls.temp.name)
        static = cls.root / "static"
        static.mkdir()
        (static / "index.html").write_text("<!doctype html><title>Workout test</title>")
        (static / "sw.js").write_text("/* fixture worker */")
        (cls.root / "private.txt").write_text("private")
        (static / "escape.txt").symlink_to(cls.root / "private.txt")
        cls.db = Database(cls.root / "test.sqlite3")
        cls.server = WorkoutServer(("127.0.0.1", 0), cls.db, ["test.tailnet.ts.net:8444"], static)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.port = cls.server.server_port

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)
        cls.temp.cleanup()

    def request(self, method="GET", path="/api/health", body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(conn.close)
        conn.request(method, path, body, headers or {})
        response = conn.getresponse()
        data = response.read()
        return response.status, dict(response.getheaders()), data

    def write_headers(self):
        return {"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}", "X-Workout-Client": "workout-web"}

    def test_state_and_security_headers(self):
        status, headers, data = self.request(path="/api/state")
        self.assertEqual(status, 200)
        self.assertIn("exercises", json.loads(data))
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        self.assertIn("frame-ancestors 'none'", headers["Content-Security-Policy"])
        self.assertNotIn("Access-Control-Allow-Origin", headers)

    def test_same_origin_write_and_replay(self):
        body = json.dumps(mutation(exercise("http-row"), op="http-op"))
        first = self.request("POST", "/api/mutate", body, self.write_headers())
        replay = self.request("POST", "/api/mutate", body, self.write_headers())
        self.assertEqual(first[0], 200)
        self.assertFalse(json.loads(first[2])["replayed"])
        self.assertTrue(json.loads(replay[2])["replayed"])

    def test_remote_https_origin_allowed_but_http_denied(self):
        headers = {**self.write_headers(), "Host": "test.tailnet.ts.net:8444", "Origin": "https://test.tailnet.ts.net:8444"}
        body = json.dumps(mutation(exercise("remote-row"), op="remote-op"))
        self.assertEqual(self.request("POST", "/api/mutate", body, headers)[0], 200)
        headers["Origin"] = "http://test.tailnet.ts.net:8444"
        self.assertEqual(self.request("POST", "/api/mutate", body, headers)[0], 403)

    def test_cross_origin_and_missing_client_are_rejected(self):
        for changes in ({"Origin": "https://evil.example"}, {"Host": "evil.example"}, {"Sec-Fetch-Site": "cross-site"}, {"X-Workout-Client": "wrong"}, {"Origin": "null"}):
            self.assertEqual(self.request("POST", "/api/mutate", "{}", {**self.write_headers(), **changes})[0], 403)
        self.assertEqual(self.request("POST", "/api/mutate", "{}", {"Content-Type": "application/json"})[0], 403)
        self.assertEqual(self.request(headers={"Sec-Fetch-Site": "cross-site"})[0], 403)
        self.assertEqual(self.request(headers={"Host": "evil.example"})[0], 403)

    def test_invalid_json_duplicate_fields_and_body_limit(self):
        for body in ("{", '{"kind":"exercise","kind":"session"}', '{"weight":NaN}', "[]"):
            self.assertEqual(self.request("POST", "/api/mutate", body, self.write_headers())[0], 400)
        headers = {**self.write_headers(), "Content-Length": str(MAX_BODY + 1)}
        self.assertEqual(self.request("POST", "/api/mutate", "", headers)[0], 413)
        headers = {**self.write_headers(), "Content-Type": "text/plain"}
        self.assertEqual(self.request("POST", "/api/mutate", "{}", headers)[0], 415)

    def test_document_navigation_from_dashboard_allowed_but_not_api(self):
        for site in ("same-site", "cross-site"):
            headers = {"Sec-Fetch-Site": site, "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"}
            self.assertEqual(self.request(path="/", headers=headers)[0], 200)
            self.assertEqual(self.request(path="/api/state", headers=headers)[0], 403)
            self.assertEqual(self.request("POST", "/api/mutate", "{}", {**self.write_headers(), **headers})[0], 403)

    def test_static_path_escape_and_private_files_not_served(self):
        for path in ("/../private.txt", "/%2e%2e/private.txt", "/escape.txt", "/database.py", "/.secret", "/api/unknown"):
            self.assertEqual(self.request(path=path)[0], 404, path)
        self.assertEqual(self.request(path="/")[0], 200)
        status, headers, _ = self.request(path="/sw.js")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Service-Worker-Allowed"], "/")
        self.assertEqual(headers["Cache-Control"], "no-cache")

    def test_head_and_unsupported_methods(self):
        status, headers, data = self.request("HEAD", "/")
        self.assertEqual(status, 200)
        self.assertEqual(data, b"")
        self.assertGreater(int(headers["Content-Length"]), 0)
        self.assertEqual(self.request("DELETE", "/api/state")[0], 405)


if __name__ == "__main__":
    unittest.main()
