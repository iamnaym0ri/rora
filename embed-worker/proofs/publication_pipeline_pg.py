"""Run ONLY from phase8aPipeline.proof.mjs's freshly created disposable DB."""
import copy
import json
import os
import sys
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import rora_embed_worker as w
import psycopg

assert os.environ.get('PROOF_FIXTURE_MARKER') == 'phase8a-disposable'
assert urlsplit(w.DATABASE_URL).hostname in ('127.0.0.1', 'localhost') or urlsplit(w.DATABASE_URL).hostname.startswith('172.')

def query(sql, args=()):
    with psycopg.connect(w.DATABASE_URL, autocommit=True) as conn, conn.cursor() as cur:
        cur.execute(sql, args)
        return cur.fetchall() if cur.description else cur.rowcount
assert query("SELECT shobj_description(oid,'pg_database') FROM pg_database WHERE datname=current_database()")[0][0] == 'phase8a-disposable'

def state(pid):
    return query("SELECT visibility_state,decision_state,actioned_by,reason_codes FROM moderation_subject_state WHERE subject_type='post' AND subject_id=%s", (str(pid),))[0]
base=query('SELECT to_jsonb(p) FROM rora_posts p ORDER BY id LIMIT 1')[0][0]

def fixture(text=None, gate_change=None, media=None):
    p=copy.deepcopy(base)
    if text is not None: p['text_content']=text
    if media is not None: p['media']=media
    gate=p['metadata']['moderationGate'];gate['checks']['sourceRevision']=w.post_source_revision(p)
    if gate_change: gate_change(gate)
    return query('INSERT INTO rora_posts(user_id,text_content,media,metadata) VALUES(42,%s,%s::jsonb,%s::jsonb) RETURNING id',
                 (p.get('text_content'),json.dumps(p['media']),json.dumps(p['metadata'])))[0][0]

def verdict(action='pass'):
    return {'action':action,'reasonCodes':[],'opensChildSafetyCase':False,'detail':{}}

calls=[]
def clean(url, kind):
    calls.append(kind)
    # Real HTTP read: the public URL is refused; authenticated Storage succeeds.
    assert w.safety_providers._fetch_bytes(url) == b'harmless synthetic image fixture'
    return verdict()

with patch.object(w.safety_providers,'screen_media',clean):
    pid=base['id'];assert w.current_public_post_payload(pid) is None
    assert query('SELECT count(*) FROM moderation_media_jobs')[0][0] == 3
    result=w.process_media_scan_jobs(1)
    assert result['passed']==1, result
    assert calls==['image','video'],calls
    assert w.resolve_screening_target(base['media']['visualMedia'][0],43) is None
    assert w.resolve_screening_target('https://unrelated.invalid/media/v1/o/fixture-a',42) is None
    assert state(pid)[:2]==('visible','clean')
    assert w.current_public_post_payload(pid) is not None
    # The second per-object job cannot produce a second release/audit.
    w.process_media_scan_jobs(8)
    assert query("SELECT count(*) FROM moderation_events WHERE subject_id=%s AND event_type='cleared'",(str(pid),))[0][0]==1
print('PASS actual queue, Main/Verse all attachments, private byte transport, public embedding boundary, idempotent duplicate release')

for action in ('manual','review','remove','malformed'):
    pid=fixture(); seen=[]
    def mixed(url,kind):
        seen.append(kind)
        assert state(pid)[0]=='soft_hidden' # first clean object never releases alone
        return verdict() if len(seen)==1 else ({} if action=='malformed' else verdict(action))
    with patch.object(w.safety_providers,'screen_media',mixed): w.screen_post_for_publication(pid)
    assert state(pid)[0] == ('removed' if action=='remove' else 'quarantined'), (action,state(pid))
print('PASS mixed attachments, manual, malformed, review and removal cannot partially release')

for change in (lambda g:g.update(holdReason='awaiting_human_review',reasonCodes=['targeted_harassment']),
               lambda g:g['checks'].pop('sourceRevision'),
               lambda g:g['checks'].update(policy={'active':False})):
    pid=fixture(gate_change=change)
    with patch.object(w.safety_providers,'screen_media',lambda *a:verdict()): assert not w.screen_post_for_publication(pid).get('released')
    assert state(pid)[0]=='soft_hidden'
