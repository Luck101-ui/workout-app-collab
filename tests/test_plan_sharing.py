"""Synthetic two-space access, copy contract, expiry and moderation regression."""
import json
import time
import unittest
from unittest.mock import patch
import test_presence as base
from presence import Presence


class Sharing(unittest.TestCase):
    setUp = base.FriendPresence.setUp
    tearDown = base.FriendPresence.tearDown
    req = base.FriendPresence.req
    presence = base.FriendPresence.presence
    connect = base.FriendPresence.connect
    active = base.FriendPresence.active

    def mutual(self):
        self.owner_id = self.connect()[0]
        self.presence('sharing', 'jess', enabled=True, name='Jess')
        self.peer = self.presence('invite','jess')[1]['me']['id']
        code = self.presence('invite','jess')[1]['invite']
        self.assertTrue(self.presence('connect',code=code,name='Alex')[1]['friends'][0]['mutual'])

    def start_joint(self, program=()):
        self.mutual()
        self.active()
        guest = self.a.database(self.a.row('jess'))
        with guest.connect() as c:
            c.execute("INSERT INTO sessions VALUES('g1','Own',NULL,'2026-12-15T10:00:00Z',NULL,'active',1,'now','{}')")
        if program:
            with self.owner.connect() as c:
                for position, slot in enumerate(program):
                    c.execute("INSERT INTO session_exercises VALUES('s1',?,'ex-ab-wheel',?,'Ab Wheel','Core','core','reps','',60,NULL)",(slot,position))
        self.presence('training-partner',peer=self.peer,previous=None)
        self.presence('training-partner','jess',peer=self.owner_id,previous=None)
        self.presence('pulse',device='phone',session='s1')
        self.presence('pulse','jess',device='phone',session='g1')
        offer = self.presence('state','jess')[1]['friends'][0]['together_workout']
        consent = dict(joint_client=True,together_client=True)
        result = self.presence('together','jess',operation='invite',peer=self.owner_id,workout=offer,
                               session='g1',pairs={},skipped=list(reversed(program)),plans_client=True,**consent)[1]
        token = result['together']['token']
        self.assertTrue(self.presence('together',operation='accept',peer=self.peer,token=token,**consent)[1]['together']['joint'])
        return token,guest

    def test_invitation_order_uses_host_positions_for_repeated_exercises(self):
        program=['last-by-name','first-by-name','middle']
        token,_ = self.start_joint(program)
        query = dict(together_client=True,joint_client=True)
        def order():
            return self.presence('state','jess',**query)[1]['together']['program_slots']
        self.assertEqual(order(),program)
        self.assertEqual(self.presence('state',**query)[1]['together']['program_slots'],[])
        self.server.presence=Presence(self.a)
        self.assertEqual(order(),program)
        with self.a.connect() as c:
            room=json.loads(c.execute('SELECT room FROM joint_sessions WHERE token=?',(token,)).fetchone()[0])
            del room['program_slots']
            c.execute('UPDATE joint_sessions SET room=? WHERE token=?',(json.dumps(room),token))
        self.server.presence=Presence(self.a)
        self.assertEqual(order(),program)

    def finish_choice(self, token, who, session, share):
        return self.presence('joint-finish',who,token=token,session=session,share=share,joint_client=True)[1]

    def test_joint_finishes_survive_restart_and_publish_once(self):
        token,guest = self.start_joint()
        self.assertEqual(self.finish_choice(token,'jess','g1',True)['joint_result'],'sync')
        with guest.connect() as c:
            c.execute("UPDATE sessions SET status='completed',ended_at='2026-12-15T10:24:00Z' WHERE id='g1'")
        self.assertEqual(self.finish_choice(token,'jess','g1',True)['joint_posts'],[])
        self.server.presence = Presence(self.a)
        state = self.presence('state',joint_client=True,together_client=True)[1]
        self.assertEqual(state['together']['peer_finished_at'],'2026-12-15T10:24:00Z')
        self.assertEqual(state['joint_posts'],[])
        with self.owner.connect() as c:
            c.execute("UPDATE sessions SET status='completed',ended_at='2026-12-15T10:48:00Z' WHERE id='s1'")
        posts = self.finish_choice(token,'owner','s1',True)['joint_posts']
        self.assertEqual(len(posts),1)
        self.assertEqual(posts[0]['participants'],[{'name':'Jess','minutes':24},{'name':'Alex','minutes':48}])
        self.assertEqual(self.finish_choice(token,'owner','s1',True)['joint_posts'],posts)
        self.assertEqual(self.presence('state','jess',joint_client=True)[1]['joint_posts'],posts)
        with self.a.connect() as c:
            feed = self.server.presence.sharing.joint_posts
            self.assertEqual(feed(c,'third-friend'),[])
            for author in [self.peer,self.owner_id]:
                c.executemany('INSERT INTO presence_links VALUES(?,?)',[(author,'third-friend'),('third-friend',author)])
            self.assertEqual(feed(c,'third-friend'),posts)
            c.execute('DELETE FROM presence_links WHERE owner=? AND viewer=?',(self.peer,'third-friend'))
            self.assertEqual(feed(c,'third-friend'),[])

    def test_one_private_finish_keeps_joint_post_private(self):
        token,guest = self.start_joint()
        for db,who,session,share in [(self.owner,'owner','s1',False),(guest,'jess','g1',True)]:
            with db.connect() as c:
                c.execute("UPDATE sessions SET status='completed',ended_at='2026-12-15T10:24:00Z' WHERE id=?",(session,))
            self.assertEqual(self.finish_choice(token,who,session,share)['joint_posts'],[])
        self.assertEqual(self.finish_choice(token,'owner','s1',True)['joint_posts'],[])

    def test_leaving_cancels_pending_joint_post(self):
        token,guest = self.start_joint()
        self.presence('together',operation='leave',token=token,peer=self.peer)
        self.assertEqual(self.finish_choice(token,'jess','g1',True)['joint_result'],'ended')

    def test_together_invitation_consent_and_session_scope(self):
        self.mutual()
        self.active()
        guest = self.a.database(self.a.row('jess'))
        with guest.connect() as c:
            c.execute("INSERT INTO sessions VALUES('g1','Own',NULL,'2026-12-15T10:00:00Z',NULL,'active',1,'now','{}')")
        for db,session,slot in [(guest,'g1','guest-slot'),(self.owner,'s1','host-slot')]:
            with db.connect() as c:
                c.execute("INSERT INTO session_exercises VALUES(?,?,?,0,'Ab Wheel','Core','core','reps','',60,NULL)",
                          (session,slot,'ex-ab-wheel'))
        self.presence('training-partner',peer=self.peer,previous=None)
        self.presence('training-partner','jess',peer=self.owner_id,previous=None)
        self.presence('pulse',device='host',session='s1')
        self.presence('pulse','jess',device='guest',session='g1')
        offer = self.presence('state','jess')[1]['friends'][0]['together_workout']
        request = dict(peer=self.owner_id,workout=offer,session='g1',pairs={'guest-slot':'host-slot'})
        def command(who,op,**kw):
            return self.presence('together',who,operation=op,together_client=True,**kw)
        status,s = command('jess','invite',**request)
        self.assertEqual(status,200)
        token = s['together']['token']
        self.assertEqual(s['together']['state'],'waiting')
        self.assertEqual(s['together']['program_slots'],['host-slot'])
        self.assertEqual(command('jess','accept',token=token,peer=self.owner_id)[0],403)
        self.assertEqual(command('owner','ready',token=token,peer=self.peer,slot='host-slot')[0],403)
        self.assertEqual(command('owner','accept',token=token,peer=self.peer)[1]['together']['state'],'joined')
        owner = dict(token=token, peer=self.peer)
        guest_args = dict(token=token, peer=self.owner_id)
        rows = [{'id':'s1','type':'normal','reps':10,'target_effort':{'scale':'rir','value':2}}]
        plans = [{'id':'a','exercise_id':'ex-leg-press','sets':rows},
                 {'id':'b','exercise_id':'ex-leg-press','sets':rows}]
        self.assertEqual(command('owner','add-plans',plans=plans,**owner)[0],200)
        copied = command('owner','add-plans',plans=plans,**owner)[1]['together']['plans']
        self.assertEqual(len(copied),2)
        self.assertIsNone(copied[0]['mine'])
        self.assertIsNone(copied[0]['other'])
        edit = dict(plan='a',revision=1)
        self.assertEqual(command('jess','edit-plan',sets=[dict(rows[0],weight=90)],**edit,**guest_args)[0],400)
        changed = command('jess','edit-plan',sets=rows+[dict(rows[0],id='s2')],**edit,**guest_args)
        self.assertEqual(changed[1]['together']['plans'][0]['revision'],2)
        self.assertEqual(command('owner','edit-plan',sets=rows,**edit,**owner)[0],409)
        for who, args in [('owner',owner), ('jess',guest_args), ('owner',owner)]:
            joined = command(who,'join-plan',plan='a',slot=who+'-slot',**args)[1]['together']['plans']
            self.assertEqual(joined[0]['mine'],who+'-slot')
            self.assertIsNone(joined[1]['mine'])
            self.assertEqual(command(who,'edit-plan',plan='a',revision=2,sets=rows,**args)[0],409)
        self.assertEqual(joined[0]['other'],'jess-slot')
        self.assertEqual(command('owner','remove-plan',plan='a',revision=2,**owner)[0],409)
        self.assertEqual(command('owner','remove-plan',plan='b',revision=1,**owner)[0],200)
        self.assertEqual(command('owner','leave-exercise',slot='guest-slot',**owner)[0],409)
        self.assertEqual(command('owner','leave-exercise',slot='host-slot',peer=self.peer,token='old')[0],409)
        def peer_view():
            return self.presence('state','jess',together_client=True,partner_view=self.owner_id)[1]
        def pulse(enabled):
            rest = dict(slot='host-slot',seconds=60,token=token,enabled=enabled)
            self.presence('pulse',device='host',session='s1',exercise_rest=rest,together_client=True)
        pulse(True)
        view = peer_view()
        self.assertGreater(view['together']['peer_rest']['until'], view['server_now'])
        self.assertEqual(view['together']['exercises'][0]['rest_seconds'],60)
        for slot in ('host-slot','owner-slot','host-slot'):
            self.assertEqual(command('owner','leave-exercise',slot=slot,**owner)[0],200)
        view = peer_view()
        self.assertEqual(view['together']['peer_away'],['host-slot','owner-slot'])
        self.assertEqual(view['together']['exercises'],[])
        self.assertEqual(view['friends'][0]['workout_progress'],[])
        self.assertNotIn('until',view['together']['peer_rest'])
        for slot in ('host-slot','owner-slot'):
            self.assertEqual(command('owner','rejoin-exercise',slot=slot,**owner)[0],200)
        self.assertEqual(peer_view()['together']['exercises'][0]['slot'],'host-slot')
        pulse(False)
        self.assertEqual(peer_view()['together']['peer_rest'],{'enabled':False})
        state = command('owner','ready',token=token,peer=self.peer,slot='host-slot')[1]['together']
        self.assertEqual(state['pairs'],{'host-slot':'guest-slot'})
        self.assertEqual(self.presence('state','jess',together_client=True)[1]['together']['peer_ready'],'host-slot')
        self.assertFalse(command('jess','unpair',token=token,peer=self.owner_id,slot='guest-slot')[1]['together']['pairs'])
        self.assertEqual(command('owner','pair',token=token,peer=self.peer,slot='host-slot',other='guest-slot')[0],200)
        self.assertEqual(command('owner','leave',token='old',peer=self.peer)[0],409)
        self.assertEqual(command('owner','leave',token=token,peer=self.peer)[0],200)
        self.assertIsNone(self.presence('state','jess',together_client=True)[1]['together'])
        self.assertEqual(command('jess','invite',**request)[0],200)
        with self.owner.connect() as c:
            c.execute("UPDATE sessions SET status='completed' WHERE id='s1'")
        self.assertIsNone(self.presence('state','jess',together_client=True)[1]['together'])
        self.assertEqual(command('jess','invite',**request)[0],409)

    def test_training_partner_consent_progress_and_revocation(self):
        self.mutual()
        self.active()
        with self.owner.connect() as c:
            c.execute("INSERT INTO session_exercises VALUES('s1','instance','ex-ab-wheel',0,'Ab Wheel','Core','core','reps','private note',60,NULL)")
            c.execute("INSERT INTO session_sets(session_id,exercise_instance_id,id,position,type,reps,completed) VALUES('s1','instance','set',0,'normal',8,0)")
            previous = {'exercises':[{'exercise_id':'ex-ab-wheel','notes':'private note','sets':[
                {'completed':True,'reps':12,'weight':5,'notes':'private note'},
                {'completed':False,'reps':99}]}]}
            c.execute("INSERT INTO sessions VALUES('old','Private',NULL,'2026-12-10',NULL,'completed',1,'now',?)",(json.dumps(previous),))
            c.execute("INSERT INTO session_exercises SELECT 'old',id,exercise_id,position,name,body_part,category,measurement,notes,rest_seconds,superset_id FROM session_exercises WHERE session_id='s1'")
            c.execute("UPDATE session_sets SET effort_scale='rir',effort_value=1.5 WHERE session_id='s1'")
        self.presence('pulse',device='phone',session='s1')
        def view():
            return self.presence('state','jess',partner_view=self.owner_id)[1]['friends'][0]
        def choose(who,peer,previous=None):
            return self.presence('training-partner',who,peer=peer,previous=previous)[0]
        self.assertEqual(403,choose('jess','unknown'))
        self.assertEqual(200,choose('jess',self.owner_id))
        self.assertNotIn('workout_progress',view())
        self.assertEqual(200,choose('owner',self.peer))
        exercise, = view()['workout_progress']
        self.assertEqual((exercise['name'],exercise['measurement'],exercise['planned'],exercise['completed']),('Ab Wheel','reps',1,0))
        item, = exercise['sets']
        self.assertEqual((item['reps'],item['effort_scale'],item['effort_value']),(8,'rir',1.5))
        self.assertEqual(item['previous'],{'reps':12,'weight':5,'distance':None,'duration':None})
        self.assertNotIn('private note',str(exercise))
        self.assertNotIn('workout_progress',self.presence('state','jess')[1]['friends'][0])
        with self.owner.connect() as c:
            c.execute("UPDATE session_sets SET completed=1 WHERE id='set'")
        self.assertEqual(1,view()['workout_progress'][0]['completed'])
        with patch('presence.time.time',return_value=time.time()+121):
            self.assertNotIn('workout_progress',view())
        self.presence('pulse',device='phone',session='s1')
        self.assertEqual(409,choose('owner',None))
        self.assertEqual(200,choose('owner',None,self.peer))
        self.assertNotIn('workout_progress',view())
        self.assertIsNone(self.presence('state','jess')[1]['partner_choice'])
        self.assertEqual(200,choose('owner',self.peer))
        self.assertEqual(200,choose('jess',self.owner_id))
        self.presence('sharing',enabled=False,name='Alex')
        self.assertNotIn('workout_progress',view())
        self.presence('unfriend',peer=self.peer)
        self.assertEqual([],self.presence('state','jess',partner_view=self.owner_id)[1]['friends'])

    def test_replacing_partner_has_only_one_recipient(self):
        self.mutual()
        created = self.a.admin({'kind':'owner'},{'action':'create','kind':'real','name':'Maya'})
        token,space = created['code'],created['account']['id']
        self.req('/api/accounts/update',token,space,data={'action':'setup','draft':{'name':'Maya'},'consent':base.CONSENT})
        def maya(action,**kwargs):
            status,result = self.req('/api/accounts/presence',token,space,data={'action':action,**kwargs})
            self.assertEqual(status,200)
            return result
        maya('sharing',enabled=True,name='Maya')
        maya('connect',code=self.presence('invite')[1]['invite'],name='Maya')
        third = self.presence('connect',code=maya('invite')['invite'],name='Alex')[1]['connected']['id']
        maya('training-partner',peer=self.owner_id,previous=None)
        self.presence('training-partner','jess',peer=self.owner_id,previous=None)
        self.presence('training-partner',peer=self.peer,previous=None)
        self.active()
        self.presence('pulse',device='one',session='s1')
        self.assertNotIn('workout_progress',maya('state',partner_view=self.owner_id)['friends'][0])
        self.assertEqual(200,self.presence('training-partner',peer=third,previous=self.peer)[0])
        self.assertIn('workout_progress',maya('state',partner_view=self.owner_id)['friends'][0])
        old = self.presence('state','jess',partner_view=self.owner_id)[1]
        self.assertIsNone(old['partner_choice'])
        self.assertNotIn('workout_progress',old['friends'][0])
        self.presence('block',peer=third)
        self.assertEqual([],maya('state',partner_view=self.owner_id)['friends'])

    def card(self):
        return dict(kind='weekly',name='Split',message='Try these',
                    days=[dict(name='Core',weekday=2,exercises=[
                       dict(key='ex-ab-wheel',rest=90,sets=[dict(type='normal',reps=10)])])])

    def test_legacy_upgrade_and_one_way_denial(self):
        owner,_=self.connect()
        self.assertEqual(403,self.presence('share','jess',peer=owner,card=self.card())[0])
        with self.a.connect() as c:
            c.execute('DROP VIEW social_messages')
            for t in ['social_replies','social_items','social_reports','social_preferences','social_rules']:
                c.execute('DROP TABLE '+t)
        self.server.presence=Presence(self.a)
        self.assertEqual(owner,self.presence('state','jess')[1]['friends'][0]['id'])
        self.assertEqual([],self.presence('inbox','jess')[1]['items'])

    def test_first_message_and_web_links(self):
        self.mutual()
        for i, body in enumerate(('Hello!', 'Try https://example.org/plan?a=1&b=2')):
            request = dict(peer=self.peer, body=body, nonce='first-'+str(i))
            for _ in range(2):
                page = self.presence('reply', **request)[1]
                self.assertEqual(i+1, len(page['items']))
        self.assertEqual(2, self.presence('threads','jess')[1]['threads'][0]['unread'])
        for url in ('ftp://example.org', 'https://', 'https://user@example.org/path'):
            self.assertEqual(400,self.presence('reply',peer=self.peer,body=url,nonce='bad-url')[0])

    def test_conversation_access_quotes_paging_and_moderation(self):
        self.mutual()
        reply = dict(peer=self.peer,body='Thursday?',nonce='first-reply')
        self.presence('share',peer=self.peer,card=self.card())
        item = self.presence('inbox')[1]['items'][0]
        self.assertEqual(403,self.presence('reply',**reply,quote='unknown')[0])
        for _ in range(2):
            page = self.presence('reply',**reply,quote=item['id'])[1]
            self.assertEqual(2,len(page['items']))
        self.assertEqual(409,self.presence('reply',**dict(reply,body='Different'))[0])
        self.assertEqual('Split',page['items'][-1]['quoted']['name'])
        self.assertEqual(2,self.presence('threads','jess')[1]['threads'][0]['unread'])
        self.assertEqual(1,len(self.presence('inbox','jess')[1]['items']))
        self.assertEqual(403,self.presence('thread',peer='unknown')[0])
        page=self.presence('thread','jess',peer=self.owner_id)[1]
        self.assertEqual(0,page['unread'])
        msg=page['items'][-1]['id']
        self.presence('report','jess',peer=self.owner_id,item=msg,reason='Spam')
        report=self.presence('reports')[1]['reports'][0]
        self.assertEqual('Thursday?',report['body'])
        self.presence('resolve',id=report['id'],decision='Remove item')
        for i in range(22):
            self.presence('reply',**dict(reply,nonce='reply-'+str(i)))
        latest=self.presence('thread','jess',peer=self.owner_id)[1]
        self.assertTrue(latest['more'])
        older=self.presence('thread','jess',peer=self.owner_id,before=latest['items'][0]['id'])[1]
        self.assertEqual(3,len(older['items']))
        self.assertFalse(older['more'])
        self.presence('preferences','jess',key='inbox',enabled=False)
        self.assertEqual(403,self.presence('reply',**reply)[0])
        self.presence('block','jess',peer=self.owner_id)
        self.assertEqual([],self.presence('threads')[1]['threads'])
        self.assertEqual(403,self.presence('thread',peer=self.peer)[0])

    def test_count_is_optional_and_never_exposes_a_directory(self):
        self.mutual()
        def viewed():
            return self.presence('state','jess')[1]['friends'][0]
        self.assertNotIn('friends_count',viewed())
        self.presence('preferences',key='counts',enabled=True)
        self.assertEqual(1,viewed()['friends_count'])
        self.presence('preferences',key='counts',enabled=False)
        self.assertNotIn('friends_count',viewed())

    def test_send_and_report(self):
        self.mutual()
        card=self.card()
        card['notes']='secret'
        self.assertEqual(400,self.presence('share',peer=self.peer,card=card)[0])
        del card['notes']
        self.assertEqual(400,self.presence('share',peer=self.peer,card=dict(card,message='https://example.com'))[0])
        self.assertEqual(200,self.presence('share',peer=self.peer,card=card)[0])
        inbox=self.presence('inbox','jess')[1]
        self.assertEqual(inbox['unread'],1)
        item=inbox['items'][0]
        self.assertEqual(json.loads(item['card'])['days'][0]['exercises'][0]['sets'][0]['reps'],10)
        self.assertEqual(403,self.presence('saved',item=item['id'])[0])
        self.assertEqual(0,self.presence('saved','jess',item=item['id'])[1]['unread'])
        self.assertEqual(1,self.presence('inbox')[1]['items'][0]['saved'])
        self.assertEqual(403,self.presence('reports','jess')[0])
        self.assertEqual(200,self.presence('report','jess',peer=self.owner_id,item=item['id'],reason='Spam')[0])
        report=self.presence('reports')[1]['reports'][0]
        self.assertEqual([],self.presence('resolve',id=report['id'],decision='Remove item')[1]['reports'])
        self.assertEqual([],self.presence('inbox','jess')[1]['items'])

    def test_checkin_is_independent_revocable_and_never_queued(self):
        self.mutual()
        check=dict(venue='belmont',session='s1',audience=[self.peer],device='one')
        self.assertEqual(403,self.presence('checkin',**check)[0])
        self.presence('preferences',key='venues',enabled=True)
        self.assertEqual(409,self.presence('checkin',**check)[0])
        self.active()
        self.assertEqual(403,self.presence('checkin',**dict(check,venue='Home'))[0])
        self.assertEqual(403,self.presence('checkin',**dict(check,audience=['other']))[0])
        self.presence('sharing',name='Alex',enabled=False)
        lease=self.presence('checkin',**check)[1]['lease']
        def other():return self.presence('state','jess')[1]['friends'][0]
        self.assertFalse(other()['shared'])
        self.assertEqual(other()['venue'],'belmont')
        self.assertEqual(other()['venue_started_at'],1797328800)
        self.assertIsNone(other()['training_started_at'])
        with patch('presence.time.time',return_value=time.time()+121):
            self.presence('pulse',device='one',session='s1',lease=lease)
            self.assertNotIn('venue',other())
        self.assertNotIn('venue_started_at',other())
        self.presence('checkin',**check)
        self.presence('stop')
        self.presence('pulse',device='one',session='s1',lease=lease)
        self.assertNotIn('venue',other())
        self.assertNotIn('venue_started_at',other())
        self.presence('checkin',**check)
        with self.owner.connect() as c:c.execute("UPDATE sessions SET status='completed'")
        self.assertNotIn('venue',other())

    def test_mute_block_and_limit(self):
        self.mutual()
        self.presence('mute','jess',peer=self.owner_id,enabled=True)
        for i in range(20):
            self.assertEqual(200,self.presence('share',peer=self.peer,card=self.card())[0])
        self.assertEqual(429,self.presence('share',peer=self.peer,card=self.card())[0])
        self.assertEqual(0,self.presence('inbox','jess')[1]['unread'])
        code=self.presence('invite')[1]['invite']
        self.presence('block','jess',peer=self.owner_id)
        self.assertEqual([],self.presence('inbox')[1]['items'])
        self.assertEqual([],self.presence('state')[1]['friends'])
        self.assertEqual(400,self.presence('connect','jess',code=code,name='Jess')[0])
        self.assertEqual(403,self.presence('share',peer=self.peer,card=self.card())[0])

    def test_suspension_revokes_both_links_and_survives_restart(self):
        self.mutual()
        self.presence('report',peer=self.peer,reason='Privacy')
        report=self.presence('reports')[1]['reports'][0]
        self.assertEqual(403,self.presence('resolve','jess',id=report['id'],decision='Dismiss')[0])
        self.assertEqual(200,self.presence('resolve',id=report['id'],decision='Suspend sharing')[0])
        self.server.presence=Presence(self.a)
        self.assertEqual(403,self.presence('state','jess')[0])
        state=self.presence('state')[1]
        self.assertEqual([],state['friends'])
        self.assertEqual([],state['viewers'])
