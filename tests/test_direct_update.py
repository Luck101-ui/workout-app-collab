"""Direct shell recovery keeps private API boundaries and database contents intact."""
import http.client
import json
import re
import shutil
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

from database import Database
from server import WorkoutServer


class DirectUpdateHTTPTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="workout-direct-update-http-")
        cls.db = Database(Path(cls.temp.name) / "test.sqlite3")
        cls.static = Path(cls.temp.name) / "static"
        shutil.copytree((Path(__file__).parent.parent/"static"), cls.static)
        cls.server = WorkoutServer(("127.0.0.1", 0), cls.db, ["test.tailnet.ts.net:8444"], cls.static)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.port = cls.server.server_port

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)
        cls.temp.cleanup()

    def request(self, path, method="GET", headers=None, body=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        self.addCleanup(conn.close)
        conn.request(method, path, body, headers or {})
        response = conn.getresponse()
        return response.status, dict(response.getheaders()), response.read()

    def navigation(self, site="cross-site"):
        return {"Sec-Fetch-Site": site, "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"}

    def test_recovery_document_uses_live_version_and_uncached_self_hosted_script(self):
        before = self.db.export()
        status, headers, data = self.request("/api/app-update", headers=self.navigation())
        self.assertEqual(status, 200)
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertTrue(headers["Content-Type"].startswith("text/html"))
        version = re.search(r"const VERSION=['\"]([A-Za-z0-9._-]+)['\"]", (self.static / "sw.js").read_text()).group(1)
        self.assertIn(f'content="{version}"', data.decode())
        self.assertIn('src="/api/app-update.js"', data.decode())
        self.assertNotIn("__WORKOUT_RELEASE__", data.decode())
        self.assertIn("script-src 'self'", headers["Content-Security-Policy"])
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        after = self.db.export()
        before.pop("exported_at"); after.pop("exported_at")
        self.assertEqual(before, after)

    def test_head_and_script_are_no_store_and_do_not_expose_other_files(self):
        status, headers, body = self.request("/api/app-update", method="HEAD", headers=self.navigation("same-site"))
        self.assertEqual(status, 200)
        self.assertEqual(body, b"")
        self.assertGreater(int(headers["Content-Length"]), 0)
        self.assertEqual(headers["Cache-Control"], "no-store")
        status, headers, body = self.request("/api/app-update.js", headers={"Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Dest": "script"})
        self.assertEqual(status, 200)
        self.assertEqual(headers["Cache-Control"], "no-store")
        self.assertEqual(body, (self.static / "app-update.js").read_bytes())
        self.assertEqual(self.request("/api/app-update.css")[0], 404)

    def test_only_exact_document_navigation_gets_the_exception(self):
        for path in ["/api/app-update.js", "/api/app-update/", "/api/app-update-extra", "/api/open-workout/", "/api/open-workout-extra", "/api/app-release", "/api/state", "/api/export", "/api/health"]:
            with self.subTest(path=path):
                self.assertEqual(self.request(path, headers=self.navigation())[0], 403)
        for mode, destination in [("cors", "empty"), ("no-cors", "script"), ("navigate", "iframe"), ("navigate", "empty")]:
            with self.subTest(mode=mode, destination=destination):
                headers = {**self.navigation(), "Sec-Fetch-Mode": mode, "Sec-Fetch-Dest": destination}
                for path in ("/api/app-update", "/api/open-workout"):
                    self.assertEqual(self.request(path, headers=headers)[0], 403)

    def test_open_workout_serves_fresh_document_and_versioned_assets_without_sql(self):
        before = self.db.export()
        original = (self.static / "index.html").read_bytes()
        version = re.search(r"const VERSION=['\"]([A-Za-z0-9._-]+)['\"]", (self.static / "sw.js").read_text()).group(1)
        page = f'''<!doctype html><meta name="workout-release" content="{version}"><link rel="stylesheet" href="/releases/{version}/style.css"><script src="/releases/{version}/app.js" defer></script><main>Current Workout</main>'''.encode()
        try:
            (self.static / "index.html").write_bytes(page)
            with patch.object(self.db, "connect", side_effect=AssertionError("Recovery must not access SQL")):
                for site in ("cross-site", "same-site"):
                    status, headers, data = self.request("/api/open-workout?release=" + version, headers=self.navigation(site))
                    self.assertEqual(status, 200)
                    self.assertEqual(data, page)
                    self.assertEqual(headers["Cache-Control"], "no-store")
                    self.assertTrue(headers["Content-Type"].startswith("text/html"))
                    self.assertIn("script-src 'self'", headers["Content-Security-Policy"])
                    self.assertNotIn("Access-Control-Allow-Origin", headers)
                    self.assertIn(f'/releases/{version}/app.js'.encode(), data)
                revised = page.replace(b"Current Workout", b"Fresh document")
                (self.static / "index.html").write_bytes(revised)
                status, headers, data = self.request("/api/open-workout", headers=self.navigation())
                self.assertEqual((status, data), (200, revised))
                status, headers, data = self.request("/api/open-workout", method="HEAD", headers=self.navigation())
                self.assertEqual((status, data), (200, b""))
                self.assertEqual(int(headers["Content-Length"]), len(revised))
                self.assertEqual(headers["Cache-Control"], "no-store")
        finally:
            (self.static / "index.html").write_bytes(original)
        after = self.db.export()
        before.pop("exported_at"); after.pop("exported_at")
        self.assertEqual(before, after)

    def test_release_metadata_is_uncached_and_keeps_normal_api_boundaries(self):
        version = re.search(r"const VERSION=['\"]([A-Za-z0-9._-]+)['\"]", (self.static / "sw.js").read_text()).group(1)
        with patch.object(self.db, "connect", side_effect=AssertionError("Release metadata must not access SQL")):
            status, headers, data = self.request("/api/app-release", headers={"Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "cors", "Sec-Fetch-Dest": "empty"})
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(data), {"version": version})
            self.assertEqual(headers["Cache-Control"], "no-store")
            self.assertTrue(headers["Content-Type"].startswith("application/json"))
            status, headers, data = self.request("/api/app-release", method="HEAD")
            self.assertEqual((status, data), (200, b""))
            self.assertGreater(int(headers["Content-Length"]), 0)
            self.assertEqual(headers["Cache-Control"], "no-store")
            for site in ("cross-site", "same-site"):
                self.assertEqual(self.request("/api/app-release", headers=self.navigation(site))[0], 403)
                self.assertEqual(self.request("/api/app-release", headers={"Sec-Fetch-Site": site})[0], 403)
        self.assertEqual(self.request("/api/app-release/")[0], 404)
        self.assertEqual(self.request("/api/open-workout/")[0], 404)
        headers = {"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}", "X-Workout-Client": "workout-web"}
        for path in ("/api/open-workout", "/api/app-release"):
            self.assertEqual(self.request(path, method="POST", headers=headers, body="{}")[0], 404)

    def test_missing_or_malformed_release_metadata_returns_unavailable(self):
        worker = self.static / "sw.js"
        original = worker.read_bytes()
        try:
            worker.write_text("/* no release identifier */")
            for path in ("/api/app-release", "/api/app-update"):
                status, headers, data = self.request(path)
                self.assertEqual(status, 503)
                self.assertEqual(json.loads(data)["error"], "update_unavailable")
                self.assertEqual(headers["Cache-Control"], "no-store")
            worker.unlink()
            self.assertEqual(self.request("/api/app-release")[0], 503)
        finally:
            worker.write_bytes(original)

    def test_host_origin_and_write_restrictions_remain_in_force(self):
        for extra in [{"Host": "evil.example"}, {"Origin": "https://evil.example"}, {"Origin": "null"}]:
            for path in ("/api/app-update", "/api/open-workout", "/api/app-release"):
                self.assertEqual(self.request(path, headers={**self.navigation(), **extra})[0], 403)
        headers = {**self.navigation(), "Content-Type": "application/json", "Origin": f"http://127.0.0.1:{self.port}", "X-Workout-Client": "workout-web"}
        self.assertEqual(self.request("/api/app-update", method="POST", headers=headers, body="{}")[0], 403)
        self.assertEqual(self.request("/api/mutate", method="POST", headers=headers, body="{}")[0], 403)
        with self.db.connect() as connection:
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM mutation_log").fetchone()[0], 0)


if __name__ == "__main__":
    unittest.main()
