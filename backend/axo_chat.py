"""Owner chat and model-selected device tools."""
from concurrent.futures import Future
import http.client
import json
from pathlib import Path
import subprocess
import sys
import threading

from database import APIError

_slot = threading.BoundedSemaphore(1)
_key_lock = threading.Lock()
_key_lookup = None


def _enum(*items):
    return {"type": "string", "enum": list(items)}


def _tool(name, description, **properties):
    return {"type": "function", "name": name, "description": description, "strict": True,
            "parameters": {"type": "object", "properties": properties,
                           "required": list(properties), "additionalProperties": False}}


_text = {"type": "string"}
_tools = [
    _tool("exercise_performance", "Read a personal lift record, estimated 1RM, latest logged session, or compare the heaviest actual working set with a load. Extract the exercise name and equipment as stated. Use empty exercise for an omitted lift. 'previous' means the one before the session already being discussed. Set load to null unless comparing a threshold.",
          exercise=_text, measure=_enum("record", "latest", "previous", "over", "at_least"),
          load={"type": ["number", "null"]}, unit=_enum("kg", "lb", "profile")),
    _tool("training_week", "Read the saved weekly training plan or a calendar week of scheduled workouts.", period=_enum("selected", "this", "next", "last")),
    _tool("scheduled_day", "Read a particular day's planned workout. Preserve relative dates and weekday qualifiers for the local calendar. Use today for the workout the user can start today.", day=_text),
    _tool("workout_completion", "Check if a scheduled workout was actually completed. Give the user's date expression, or an empty string if unknown.", day=_text),
    _tool("active_workout", "Read current workout, logged and remaining sets, or show Resume."),
    _tool("goal_progress", "Check progress toward a saved goal or weekly workout target. Extract the goal subject; empty for an unspecified goal.", subject=_text),
    _tool("saved_item", "Find a saved item in the user's library. Extract the item name, empty to browse.", collection=_enum("template", "weekly plan", "goal"), subject=_text),
    _tool("rest_remaining", "Read current rest countdown status."),
    _tool("follow_up", "Resolve a short continuation or correction using the prior card on the device. Include the clarified exercise, item, weekday or answer if stated.", subject=_text),
    _tool("app_flow", "Use the existing on-device flow for creating, saving or starting workouts and plans, timer commands, or calendar calculations."),
    _tool("general_chat", "Use normal chat for general questions, explanations and conversation."),
    _tool("clarify", "Ask one short question if the requested personal lookup or its scope cannot be determined or supported.", question=_text),
]
# Only stable public IDs are sent to the model. Storage bindings belong to the app.
_setting_ids = tuple(json.loads(Path(__file__).with_name("axo_settings.json").read_text()))
_setting_tools = [
    _tool("get_setting", "Read one saved on/off preference on this device. Use for status questions, including whether something is muted or enabled.", setting=_enum(*_setting_ids)),
    _tool("set_setting", "Set one saved preference only when the user asks for a change with a clear target state. Muting the rest beep means rest_timer_sound off. For advice or how-to questions use general_chat. For ambiguous, conditional, unsupported or multiple changes use clarify. For an unspecified timer such as 'turn off the timer', clarify whether to stop this countdown or disable automatic rest timers. Explicit countdown commands use app_flow.", setting=_enum(*_setting_ids), enabled={"type": "boolean"}),
]
_tool_specs = {tool["name"]: tool["parameters"]["properties"] for tool in [*_tools, *_setting_tools]}


def _selection(data, settings=False):
    if not isinstance(data, dict) or not isinstance(data.get("output"), list):
        raise ValueError("Invalid routing response")
    calls = [item for item in data["output"] if isinstance(item, dict) and item.get("type") == "function_call"]
    if data.get("status") != "completed" or len(calls) != 1:
        raise ValueError("Expected one completed lookup selection")
    name = calls[0].get("name")
    if not settings and name in ("get_setting", "set_setting"):
        raise ValueError("Settings tools unavailable for this client")
    fields = _tool_specs.get(name)
    args = json.loads(calls[0].get("arguments") or "{}")
    if fields is None or not isinstance(args, dict) or fields.keys() != args.keys():
        raise ValueError("Unrecognised lookup")
    for key, spec in fields.items():
        value = args[key]
        if spec["type"] == "string":
            if not isinstance(value, str) or len(value) > 240 or "enum" in spec and value not in spec["enum"]:
                raise ValueError("Invalid lookup argument")
        elif spec["type"] == "boolean":
            if type(value) is not bool:
                raise ValueError("Expected On or Off")
        elif value is not None and (type(value) not in (int, float) or not 0 <= value <= 1000000):
            raise ValueError("Invalid load")
    if name == "exercise_performance" and (args["measure"] in ("over", "at_least")) != (args["load"] is not None):
        raise ValueError("Incomplete load comparison")
    return {"tool": name, "arguments": args}


def select_lookup(payload, settings=False):
    if not isinstance(payload, dict) or set(payload) != {"model", "question"}:
        raise APIError(400, "route", "Send only the question and selected model.")
    question = payload["question"]
    if not isinstance(question, str) or not question.strip() or len(question) > 600:
        raise APIError(400, "question", "Enter a question of up to 600 characters.")
    return _run([{"role": "user", "content": question}], None, payload["model"], routing=True, settings=settings)


