"""Private, mutual plan exchange. Venue leases live in RAM only."""
import json
import re
import uuid
from pathlib import Path

from database import APIError, boolean, integer, ident, obj, string, validate_set

# Public venue positions from https://revofitness.com.au/gyms/ (24 Dec 2026).
# A check-in accepts only a reviewed key, never user coordinates or a home address.
VENUES = {
    'balcatta': ('Revo Fitness Balcatta', -31.8674, 115.8052),
    'belmont': ('Revo Fitness Belmont', -31.9652, 115.9336),
    'cannington': ('Revo Fitness Cannington', -32.0188, 115.9384),
    'claremont': ('Revo Fitness Claremont', -31.9786, 115.7815),
    'joondalup': ('Revo Fitness Joondalup', -31.7704, 115.7787),
    'northbridge': ('Revo Fitness Northbridge', -31.9445, 115.8493),
    'rivervale': ('Revo Fitness Rivervale', -31.9559, 115.9202),
    'scarborough': ('Revo Fitness Scarborough', -31.8966, 115.7571),
    'victoria-park': ('Revo Fitness Victoria Park', -31.9737, 115.894),
}
LEASE = 120
ACTIONS = {'inbox', 'share', 'read', 'saved', 'mute', 'block', 'unblock', 'report',
           'reports', 'resolve', 'preferences', 'checkin', 'stop', 'unfriend'}
SCHEMA = """
CREATE TABLE IF NOT EXISTS social_preferences(
 person TEXT PRIMARY KEY, inbox INTEGER DEFAULT 1, venues INTEGER DEFAULT 0, counts INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS social_rules(
 owner TEXT, peer TEXT, muted INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0,
 PRIMARY KEY(owner, peer));
CREATE TABLE IF NOT EXISTS social_items(
 id TEXT PRIMARY KEY, sender TEXT, recipient TEXT, created REAL, card TEXT,
 opened INTEGER DEFAULT 0, saved INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS received_items ON social_items(recipient,created);
CREATE INDEX IF NOT EXISTS sent_items ON social_items(sender,created);
CREATE TABLE IF NOT EXISTS social_reports(
 id TEXT PRIMARY KEY, created REAL, reporter TEXT, subject TEXT, item TEXT,
 reason TEXT, decision TEXT, decided REAL, reviewer TEXT);
"""


def require(ok, message='This connection is unavailable.', status=403):
    if not ok:
        raise APIError(status, 'sharing', message)


def clean(value, limit=160, optional=False):
    text = string(value, 'Shared text', limit, empty=optional).strip()
    require(not re.search(r'://|www\.|\b\w+\.(?:com|net|org|io|au)\b|[\x00-\x1f\u202a-\u202e]|'
                          r'\b(?:fuck|cunt|nigger|kys|kill yourself|rape)\b', text, re.I),
            'Remove links or offensive language before sharing.', 400)
    return text


def batch(values, maximum):
    require(isinstance(values, list) and 0 < len(values) <= maximum,
            f'Choose between 1 and {maximum} entries.', 400)
    return values


def prescription(data, catalog):
    """Rebuild from an allowlist. Never forward notes, source IDs or equipment."""
    obj(data, {'kind', 'name', 'message', 'days'}, 'plan')
    kind = data.get('kind')
    require(kind in ('weekly', 'template'), 'Choose a weekly plan or template.', 400)
    result = dict(kind=kind, name=clean(data.get('name')), message=clean(data.get('message',''), 240, True), days=[])
    for day in batch(data.get('days'), 28 if kind == 'weekly' else 1):
        obj(day, {'weekday','name','exercises'}, 'day')
        out = dict(weekday=integer(day.get('weekday'), 'Day', 0, 6), name=clean(day.get('name')), exercises=[])
        for ex in batch(day.get('exercises'), 100):
            obj(ex, {'key','rest','sets','pair'}, 'exercise')
            key = ident(ex.get('key'), 'Exercise')
            require(key in catalog, 'Only exercises in the shared catalogue can be sent.', 400)
            item = dict(key=key, name=catalog[key]['name'], measurement=catalog[key]['measurement'],
                        rest=integer(ex.get('rest'), 'Rest', 0, 3600),
                        pair=integer(ex.get('pair',0), 'Superset', 0, 100), sets=[])
            for entry in batch(ex.get('sets'), 100):
                fields = ('type','reps','weight','duration','distance','target_effort','target_reps','tempo')
                obj(entry, fields, 'prescription')
                checked = validate_set(dict(entry, id='shared'), item['measurement'], True)
                item['sets'].append({k:checked[k] for k in fields if checked[k] is not None})
            out['exercises'].append(item)
        result['days'].append(out)
    encoded = json.dumps(result, ensure_ascii=False, allow_nan=False)
    require(len(encoded.encode()) <= 100000, 'Share a smaller plan.', 400)
    return encoded


def blocked(c, a, b):
    return c.execute('''SELECT 1 FROM social_rules WHERE blocked AND
        ((owner=? AND peer=?) OR (owner=? AND peer=?))''', (a,b,b,a)).fetchone()


