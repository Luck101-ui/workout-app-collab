"""Forward authenticated community commands over loopback; private workout sync stays local."""
import http.client
import json
import os
from database import APIError

PATH='/api/social-bridge'


def scope(row):
    return f"social:{row['id']}:{row['generation']}"


def shared_session(db, data):
    # Only the committed workout selected by the account is eligible. Explicit
    # projection excludes workout notes, setup history and private preferences.
    if data.get('command') not in ('share','workout-post','workout-audience'):
        return []
    args=data.get('args') or {}
    if not isinstance(args,dict):
        raise APIError(400,'input','Choose a workout action.')
    if data.get('command')!='share' and not (args.get('friends') or args.get('groupIds')):
        return []
    with db.connect() as c:
        result=c.execute("SELECT snapshot FROM sessions WHERE id=? AND status='completed'",(args.get('sessionId'),)).fetchone()
    if not result:
        raise APIError(409,'workout','Sync this completed workout before sharing.')
    session=json.loads(result[0])
    item={k:session[k] for k in ('id','name','status','started_at','ended_at')}
    item['exercises']=[]
    for exercise in session.get('exercises',[]):
        e={k:exercise.get(k) for k in ('exercise_id','name','measurement')}
        e['sets']=[{k:s.get(k) for k in ('type','completed','weight','reps','duration','distance')}
                   for s in exercise.get('sets',[]) if s.get('completed') and s.get('type')!='warmup']
        if e['sets']:
            item['exercises'].append(e)
    return [item]


def forward(secret_path, actor, row, db, route, data):
    if not actor or not row or actor['id']!=row['id'] or row['kind']=='demo' or not row['active']:
        raise APIError(403,'access','Open your own personal profile.')
    if row['kind']!='owner' and not row['consent']:
        raise APIError(403,'setup','Finish account setup first.')
    if not isinstance(data,dict):
        raise APIError(400,'input','Expected a social action.')
    payload={'source':{k:row[k] for k in ('id','name','generation')},'route':route,'data':data}
    if route=='community':
        payload['sessions']=shared_session(db,data)
    return send(secret_path,payload)


def flush_access(secret_path, accounts):
    with accounts.connect() as c:
        changes=[dict(r) for r in c.execute('SELECT * FROM social_access_changes WHERE pending=1 LIMIT 25')]
    if not changes:
        return
    try:
        send(secret_path,{'route':'access','changes':changes})
    except APIError:
        return  # The next authenticated app activity retries the durable outbox.
    with accounts.connect() as c:
        c.executemany('UPDATE social_access_changes SET pending=0 WHERE space=? AND revision=?',
                      [(r['space'],r['revision']) for r in changes])


def send(secret_path,payload):
    port=int(os.environ.get('WORKOUT_SOCIAL_BRIDGE_PORT','8517'))
    client=http.client.HTTPConnection('127.0.0.1',port,timeout=12)
    try:
        token=secret_path.read_text().strip()
        client.request('POST',PATH,json.dumps(payload),{'Content-Type':'application/json',
            'Origin':f'http://127.0.0.1:{port}','X-Workout-Client':'workout-web','Authorization':'Bearer '+token})
        response=client.getresponse()
        body=json.load(response)
        if response.status!=200:
            raise APIError(response.status,body.get('error','social'),body.get('message','Social is unavailable.'))
        return body
    except (OSError,http.client.HTTPException,ValueError) as exc:
        raise APIError(503,'offline','Social is temporarily unavailable. Try again when connected.') from exc
    finally:
        client.close()
