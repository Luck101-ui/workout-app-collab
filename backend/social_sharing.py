"""Private, mutual plan exchange. Venue leases live in RAM only."""
from datetime import datetime
import json
import re
import uuid
from pathlib import Path
from urllib.parse import urlsplit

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
           'threads', 'thread', 'reply', 'reports', 'resolve', 'preferences', 'checkin', 'stop', 'unfriend', 'training-partner', 'together', 'joint-finish'}
SCHEMA = """
CREATE TABLE IF NOT EXISTS joint_sessions(
 token TEXT PRIMARY KEY, guest TEXT NOT NULL, host TEXT NOT NULL, room TEXT, published REAL);
CREATE INDEX IF NOT EXISTS joint_pair ON joint_sessions(guest,host);
CREATE TABLE IF NOT EXISTS joint_finishes(
 token TEXT, owner TEXT, name TEXT NOT NULL, minutes INTEGER NOT NULL, share INTEGER NOT NULL,
 PRIMARY KEY(token,owner));
CREATE TABLE IF NOT EXISTS training_partner_choices(
 owner TEXT PRIMARY KEY, peer TEXT NOT NULL, CHECK(owner != peer));
CREATE INDEX IF NOT EXISTS training_partner_requests ON training_partner_choices(peer);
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
CREATE TABLE IF NOT EXISTS social_replies(
 id TEXT PRIMARY KEY, sender TEXT NOT NULL, recipient TEXT NOT NULL, created REAL NOT NULL,
 body TEXT NOT NULL, quote TEXT, nonce TEXT NOT NULL, opened INTEGER DEFAULT 0,
 hidden INTEGER DEFAULT 0, UNIQUE(sender,nonce));
CREATE INDEX IF NOT EXISTS received_replies ON social_replies(recipient,sender,created);
CREATE INDEX IF NOT EXISTS sent_replies ON social_replies(sender,recipient,created);
CREATE VIEW IF NOT EXISTS social_messages AS
 SELECT id,sender,recipient,created,opened,card,saved,NULL AS body,NULL AS quote
 FROM social_items WHERE NOT hidden
 UNION ALL
 SELECT id,sender,recipient,created,opened,NULL,0,body,quote FROM social_replies WHERE NOT hidden;
CREATE TABLE IF NOT EXISTS social_reports(
 id TEXT PRIMARY KEY, created REAL, reporter TEXT, subject TEXT, item TEXT,
 reason TEXT, decision TEXT, decided REAL, reviewer TEXT);
"""


def require(ok, message='This connection is unavailable.', status=403):
    if not ok:
        raise APIError(status, 'sharing', message)


def clean(value, limit=160, optional=False, web_links=False):
    text = string(value, 'Shared text', limit, empty=optional).strip()
    require(not re.search(r'[\x00-\x1f\u202a-\u202e]|\b(?:fuck|cunt|nigger|kys|kill yourself|rape)\b',
                          text, re.I), 'Remove offensive language or control characters before sharing.', 400)
    for word in text.split():
        if web_links and re.match(r'https?://', word, re.I):
            try:
                parsed = urlsplit(word)
                valid = parsed.hostname and parsed.port != 0 and parsed.username is None
            except ValueError:
                valid = False
            require(valid and not re.search(r'[<>"\\]', word), 'Enter a valid web link.', 400)
        else:
            require(not re.search(r'://|www\.|\b\w+\.(?:com|net|org|io|au)\b', word, re.I),
                    'Use a full http or https link in a message.' if web_links else 'Remove links before sharing.', 400)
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


def thread_list(c, me, mutual):
    rows = c.execute("""WITH messages AS (
        SELECT CASE WHEN sender=:me THEN recipient ELSE sender END AS peer, id, created,
               sender, recipient, opened, coalesce(body,json_extract(card,'$.name')) AS snippet,
               json_extract(card,'$.kind') AS kind FROM social_messages
        WHERE sender=:me OR recipient=:me
    ), ranked AS (
        SELECT *, row_number() OVER (PARTITION BY peer ORDER BY created DESC,id DESC) AS rank,
               sum(CASE WHEN recipient=:me AND NOT opened THEN 1 ELSE 0 END) OVER (PARTITION BY peer) AS unread FROM messages
    ) SELECT peer,created,sender,snippet,kind,unread FROM ranked WHERE rank=1 ORDER BY created DESC,id DESC""", {'me':me})
    return [dict(r) for r in rows if r['peer'] in mutual]


