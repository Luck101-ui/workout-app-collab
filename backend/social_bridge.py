"""Social-only calls from the private Workout service on the same Mac."""
import hmac
import os
from pathlib import Path
import uuid

from database import APIError
from social_sharing import require


def authorized(headers):
    location = os.environ.get('WORKOUT_SOCIAL_BRIDGE_SECRET_FILE')
    try:
        token = Path(location).read_text().strip() if location else ''
    except OSError:
        return False
    return (len(token)>=40 and headers.get('Host','').split(':')[0]=='127.0.0.1'
            and not headers.get('X-Forwarded-Host') and not headers.get('Forwarded')
            and hmac.compare_digest(headers.get('Authorization',''), 'Bearer '+token))


def account(accounts, source):
    require(isinstance(source,dict) and isinstance(source.get('name'),str),'Invalid source profile.',400)
    space, generation = source.get('id'), source.get('generation')
    require(isinstance(space,str) and len(space)<=128 and type(generation) is int and generation>0,
            'Invalid source profile.',400)
    with accounts.connect() as c:
        c.execute('SELECT pg_advisory_xact_lock(85031704)')
        link=c.execute('SELECT account_id,generation FROM workout.social_account_links WHERE source_space=? AND source_generation=?',
                       (space,generation)).fetchone()
        if not link:
            target='social-'+uuid.uuid4().hex
            # No sign-in credential. This account can only be used by the social bridge.
            c.execute("INSERT INTO workout.accounts(id,name,kind,consent) VALUES(?,?,'real','{}'::jsonb)",
                      (target,source['name'][:60]))
            c.execute('INSERT INTO workout.workspaces(account_id,generation) VALUES(?,1)',(target,))
            c.execute('INSERT INTO workout.social_account_links(source_space,source_generation,account_id,generation) VALUES(?,?,?,1)',(space,generation,target))
            link={'account_id':target,'generation':1}
        row=c.execute('SELECT * FROM spaces WHERE id=? AND generation=? AND active',(link['account_id'],link['generation'])).fetchone()
        require(row and row['kind']!='demo','This social account is unavailable.',403)
        c.execute("""INSERT INTO presence_people(id,space,generation,name) VALUES(?,?,?,?)
                     ON CONFLICT(space,generation) DO NOTHING""",(str(uuid.uuid4()),row['id'],row['generation'],source['name'][:80]))
        return dict(row)


def sync_access(accounts,changes):
    require(isinstance(changes,list) and len(changes)<=25,'Invalid access update.',400)
    with accounts.connect() as c:
        c.execute('SELECT pg_advisory_xact_lock(85031704)')
        for change in changes:
            require(isinstance(change,dict) and isinstance(change.get('space'),str)
                    and type(change.get('revision')) is int and change.get('active') in (0,1),
                    'Invalid access update.',400)
            link=c.execute('''UPDATE workout.social_account_links SET revision=?
                WHERE source_space=? AND source_generation=? AND revision<? RETURNING account_id''',
                (change['revision'],change['space'],change.get('generation'),change['revision'])).fetchone()
            if link and link[0].startswith('social-'):
                c.execute('UPDATE workout.accounts SET active=? WHERE id=?',(bool(change['active']),link[0]))
    return {'saved':True}


def serve(server, payload):
    if isinstance(payload,dict) and payload.get('route')=='health':
        with server.accounts.connect() as c:
            c.execute('SELECT digest FROM workout.friend_invitations LIMIT 0')
            c.execute('SELECT source_space FROM workout.social_account_links LIMIT 0')
        return {'shared_social':True}
    if isinstance(payload,dict) and payload.get('route')=='access':
        return sync_access(server.accounts,payload.get('changes'))
    require(isinstance(payload,dict) and payload.get('route') in ('friends','community','presence')
            and isinstance(payload.get('data'),dict),'Invalid social request.',400)
    row=account(server.accounts,payload.get('source'))
    route=payload.get('route')
    data=payload.get('data',{})
    if route=='friends':
        from friend_invites import handle
        return handle(server.accounts,row,data)
    if route=='community':
        from community import handle
        return handle(server.accounts,row,data,shared_sessions=payload.get('sessions',[]))
    if route=='presence':
        return server.presence.handle(row,row,data)
    raise APIError(404,'route','Unknown social operation.')
