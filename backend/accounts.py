"""Private alpha accounts. Tailscale transports; per-space bearer codes authorize.
Local bootstrap is deliberately limited to direct loopback Host, never Serve.
"""
from contextlib import contextmanager
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import threading
import uuid
from pathlib import Path
from database import Database, APIError, now_iso, encode

CONSENT='alpha-2026-12-10-v1'
ADMIN_KINDS=('owner','developer')
PERSONAL_KINDS=('real','developer')
class Accounts:
    def __init__(self, root, owner_db):
        self.root=Path(root); self.root.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.path=self.root/'accounts.sqlite3'; self.owner_db=owner_db; self.lock=threading.RLock(); self.dbs={}
        with self.connect() as c:
            c.executescript('''CREATE TABLE IF NOT EXISTS spaces(id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL,generation INTEGER NOT NULL DEFAULT 1,active INTEGER NOT NULL DEFAULT 1,token_hash TEXT NOT NULL,created TEXT NOT NULL,setup TEXT,consent TEXT,last_seen TEXT,release TEXT,pending INTEGER);
            CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,space TEXT NOT NULL,kind TEXT NOT NULL,occurred TEXT NOT NULL,received TEXT NOT NULL,detail TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS events_space ON events(space,received);
            CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,occurred TEXT,action TEXT,space TEXT);''')
            if 'device_state' not in {r[1] for r in c.execute('PRAGMA table_info(spaces)')}: c.execute('ALTER TABLE spaces ADD COLUMN device_state TEXT')
            if 'actor' not in {r[1] for r in c.execute('PRAGMA table_info(audit)')}: c.execute('ALTER TABLE audit ADD COLUMN actor TEXT')
            if not c.execute('SELECT 1 FROM spaces WHERE id=?',('owner',)).fetchone():
                self._insert(c,'owner','My profile','owner')
                self._insert(c,'jess','Jess','real')
                self._insert(c,'demo-fresh','Fresh user','demo')
                self._insert(c,'demo-import','Import and export','demo')
        self.shared_social=(self.root/'social-bridge.token').is_file()
        if self.shared_social:
            with self.connect() as c:
                c.execute('''CREATE TABLE IF NOT EXISTS social_access_changes(
                    space TEXT PRIMARY KEY,generation INTEGER NOT NULL, revision INTEGER NOT NULL,
                    active INTEGER NOT NULL,pending INTEGER NOT NULL)''')
        os.chmod(self.path,0o600)
    @contextmanager
    def connect(self):
        c=sqlite3.connect(self.path,timeout=15); c.row_factory=sqlite3.Row
        try:
            with c: yield c
        finally: c.close()
    def _insert(self,c,id,name,kind):
        token=secrets.token_urlsafe(32)
        c.execute('INSERT INTO spaces(id,name,kind,token_hash,created) VALUES(?,?,?,?,?)',(id,name,kind,self.digest(token),now_iso()))
        return token
    @staticmethod
    def digest(token):return hashlib.sha256(token.encode()).hexdigest()
    def row(self,id):
        with self.connect() as c:r=c.execute('SELECT * FROM spaces WHERE id=?',(id,)).fetchone()
        if not r:raise APIError(404,'account','Account not found')
        return dict(r)
    def public(self,r):return {k:v for k,v in r.items() if k!='token_hash'}|{'url':'/' if r['id']=='owner' else f"/space/{r['id']}/{r['generation']}/"}
    def authenticate(self,headers):
        auth=headers.get('Authorization','')
        if not auth.startswith('Bearer ') or len(auth)>200:raise APIError(401,'access','Enter this account’s private access code.')
        digest=self.digest(auth[7:])
        with self.connect() as c:r=c.execute('SELECT * FROM spaces WHERE token_hash=? AND active=1',(digest,)).fetchone()
        if not r:raise APIError(401,'access','Access code is invalid or access has been suspended.')
        target=headers.get('X-Workout-Space','owner'); row=self.row(target)
        if not row['active']:raise APIError(403,'suspended','This account is suspended.')
        if row['id']!=r['id'] and not (r['kind'] in ADMIN_KINDS and row['kind']=='demo'):raise APIError(403,'access','This code does not allow access to this data space.')
        generation=headers.get('X-Workout-Generation','1')
        if generation!=str(row['generation']):raise APIError(409,'generation','This demo was reset. Reopen it from Alpha testers; old changes will not sync.')
        return dict(r),row
    def database(self,row):
        if row['id']=='owner':return self.owner_db
        key=(row['id'],row['generation'])
        with self.lock:
            if key not in self.dbs:
                self.dbs[key]=Database(self.root/row['id']/str(row['generation'])/'workouts.sqlite3')
            return self.dbs[key]
    def bootstrap(self):
        # Rotate only the owner's key; never returns an existing credential.
        with self.lock,self.connect() as c:
            token=secrets.token_urlsafe(32)
            c.execute('UPDATE spaces SET token_hash=? WHERE id=?',(self.digest(token),'owner'))
            c.execute('INSERT INTO audit(occurred,action,space,actor) VALUES(?,?,?,?)',(now_iso(),'local-owner-access-issued','owner','owner'))
        return token
    def event(self,space,kind,detail=None,event_id=None,occurred=None):
        with self.connect() as c:
            c.execute('INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?)',(event_id or str(uuid.uuid4()),space,kind,(occurred or now_iso())[:40],now_iso(),encode(detail or {})))
            c.execute('DELETE FROM events WHERE space=? AND id NOT IN (SELECT id FROM events WHERE space=? ORDER BY received DESC LIMIT 2000)',(space,space))
    def context(self,actor,row):
        result={'account':self.public(row),'admin':actor['kind'] in ADMIN_KINDS,'consent_version':CONSENT}
        if result['admin']:
            result['administrator']={k: self.public(actor)[k] for k in ('id','kind','url')}
        return result
    def admin(self,actor,payload):
        if actor['kind'] not in ADMIN_KINDS:raise APIError(403,'admin','Administrator access required.')
        action=payload.get('action'); id=payload.get('id'); result={}
        with self.lock:
            if action=='list':
                with self.connect() as c:rows=[dict(r) for r in c.execute('SELECT * FROM spaces ORDER BY created,id')]
                return {'accounts':[self.summary(r) for r in rows if r['kind']!='owner' and (actor['kind']=='owner' or r['kind'] in ('real','demo'))]}
            if action=='create':
                name=payload.get('name',''); kind=payload.get('kind')
                if not isinstance(name,str) or not name.strip() or len(name)>60 or kind not in ('real','demo','developer'):raise APIError(400,'input','Enter a name and a valid account type.')
                if kind=='developer' and actor['kind']!='owner':raise APIError(403,'owner','Only the owner can create developer profiles.')
                id={'demo':'demo-','real':'tester-','developer':'developer-'}[kind]+uuid.uuid4().hex[:12]
                with self.connect() as c:token=self._insert(c,id,name.strip(),kind)
                result={'account':self.public(self.row(id)),'code':token}
            else:
                row=self.row(id)
                if row['kind']=='owner':raise APIError(400,'owner','Use local owner recovery for this account.')
                if row['kind']=='developer' and actor['kind']!='owner':raise APIError(403,'owner','Only the owner can manage developer profiles.')
                if action=='rotate-code':
                    token=secrets.token_urlsafe(32)
                    with self.connect() as c:c.execute('UPDATE spaces SET token_hash=? WHERE id=?',(self.digest(token),id))
                    result={'code':token,'account':self.public(row)}
                elif action=='access':
                    if type(payload.get('active')) is not bool:raise APIError(400,'input','Choose active or suspended.')
                    with self.connect() as c:
                        c.execute('UPDATE spaces SET active=? WHERE id=?',(int(payload['active']),id))
                        if self.shared_social and row['kind']!='demo':
                            c.execute('''INSERT INTO social_access_changes VALUES(?,?,1,?,1)
                                ON CONFLICT(space) DO UPDATE SET active=excluded.active,
                                generation=excluded.generation,revision=revision+1,pending=1''',
                                (id,row['generation'],int(payload['active'])))
                elif action=='reset':
                    if row['kind']!='demo':raise APIError(400,'demo','Only demo accounts can be reset.')
                    with self.connect() as c:c.execute('UPDATE spaces SET generation=generation+1,setup=NULL,consent=NULL,last_seen=NULL,release=NULL,pending=NULL WHERE id=?',(id,))
                    result={'account':self.public(self.row(id))}
                elif action=='restart-setup':
                    if row['kind']!='demo':raise APIError(400,'demo','Only demo setup can be restarted here.')
                    with self.connect() as c:c.execute('UPDATE spaces SET setup=NULL,consent=NULL WHERE id=?',(id,))
                elif action=='duplicate':
                    if row['kind']!='demo':raise APIError(400,'demo','Only demo accounts can be duplicated.')
                    new='demo-'+uuid.uuid4().hex[:12]
                    with self.connect() as c:
                        self._insert(c,new,row['name']+' copy','demo')
                        c.execute('UPDATE spaces SET setup=?,consent=? WHERE id=?',(row['setup'],row['consent'],new))
                    self.database(row).backup(self.root/new/'1'/'workouts.sqlite3')
                    result={'account':self.public(self.row(new))}
                elif action=='inspect':
                    with self.connect() as c:events=[dict(r) for r in c.execute('SELECT kind,occurred,received,detail FROM events WHERE space=? ORDER BY received DESC LIMIT 100',(id,))]
                    result={'account':self.summary(row),'data':self.database(row).export(),'events':events}
                elif action=='backup':
                    dest=self.root/'backups'/f"{id}-{row['generation']}-{uuid.uuid4().hex}.sqlite3"
                    self.database(row).backup(dest)
                    with self.connect() as source,sqlite3.connect(str(dest)+'.accounts') as destination:source.backup(destination)
                    result={'message':'Backup saved on the Mac, including account setup and consent metadata.'}
                else:raise APIError(400,'action','Unknown account action.')
            with self.connect() as c:c.execute('INSERT INTO audit(occurred,action,space,actor) VALUES(?,?,?,?)',(now_iso(),action,id,actor.get('id','owner')))
        return result
    def summary(self,row):
        s=self.database(row).state(); sessions=s.get('sessions',[])
        return self.public(row)|{'workouts':sum(x.get('status')=='completed' and not x.get('deleted') for x in sessions)}
    def update(self,actor,row,payload):
        action=payload.get('action')
        if action=='setup':
            draft=payload.get('draft')
            if not isinstance(draft,dict) or len(encode(draft))>10000 or not str(draft.get('name','')).strip():raise APIError(400,'setup','Enter a display name.')
            if payload.get('consent')!=CONSENT:raise APIError(400,'consent','Confirm the alpha data explanation before finishing setup.')
            record={'version':CONSENT,'accepted_at':now_iso(),'method':'account-holder-in-app'}
            with self.connect() as c:c.execute('UPDATE spaces SET setup=?,consent=? WHERE id=?',(encode(draft),encode(record),row['id']))
            self.event(row['id'],'setup-completed')
        elif action=='activity':
            if row['kind'] in PERSONAL_KINDS and not row['consent']:return {'ok':True}
            events=payload.get('events',[])
            if not isinstance(events,list) or len(events)>50:raise APIError(400,'events','Send at most 50 activity events.')
            for e in events:
                if not isinstance(e,dict) or e.get('kind') not in ('app-open','feature-open','client-error','export','setup-started'):continue
                detail={k:str(v)[:80] for k,v in e.get('detail',{}).items() if k in ('feature','code')}
                self.event(row['id'],e['kind'],detail,str(e.get('id',''))[:80] or None,str(e.get('occurred',''))[:40] or None)
            snapshot={'profile':payload.get('profile',{}),'preferences':payload.get('preferences',{})}
            if not all(isinstance(v,dict) for v in snapshot.values()) or len(encode(snapshot))>500000:raise APIError(400,'snapshot','Profile/settings snapshot is too large.')
            pending=payload.get('pending')
            with self.connect() as c:c.execute('UPDATE spaces SET last_seen=?,release=?,pending=?,device_state=? WHERE id=?',(now_iso(),str(payload.get('release',''))[:80],pending if type(pending)is int and 0<=pending<100000 else None,encode(snapshot),row['id']))
        else:raise APIError(400,'action','Unknown account action.')
        return {'ok':True}