def thread_page(c, me, peer, before):
    pair = {'me':me, 'peer':peer}
    where = '((sender=:me AND recipient=:peer) OR (sender=:peer AND recipient=:me))'
    cursor = ''
    if before:
        row = c.execute('SELECT created,id FROM social_messages WHERE '+where+' AND id=:id',
                        dict(pair,id=ident(before,'Message'))).fetchone()
        require(row, 'Reopen this conversation to load its history.', 409)
        pair.update(row)
        cursor = ' AND (created,id)<(:created,:id)'
    rows = c.execute('SELECT * FROM social_messages WHERE '+where+cursor+
                     ' ORDER BY created DESC,id DESC LIMIT 21',pair).fetchall()
    items = []
    for row in reversed(rows[:20]):
        item = dict(row)
        if item['quote']:
            quoted = c.execute("SELECT created,json_extract(card,'$.name') AS name FROM social_items WHERE "+
                               where+' AND NOT hidden AND id=:id',dict(pair,id=item['quote'])).fetchone()
            item['quoted'] = dict(quoted) if quoted else None
        if item['recipient']==me and not item['opened']:
            table = 'social_items' if item['card'] else 'social_replies'
            c.execute('UPDATE '+table+' SET opened=true WHERE id=?',(item['id'],))
            item['opened'] = 1
        items.append(item)
    unread = c.execute('SELECT count(*) FROM social_messages WHERE sender=? AND recipient=? AND NOT opened',
                       (peer, me)).fetchone()[0]
    return {'items':items, 'more':len(rows)>20, 'peer_unread':unread}