# Edit before a scan: old text checks cannot approve the new source even when every media check is clean.
pid=fixture();query("UPDATE rora_posts SET text_content='changed text' WHERE id=%s",(pid,))
with patch.object(w.safety_providers,'screen_media',lambda *a:verdict()): assert not w.screen_post_for_publication(pid).get('released')
assert state(pid)[0]=='soft_hidden'
print('PASS text/manual/policy/legacy holds and changed text refuse media-only approval')

actor='00000000-0000-4000-8000-000000000099'
for late in ('pass','review'):
    for visibility,decision in (('removed','actioned'),('quarantined','pending_review'),('visible','clean')):
        pid=fixture()
        def racing(*args):
            query('UPDATE moderation_subject_state SET visibility_state=%s,decision_state=%s,actioned_by=%s,updated_at=clock_timestamp() WHERE subject_id=%s',
                  (visibility,decision,actor,str(pid)))
            return verdict(late)
        with patch.object(w.safety_providers,'screen_media',racing): assert w.screen_post_for_publication(pid)['action']=='stale'
        assert state(pid)[:3]==(visibility,decision,__import__('uuid').UUID(actor))
        # Also exercise the shared writer directly: every old queue caller uses this SQL.
        with psycopg.connect(w.DATABASE_URL) as conn, conn.cursor() as cur:
            assert not w.upsert_moderation_subject_state(cur,post_id=pid,verse_type=None,owner_user_id=42,
                owner_subaccount_id=None,visibility_state='visible',decision_state='pending_review',reason_codes=['late'])
        assert state(pid)[:3]==(visibility,decision,__import__('uuid').UUID(actor))
for delete in (False,True):
    pid=fixture()
    def change_source(*args):
        query('DELETE FROM rora_posts WHERE id=%s' if delete else "UPDATE rora_posts SET text_content='edited during scan' WHERE id=%s",(pid,))
        return verdict()
    with patch.object(w.safety_providers,'screen_media',change_source): assert w.screen_post_for_publication(pid)['action']=='stale'
    assert state(pid)[0]=='soft_hidden'
print('PASS late pass/review, human remove/quarantine/approval, shared upsert attribution, edited/deleted source fences')

# The portal's clear writes visible/clean and the approval time but no actioned_by.
# A job queued before the approval (a retry, a re-queued claim) must not re-hold it;
# a job queued after it (an edit that added media) is new content and is screened.
url=base['media']['visualMedia'][0]
for late in ('review','remove'):
    pid=fixture()
    with patch.object(w.safety_providers,'screen_media',lambda *a:verdict('review')): w.screen_post_for_publication(pid)
    assert state(pid)[0]=='quarantined'
    earlier=query("""INSERT INTO moderation_media_jobs(subject_type,subject_id,media_url,media_type,status,attempts,claimed_by,claimed_at)
                     VALUES('post',%s,%s,'image','claimed',1,%s,clock_timestamp()) RETURNING id""",(str(pid),url,w.WORKER_ID))[0][0]
    query("""UPDATE moderation_subject_state SET visibility_state='visible',decision_state='clean',updated_at=clock_timestamp(),
             metadata=metadata||jsonb_build_object('humanClearedAt',to_jsonb(clock_timestamp()),'humanClearedBy','root-fixture')
             WHERE subject_type='post' AND subject_id=%s""",(str(pid),))
    with patch.object(w.safety_providers,'screen_media',lambda *a:verdict(late)):
        assert w.screen_post_for_publication(pid,job=(earlier,1))=={'action':'skipped','reason':'human_decision_preserved'}
    assert state(pid)[:3]==('visible','clean',None)
    later=query("""INSERT INTO moderation_media_jobs(subject_type,subject_id,media_url,media_type,status,attempts,claimed_by,claimed_at)
                   VALUES('post',%s,'https://api.fixture.invalid/media/v1/o/fixture-edit','image','claimed',1,%s,clock_timestamp()) RETURNING id""",(str(pid),w.WORKER_ID))[0][0]
    with patch.object(w.safety_providers,'screen_media',lambda *a:verdict(late)):
        assert w.screen_post_for_publication(pid,job=(later,1))['action']!='skipped'
    assert state(pid)[0]==('removed' if late=='remove' else 'quarantined'), (late,state(pid))
