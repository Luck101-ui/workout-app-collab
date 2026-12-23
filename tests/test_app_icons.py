"""Install metadata must keep the selected artwork and account identity together."""
import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest
from html.parser import HTMLParser
from unittest.mock import patch
from urllib.parse import urlencode

from database import Database
from server import WorkoutServer
import startup_images


class StartupLinks(HTMLParser):
    def __init__(self, text):
        super().__init__()
        self.links = []
        self.preloads = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'link' and attrs.get('rel') == 'apple-touch-startup-image':
            self.links.append((attrs.get('href'), attrs.get('media')))
        if tag == 'link' and attrs.get('rel') == 'preload' and attrs.get('href', '').startswith('/startup-images/'):
            self.preloads.append((attrs.get('href'), attrs.get('media')))
            assert attrs.get('as') == 'image' and attrs.get('fetchpriority') == 'high'


class AppIconTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix='workout-icons-')
        cls.db = Database(Path(cls.temp.name) / 'test.sqlite3')
        cls.server = WorkoutServer(('127.0.0.1', 0), cls.db)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()
        cls.temp.cleanup()

    def request(self, path, method='GET', headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=5)
        self.addCleanup(connection.close)
        connection.request(method, path, headers=headers or {})
        response = connection.getresponse()
        return response.status, dict(response.getheaders()), response.read()

    def test_artwork_and_account_identity_match_without_storage_access(self):
        with patch.object(self.db, 'connect', side_effect=AssertionError('Install metadata cannot access SQL')):
            for space in ['/', '/space/demo/1/', '/space/jess/3/']:
                for icon in ['muscle', 'dumbbell', 'original']:
                    with self.subTest(space=space, icon=icon):
                        query = urlencode({'icon': icon, 'space': space})
                        status, headers, data = self.request('/api/app-icon-manifest?' + query)
                        self.assertEqual(status, 200)
                        manifest = json.loads(data)
                        self.assertEqual(manifest['id'], space)
                        self.assertEqual(manifest['scope'], space)
                        expected = '/app-icons/v3/muscle-192.png' if icon == 'muscle' else '/app-icons/v1/dumbbell-192.png' if icon == 'dumbbell' else '/icon-192.png'
                        self.assertEqual(manifest['icons'][0]['src'], expected)
                        self.assertEqual(manifest['start_url'], space + '?appIcon=' + icon)
                        self.assertEqual(headers['Cache-Control'], 'no-store')
                        status, headers, data = self.request('/api/app-icon?' + query)
                        self.assertEqual(status, 200)
                        self.assertIn(manifest['icons'][0]['src'].encode(), data)
                        self.assertIn(b'apple-touch-icon', data)
                        self.assertIn(b'Add to Home Screen', data)
                        self.assertIn(b'/api/app-icon-manifest?', data)
                        for image in manifest['icons']:
                            status, _, png = self.request(image['src'])
                            self.assertEqual(status, 200)
                            self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')
                            size = int(image['sizes'].split('x')[0])
                            self.assertEqual(int.from_bytes(png[16:20], 'big'), size)
                            self.assertEqual(int.from_bytes(png[20:24], 'big'), size)

    def test_rejects_untrusted_destinations_and_unknown_icons(self):
        for query in ['icon=missing', 'icon=muscle&icon=dumbbell', 'space=https://evil.test/',
                      'space=//evil.test/', 'space=/space/demo/1/../../',
                      'icon=%22%3E%3Cscript%3E', 'access=secret', 'space=/space/demo/1/?access=secret']:
            for route in ['/api/app-icon', '/api/app-icon-manifest']:
                with self.subTest(query=query, route=route):
                    self.assertEqual(self.request(route + '?' + query)[0], 400)

    def test_launch_images_match_app_and_every_icon_installer_without_database_reads(self):
        # Reproduces the missing native launch metadata from the iPhone clips.
        expected = [(entry['url'], entry['media']) for entry in startup_images.images()]
        self.assertIn(('/startup-images/v1/1170x2532.png', '(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)'), expected)
        with patch.object(self.db, 'connect', side_effect=AssertionError('Launch artwork cannot access SQL')):
            for path in ['/', '/space/demo/1/'] + ['/api/app-icon?' + urlencode({'icon': icon, 'space': '/space/demo/1/'}) for icon in ['muscle', 'dumbbell', 'original']]:
                with self.subTest(path=path):
                    status, _, data = self.request(path)
                    self.assertEqual(status, 200)
                    self.assertEqual(StartupLinks(data.decode()).links, expected)
                    self.assertEqual(StartupLinks(data.decode()).preloads, expected)
            for image in startup_images.images():
                status, headers, data = self.request(image['url'])
                self.assertEqual(status, 200)
                self.assertTrue(headers['Content-Type'].startswith('image/png'))
                self.assertEqual(int.from_bytes(data[16:20], 'big'), image['width'] * image['scale'])
                self.assertEqual(int.from_bytes(data[20:24], 'big'), image['height'] * image['scale'])

    def test_only_setup_document_allows_external_navigation(self):
        nav = {'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document'}
        self.assertEqual(self.request('/api/app-icon?icon=muscle', headers=nav)[0], 200)
        for path in ['/api/app-icon-manifest', '/api/app-icon-extra', '/api/state']:
            self.assertEqual(self.request(path, headers=nav)[0], 403)
        self.assertEqual(self.request('/api/app-icon', headers={**nav, 'Sec-Fetch-Dest': 'iframe'})[0], 403)
        status, headers, body = self.request('/api/app-icon?icon=dumbbell', method='HEAD', headers=nav)
        self.assertEqual(status, 200)
        self.assertEqual(body, b'')
        self.assertGreater(int(headers['Content-Length']), 0)
        self.assertEqual(headers['Cache-Control'], 'no-store')


if __name__ == '__main__':
    unittest.main()
