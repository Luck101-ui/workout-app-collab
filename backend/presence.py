"""Opt-in training presence, separate from workouts and administrator telemetry.
One-use invitations grant a signed-in friend read access to status only. No
account directory or automatic matching. Live exercises require a reciprocal
partner selection in addition to mutual connections and a fresh workout pulse.
"""
from social_sharing import Sharing, ACTIONS, blocked, clean
import json
import secrets
import time
import uuid
from database import APIError

TTL = 120
INVITE_TTL = 900

class Presence:
    def __init__(self, accounts):
        self.accounts = accounts
        with accounts.connect() as c:
            if not accounts.postgres: c.executescript('''
            CREATE TABLE IF NOT EXISTS presence_people(
              id TEXT PRIMARY KEY, space TEXT NOT NULL, generation INTEGER NOT NULL,
              name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, last_active REAL,
              UNIQUE(space,generation));
            CREATE TABLE IF NOT EXISTS presence_invites(
              digest TEXT PRIMARY KEY, owner TEXT NOT NULL, expires REAL NOT NULL);
            CREATE TABLE IF NOT EXISTS presence_links(
              owner TEXT NOT NULL, viewer TEXT NOT NULL, PRIMARY KEY(owner,viewer));
            CREATE TABLE IF NOT EXISTS presence_devices(
              owner TEXT NOT NULL, device TEXT NOT NULL, session TEXT, seen REAL NOT NULL,
              PRIMARY KEY(owner,device));
            ''')

            self.sharing = Sharing(self, c)

    def handle(self, actor, row, payload):
        if not isinstance(payload, dict):
            raise APIError(400, 'presence', 'Send a status request.')
        if actor['id'] != row['id'] or row['kind'] == 'demo':
            raise APIError(403, 'presence', 'Use your own personal account for friend activity.')
        if row['kind'] in ('real', 'developer') and not row['consent']:
            raise APIError(403, 'setup', 'Finish account setup first.')
        action = payload.get('action')
        if not isinstance(action, str) or action not in ACTIONS and action not in ('state', 'sharing', 'invite', 'connect', 'pulse', 'disconnect', 'revoke'):
            raise APIError(400, 'presence', 'Unknown status action.')
        now = time.time()
        with self.accounts.lock, self.accounts.connect() as c:
            me = c.execute('SELECT * FROM presence_people WHERE space=? AND generation=?',
                           (row['id'], row['generation'])).fetchone()
            if not me:
                c.execute('INSERT INTO presence_people(id,space,generation,name) VALUES(?,?,?,?)',
                          (str(uuid.uuid4()), row['id'], row['generation'], 'Workout friend'))
                me = c.execute('SELECT * FROM presence_people WHERE space=? AND generation=?',
                               (row['id'], row['generation'])).fetchone()
            my_id = me['id']
            if c.execute("SELECT 1 FROM social_reports WHERE subject=? AND decision='Suspend sharing'",(my_id,)).fetchone():
                raise APIError(403,'sharing','Sharing suspended. Contact the owner for review.')
            extra = {}
            c.execute('DELETE FROM presence_invites WHERE expires<=?', (now,))
            c.execute('DELETE FROM presence_devices WHERE seen<?', (now - TTL,))
            if action in ('sharing', 'connect'):
                name = payload.get('name')
                if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
                    raise APIError(400, 'name', 'Enter a display name of 1–80 characters.')
                c.execute('UPDATE presence_people SET name=? WHERE id=?', (clean(name,80), my_id))
            if action == 'sharing':
                enabled = payload.get('enabled')
                if type(enabled) is not bool:
                    raise APIError(400, 'sharing', 'Choose whether to share activity.')
                c.execute('UPDATE presence_people SET enabled=? WHERE id=?', (enabled, my_id))
                if not enabled:
                    c.execute('UPDATE presence_people SET last_active=NULL WHERE id=?', (my_id,))
                    c.execute('DELETE FROM presence_devices WHERE owner=?', (my_id,))
                    c.execute('DELETE FROM presence_invites WHERE owner=?', (my_id,))
            elif action == 'invite':
                if not me['enabled']:
                    raise APIError(400, 'sharing', 'Turn on activity sharing first.')
                token = secrets.token_urlsafe(18)
                c.execute('DELETE FROM presence_invites WHERE owner=?', (my_id,))
                c.execute('INSERT INTO presence_invites VALUES(?,?,?)',
                          (self.accounts.digest(token), my_id, now + INVITE_TTL))
                extra = {'invite': token, 'expires_in': INVITE_TTL}
            elif action == 'connect':
                code = payload.get('code')
                if not isinstance(code, str) or len(code) > 80:
                    raise APIError(400, 'invite', 'Enter a friend’s connection code.')
                invite = c.execute('''SELECT i.*,p.name FROM presence_invites i
                  JOIN presence_people p ON p.id=i.owner
                  JOIN spaces s ON s.id=p.space AND s.generation=p.generation
                  WHERE i.digest=? AND i.expires>? AND p.enabled AND s.active''',
                  (self.accounts.digest(code.strip()), now)).fetchone()
                if not invite or invite['owner'] == my_id or blocked(c, my_id, invite['owner']) or c.execute("SELECT 1 FROM social_reports WHERE subject=? AND decision='Suspend sharing'",(invite['owner'],)).fetchone():
                    raise APIError(400, 'invite', 'This code is unavailable. Ask your friend for a new code.')
                if c.execute('SELECT COUNT(*) FROM presence_links WHERE viewer=?', (my_id,)).fetchone()[0] >= 100:
                    raise APIError(400, 'limit', 'Disconnect an activity connection before adding another.')
                if c.execute('SELECT COUNT(*) FROM presence_links WHERE owner=?', (invite['owner'],)).fetchone()[0] >= 100:
                    raise APIError(400, 'limit', 'This friend has reached their activity connection limit.')
                c.execute('INSERT INTO presence_links VALUES(?,?) ON CONFLICT DO NOTHING', (invite['owner'], my_id))
                c.execute('DELETE FROM presence_invites WHERE digest=?', (invite['digest'],))
                extra = {'connected': {'id': invite['owner'], 'name': invite['name']}}
            elif action in ('disconnect', 'revoke'):
                peer = payload.get('id')
                if not isinstance(peer, str) or len(peer) > 80:
                    raise APIError(400, 'presence', 'Choose an activity connection.')
                pair = (peer, my_id) if action == 'disconnect' else (my_id, peer)
                c.execute('DELETE FROM presence_links WHERE owner=? AND viewer=?', pair)
            elif action == 'pulse' and me['enabled']:
                device, session = payload.get('device'), payload.get('session')
                if not isinstance(device, str) or not 1 <= len(device) <= 80:
                    raise APIError(400, 'presence', 'A device identity is required.')
                if session is not None and (not isinstance(session, str) or len(session) > 180):
                    raise APIError(400, 'presence', 'Invalid workout identity.')
                # A stale/finished/deleted session can never renew Training.
                if session and session not in self.active_sessions(row):
                    session = None
                c.execute('INSERT INTO presence_devices VALUES(?,?,?,?) ON CONFLICT(owner,device) '
                          'DO UPDATE SET session=excluded.session,seen=excluded.seen',
                          (my_id, device, session, now))
                c.execute('UPDATE presence_people SET last_active=? WHERE id=?', (now, my_id))
            training_sessions = {}
            snapshot = self.snapshot(c, my_id, now, training_sessions)
            return snapshot | self.sharing.handle(c, row, my_id, payload, now, snapshot, training_sessions) | extra

    def active_sessions(self, row):
        db = self.accounts.database(row)
        with db.transaction() as c:
            epoch = "floor(extract(epoch FROM started_at::timestamptz))::bigint" if db.postgres else "CAST(strftime('%s',started_at) AS INTEGER)"
            return {r[0]:r[1] for r in c.execute(f"SELECT id, {epoch} FROM sessions WHERE status='active'")}

    def session_state(self, person, session):
        with self.accounts.database(person).transaction() as c:
            return c.execute('SELECT status,started_at,ended_at FROM sessions WHERE id=?',(session,)).fetchone()

    def workout_progress(self, person, session, together=False, hidden=(), finished=False):
        db = self.accounts.database({'id': person['space'], 'generation': person['generation']})
        with db.transaction() as c:
            exercises = c.execute("""SELECT e.id,e.exercise_id,e.name,e.measurement,e.rest_seconds FROM session_exercises e
                JOIN sessions s ON s.id=e.session_id WHERE s.id=? AND s.status=?
                ORDER BY e.position""", (session, 'completed' if finished else 'active'))
            result = []
            for exercise in exercises:
                if exercise['id'] in hidden:
                    continue
                sets = [dict(row) for row in c.execute("""SELECT type,weight,reps,duration,distance,
                    completed,completed_at,effort_scale,effort_value,target_effort_scale,target_effort_value FROM session_sets
                    WHERE session_id=? AND exercise_instance_id=? ORDER BY position""",
                    (session, exercise['id']))]
                previous = self.previous_sets(c, exercise['exercise_id']) if sets else []
                for i, item in enumerate(sets):
                    if not together:
                        item.pop('completed_at', None)
                    if not together or not item['target_effort_scale']:
                        item.pop('target_effort_scale')
                        item.pop('target_effort_value')
                    item['previous'] = previous[min(i, len(previous)-1)] if previous else None
                info = {key: exercise[key] for key in ('exercise_id', 'rest_seconds')} if together else {}
                if together:
                    info['slot'] = exercise['id']
                result.append({**info, 'name': exercise['name'], 'measurement': exercise['measurement'],
                               'sets': sets, 'planned': len(sets),
                               'completed': sum(item['completed'] for item in sets)})
            return result

    @staticmethod
    def previous_sets(c, exercise_id):
        # Follow the editor's comparable history rules. Project only the values
        # shown in Previous, never notes, setup, source metadata or workout IDs.
        rows = c.execute("""SELECT s.snapshot FROM sessions s WHERE s.status='completed'
            AND s.id IN (SELECT session_id FROM session_exercises WHERE exercise_id=?)
            ORDER BY s.started_at DESC""", (exercise_id,))
        for row in rows:
            session = json.loads(row['snapshot'])
            source = session.get('import_source')
            if source and not source.get('date_confirmed'):
                continue
            for exercise in session.get('exercises', []):
                source = exercise.get('import_source')
                if exercise.get('exercise_id') != exercise_id or (source and not source.get('comparison')):
                    continue
                sets = [{key: item.get(key) for key in ('weight','reps','duration','distance')}
                        for item in exercise['sets'] if item['completed']
                        and not (item.get('import_source') or {}).get('uncertain')]
                if sets:
                    return sets
        return []

    def snapshot(self, c, my_id, now, training_sessions):
        me = dict(c.execute('SELECT id,name,enabled FROM presence_people WHERE id=?', (my_id,)).fetchone())
        friends = []
        for p in c.execute('''SELECT p.* FROM presence_links l
          JOIN presence_people p ON p.id=l.owner
          JOIN spaces s ON s.id=p.space AND s.generation=p.generation
          WHERE l.viewer=? AND s.active''', (my_id,)).fetchall():
            until = started = None
            if p['enabled']:
                active = self.active_sessions({'id':p['space'], 'generation':p['generation']})
                pulses = c.execute('SELECT session,seen FROM presence_devices WHERE owner=? AND seen>? ORDER BY seen DESC,device',
                                   (p['id'], now-TTL)).fetchall()
                for pulse in pulses:
                    if pulse['session'] in active:
                        until = pulse['seen'] + TTL
                        started = active[pulse['session']]
                        training_sessions[p['id']] = (p, pulse['session'])
                        break
            friends.append({'id':p['id'], 'name':p['name'], 'shared':bool(p['enabled']),
                            'training_until':until, 'training_started_at':started, 'last_active':p['last_active'] if p['enabled'] else None})
        viewers = [dict(r) for r in c.execute('''SELECT p.id,p.name FROM presence_links l
          JOIN presence_people p ON p.id=l.viewer
          JOIN spaces s ON s.id=p.space AND s.generation=p.generation
          WHERE l.owner=? AND s.active''', (my_id,)).fetchall()]
        return {'me':me, 'friends':friends, 'viewers':viewers, 'server_now':now}