print('PASS a person\'s approval survives jobs queued before it; jobs queued after it are still screened')

# Missing private credential cannot silently become a successful anonymous read.
url=w.resolve_screening_target(base['media']['visualMedia'][0],42)['url']
with patch.dict(os.environ,{'SUPABASE_SERVICE_ROLE_KEY':''}): assert w.safety_providers._fetch_bytes(url) is None
assert w.safety_providers._fetch_bytes(url,max_bytes=2) is None
print('PASS private-byte missing credentials and byte cap fail closed')

# Harmless deterministic suspicion reaches the existing SECURITY DEFINER case writer.
# A missing system actor leaves removal intact; a retry with the approved identity
# opens the case without touching the original state or claiming an external report.
pid=fixture()
def suspected(*args):
    return {'action':'remove','reasonCodes':['csam_suspected_derived'],'opensChildSafetyCase':True}
with patch.dict(os.environ,{'RORA_SAFETY_SYSTEM_ACTOR_ID':''}), patch.object(w.safety_providers,'screen_media',suspected):
    assert w.screen_post_for_publication(pid)['reason']=='safety_case_pending'
assert state(pid)[0]=='removed'
with patch.dict(os.environ,{'RORA_SAFETY_SYSTEM_ACTOR_ID':actor}):
    assert w.screen_post_for_publication(pid)['reason']=='already_decided'
    w.screen_post_for_publication(pid)
case=query('SELECT state,external_report_status,opened_by FROM child_safety_cases WHERE subject_id=%s',(str(pid),))
assert len(case)==1 and case[0][0:2]==('open','not_reported') and str(case[0][2])==actor
print('PASS configured automated safety case, missing actor removal preserved, retry handoff and duplicate case idempotency; no external referral')

# Exercise the formerly independent message consumer through its actual claim path.
def message_fixture():
    media=base['media']['visualMedia'][0]
    mid=query("INSERT INTO main_messages(user_id,media_url,media_type) VALUES(42,%s,'image') RETURNING id",(media,))[0][0]
    jid=query("INSERT INTO moderation_media_jobs(subject_type,subject_id,media_url,media_type,user_id) VALUES('main_dm_message',%s,%s,'image',42) RETURNING id",(str(mid),media))[0][0]
    return mid,jid
for late in ('pass','review'):
    mid,jid=message_fixture()
    def human_message(*args):
        query("""INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state,decision_state,actioned_by)
                 VALUES('main_dm_message',%s,'main',42,'removed','actioned',%s)""",(str(mid),actor))
        return verdict(late)
    with patch.object(w.safety_providers,'screen_media',human_message): w.process_media_scan_jobs(50)
    assert str(query("SELECT actioned_by FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=%s",(str(mid),))[0][0])==actor
    assert query('SELECT status FROM moderation_media_jobs WHERE id=%s',(jid,))[0][0]=='done'
mid,jid=message_fixture()
with patch.dict(os.environ,{'RORA_SAFETY_SYSTEM_ACTOR_ID':''}), patch.object(w.safety_providers,'screen_media',suspected):
    w.process_media_scan_jobs(50)
assert query("SELECT visibility_state FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=%s",(str(mid),))[0][0]=='removed'
query('UPDATE moderation_media_jobs SET available_at=now() WHERE id=%s',(jid,))
with patch.dict(os.environ,{'RORA_SAFETY_SYSTEM_ACTOR_ID':actor}), patch.object(w.safety_providers,'screen_media',lambda *args:verdict()):
    w.process_media_scan_jobs(50)
assert query("SELECT count(*) FROM child_safety_cases WHERE subject_type='main_dm_message' AND subject_id=%s",(str(mid),))[0][0]==1
assert query('SELECT status FROM moderation_media_jobs WHERE id=%s',(jid,))[0][0]=='done'
print('PASS old message queue late pass/review preserves human actor; missing-actor removal retries case even if next verdict passes')