class Sharing:
    def __init__(self, presence, c):
        self.presence = presence
        self.live = {}
        self.catalog = {x['id']:x for x in json.loads(Path(__file__).with_name('seed_exercises.json').read_text())}
        c.executescript(SCHEMA)

    def revoke(self, a, b):
        for owner, viewer in ((a,b),(b,a)):
            grant = self.live.get(owner)
            if grant:
                grant['audience'].discard(viewer)
                if not grant['audience']:
                    del self.live[owner]

    def expire(self, now):
        for owner in list(self.live):
            if self.live[owner]['until'] <= now:
                del self.live[owner]

    def handle(self, c, row, me, data, now, snapshot):
        self.expire(now)
        action = data['action']
        peers = {p['id']:p for p in snapshot['friends']}
        mutual = peers.keys() & {p['id'] for p in snapshot['viewers']}
        rules = {r['peer']:dict(r) for r in c.execute('SELECT * FROM social_rules WHERE owner=?',(me,))}
        def prefs(key):
            rec = c.execute('SELECT inbox,venues,counts FROM social_preferences WHERE person=?',(key,)).fetchone()
            return dict(rec) if rec else {'inbox':1,'venues':0,'counts':0}
        options = prefs(me)
        extra = {}
        if action in ('disconnect','revoke'):
            self.revoke(me, data['id'])
        if action == 'preferences':
            key = data.get('key')
            require(key in ('inbox','venues','counts'), 'Unknown preference', 400)
            options[key] = boolean(data.get('enabled'), key)
            c.execute('INSERT OR REPLACE INTO social_preferences VALUES(?,?,?,?)',(me,options['inbox'],options['venues'],options['counts']))
            if not options['venues']:
                self.live.pop(me, None)
        if action == 'checkin':
            venue = ident(data.get('venue'), 'Gym')
            device = ident(data.get('device'), 'Device')
            session = ident(data.get('session'), 'Workout')
            audience = {ident(p, 'Friend') for p in batch(data.get('audience'),100)}
            require(options['venues'] and venue in VENUES and audience <= mutual,
                    'Enable gym sharing and choose a gym and mutual friends.')
            require(session in self.presence.active_sessions(row),'Sync the active workout before sharing.',409)
            self.live[me] = dict(venue=venue, session=session, device=device, audience=audience,
                                 token=str(uuid.uuid4()), until=now+LEASE, deadline=now+4*3600)
            extra['lease'] = self.live[me]['token']
        if action == 'stop':
            self.live.pop(me,None)
        if action == 'pulse' and me in self.live:
            live = self.live[me]
            if data.get('device') == live['device'] and data.get('lease') == live['token']:
                if data.get('session') != live['session'] or live['session'] not in self.presence.active_sessions(row):
                    del self.live[me]
                else:
                    live['until'] = min(live['deadline'], now+LEASE)
        if action in ('block','unblock','mute','unfriend','report','share'):
            peer = ident(data.get('peer'), 'Friend')
            if action == 'unblock':
                require(rules.get(peer,{}).get('blocked'))
            else:
                require(peer in peers or peer in {p['id'] for p in snapshot['viewers']})
            if action in ('block','unfriend'):
                c.execute('DELETE FROM presence_links WHERE (owner=? AND viewer=?) OR (viewer=? AND owner=?)',
                          (me,peer,peer,me))
                self.revoke(me,peer)
                mutual.discard(peer)
                for key in ('friends','viewers'):
                    snapshot[key]=[p for p in snapshot[key] if p['id'] != peer]
            if action in ('block','unblock','mute'):
                rule = rules.setdefault(peer,{'muted':0,'blocked':0})
                if action == 'mute':
                    rule['muted'] = boolean(data.get('enabled'),'Mute')
                else:
                    rule['blocked'] = action == 'block'
                c.execute('INSERT OR REPLACE INTO social_rules VALUES(?,?,?,?)',(me,peer,rule['muted'],rule['blocked']))
            if action == 'share':
                require(peer in mutual and prefs(peer)['inbox'] and options['inbox'], 'Both friends must allow plan sharing.')
                recent = c.execute('SELECT COUNT(*) FROM social_items WHERE sender=? AND created>?',(me,now-3600)).fetchone()[0]
                require(recent<20,'Plan limit reached. Try again later.',429)
                require(len(json.dumps(data))<180000,'Share a smaller plan.',400)
                card = prescription(data.get('card'),self.catalog)
                c.execute('INSERT INTO social_items(id,sender,recipient,created,card) VALUES(?,?,?,?,?)',
                          (str(uuid.uuid4()),me,peer,now,card))
            if action == 'report':
                item = data.get('item')
                if item is not None:
                    require(c.execute('SELECT 1 FROM social_items WHERE id=? AND recipient=? AND sender=?',
                                      (ident(item,'Item'),me,peer)).fetchone())
                reason = data.get('reason')
                require(reason in ('Harassment','Spam','Unsafe content','Privacy','Other'),'Select a reason.',400)
                require(c.execute('SELECT count(*) FROM social_reports WHERE reporter=? AND created>?',(me,now-3600)).fetchone()[0]<20,
                        'Report limit reached. Contact the owner.',429)
                c.execute('INSERT INTO social_reports(id,created,reporter,subject,item,reason) VALUES(?,?,?,?,?,?)',
                          (str(uuid.uuid4()),now,me,peer,item,reason))
        if action in ('reports','resolve'):
            require(row['kind']=='owner')
            if action=='resolve':
                report=ident(data.get('id'),'Report')
                choice=data.get('decision')
                require(choice in ('Dismiss','Remove item','Suspend sharing'),'Choose an action.',400)
                rec=c.execute('SELECT * FROM social_reports WHERE id=? AND decision IS NULL',(report,)).fetchone()
                require(rec)
                if choice=='Remove item':
                    require(rec['item'])
                    c.execute("UPDATE social_items SET hidden=1,card='{}' WHERE id=?",(rec['item'],))
                if choice=='Suspend sharing':
                    subject=rec['subject']
                    require(subject!=me)
                    c.execute('UPDATE presence_people SET enabled=0,last_active=NULL WHERE id=?',(subject,))
                    c.execute('DELETE FROM presence_links WHERE owner=? OR viewer=?',(subject,subject))
                    c.execute('DELETE FROM presence_invites WHERE owner=?',(subject,))
                    self.live.pop(subject,None)
                    for grant in self.live.values():
                        grant['audience'].discard(subject)
                    mutual.discard(subject)
                    for key in ('friends','viewers'):
                        snapshot[key]=[p for p in snapshot[key] if p['id']!=subject]
                c.execute('UPDATE social_reports SET decision=?,decided=?,reviewer=? WHERE id=?',(choice,now,me,report))
            extra['reports']=[dict(r) for r in c.execute('''SELECT r.id,r.reason,r.created,p.name,i.card
                FROM social_reports r JOIN presence_people p ON p.id=r.subject
                LEFT JOIN social_items i ON i.id=r.item AND NOT i.hidden
                WHERE r.decision IS NULL ORDER BY r.created LIMIT 20''')]
        if action in ('read','saved'):
            key = ident(data.get('item'),'Plan')
            msg = c.execute('SELECT sender FROM social_items WHERE id=? AND recipient=? AND NOT hidden',(key,me)).fetchone()
            require(msg and msg['sender'] in mutual)
            c.execute('UPDATE social_items SET opened=1,saved=max(saved,?) WHERE id=?',(action=='saved',key))
        if action=='inbox':
            before = integer(data.get('before', 2**53-1), 'Cursor',1,2**53-1)
            page=[]
            for item in c.execute('''SELECT rowid AS cursor,* FROM social_items WHERE rowid<?
                    AND (sender=? OR recipient=?) AND NOT hidden ORDER BY rowid DESC''',(before,me,me)):
                if (item['sender'] if item['recipient']==me else item['recipient']) in mutual:
                    page.append(dict(item))
                    if len(page)==21:
                        break
            extra.update(items=page[:20],more=len(page)>20)
        unread = sum(r['n'] for r in c.execute('''SELECT sender,count(*) n FROM social_items
                    WHERE recipient=? AND NOT opened AND NOT hidden GROUP BY sender''',(me,))
                     if r['sender'] in mutual and not rules.get(r['sender'],{}).get('muted'))
        for p in snapshot['friends']:
            key=p['id']
            p.update(mutual=key in mutual, muted=bool(rules.get(key,{}).get('muted')),
                     accepts=key in mutual and bool(prefs(key)['inbox']))
            if key in mutual and prefs(key)['counts']:
                p['friends_count'] = c.execute('''SELECT COUNT(*) FROM presence_links a
                    JOIN presence_links b ON b.viewer=a.owner AND b.owner=a.viewer
                    JOIN presence_people q ON q.id=a.viewer
                    JOIN spaces s ON s.id=q.space AND s.generation=q.generation AND s.active=1
                    WHERE a.owner=?''', (key,)).fetchone()[0]
            live=self.live.get(key)
            if key in mutual and live and me in live['audience']:
                person=c.execute('SELECT space,generation FROM presence_people WHERE id=?',(key,)).fetchone()
                if live['session'] in self.presence.active_sessions({'id':person['space'],'generation':person['generation']}):
                    p.update(venue=live['venue'],venue_until=live['until'])
                else:
                    self.live.pop(key,None)
        own=self.live.get(me)
        if own and own['session'] not in self.presence.active_sessions(row):
            self.live.pop(me,None)
            own=None
        extra.update(options=options, unread=unread,
                     checkin={'venue':own['venue'],'until':own['until'],'audience':sorted(own['audience'] & mutual)} if own else None,
                     blocked=[dict(x) for x in c.execute('''SELECT p.id,p.name FROM social_rules r
                        JOIN presence_people p ON p.id=r.peer WHERE r.owner=? AND r.blocked''',(me,))])
        if action in ('state','checkin','inbox'):
            extra['venues']=VENUES
        return extra
