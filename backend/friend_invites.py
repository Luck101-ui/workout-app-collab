"""Single-use friendship invitations. Only the digest is retained by the service."""
import secrets
from datetime import datetime, timedelta, timezone

from community import identity
from database import APIError
from social_sharing import blocked, clean, require


def handle(accounts, row, payload):
    require(isinstance(payload,dict),'Choose an invitation action.',400)
    action = payload.get('action')
    require(action in ('create', 'preview', 'accept'), 'Unknown invitation action.', 400)
    name = payload.get('name')
    with accounts.database(row).transaction(write=True) as c:
        # Serialize accepts with each other and with group projections.
        c.execute('SELECT pg_advisory_xact_lock(85031703)')
        me = identity(c, row)
        if action in ('create', 'accept') and isinstance(name, str) and name.strip():
            c.execute('UPDATE presence_people SET name=? WHERE id=?', (clean(name, 80), me))
        if action == 'create':
            token = secrets.token_urlsafe(24)
            expires = datetime.now(timezone.utc) + timedelta(days=7)
            c.execute('DELETE FROM workout.friend_invitations WHERE expires_at<=now()')
            count=c.execute('SELECT count(*) FROM workout.friend_invitations WHERE issuer=? AND recipient IS NULL',(me,)).fetchone()[0]
            require(count<100,'You already have 100 open invitations.',429)
            c.execute('INSERT INTO workout.friend_invitations(digest,issuer,expires_at) VALUES(?,?,?)',
                      (accounts.digest(token), me, expires))
            return {'token': token, 'expires': expires.isoformat()}
        token = payload.get('token')
        require(isinstance(token,str) and len(token)==32, 'This invitation is unavailable.', 400)
        digest = accounts.digest(token)
        invite = c.execute("""SELECT i.issuer,i.recipient,p.name FROM workout.friend_invitations i
            JOIN presence_people p ON p.id=i.issuer
            JOIN spaces s ON s.id=p.space AND s.active AND s.generation=p.generation
            WHERE i.digest=? AND i.expires_at>now() FOR UPDATE OF i""",(digest,)).fetchone()
        if (not invite or invite['issuer']==me or invite['recipient'] not in (None,me)
                or blocked(c,me,invite['issuer']) or c.execute(
                    "SELECT 1 FROM social_reports WHERE subject=? AND decision='Suspend sharing'",(invite['issuer'],)).fetchone()):
            raise APIError(400,'invite','This invitation is unavailable. Ask for a fresh link.')
        peer = invite['issuer']
        links = c.execute('SELECT owner FROM presence_links WHERE (owner=? AND viewer=?) OR (owner=? AND viewer=?)',
                          (peer,me,me,peer)).fetchall()
        connected = len(links)==2
        if invite['recipient'] and not connected:
            raise APIError(410,'invite','This invitation has already been used.')
        if action=='accept' and not invite['recipient']:
            for owner,viewer in ((peer,me),(me,peer)):
                if any(r['owner']==owner for r in links):
                    continue
                for column,person in (('owner',owner),('viewer',viewer)):
                    count=c.execute(f'SELECT COUNT(*) FROM presence_links WHERE {column}=?',(person,)).fetchone()[0]
                    require(count<100,'Friend limit reached.',400)
                c.execute('INSERT INTO presence_links(owner,viewer) VALUES(?,?) ON CONFLICT DO NOTHING',(owner,viewer))
            c.execute('UPDATE workout.friend_invitations SET recipient=? WHERE digest=?',(me,digest))
            connected=True
        return {'name':invite['name'], 'connected':connected}
