import threading
import unittest
from unittest.mock import Mock, patch

import axo_chat


class AxoKeyCache(unittest.TestCase):
    def setUp(self):
        axo_chat._forget_key()
        self.addCleanup(axo_chat._forget_key)

    def test_startup_and_first_chat_share_one_read(self):
        waiting = threading.Event()

        class ObservableLookup(axo_chat.Future):
            def result(self):
                if not self.done():
                    waiting.set()
                return super().result()

        entered = threading.Event()
        release = threading.Event()

        def read(*args, **kwargs):
            entered.set()
            self.assertTrue(release.wait(3))
            return b'sample'

        with patch.object(axo_chat, 'Future', ObservableLookup), \
                patch.object(axo_chat.subprocess, 'check_output', side_effect=read) as lookup:
            worker = axo_chat.warm_keychain()
            self.assertTrue(entered.wait(2))
            results = []
            chat = threading.Thread(target=lambda: results.append(axo_chat._api_key()))
            chat.start()
            self.assertTrue(waiting.wait(2))
            release.set()
            worker.join(3)
            chat.join(3)
            self.assertEqual(results, [b'sample'])
            self.assertEqual(axo_chat._api_key(), b'sample')
            lookup.assert_called_once()

    def test_unavailable_keychain_at_startup_recovers_on_chat(self):
        with patch.object(axo_chat.subprocess, 'check_output', side_effect=[OSError(), b'sample']) as lookup:
            axo_chat.warm_keychain().join(3)
            self.assertEqual(axo_chat._api_key(), b'sample')
            self.assertEqual(lookup.call_count, 2)

    def test_lookup_failures_can_be_retried(self):
        with patch.object(axo_chat.subprocess, 'check_output', side_effect=[OSError(), b'', b'sample']):
            for _ in range(2):
                with self.assertRaises(axo_chat.APIError):
                    axo_chat._api_key()
            self.assertEqual(axo_chat._api_key(), b'sample')

    def test_only_authentication_failure_invalidates_cached_key(self):
        with patch.object(axo_chat.subprocess, 'check_output', side_effect=[b'first', b'next']) as lookup, \
                patch.object(axo_chat.http.client, 'HTTPSConnection') as connect:
            connection = connect.return_value
            message = {'messages': [{'role': 'user', 'content': 'sample'}]}
            for status, count in [(429, 1), (503, 1), (401, 1), (429, 2)]:
                connection.getresponse.return_value = Mock(status=status)
                with self.assertRaises(axo_chat.APIError):
                    axo_chat.reply(message)
                self.assertEqual(lookup.call_count, count)
            self.assertEqual(connection.request.call_args.args[3]['Authorization'], b'Bearer next')
