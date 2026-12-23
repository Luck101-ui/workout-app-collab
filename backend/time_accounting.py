"""Retryable projection of completed workouts into central SQL time accounting.

Read the authoritative workout database afresh on each pass. The projection and
checkpoint commit together; failures retain the previous projection. No network,
Toggl writes, migrations or implicit creation of a missing database.
"""
from contextlib import closing
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import threading
import time

# Use an explicit, existing destination. Owner pipeline code is not bundled.
class _pipeline:
    @staticmethod
    def connect(path,readonly=False):
        mode = "ro" if readonly else "rw"
        return sqlite3.connect(Path(path).resolve().as_uri()+"?mode="+mode,uri=True)

def epoch(value):
    instant = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if instant.tzinfo is None:
        raise ValueError('Workout timestamp lacks timezone')
    return int(instant.timestamp())


def reconcile(workout_db, time_db, now=None):
    stamp = (now or datetime.now(timezone.utc)).isoformat()
    # Take the destination writer lock BEFORE the source snapshot so concurrent
    # reconciliations cannot publish older source state after a newer projection.
    with closing(_pipeline.connect(time_db)) as dest:
        dest.execute('PRAGMA busy_timeout=1000')
        try:
            dest.execute('BEGIN IMMEDIATE')
            cutoff = epoch(dest.execute("SELECT value FROM settings WHERE key='go_live_utc'").fetchone()[0])
            with closing(sqlite3.connect(Path(workout_db).resolve().as_uri()+'?mode=ro', uri=True)) as source:
                source.execute('PRAGMA query_only=ON')
                source.execute('BEGIN')
                rows = source.execute("SELECT id,name,started_at,ended_at,version,updated_at,snapshot FROM sessions WHERE status='completed'").fetchall()
            records = []
            for ident, name, start, end, version, updated, snapshot in rows:
                imported = json.loads(snapshot).get("import_source")
                if imported and not (imported.get("date_confirmed") and imported.get("duration_confirmed")):
                    continue
                start, end = epoch(start), epoch(end)
                if end < start or not ident or not name or version < 1:
                    raise ValueError('Invalid completed workout')
                if end > cutoff:
                    records.append((ident,name,start,end,version,updated))
            # The table is exclusively owned by this complete-snapshot connector.
            dest.execute('CREATE TEMP TABLE observed_workouts(id TEXT PRIMARY KEY)')
            dest.executemany('INSERT INTO observed_workouts VALUES(?)', [(r[0],) for r in records])
            dest.executemany('''INSERT INTO workout_time_sessions VALUES(?,?,?,?,?,?)
                ON CONFLICT(workout_id) DO UPDATE SET name=excluded.name,
                started_at_utc=excluded.started_at_utc,ended_at_utc=excluded.ended_at_utc,
                source_version=excluded.source_version,source_updated_at=excluded.source_updated_at
                WHERE source_version<>excluded.source_version OR name<>excluded.name
                OR started_at_utc<>excluded.started_at_utc OR ended_at_utc<>excluded.ended_at_utc
                OR source_updated_at<>excluded.source_updated_at''', records)
            dest.execute('DELETE FROM workout_time_sessions WHERE workout_id NOT IN (SELECT id FROM observed_workouts)')
            checkpoint=json.dumps({'records':len(records)})
            dest.execute('''INSERT INTO sync_state VALUES('workout_app','local',?,?,?,NULL)
                ON CONFLICT(source,scope) DO UPDATE SET checkpoint=excluded.checkpoint,
                last_attempt_at=excluded.last_attempt_at,last_success_at=excluded.last_success_at,last_error=NULL''',
                (checkpoint,stamp,stamp))
            dest.commit()
            return {'records':len(records),'last_success_at':stamp,'last_error':None}
        except Exception as error:
            dest.rollback()
            # Preserve the successful checkpoint and previously recorded time.
            try:
                with dest:
                    dest.execute('''INSERT INTO sync_state(source,scope,last_attempt_at,last_error)
                        VALUES('workout_app','local',?,?) ON CONFLICT(source,scope) DO UPDATE SET
                        last_attempt_at=excluded.last_attempt_at,last_error=excluded.last_error''',
                        (stamp,type(error).__name__))
            except sqlite3.Error:
                pass
            raise


class TimeAccounting:
    """Runs in the existing HTTP service loop; no separate scheduled job."""
    def __init__(self, workout_db, time_db):
        self.workout_db, self.time_db = workout_db, time_db
        self.pending = threading.Event()
        self.next_attempt = 0
        self.status = {'enabled':True,'last_success_at':None,'last_error':None}

    def request(self):
        self.pending.set()

    def tick(self):
        if not self.pending.is_set() and time.monotonic() < self.next_attempt:
            return
        self.pending.clear()
        try:
            self.status = {'enabled':True, **reconcile(self.workout_db,self.time_db)}
        except Exception as error:
            self.status = {**self.status,'last_error':type(error).__name__}
        finally:
            self.next_attempt = time.monotonic()+30
