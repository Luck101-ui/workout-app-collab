"""Plain text chat for the authenticated owner of the private web app."""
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
    model = payload.get("model", "gpt-6.1-terra")
    if model not in ("gpt-6.1-terra", "gpt-6.3-astra"):
        raise APIError(400, "model", "Choose Terra or Astra for Axo Pro.")
    if not _slot.acquire(blocking=False):
        raise APIError(429, "busy", "Another answer is in progress. Try again shortly.")
    try:
        return _request(messages, on_delta, model)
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


def _request(messages, on_delta, model):
    key = _api_key()
    connection = http.client.HTTPSConnection("api.openai.com", timeout=60)
    try:
        connection.request("POST", "/v1/responses", json.dumps({
            "model": model, "input": messages, "store": False,
            "max_output_tokens": 2200, "stream": on_delta is not None,
        }), {"Authorization": b"Bearer " + key, "Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status != 200:
            if response.status == 401:
                _forget_key()
            if response.status == 429:
                raise APIError(429, "provider_limit", "OpenAI reached a usage limit. Check API credits or try later.")
            raise APIError(502, "provider", "OpenAI could not complete this request.")
        data = _stream(response, on_delta) if on_delta is not None else json.load(response)
    except (OSError, http.client.HTTPException, ValueError):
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
