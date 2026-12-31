import unittest
from unittest.mock import Mock, patch

import axo_chat


class AxoKeyCache(unittest.TestCase):
    def setUp(self):
        axo_chat._api_key.cache_clear()
        self.addCleanup(axo_chat._api_key.cache_clear)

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