class Sharing:
    def __init__(self, presence, c):
        self.presence = presence
        self.live = {}
        self.workouts_together = {}
        self.catalog = {x['id']:x for x in json.loads(Path(__file__).with_name('seed_exercises.json').read_text())}
        if not presence.accounts.postgres: c.executescript(SCHEMA)

    def cancel_joint(self, c, person, peer=None):
        where = '(guest=? OR host=?)' + (' AND (guest=? OR host=?)' if peer else '')
        args = (person, person, peer, peer) if peer else (person, person)
        c.execute(f'DELETE FROM joint_finishes WHERE token IN (SELECT token FROM joint_sessions WHERE published IS NULL AND {where})', args)
        c.execute(f'DELETE FROM joint_sessions WHERE published IS NULL AND {where}', args)

    def end_together(self, c, person):
        self.cancel_joint(c, person)
        for key in list(self.workouts_together):
            if person in key:
                del self.workouts_together[key]

    def plan_sets(self, exercise, rows):
        require(isinstance(rows, list) and len(rows) <= 100, 'Choose up to 100 sets.', 400)
        fields = {'id', 'type', 'reps', 'duration', 'target_effort'}
        result = []
        for raw in rows:
            obj(raw, fields, 'planned set')
            checked = validate_set(raw, self.catalog[exercise]['measurement'], True)
            result.append({key: checked[key] for key in fields})
        require(len({entry['id'] for entry in result}) == len(result), 'Duplicate planned set.', 400)
        return result

    def change_plan(self, room, me, data):
        # Presence holds the account lock across this transition. The first join
        # freezes the shared prescription, even with two simultaneous requests.
        plans = room['plans']
        op = data['operation']
        if op == 'add-plans':
            additions = data.get('plans')
            require(isinstance(additions, list) and 0 < len(additions) <= 100, 'Choose exercises.', 400)
            pending = {}
            for entry in additions:
                obj(entry, {'id', 'exercise_id', 'sets'}, 'planned exercise')
                key = ident(entry.get('id'), 'plan id')
                exercise = ident(entry.get('exercise_id'), 'exercise id')
                require(exercise in self.catalog, 'Choose a shared library exercise.', 400)
                require(key not in pending, 'Duplicate exercise occurrence.', 400)
                if key in plans:
                    require(plans[key]['exercise_id'] == exercise, 'Exercise already exists.', 409)
                    continue
                pending[key] = {'id':key, 'exercise_id':exercise, 'revision':1,
                                'sets':self.plan_sets(exercise, entry.get('sets')), 'members':{}}
            require(len(plans) + len(pending) + len(room['pairs']) <= 100, 'Too many exercises.', 400)
            plans.update(pending)
            return
        plan = plans.get(ident(data.get('plan'), 'plan id'))
        require(plan, 'This exercise is no longer available.', 409)
        members = plan['members']
        if op == 'join-plan':
            slot = ident(data.get('slot'), 'exercise occurrence')
            if me in members:
                require(slot == members[me], 'Already joined on another device.', 409)
                return
            used = room['pairs'].keys() if room['guest'] == me else room['pairs'].values()
            require(slot not in used and all(p['members'].get(me) != slot for p in plans.values()),
                    'Exercise occurrence already joined.', 409)
            members[me] = slot
            return
        require(not members, 'Someone joined. Your changes are now personal.', 409)
        require(integer(data.get('revision'), 'revision') == plan['revision'],
                'Your partner edited this plan. Refresh and check the sets.', 409)
        if op == 'remove-plan':
            del plans[plan['id']]
        else:
            plan['sets'] = self.plan_sets(plan['exercise_id'], data.get('sets'))
            plan['revision'] += 1

    def finish_joint(self, c, row, me, peer, data, now, name):
        token = ident(data.get('token'), 'partner session')
        joint = c.execute('SELECT * FROM joint_sessions WHERE token=?',(token,)).fetchone()
        if not joint or {me, peer} != {joint['guest'], joint['host']}:
            return 'ended'
        if c.execute('SELECT 1 FROM joint_finishes WHERE token=? AND owner=?',(token,me)).fetchone():
            return 'saved'
        if not joint['room']:
            return 'ended'
        room = json.loads(joint['room'])
        session = room['sessions'][me]
        require(data.get('session') == session, 'Workout has changed.', 409)
        workout = self.presence.session_state(row, session)
        if not workout or workout['status'] == 'discarded':
            return 'ended'
        if workout['status'] != 'completed':
            return 'sync'
        share = boolean(data.get('share'), 'Share joint post')
        start, end = (datetime.fromisoformat(workout[k].replace('Z','+00:00')) for k in ('started_at','ended_at'))
        minutes = max(0, round((end-start).total_seconds()/60))
        c.execute('INSERT INTO joint_finishes VALUES(?,?,?,?,?)',(token,me,name,minutes,share))
        totals = c.execute('''SELECT COUNT(*) AS total,
            SUM(CASE WHEN share THEN 1 ELSE 0 END) AS shared
            FROM joint_finishes WHERE token=?''',(token,)).fetchone()
        if totals['total'] == 2:
            # A workout can be discarded after its first consent is recorded.
            recipient = c.execute('SELECT space AS id,generation FROM presence_people WHERE id=?',(peer,)).fetchone()
            other = self.presence.session_state(recipient, room['sessions'][peer])
            publish = totals['shared'] == 2 and other and other['status'] == 'completed'
            c.execute('UPDATE joint_sessions SET published=?,room=NULL WHERE token=?',(now if publish else None,token))
            key = tuple(sorted((me,peer)))
            if self.workouts_together.get(key,{}).get('token') == token:
                self.workouts_together.pop(key)
        return 'saved'

    def joint_posts(self, c, me):
        # Each reader must be an author or a mutual friend of both authors.
        rows = c.execute("""SELECT j.token,j.published,a.name AS guest_name,a.minutes AS guest_minutes,b.name AS host_name,b.minutes AS host_minutes
            FROM joint_sessions j
            JOIN joint_finishes a ON a.token=j.token AND a.owner=j.guest
            JOIN joint_finishes b ON b.token=j.token AND b.owner=j.host
            WHERE j.published IS NOT NULL AND NOT EXISTS (
              SELECT 1 FROM joint_finishes f WHERE f.token=j.token AND (
                NOT EXISTS (SELECT 1 FROM presence_people p JOIN spaces s ON s.id=p.space AND s.generation=p.generation
                            WHERE p.id=f.owner AND s.active)
                OR EXISTS (SELECT 1 FROM social_reports WHERE subject=f.owner AND decision='Suspend sharing')
                OR EXISTS (SELECT 1 FROM social_rules WHERE blocked AND ((owner=f.owner AND peer=?) OR (owner=? AND peer=f.owner)))
                OR (f.owner!=? AND NOT EXISTS (SELECT 1 FROM presence_links l JOIN presence_links r
                    ON r.owner=l.viewer AND r.viewer=l.owner WHERE l.owner=f.owner AND l.viewer=?))))
            ORDER BY j.published DESC,j.token LIMIT 200""",(me,me,me,me))
        return [{'id':r[0], 'published':r[1], 'participants':[{'name':r[2],'minutes':r[3]}, {'name':r[4],'minutes':r[5]}]} for r in rows]

    def together(self, c, row, me, peer, data, now, snapshot, training):
        """A temporary invitation binds two personal workouts. Never write either log."""
        action = data['action'] == 'together'
        op = data.get('operation') if action else None
        if action:
            require(peer and data.get('peer') == peer and snapshot['me']['enabled'],
                    'Choose each other as training partners and enable activity sharing.')
        if not peer or not snapshot['me']['enabled']:
            self.end_together(c, me)
            return None
        key = tuple(sorted((me, peer)))
        room = self.workouts_together.get(key)
        if not room:
            saved = c.execute("""SELECT room FROM joint_sessions WHERE room IS NOT NULL AND
                ((guest=? AND host=?) OR (guest=? AND host=?)) ORDER BY rowid DESC LIMIT 1""",(me,peer,peer,me)).fetchone()
            if saved:
                room = json.loads(saved[0])
                room['away'] = {person:set(slots) for person, slots in room['away'].items()}
                self.workouts_together[key] = room
        finished = None
        if room and room.get('joint') and room['accepted']:
            person = c.execute('SELECT space,space AS id,generation FROM presence_people WHERE id=?',(peer,)).fetchone()
            own = self.presence.session_state(row, room['sessions'][me])
            other = self.presence.session_state(person, room['sessions'][peer])
            if not own or not other or 'discarded' in (own['status'],other['status']):
                self.cancel_joint(c, me, peer)
                del self.workouts_together[key]
                room = None
            elif own['status'] == 'completed':
                if op != 'invite':
                    return None
                del self.workouts_together[key]
                room = None
            elif other['status'] == 'completed':
                finished = other['ended_at']
        elif room:
            active = self.presence.active_sessions(row)
            if peer in training:
                peer_active = training[peer][1] == room['sessions'][peer]
            else:
                person = c.execute('SELECT space AS id,generation FROM presence_people WHERE id=?',(peer,)).fetchone()
                peer_active = person and room['sessions'][peer] in self.presence.active_sessions(person)
            if room['sessions'][me] not in active or not peer_active:
                del self.workouts_together[key]
                room = None
        if not action and not room:
            return None
        if op == 'leave':
            require(room and room['token'] == data.get('token'), 'This invitation has ended.', 409)
            c.execute('DELETE FROM joint_finishes WHERE token=?',(room['token'],))
            c.execute('DELETE FROM joint_sessions WHERE token=? AND published IS NULL',(room['token'],))
            del self.workouts_together[key]
            return None
        if action:
            require(peer in training or finished, 'Your partner is no longer sharing an active workout.', 409)
        peer_rows = self.presence.workout_progress(*training[peer], together=True) if peer in training else []
        if finished:
            peer_rows = self.presence.workout_progress(person, room['sessions'][peer], together=True, finished=True)
        if op == 'invite':
            require(peer in training, 'Your partner has finished.', 409)
            guest_session = data.get('session')
            require(isinstance(guest_session,str) and guest_session in self.presence.active_sessions(row),
                    'Sync your active workout before joining.', 409)
            peer_session = training[peer][1]
            require(data.get('workout') == self.workout_key(peer, peer_session), 'The workout has changed.', 409)
            if room:
                require(room['guest'] == me and room['sessions'][me] == guest_session,
                        'A training invitation already exists.', 409)
            else:
                own = self.presence.workout_progress({'space':row['id'],'generation':row['generation']}, guest_session, together=True)
                own_ids = {ex['slot']:ex['exercise_id'] for ex in own}
                peer_ids = {ex['slot']:ex['exercise_id'] for ex in peer_rows}
                pairs = data.get('pairs')
                require(isinstance(pairs,dict) and len(pairs) <= 100 and (pairs or data.get('plans_client') is True) and
                        all(isinstance(b,str) and a in own_ids and b in peer_ids and own_ids[a] == peer_ids[b]
                            for a,b in pairs.items()) and len(set(pairs.values())) == len(pairs),
                        'Choose matching exercises in the two workouts.', 400)
                room = {'token':str(uuid.uuid4()),'guest':me,'sessions':{me:guest_session,peer:peer_session},
                        'away':{me:set(),peer:set()},'rests':{},
                        'accepted':False,'pairs':pairs,'plans':{},'ready':{},'expires':now+300}
                room['joint'] = data.get('joint_client') is True
                if room['joint']:
                    away = data.get('away', [])
                    require(isinstance(away,list) and len(away)<=len(pairs) and all(isinstance(slot,str) and slot in pairs for slot in away),
                            'Choose your own exercises to skip.',400)
                    room['away'][me].update(away)
                    skipped = data.get('skipped', [])
                    require(isinstance(skipped,list) and len(skipped)<=100 and all(isinstance(x,str) and x in peer_ids and x not in pairs.values() for x in skipped),'Choose available exercises.',400)
                    require(len(pairs)+len(set(skipped))<=100,'Too many shared exercises.',400)
                    for ex in peer_rows:
                        if ex['slot'] not in skipped or ex['exercise_id'] not in self.catalog:
                            continue
                        pid = str(uuid.uuid4())
                        sets = [{'id':str(uuid.uuid4()),'type':v['type'],'reps':v['reps'],'duration':v['duration'],'target_effort':None} for v in ex['sets']]
                        room['plans'][pid] = {'id':pid,'exercise_id':ex['exercise_id'],'revision':1,'sets':sets,'members':{peer:ex['slot']},'skipped':me}
                self.workouts_together[key] = room
        elif action:
            require(room and room['token'] == data.get('token'), 'This invitation has ended.', 409)
            if op == 'accept':
                require(me != room['guest'], 'Only the invited partner can accept.')
                room['joint'] = room.get('joint') and data.get('joint_client') is True
                room['accepted'] = True
                room['expires'] = now+86400
            elif op in ('add-plans', 'edit-plan', 'remove-plan', 'join-plan'):
                require(room['accepted'], 'Accept the invitation first.')
                self.change_plan(room, me, data)
            elif op in ('leave-exercise', 'rejoin-exercise'):
                require(room['accepted'], 'Accept the invitation first.')
                slot = ident(data.get('slot'), 'exercise occurrence')
                pairs = room['pairs']
                require(slot in (pairs.keys() if me == room['guest'] else pairs.values()) or
                        any(plan['members'].get(me) == slot for plan in room['plans'].values()),
                        'This exercise is no longer shared.', 409)
                # Keep the binding so returning uses the same personal exercise and sets.
                if op == 'leave-exercise':
                    room['away'][me].add(slot)
                    if room['ready'].get(me) == slot:
                        room['ready'].pop(me)
                else:
                    room['away'][me].discard(slot)
            elif op in ('ready','pair','unpair'):
                require(room['accepted'], 'Accept the invitation first.')
                mine = data.get('slot')
                require(isinstance(mine,str),'Choose an exercise.',400)
                guest = me == room['guest']
                pairs = room['pairs']
                current = pairs.get(mine) if guest else next((a for a,b in pairs.items() if b==mine),None)
                if op == 'ready':
                    require(current is not None, 'This exercise is no longer paired.',409)
                    room['ready'][me] = mine
                elif op == 'unpair':
                    require(current is not None, 'This exercise is no longer paired.',409)
                    room['away'][me].discard(mine)
                    room['away'][peer].discard(current)
                    del pairs[mine if guest else current]
                    room['ready'].clear()
                else:
                    other = data.get('other')
                    own = self.presence.workout_progress({'space':row['id'],'generation':row['generation']},room['sessions'][me],together=True)
                    exercise = next((x for x in own if x['slot']==mine),None)
                    require(exercise and any(x['slot']==other and x['exercise_id']==exercise['exercise_id'] for x in peer_rows),
                            'Both workouts must include this exercise.',409)
                    a,b = (mine,other) if guest else (other,mine)
                    require(a not in pairs and b not in pairs.values(),'This exercise is already paired.',409)
                    require(not any(p['members'].get(me) == mine or p['members'].get(peer) == other
                                    for p in room['plans'].values()), 'Exercise already planned.', 409)
                    pairs[a] = b
            else:
                require(False,'Unknown training action.',400)
        if not room:
            return None
        guest = me == room['guest']
        # A pulse reports remaining time, independent of the phone's wall clock.
        # Ignore stale or unrelated pulses without disrupting normal presence.
        rest = data.get('exercise_rest')
        if (room['accepted'] and data['action'] == 'pulse' and isinstance(rest, dict)
                and data.get('session') == room['sessions'][me] and rest.get('token') == room['token']):
            slot, seconds = rest.get('slot'), rest.get('seconds')
            enabled = rest.get('enabled') is True
            shared = room['pairs'].keys() if guest else room['pairs'].values()
            current = {'enabled':enabled}
            if (enabled and isinstance(slot, str) and type(seconds) is int and 0 < seconds <= 86400
                    and (slot in shared or any(p['members'].get(me) == slot for p in room['plans'].values()))):
                current.update(slot=slot, until=now + seconds)
            room['rests'][me] = current
        # Capture only the occurrences in the invitation, before hiding any
        # opted-out rows. The same path recovers an older accepted room.
        if guest and 'program_slots' not in room and (op == 'invite' or peer_rows):
            invited = set(room['pairs'].values())
            invited.update(plan['members'].get(peer) for plan in room['plans'].values() if plan.get('skipped') == me)
            room['program_slots'] = [ex['slot'] for ex in peer_rows if ex['slot'] in invited]
        peer_rows = [ex for ex in peer_rows if ex['slot'] not in room['away'][peer]]
        remote = room['rests'].get(peer, {}) if peer_rows else {}
        if remote.get('until', 0) <= now or not any(
                ex['slot'] == remote.get('slot') and ex['rest_seconds'] for ex in peer_rows):
            remote = {'enabled':remote.get('enabled', True)}
        plans = []
        for plan in room['plans'].values():
            plans.append({key:plan[key] for key in ('id', 'exercise_id', 'sets', 'revision')})
            plans[-1].update(mine=plan['members'].get(me), other=plan['members'].get(peer))
            plans[-1]['skipped'] = plan.get('skipped') == me
        if action and room.get('joint') and room['accepted']:
            encoded = json.dumps(room,default=sorted)
            host = next(p for p in room['sessions'] if p != room['guest'])
            c.execute('''INSERT INTO joint_sessions(token,guest,host,room) VALUES(?,?,?,?)
                ON CONFLICT(token) DO UPDATE SET room=excluded.room''',(room['token'],room['guest'],host,encoded))
        return {'program_slots':room.get('program_slots',[]) if guest else [],
                'joint':bool(room.get('joint')), 'peer_finished_at':finished, 'plans':plans, 'token':room['token'],'peer':peer,'session':room['sessions'][me],
                'state':'joined' if room['accepted'] else ('waiting' if guest else 'invited'),
                'pairs':room['pairs'] if guest else {b:a for a,b in room['pairs'].items()},
                'ready':room['ready'].get(me),'peer_ready':room['ready'].get(peer),
                'away':sorted(room['away'][me]), 'peer_away':sorted(room['away'][peer]),
                'peer_rest':remote, 'exercises':peer_rows}

    @staticmethod
    def workout_key(owner, session):
        return str(uuid.uuid5(uuid.NAMESPACE_URL,owner+'/'+session))

    def revoke(self, a, b):
        for owner, viewer in ((a,b),(b,a)):
            grant = self.live.get(owner)
            if grant:
                grant['audience'].discard(viewer)
                if not grant['audience']:
                    del self.live[owner]

    def expire(self, now):
        for key, room in list(self.workouts_together.items()):
            if room['expires'] <= now:
                del self.workouts_together[key]
        for owner in list(self.live):
            if self.live[owner]['until'] <= now:
                del self.live[owner]

    def handle(self, c, row, me, data, now, snapshot, training_sessions):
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
        if action == 'sharing' and not data.get('enabled'):
            self.end_together(c, me)
        if action in ('disconnect','revoke','block','unfriend'):
            peer = ident(data.get('id') if action in ('disconnect','revoke') else data.get('peer'), 'Friend')
            self.cancel_joint(c, me, peer)
            self.workouts_together.pop(tuple(sorted((me,peer))),None)
            c.execute('DELETE FROM training_partner_choices WHERE (owner=? AND peer=?) OR (owner=? AND peer=?)',
                      (me,peer,peer,me))
        if action in ('disconnect','revoke'):
            self.revoke(me, data['id'])
        if action == 'preferences':
            key = data.get('key')
            require(key in ('inbox','venues','counts'), 'Unknown preference', 400)
            options[key] = boolean(data.get('enabled'), key)
            c.execute('INSERT INTO social_preferences VALUES(?,?,?,?) ON CONFLICT(person) DO UPDATE SET inbox=excluded.inbox,venues=excluded.venues,counts=excluded.counts',(me,bool(options['inbox']),bool(options['venues']),bool(options['counts'])))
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
                c.execute('INSERT INTO social_rules VALUES(?,?,?,?) ON CONFLICT(owner,peer) DO UPDATE SET muted=excluded.muted,blocked=excluded.blocked',(me,peer,bool(rule['muted']),bool(rule['blocked'])))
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
                    require(c.execute('SELECT 1 FROM social_messages WHERE id=? AND recipient=? AND sender=?',
                                      (ident(item,'Item'),me,peer)).fetchone())
                reason = data.get('reason')
                require(reason in ('Harassment','Spam','Unsafe content','Privacy','Other'),'Select a reason.',400)
                require(c.execute('SELECT count(*) FROM social_reports WHERE reporter=? AND created>?',(me,now-3600)).fetchone()[0]<20,
                        'Report limit reached. Contact the owner.',429)
                c.execute('INSERT INTO social_reports(id,created,reporter,subject,item,reason) VALUES(?,?,?,?,?,?)',
                          (str(uuid.uuid4()),now,me,peer,item,reason))
        if action == 'threads':
            extra['threads'] = thread_list(c, me, mutual)
        if action in ('thread','reply'):
            peer = ident(data.get('peer'), 'Friend')
            require(peer in mutual and not blocked(c, me, peer))
            if action == 'reply':
                require(options['inbox'] and prefs(peer)['inbox'], 'Both friends must allow messages.')
                body = clean(data.get('body'), 1000, web_links=True)
                require(body, 'Write a message first.', 400)
                nonce = ident(data.get('nonce'), 'Message identifier')
                quote = data.get('quote')
                if quote is not None:
                    require(c.execute("""SELECT 1 FROM social_items WHERE id=? AND NOT hidden AND
                        ((sender=? AND recipient=?) OR (sender=? AND recipient=?))""",
                        (ident(quote,'Shared plan'),me,peer,peer,me)).fetchone())
                prior = c.execute('SELECT recipient,body,quote FROM social_replies WHERE sender=? AND nonce=?',
                                  (me,nonce)).fetchone()
                if prior:
                    require((prior['recipient'],prior['body'],prior['quote'])==(peer,body,quote), 'This reply identifier is already used.',409)
                else:
                    recent = c.execute('SELECT count(*) FROM social_replies WHERE sender=? AND created>?',
                                       (me,now-3600)).fetchone()[0]
                    require(recent<120, 'Reply limit reached. Try again later.',429)
                    c.execute('INSERT INTO social_replies(id,sender,recipient,created,body,quote,nonce) VALUES(?,?,?,?,?,?,?)',
                              (str(uuid.uuid4()),me,peer,now,body,json.dumps(quote) if quote and self.presence.accounts.postgres else quote,nonce))
            extra.update(thread_page(c,me,peer,data.get('before')))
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
                    c.execute("UPDATE social_items SET hidden=true,card='{}' WHERE id=?",(rec['item'],))
                    c.execute("UPDATE social_replies SET hidden=true,body='' WHERE id=?",(rec['item'],))
                if choice=='Suspend sharing':
                    subject=rec['subject']
                    require(subject!=me)
                    c.execute('UPDATE presence_people SET enabled=false,last_active=NULL WHERE id=?',(subject,))
                    c.execute('DELETE FROM presence_links WHERE owner=? OR viewer=?',(subject,subject))
                    c.execute('DELETE FROM presence_invites WHERE owner=?',(subject,))
                    c.execute('DELETE FROM training_partner_choices WHERE owner=? OR peer=?',(subject,subject))
                    self.end_together(c, subject)
                    self.live.pop(subject,None)
                    for grant in self.live.values():
                        grant['audience'].discard(subject)
                    mutual.discard(subject)
                    for key in ('friends','viewers'):
                        snapshot[key]=[p for p in snapshot[key] if p['id']!=subject]
                c.execute('UPDATE social_reports SET decision=?,decided=?,reviewer=? WHERE id=?',(choice,now,me,report))
            extra['reports']=[dict(r) for r in c.execute('''SELECT r.id,r.reason,r.created,p.name,i.card,i.body
                FROM social_reports r JOIN presence_people p ON p.id=r.subject
                LEFT JOIN social_messages i ON i.id=r.item
                WHERE r.decision IS NULL ORDER BY r.created LIMIT 20''')]
        if action in ('read','saved'):
            key = ident(data.get('item'),'Plan')
            msg = c.execute('SELECT sender FROM social_items WHERE id=? AND recipient=? AND NOT hidden',(key,me)).fetchone()
            require(msg and msg['sender'] in mutual)
            c.execute('UPDATE social_items SET opened=true,saved=(saved OR ?) WHERE id=?',(action=='saved',key))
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
        # Older clients can only display shared plans.
        messages = data.get('messages') is True or action in ('threads','thread','reply')
        source = 'social_messages' if messages else '(SELECT * FROM social_items WHERE NOT hidden) AS visible'
        unread = sum(r['n'] for r in c.execute('SELECT sender,count(*) n FROM '+source+
                     ' WHERE recipient=? AND NOT opened GROUP BY sender',(me,))
                     if r['sender'] in mutual and not rules.get(r['sender'],{}).get('muted'))
        selected = c.execute('SELECT peer FROM training_partner_choices WHERE owner=?',(me,)).fetchone()
        selected = selected[0] if selected else None
        if selected and selected not in mutual:
            c.execute('DELETE FROM training_partner_choices WHERE (owner=? AND peer=?) OR (owner=? AND peer=?)',
                      (me,selected,selected,me))
            selected = None
        if action == 'training-partner':
            peer = data.get('peer')
            require('peer' in data and (peer is None or isinstance(peer,str) and peer in mutual and not blocked(c,me,peer)),
                    'Choose a mutually connected friend.')
            require('previous' in data and data['previous'] == selected, 'Your partner choice changed. Refresh and try again.', 409)
            if selected != peer:
                self.end_together(c, me)
                c.execute('DELETE FROM training_partner_choices WHERE owner=? OR (owner=? AND peer=?)',
                          (me,selected,me))
                if peer:
                    c.execute('INSERT INTO training_partner_choices(owner,peer) VALUES(?,?)',(me,peer))
                selected = peer
        extra['partner_choice'] = selected
        requested = {r[0] for r in c.execute('SELECT owner FROM training_partner_choices WHERE peer=?',(me,))}
        for p in snapshot['friends']:
            key=p['id']
            if key in mutual and key in requested and not blocked(c,me,key):
                p['partner_requested'] = True
                if selected == key:
                    p['training_partner'] = True
                    if key == data.get('partner_view') and key in training_sessions:
                        room = self.workouts_together.get(tuple(sorted((me, key))))
                        hidden = room['away'][key] if room and room['sessions'][key] == training_sessions[key][1] else set()
                        detailed = data.get('together_client') is True
                        p['workout_progress'] = self.presence.workout_progress(
                            *training_sessions[key], together=detailed, hidden=hidden)
                    if key in training_sessions and snapshot['me']['enabled']:
                        p['together_workout'] = self.workout_key(key,training_sessions[key][1])
            p.update(mutual=key in mutual, muted=bool(rules.get(key,{}).get('muted')),
                     accepts=key in mutual and bool(prefs(key)['inbox']))
            if key in mutual and prefs(key)['counts']:
                p['friends_count'] = c.execute('''SELECT COUNT(*) FROM presence_links a
                    JOIN presence_links b ON b.viewer=a.owner AND b.owner=a.viewer
                    JOIN presence_people q ON q.id=a.viewer
                    JOIN spaces s ON s.id=q.space AND s.generation=q.generation AND s.active
                    WHERE a.owner=?''', (key,)).fetchone()[0]
            live=self.live.get(key)
            if key in mutual and live and me in live['audience']:
                person=c.execute('SELECT space,generation FROM presence_people WHERE id=?',(key,)).fetchone()
                active=self.presence.active_sessions({'id':person['space'],'generation':person['generation']})
                if live['session'] in active:
                    p.update(venue=live['venue'],venue_until=live['until'],venue_started_at=active[live['session']])
                else:
                    self.live.pop(key,None)
        reciprocal = next((p['id'] for p in snapshot['friends'] if p.get('training_partner') and p['shared']), None)
        if action == 'joint-finish':
            extra['joint_result'] = self.finish_joint(c,row,me,reciprocal,data,now,snapshot['me']['name']) if reciprocal and snapshot['me']['enabled'] else 'ended'
        if data.get('joint_client') is True:
            extra['joint_posts'] = self.joint_posts(c, me)
        if action == 'together' or data.get('together_client') is True:
            extra['together'] = self.together(c,row,me,reciprocal,data,now,snapshot,training_sessions)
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
