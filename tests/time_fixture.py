"""Minimum disposable SQL target for the optional time projection."""
import sqlite3
from contextlib import closing
from pathlib import Path

def initialize(path):
    with closing(sqlite3.connect(path)) as db:
        db.executescript("""
        CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
        INSERT INTO settings VALUES('go_live_utc','2026-11-16T16:00:00Z');
        CREATE TABLE sync_state(source,scope,checkpoint,last_attempt_at,last_success_at,last_error,PRIMARY KEY(source,scope));
        CREATE TABLE sessions(workspace_id,external_id,started_at_utc,ended_at_utc,description);
        """)
        db.executescript(Path(__file__).with_name('time_fixture.sql').read_text())