def reply(payload, on_delta=None):
    messages = payload.get("messages") if isinstance(payload, dict) else None
    if not isinstance(messages, list) or not 1 <= len(messages) <= 15 or len(messages) % 2 != 1:
        raise APIError(400, "messages", "Send a question with up to seven previous replies.")
    for index, message in enumerate(messages):
        role = "assistant" if index % 2 else "user"
        if (not isinstance(message, dict) or set(message) != {"role", "content"}
                or message["role"] != role or not isinstance(message["content"], str)
                or not message["content"].strip() or len(message["content"]) > (600 if role == "user" else 16000)):
            raise APIError(400, "message", "Invalid chat message.")
    return _run(messages, on_delta, payload.get("model", "gpt-6.1-terra"))


def _run(messages, on_delta, model, routing=False, settings=False):
    if model not in ("gpt-6.1-terra", "gpt-6.3-astra"):
        raise APIError(400, "model", "Choose Terra or Astra for Axo Pro.")
    if not _slot.acquire(blocking=False):
        raise APIError(429, "busy", "Another answer is in progress. Try again shortly.")
    try:
        return _request(messages, on_delta, model, routing=routing, settings=settings)
    finally:
        _slot.release()


def _read_keychain():
    try:
        key = subprocess.check_output(
            ["/usr/bin/security", "find-generic-password", "-s", "axo-development-openai",
             "-a", "axo-harness", "-w", str(Path.home() / "Library/Keychains/login.keychain-db")],
            timeout=25, stderr=subprocess.DEVNULL).strip()
    except (OSError, subprocess.SubprocessError):
        raise APIError(503, "credential", "The Mac could not access the Axo API key.")
    if not key:
        raise APIError(503, "credential", "The Axo API key is empty.")
    return key


def _forget_key():
    global _key_lookup
    with _key_lock:
        _key_lookup = None


def _api_key():
    global _key_lookup
    with _key_lock:
        lookup = _key_lookup
        if lookup is None:
            lookup = _key_lookup = Future()
            load = True
        else:
            load = False
    if load:
        try:
            lookup.set_result(_read_keychain())
        except Exception as error:
            lookup.set_exception(error)
            _forget_key()
    return lookup.result()


def warm_keychain():
    def warm():
        try:
            _api_key()
        except APIError:
            print("Axo Keychain warm-up unavailable; chat will retry.", file=sys.stderr, flush=True)
        else:
            print("Axo Keychain warm-up complete.", file=sys.stderr, flush=True)

    worker = threading.Thread(target=warm, name="axo-keychain-warmup", daemon=True)
    worker.start()
    return worker


def _request(messages, on_delta, model, *, routing=False, settings=False):
    key = _api_key()
    connection = http.client.HTTPSConnection("api.openai.com", timeout=60)
    try:
        body = {"model": model, "input": messages, "store": False, "max_output_tokens": 2200,
                "stream": on_delta is not None}
        if routing:
            body.update(tools=[*_tools, *_setting_tools] if settings else _tools, tool_choice="required", parallel_tool_calls=False,
                        instructions="Choose the function that captures the user's meaning in this workout app. Interpret paraphrases, shorthand and likely exercise typos. For personal facts use an applicable lookup even when the user has not shared their records in chat. Do not assume an equipment variant, invent a date, discard a constraint, or invent a result. The app has the records and runs the function. Use clarify for an unsupported comparison. A short answer such as barbell, Wednesday, or the one before that may be a follow_up; the client knows the conversation. A question about how an exercise works is general chat.")
            if settings:
                body["instructions"] += " Use get_setting for questions about current on/off preferences and set_setting for an explicit request for one supported preference. Never substitute a related setting for an unsupported request. For an ambiguous timer request, ask whether they mean the current countdown or the saved setting, and suggest explicit replies."
        connection.request("POST", "/v1/responses", json.dumps(body),
                           {"Authorization": b"Bearer " + key, "Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status != 200:
            if response.status == 401:
                _forget_key()
            if response.status == 429:
                raise APIError(429, "provider_limit", "OpenAI reached a usage limit. Check API credits or try later.")
            raise APIError(502, "provider", "OpenAI could not complete this request.")
        data = _stream(response, on_delta) if on_delta is not None else json.load(response)
        if routing:
            return _selection(data, settings)
    except (OSError, http.client.HTTPException, ValueError, TypeError):
        raise APIError(502, "provider", "Could not read a reply from OpenAI.")
    finally:
        connection.close()
    text = "\n".join(part.get("text") or part.get("refusal") or ""
                     for item in data.get("output", []) if item.get("type") == "message"
                     for part in item.get("content", [])).strip()
    if not text or len(text) > 16000 or data.get("status") != "completed":
        raise APIError(502, "incomplete", "OpenAI did not finish a reply. Try a shorter question.")
    return {"reply": text}

def _stream(response, on_delta):
    length = 0
    for line in response:
        if not line.startswith(b"data:"):
            continue
        raw = line[5:].strip()
        if raw == b"[DONE]":
            break
        event = json.loads(raw)
        kind = event.get("type")
        if kind in ("response.output_text.delta", "response.refusal.delta"):
            delta = event["delta"]
            length += len(delta)
            if length > 16000:
                break
            on_delta(delta)
        elif kind == "response.completed":
            return event["response"]
        elif kind in ("response.failed", "response.incomplete", "error"):
            break
    raise APIError(502, "interrupted", "The reply was interrupted. Your draft is saved.")
