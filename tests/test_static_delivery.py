"""Public asset delivery; all state is disposable, never production SQL."""
import gzip
import base64
import hashlib
import re
import http.client
import tempfile
import threading
import unittest
from pathlib import Path
from database import Database
from server import WorkoutServer, accepts_gzip

class DeliveryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix='workout-static-')
        cls.server = WorkoutServer(('127.0.0.1', 0), Database(Path(cls.temp.name)/'qa.db'), [])
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown(); cls.server.server_close(); cls.thread.join(); cls.temp.cleanup()
    def request(self, path, encoding='gzip', method='GET'):
        connection = http.client.HTTPConnection(*self.server.server_address)
        connection.request(method, path, headers={'Accept-Encoding': encoding})
        response = connection.getresponse(); body = response.read()
        result = response.status, dict(response.getheaders()), body
        connection.close(); return result
    def test_module_delivery_is_compressed_and_byte_exact_with_head_and_vary(self):
        version = (Path(__file__).parent.parent/'manual/VERSION').read_text().strip()
        path = '/releases/'+version+'/app.js'
        status, headers, body = self.request(path)
        self.assertEqual(status, 200); self.assertEqual(headers['Content-Encoding'], 'gzip')
        self.assertEqual(headers['Vary'], 'Accept-Encoding'); self.assertIn('immutable', headers['Cache-Control'])
        source = (self.server.static_root/path.lstrip('/')).read_bytes()
        self.assertEqual(gzip.decompress(body), source); self.assertLess(len(body), len(source)*.4)
        _, head, empty = self.request(path, method='HEAD')
        self.assertEqual(empty, b''); self.assertEqual(head['Content-Length'], str(len(body)))
        for encoding in ['identity', 'gzip;q=0', 'gzip;q=invalid']:
            _, plain, data = self.request(path, encoding)
            self.assertNotIn('Content-Encoding', plain); self.assertEqual(data, source)
    def test_personal_api_and_release_selectors_are_never_immutable(self):
        for path in ['/api/state', '/api/app-release', '/index.html', '/sw.js']:
            status, headers, _ = self.request(path)
            self.assertEqual(status, 200); self.assertNotIn('immutable', headers['Cache-Control'])
            if path.startswith('/api/'):
                self.assertEqual(headers['Cache-Control'], 'no-store'); self.assertNotIn('Content-Encoding', headers)
    def test_decoder_csp_permits_wasm_without_general_eval_or_remote_scripts(self):
        _, headers, _ = self.request('/anatomy/vendor/meshoptimizer/meshopt_decoder.mjs')
        policy = headers['Content-Security-Policy']
        self.assertIn("script-src 'self' 'wasm-unsafe-eval'", policy)
        self.assertNotIn("'unsafe-eval'", policy); self.assertIn("worker-src 'self'", policy)
    def test_inline_launch_controller_has_only_its_exact_csp_hash(self):
        source = (self.server.static_root/'startup.js').read_bytes()
        expected = "'sha256-" + base64.b64encode(hashlib.sha256(source).digest()).decode('ascii') + "'"
        for path in ['/', '/index.html', '/api/open-workout', '/space/demo/1/']:
            for encoding in ['gzip', 'identity']:
                with self.subTest(path=path, encoding=encoding):
                    status, headers, body = self.request(path, encoding)
                    self.assertEqual(status, 200)
                    if headers.get('Content-Encoding') == 'gzip': body = gzip.decompress(body)
                    embedded = re.search(rb'<script id="startup-controller"[^>]*>(.*?)</script>', body, re.S)
                    self.assertEqual(embedded[1], source)
                    script_policy = next(p for p in headers['Content-Security-Policy'].split('; ') if p.startswith('script-src '))
                    self.assertIn(expected, script_policy)
                    self.assertNotIn("'unsafe-inline'", script_policy)
        _, headers, _ = self.request('/api/app-icon?icon=muscle')
        self.assertNotIn(expected, headers['Content-Security-Policy'])

    def test_encoding_negotiation(self):
        self.assertTrue(accepts_gzip('br, gzip;q=0.5'))
        self.assertFalse(accepts_gzip('br, gzip;q=0'))
        self.assertFalse(accepts_gzip('gzip;q=broken'))
        self.assertFalse(accepts_gzip('not-gzip'))

if __name__ == '__main__': unittest.main()
