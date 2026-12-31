"""PostgreSQL groups and activity. Only commands cross the trust boundary."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import uuid

from database import APIError, encode
from social_sharing import require

COMMANDS = {
    'state','reconcile','group-save','group-archive','group-delete','member-add',
    'member-role','member-remove','post-create','post-delete','react','vote','reply',
    'share','workout-post','workout-audience','friends-auto','feed-group',
    'goal-save','goal-join','goal-leave','goal-manual','goal-archive',
    'module-save','module-join','module-leave','module-video','module-video-remove',
}

def person(value):
    return 'presence:' + value


def identity(c, row):
    args = (row['id'],row['generation'])
    c.execute("""INSERT INTO presence_people(id,space,generation,name)
                 VALUES(?,?,?,'Workout friend') ON CONFLICT(space,generation) DO NOTHING""",
              (str(uuid.uuid4()), *args))
    me = c.execute('SELECT id FROM presence_people WHERE space=? AND generation=?',args).fetchone()[0]
    require(not c.execute("SELECT 1 FROM social_reports WHERE subject=? AND decision='Suspend sharing'",(me,)).fetchone())
    return me


def projection(c, me, *, for_write=False):
    # Stable presence IDs, never registry IDs, invitations or administrator codes.
    actor = person(me)
    hidden = {r[0] for r in c.execute("""SELECT peer FROM social_rules WHERE owner=? AND blocked
        UNION SELECT owner FROM social_rules WHERE peer=? AND blocked
        UNION SELECT subject FROM social_reports WHERE decision='Suspend sharing'
        UNION SELECT p.id FROM presence_people p JOIN spaces s ON s.id=p.space
          WHERE NOT s.active OR s.generation<>p.generation""",(me,me))}
    contacts = [{'id':person(r['id']),'name':r['name'],'demo':False} for r in c.execute("""
        SELECT p.id,p.name FROM presence_links a JOIN presence_links b
        ON a.owner=b.viewer AND b.owner=a.viewer
        JOIN presence_people p ON p.id=a.viewer WHERE a.owner=?""",(me,)) if r['id'] not in hidden]
    friends = [v['id'] for v in contacts]
    row = c.execute('SELECT document FROM workout.community_preferences WHERE person=?',(me,)).fetchone()
    prefs = json.loads(row[0]) if row else {}
    auto = prefs.pop('auto',{})
    scope = """SELECT group_id FROM workout.community_members WHERE person=? AND active"""
    def docs(query, params):
        return [json.loads(r[0]) for r in c.execute(query,params)]
    groups = docs(f'SELECT document FROM workout.community_groups WHERE id IN ({scope})',(me,))
    for g in groups:
        g['autoSince'] = auto.get(g['id'])
    members = [dict(groupId=r['group_id'], userId=person(r['person']), role=r['role'],
                    name=r['name'],active=r['active']) for r in c.execute(f"""
        SELECT m.*,p.name FROM workout.community_members m JOIN presence_people p
          ON m.person=p.id WHERE m.group_id IN ({scope})""",(me,))]
    posts = docs(f"""SELECT document FROM workout.community_posts WHERE
        (group_id IN ({scope}) OR (group_id IS NULL AND author=ANY(?)))
        AND NOT (author=ANY(?))""",(me,[me,*[v.removeprefix('presence:') for v in friends]],list(hidden)))
    goals = docs(f'SELECT document FROM workout.community_goals WHERE group_id IN ({scope})',(me,))
    progress = docs(f"""SELECT document FROM workout.community_progress
        WHERE goal_id IN (SELECT id FROM workout.community_goals WHERE group_id IN ({scope}))""",(me,))
    if hidden and not for_write:
        # Filter nested replies only on output. Edits must preserve content
        # belonging to other members even if the current actor blocked them.
        blocked = {person(uid) for uid in hidden}
        for post in posts:
            post['replies'] = [r for r in post['replies'] if r['authorId'] not in blocked]
            post['reactions'] = [p for p in post['reactions'] if p not in blocked]
            if 'votes' in post:
                post['votes'] = {p:v for p,v in post['votes'].items() if p not in blocked}
        for group in groups:
            challenge = group.get('challenge')
            if challenge:
                challenge['members'] = [p for p in challenge['members'] if p['userId'] not in blocked]
        members = [m for m in members if m['userId'] not in blocked]
        goals = [g for g in goals if g['authorId'] not in blocked]
        visible = {g['id'] for g in goals}
        progress = [p for p in progress if p['userId'] not in blocked and p['goalId'] in visible]
    return dict(schema=1,connected=True,actorId=actor,groups=groups,members=members,contacts=contacts,
                friends=friends,posts=posts,goals=goals,participations=progress,
                **{'finishFriends':False,'feedHiddenGroups':[],'workoutAudiences':[],
                   'autoFriendsSince':None,'suppressed':[],**prefs})


def records(state):
    # Keep per-person automatic sharing out of the shared group document.
    tables = {}
    groups = {}
    auto = {}
    for group in state['groups']:
        record = dict(group)
        since = record.pop('autoSince',None)
        if since:
            auto[group['id']] = since
        groups[group['id']] = (group['ownerId'].removeprefix('presence:'), encode(record))
    tables['groups'] = groups
    tables['members'] = {(r['groupId'],r['userId'].removeprefix('presence:')):(r['role'],r.get('active',True)) for r in state['members']}
    for key in ['posts','goals']:
        tables[key] = {r['id']:(r['groupId'],r['authorId'].removeprefix('presence:'),encode(r)) for r in state[key]}
    tables['progress'] = {(r['goalId'],r['userId'].removeprefix('presence:')):(encode(r),) for r in state['participations']}
    prefs = {k:state[k] for k in ('finishFriends','feedHiddenGroups','workoutAudiences','autoFriendsSince','suppressed')}
    tables['preferences'] = {state['actorId'].removeprefix('presence:'):(encode(dict(auto=auto,**prefs)),)}
    return tables


# Static column names, ordered so parents precede their dependents.
COLUMNS = {
    'groups': (('id',),('owner','document')),
    'members': (('group_id','person'),('role','active')),
    'posts': (('id',),('group_id','author','document')),
    'goals': (('id',),('group_id','author','document')),
    'progress': (('goal_id','person'),('document',)),
    'preferences': (('person',),('document',)),
}


def persist(c, before, after):
    old, new = records(before), records(after)
    for table,(pk,fields) in COLUMNS.items():
        name = 'workout.community_'+table
        where = ' AND '.join(f'{field}=?' for field in pk)
        for key in old[table].keys()-new[table].keys():
            c.execute(f'DELETE FROM {name} WHERE {where}',key if isinstance(key,tuple) else (key,))
        for key,values in new[table].items():
            if old[table].get(key)==values:
                continue
            keys = key if isinstance(key,tuple) else (key,)
            if key in old[table]:
                update = ','.join(f'{field}=?' for field in fields)
                c.execute(f'UPDATE {name} SET {update} WHERE {where}',(*values,*keys))
            else:
                columns = pk+fields
                placeholders = ','.join('?' for _ in columns)
                c.execute(f"INSERT INTO {name}({','.join(columns)}) VALUES({placeholders})",(*keys,*values))


def apply(state, command, args, sessions,full_history=True):
    if command=='goal-save' and not args.get('id'):
        require(args.get('groupId'),'Personal goals stay on this device.',400)
    if command=='member-add':
        require(args.get('userId') in state['friends'],'Connect in both directions first.')
    try:
        proc = subprocess.run(['node','--max-old-space-size=256',str(Path(__file__).with_suffix('.cjs'))],
            input=encode(dict(state=state,command=command,args=args,sessions=sessions,fullHistory=full_history)),
            capture_output=True,text=True,check=True,timeout=10,env={'PATH':os.environ['PATH']})
        response = json.loads(proc.stdout)
    except (OSError,subprocess.SubprocessError,ValueError) as exc:
        raise APIError(503,'community','Group processing is unavailable. Try again.') from exc
    if 'error' in response:
        raise APIError(400,'community',response['error'][:220])
    return response['state'],response.get('result')


def handle(accounts,row,payload,*,shared_sessions=None):
    if not isinstance(payload,dict) or not isinstance(payload.get('command'),str):
        raise APIError(400,'community','Choose a group action.')
    command = payload['command']
    args = payload.get('args',{})
    require(command in COMMANDS and isinstance(args,dict),'Unknown group action.',400)
    nonce = None
    if command not in ('state','reconcile'):
        try:
            nonce = str(uuid.UUID(str(payload.get('op_id'))))
        except ValueError:
            raise APIError(400,'community','A unique operation ID is required.')
    with accounts.lock, accounts.database(row).transaction(write=True) as c:
        # Serialize read-modify-write across group members and API processes.
        c.execute('SELECT pg_advisory_xact_lock(85031703)')
        me = identity(c,row)
        result = None
        if nonce:
            fingerprint = hashlib.sha256(encode([command,args]).encode()).hexdigest()
            prior = c.execute("""SELECT fingerprint,result FROM workout.community_operations
                WHERE person=? AND op_id=?""",(me,nonce)).fetchone()
            if prior:
                require(prior['fingerprint']==fingerprint,'This operation was already used.',409)
                return {'state':projection(c,me),'result':json.loads(prior['result'])['value']}
        if command!='state':
            state = projection(c,me,for_write=True)
            sessions = shared_sessions if shared_sessions is not None else [json.loads(r[0]) for r in c.execute("SELECT snapshot FROM sessions WHERE status='completed'")]
            if shared_sessions is not None and command=='workout-post' and not args.get('groupIds') and args.get('friends') is False:
                updated,result=apply(state,'workout-audience',args,[],False)
            else:
                updated,result=apply(state,command,args,sessions,shared_sessions is None)
            persist(c,state,updated)
            if nonce:
                c.execute("""INSERT INTO workout.community_operations(person,op_id,fingerprint,result)
                     VALUES(?,?,?,?)""",(me,nonce,fingerprint,encode({'value':result})))
        return {'state':projection(c,me),'result':result}
