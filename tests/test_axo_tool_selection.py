"""The routing transport accepts a question and returns one validated read operation."""
import json
import unittest
from unittest.mock import Mock, patch

import axo_chat


class SelectionTests(unittest.TestCase):
    def test_personal_question_offers_strict_tools_and_no_record_context(self):
        question = "Have I ever managed more than 100 kilos on bench?"
        arguments = dict(exercise="bench press", measure="over", load=100, unit="kg")
        selection = {"type": "function_call", "name": "exercise_performance",
                     "arguments": json.dumps(arguments)}
        with patch.object(axo_chat, "_api_key", return_value=b"fixture"), patch.object(
                axo_chat.http.client, "HTTPSConnection") as connect:
            response = Mock(status=200)
            response.read.return_value = json.dumps({"status": "completed", "output": [selection]})
            connect.return_value.getresponse.return_value = response
            result = axo_chat.select_lookup({"model": "gpt-6.3-astra", "question": question})
            body = json.loads(connect.return_value.request.call_args.args[2])
        self.assertEqual(body["input"], [{"role": "user", "content": question}])
        self.assertEqual(body["model"], "gpt-6.3-astra")
        self.assertEqual(body["tool_choice"], "required")
        self.assertFalse(body["parallel_tool_calls"])
        self.assertFalse(body["store"])
        self.assertTrue(all(t["strict"] for t in body["tools"]))
        self.assertEqual(result, {"tool": "exercise_performance", "arguments": arguments})

    def test_refuses_extra_context_and_malformed_calls(self):
        with self.assertRaises(axo_chat.APIError):
            axo_chat.select_lookup(dict(model="gpt-6.1-terra", question="hello", sessions=[]))
        item = dict(type="function_call", name="active_workout", arguments="{}")
        for output in [[], [item, item], [dict(item, name="delete_workout")],
                       [dict(item, arguments='{"workout":1}')],
                       [dict(item, name="exercise_performance", arguments=json.dumps(
                           dict(exercise="bench", measure="over", load=None, unit="kg")))]]:
            with self.subTest(output=output), self.assertRaises(ValueError):
                axo_chat._selection(dict(status="completed", output=output))
