"""Per-installation bearer sessions for PostgreSQL. Only digests are stored."""
import re
import secrets

from accounts import ADMIN_KINDS
from database import APIError, now_iso


SESSION = 'ws1.'
PAIR = 'pair1.'


def denied():
    raise APIError(401, 'session', 'Session ended. Reconnect with your private account code.')


def resolve(accounts, token, pairing):
    """Keep the ordinary account, role and workspace checks for every bearer."""
    digest = accounts.digest(token)
    with accounts.connect() as con:
        if token.startswith(PAIR):
            if not pairing:
                denied()
            actor = con.execute("""SELECT a.* FROM spaces a
                JOIN workout.device_sessions s ON (s.account_id,s.generation)=(a.id,a.generation)
                JOIN workout.device_links l ON l.session_id=s.id
                WHERE a.active AND l.credential_hash=? AND l.expires_at>now()""", (digest,)).fetchone()
        else:
            actor = con.execute("""SELECT a.* FROM spaces a
                JOIN workout.device_sessions s ON (s.account_id,s.generation)=(a.id,a.generation)
                WHERE a.active AND s.credential_hash=?""", (digest,)).fetchone()
            if actor:
                con.execute("""UPDATE workout.device_sessions SET seen_at=now()
                    WHERE credential_hash=? AND seen_at < now()-interval '30 seconds'""", (digest,))
        if not actor:
            denied()
        return actor


def label(value):
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= 60 or not value.isprintable():
        raise APIError(400, 'device', 'Enter a device name with 1 to 60 characters.')
    return value.strip()


def handle(accounts, actor, row, headers, payload=None, *, write=False):
    if (not getattr(accounts, 'postgres', False) or not actor or actor['kind']=='demo'
            or actor['id'] != row['id']):
        raise APIError(403, 'device', 'Open your own PostgreSQL profile.')
    if write and not isinstance(payload, dict):
        raise APIError(400, 'device', 'Invalid device request.')
    action = payload.get('action') if write else 'list'
    token = headers.get('Authorization', '')[7:]
    digest = accounts.digest(token)
    scope = (actor['id'], actor['generation'])
    with accounts.connect() as con:
        # Serialize enrollment, account rotation and revocation on this account.
        account = con.execute("""SELECT token_hash FROM workout.accounts
            WHERE id=? AND generation=? AND active FOR UPDATE""", scope).fetchone()
        if not account or account[0] != actor['token_hash']:
            denied()
        if action == 'register':
            client = payload.get('client')
            if client not in ('web','ios'):
                raise APIError(400, 'device', 'Choose a device type.')
            name = label(payload.get('name'))
            if token.startswith(PAIR):
                if not con.execute("""DELETE FROM workout.device_links l USING workout.device_sessions s
                        WHERE l.session_id=s.id AND l.credential_hash=? AND l.expires_at>now()
                        AND s.account_id=? AND s.generation=? RETURNING l.session_id""",
                        (digest, *scope)).fetchone():
                    denied()
            elif token.startswith(SESSION) or digest != account[0]:
                raise APIError(403, 'device', 'Use a private account code to register a new device.')
            credential = SESSION + secrets.token_urlsafe(32)
            con.execute("""INSERT INTO workout.device_sessions
                (account_id,generation,credential_hash,client,label) VALUES (?,?,?,?,?)""",
                (*scope, accounts.digest(credential), client, name))
            return {'credential': credential}

        current = con.execute("""SELECT id::text FROM workout.device_sessions
            WHERE account_id=? AND generation=? AND credential_hash=?""", (*scope,digest)).fetchone()
        if not current:
            raise APIError(403, 'device', 'Register this device first.')
        if action == 'synced':
            con.execute('UPDATE workout.device_sessions SET synced_at=now(),seen_at=now() WHERE id=?::uuid',
                        (current[0],))
            return {'ok': True}
        if action == 'pair' and actor['kind'] in ADMIN_KINDS:
            link = PAIR + secrets.token_urlsafe(32)
            con.execute("""INSERT INTO workout.device_links(session_id,credential_hash,expires_at)
                VALUES (?::uuid,?,now()+interval '10 minutes') ON CONFLICT(session_id) DO UPDATE
                SET credential_hash=excluded.credential_hash, expires_at=excluded.expires_at""",
                (current[0], accounts.digest(link)))
            return {'link': link}
        if action in ('rename','revoke','logout'):
            target = payload.get('id')
            if not isinstance(target, str) or not re.fullmatch(r'[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}',target):
                raise APIError(400, 'device', 'Invalid session identifier.')
            if action == 'rename':
                result = con.execute("""UPDATE workout.device_sessions SET label=?
                    WHERE account_id=? AND generation=? AND id=?::uuid RETURNING id""",
                    (label(payload.get('name')), *scope, target))
            else:
                if (action == 'logout') != (target == current[0]):
                    raise APIError(403, 'device', 'Check the selected device.')
                result = con.execute("""DELETE FROM workout.device_sessions
                    WHERE account_id=? AND generation=? AND id=?::uuid RETURNING id""", (*scope,target))
            if not result.fetchone():
                raise APIError(404, 'device', 'Session already ended. Refresh devices.')
            if action == 'logout':
                return {'ok': True}
        elif action != 'list':
            raise APIError(400, 'device', 'Unknown device action.')

        rows = con.execute("""SELECT id::text AS id,label,client,signed_in_at,seen_at,synced_at,
                id=?::uuid AS is_current,
                seen_at >= now()-interval '2 minutes' AS recent
            FROM workout.device_sessions WHERE account_id=? AND generation=?
            ORDER BY is_current DESC,seen_at DESC,id""", (current[0],*scope))
        return {'devices': list(rows), 'checked_at': now_iso()}
