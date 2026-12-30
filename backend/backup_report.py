"""Sanitized, time-limited backup status for the server and the Mac monitor."""
import json
import os
from pathlib import Path
import time


def backup_status(*, external=False, filename=None):
    """Read only the worker's small, replace-on-write status file."""
    unknown = {"state": "unknown"}
    filename = filename or os.environ.get("WORKOUT_BACKUP_STATUS")
    if not filename:
        return unknown
    if external:
        filename = Path(filename).with_name('external.json')
        try:
            filename.stat()
        except FileNotFoundError:
            return {"state": "off"}
        except OSError:
            return unknown
    try:
        with open(filename, "rb") as status:
            raw = status.read(1025)
        if len(raw) > 1024:
            return unknown
        data = json.loads(raw)
        checked = data["checked"]
        if type(checked) is not int or not 0 <= time.time() - checked < 45 * 60:
            return unknown
        if data["state"] == "failed":
            return {"state": "failed"}
        saved = data["saved"]
        if data["state"] != "verified" or type(saved) is not int or not 0 < saved <= checked:
            return unknown
        state = "verified" if time.time() - saved < 26 * 3600 else "overdue"
        return {"state": state, "saved": saved}
    except (OSError, KeyError, TypeError, ValueError, RecursionError):
        return unknown


def protection_status():
    result = {"backup": backup_status()}
    if os.environ.get("WORKOUT_BACKUP_STATUS"):
        result["external"] = backup_status(external=True)
    return result
