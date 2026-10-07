"""The worker against the REAL database: production's schema + all 14 media-safety migrations.

    PROOF_SCHEMA_DUMP=/abs/schema-public-storage.sql python3 proofs/integration_real_migrations_pg.py

No contract fixtures here. The database is the DB workstream's own rehearsal
cluster (backend-logic/tests/helpers/mediaSafetySchema.mjs via
media_safety_db_launcher.mjs): the Supabase Postgres image with its real roles,
production's public + storage schema (no rows), and
MEDIA_SAFETY_2026-10-06_01..14 applied in order. Every write the worker makes
goes through the real triggers and functions:

    message insert (the API's shape) -> a_media_admission trigger holds it,
      creates media_admissions + moderation_media_jobs ('admission:<id>')
    worker -> media_safety_claim_jobs_v1 / media_safety_active_policy_v1
           -> fake Vision / fake Video Intelligence (service-account OAuth)
           -> media_screening_results (operation persisted before polling)
           -> media_safety_apply_automated_decision_v1 -> media_safety_release_v1

Google, the token server and Storage are local fakes (proof_support.FakeGoogle).
Scenarios: (a) image, with and without the API's meta.mediaAdmission;
(b) review and refusal; (c) a restart mid-video; (d) human precedence;
(e) Verse DM and a profile slot; (f) the worker connected AS rora_media_worker.
"""

import hashlib
import json
import os
import shutil
import sys
import time
import unittest
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "tools"))

from proof_support import FakeGoogle, MediaSafetyDatabase, api_envelope, schema_dump_path, throwaway_service_account  # noqa: E402
import synthetic_media as sm  # noqa: E402

if not shutil.which("docker") or not shutil.which("node"):
    print("SKIP: docker and node are required")
    sys.exit(0)
if not schema_dump_path():
    print("SKIP: set PROOF_SCHEMA_DUMP to the production schema-only dump")
    sys.exit(0)

DB = MediaSafetyDatabase().start()
FAKE = FakeGoogle().start()
INFO, PUBLIC = throwaway_service_account(FAKE.token_uri)
FAKE.trust(INFO, PUBLIC)
TOKEN = "integration-worker-token"
os.environ.update(DATABASE_URL=DB.dsn(), SUPABASE_URL=FAKE.base_url, SUPABASE_SERVICE_ROLE_KEY=FAKE.service_key,
                  AUTH_TOKEN=TOKEN, RORA_MEDIA_DISPATCH_ON_STARTUP="0", GOOGLE_VISION_API_KEY=FAKE.vision_key,
                  RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON=json.dumps(INFO))
for name in ("GOOGLE_VIDEO_INTELLIGENCE_API_KEY", "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE",
             "GOOGLE_APPLICATION_CREDENTIALS"):
    os.environ.pop(name, None)

from fastapi.testclient import TestClient  # noqa: E402

import google_credentials as gc  # noqa: E402
import legal_release  # noqa: E402
import media_policy as mp  # noqa: E402
import media_result  # noqa: E402
import rora_embed_worker as w  # noqa: E402
import safety_providers as sp  # noqa: E402
from specialist_providers import default_specialists  # noqa: E402

AUTH = {"Authorization": f"Bearer {TOKEN}"}
A, B, T = 9301, 9302, 883001
FIXTURES = os.path.join(HERE, "fixtures", "real-encoder")
RESTRICTED = sorted(mp.CHILD_SAFETY_RESTRICTED_CODES)


def q(sql, args=None):
    return DB.execute(sql, args)


def one(sql, args=None):
    rows = q(sql, args)
    return rows[0] if rows else None


def fresh_worker_process(inline_poll_seconds=None):
    """A restart: lanes, credentials, token, session and adapters rebuilt; only the database remembers.
    `inline_poll_seconds=0` is a worker that hands every running operation back to the queue (the
    restart cases: it dies after its submit, before any poll)."""
    w.reset_media_dispatcher()
    w.reset_catalog_cache()
    gc.reset_default_loader()
    sp.configure_providers(sp.ProviderSet(
        vision=sp.VisionSafeSearchAdapter(endpoint=FAKE.base_url + "/v1/images:annotate"),
        video=sp.VideoIntelligenceAdapter(base_url=FAKE.base_url, inline_poll_seconds=inline_poll_seconds),
        specialists=default_specialists({})))


# ── seed (ported from backend-logic/tests/helpers/mediaSafetySchemaFixtures.mjs) ──

def seed():
    for user in (A, B):
        q("""INSERT INTO public.rora (id, username, name, email, password, birth_date) OVERRIDING SYSTEM VALUE
             VALUES (%s, 'ms_user_' || %s::text, 'MS user ' || %s::text, 'ms' || %s::text || '@rehearsal.invalid',
                     'synthetic', '1990-01-01') ON CONFLICT (id) DO NOTHING""", (user, user, user, user))
    q("INSERT INTO public.main_message_threads (id, kind, meta) OVERRIDING SYSTEM VALUE VALUES (%s, 'dm', '{}')", (T,))
    for user in (A, B):
        q("""INSERT INTO public.main_message_participants (thread_id, user_id, joined_at, last_read_at)
             VALUES (%s, %s, '2025-12-01T00:00:00Z', '2026-01-01T00:00:00Z')""", (T, user))
    policy = one("""INSERT INTO moderation_policy_versions (version, policy_config, is_active, activated_at)
                    VALUES ('1.1.0-wk', '{"mediaSafety":{"mappingVersion":"sfw-2026-10-06.1"}}', true, now())
                    RETURNING id::text""")[0]
    account = one("""INSERT INTO privileged_accounts (username, password_hash, totp_secret, tier)
                     VALUES ('wk-mod', 'x', 'x', 'mod') RETURNING id::text""")[0]
    session = one("""INSERT INTO privileged_sessions (account_id, session_token_hash, tier_at_creation, expires_at)
                     VALUES (%s, 'x', 'mod', now() + interval '2 hours') RETURNING id::text""", (account,))[0]
    return policy, account, session


def seed_object(owner, key, mime, data):
    """An owned object as the upload path leaves it: object row + PUBLISHED stage + storage row + bytes."""
    digest = hashlib.sha256(data).hexdigest()
    object_id = one("""INSERT INTO owned_media_objects (bucket, object_key, owner_user_id, audience)
                       VALUES ('rora-media', %s, %s, 'owner') RETURNING id::text""", (key, owner))[0]
    q("""INSERT INTO media_upload_stages (request_key, object_id, bucket, object_key, owner_user_id, authority,
           intended_use, intended_audience, sha256, size_bytes, mime_type, status, published_at)
         VALUES (%s, %s, 'rora-media', %s, %s, 'owned', 'message', 'owner', %s, %s, %s, 'published', now())""",
      (f"wk-{key}", object_id, key, owner, digest, len(data), mime))
    q("INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ('rora-media', %s, %s::jsonb)",
      (key, json.dumps({"size": len(data), "mimetype": mime})))
    FAKE.objects[f"rora-media/{key}"] = data
    media_class = mp.class_for_mime(mime)
    return {"id": object_id, "key": key, "sha256": digest, "mime": mime, "bytes": len(data), "class": media_class,
            "url": f"/media/owned/{object_id}",
            "upload": {"mediaId": object_id, "bucket": "rora-media", "objectKey": key, "sha256": digest, "mime": mime,
                       "mediaClass": media_class, "bytes": len(data)}}


def fixture_clip(name):
    with open(os.path.join(FIXTURES, name), "rb") as handle:
        return handle.read()


def send_main(objects, *, sender=A, with_envelope=False, body="[attachment]"):
    """POST /messages/send's insert: attachments in meta and in the column (addMessageInDb)."""
    attachments = [{"url": o["url"], "type": o["mime"].split("/")[0], "name": o["key"].rsplit("/", 1)[-1]} for o in objects]
    meta = {"attachments": attachments}
    if with_envelope:
        meta["mediaAdmission"] = api_envelope([o["upload"] for o in objects])
    row = one("""INSERT INTO main_messages (thread_id, sender_id, body, meta, attachments, created_at)
                 VALUES (%s, %s, %s, %s::jsonb, %s::jsonb, now()) RETURNING id, visible_at, meta""",
              (T, sender, body, json.dumps(meta), json.dumps(attachments)))
    return {"id": row[0], "visible_at": row[1], "meta": row[2]}


def admission_of(subject_type, subject_id):
    row = one("""SELECT id::text, state, origin, required_capabilities, objects, revision, hold_reason, assessment,
                        human_decision FROM media_admissions WHERE subject_type=%s AND subject_id=%s
                 ORDER BY admitted_at DESC LIMIT 1""", (subject_type, str(subject_id)))
    keys = ("id", "state", "origin", "required", "objects", "revision", "hold_reason", "assessment", "human_decision")
    return dict(zip(keys, row)) if row else None


def state_of(subject_type, subject_id):
    row = one("""SELECT visibility_state, decision_state, actioned_by::text, reason_codes FROM moderation_subject_state
                 WHERE subject_type=%s AND subject_id=%s""", (subject_type, str(subject_id)))
    return row


def job_of(admission_id):
    row = one("SELECT status, media_url, attempts, result FROM moderation_media_jobs WHERE admission_id=%s", (admission_id,))
    return dict(zip(("status", "media_url", "attempts", "result"), row)) if row else None


def outbox(admission_id):
    return q("SELECT delivery FROM media_safety_release_outbox WHERE admission_id=%s", (admission_id,))


def push_jobs(message_id):
    return q("SELECT state, attempts FROM main_message_notification_jobs WHERE message_id=%s", (message_id,))


def settle(timeout=10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if not q("SELECT 1 FROM moderation_media_jobs WHERE status='claimed' LIMIT 1") and w.media_dispatcher().idle():
            return
        time.sleep(0.02)
    raise AssertionError("worker did not settle")


def one_round(client, fast_forward=True):
    """The API's dispatch call after a commit; then let the lanes finish."""
    if fast_forward:  # stands in for the wall clock reaching available_at
        q("UPDATE moderation_media_jobs SET available_at = now() WHERE status='pending' AND available_at > now()")
    response = client.post("/moderation/dispatch", headers=AUTH)
    assert response.status_code == 202, response.text
    time.sleep(0.05)
    settle()


def drive(client, admission_id, rounds=14):
    for _ in range(rounds):
        if (admission_of_id(admission_id) or {}).get("state") != "checking":
            return
        one_round(client)


def admission_of_id(admission_id):
    row = one("SELECT state FROM media_admissions WHERE id=%s", (admission_id,))
    return {"state": row[0]} if row else None


def human_decision(admission, decision):
    return one("SELECT public.media_safety_human_decision_v1(%s::uuid, %s::uuid, %s::uuid, %s, %s)",
               (admission["id"], MOD, MOD_SESSION, decision, admission["revision"]))[0]


POLICY, MOD, MOD_SESSION = seed()


class RealMigrations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fresh_worker_process()
        cls.client = TestClient(w.app)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def setUp(self):
        FAKE.vision_answer = {"adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY",
                              "spoof": "VERY_UNLIKELY", "medical": "VERY_UNLIKELY"}
        FAKE.scenarios = [{"likelihood": "VERY_UNLIKELY", "duration_s": 4.2}]
        FAKE.on_poll = None

    def assert_held(self, message, admission, origin, required):
        self.assertIsNone(message["visible_at"])
        self.assertEqual((admission["state"], admission["origin"], admission["required"]), ("checking", origin, required))
        self.assertEqual(message["meta"]["mediaAdmission"]["admissionId"], admission["id"])
        job = job_of(admission["id"])
        self.assertEqual((job["status"], job["media_url"]), ("pending", f"admission:{admission['id']}"))
        self.assertEqual(state_of("main_dm_message", message["id"])[:2], ("soft_hidden", "pending_review"))
        self.assertEqual(push_jobs(message["id"]), [])

    def assert_released_once(self, message_id, admission_id, subject_type="main_dm_message", push=True):
        admission = admission_of(subject_type, message_id)
        self.assertEqual(admission["state"], "released")
        self.assertEqual(media_result.validate_result(admission["assessment"]), [])
        self.assertEqual(admission["assessment"]["decision"]["action"], "release")
        self.assertEqual(state_of(subject_type, message_id)[:2], ("visible", "clean"))
        self.assertEqual(outbox(admission_id), [("first_delivery",)])
        if push:
            self.assertEqual(push_jobs(message_id), [("pending", 0)])
        events = q("""SELECT actor_type, new_state->'automation'->>'workerId' FROM moderation_events
                      WHERE subject_type=%s AND subject_id=%s AND event_type='cleared'""", (subject_type, str(message_id)))
        self.assertEqual(events, [("system", w.WORKER_ID)])
        self.assertEqual(job_of(admission_id)["status"], "done")
        return admission

    # (a) ──────────────────────────────────────────────────────────────────
    def test_a1_old_api_image_insert_is_held_screened_and_released(self):
        image = seed_object(A, "main/messages/883001/9301/a1.jpg", "image/jpeg", sm.jpeg(seed=1))
        calls = len(FAKE.vision_calls)
        message = send_main([image])
        admission = admission_of("main_dm_message", message["id"])
        self.assert_held(message, admission, "db_default", ["suitability.image"])
        self.assertEqual(admission["objects"][0]["sha256"], image["sha256"])
        drive(self.client, admission["id"])
        released = self.assert_released_once(message["id"], admission["id"])
        row = one("SELECT visible_at, meta->'mediaAdmission'->>'state' FROM main_messages WHERE id=%s", (message["id"],))
        self.assertIsNotNone(row[0])
        self.assertEqual(row[1], "released")
        self.assertEqual(released["assessment"]["capabilities"]["suitability.image"]["provider"], "google.vision")
        self.assertEqual(len(FAKE.vision_calls) - calls, 1)
        self.assertNotIn("vision_key_in_query", FAKE.rejected)

    def test_a2_api_envelope_image_and_video_restart_mid_video_released(self):
        image = seed_object(A, "main/messages/883001/9301/a2.jpg", "image/jpeg", sm.jpeg(seed=2))
        clip = fixture_clip("mp4_default.mp4")
        video = seed_object(A, "main/messages/883001/9301/a2.mp4", "video/mp4", clip)
        message = send_main([image, video], with_envelope=True)
        admission = admission_of("main_dm_message", message["id"])
        self.assert_held(message, admission, "api", ["suitability.image", "suitability.video"])
        self.assertEqual(message["meta"]["mediaAdmission"]["policy"], "mediaSafety.v1")
        submits, polls = len(FAKE.submits), FAKE.polls
        fresh_worker_process(inline_poll_seconds=0)  # this worker dies after its submit, before polling
        one_round(self.client, fast_forward=False)
        # (c) submitted, persisted in the REAL media_screening_results, not yet polled
        self.assertEqual((len(FAKE.submits) - submits, FAKE.polls - polls), (1, 0))
        persisted = one("""SELECT status, operation_name FROM media_screening_results
                           WHERE sha256=%s AND capability='suitability.video' AND owner_user_id=%s""", (video["sha256"], A))
        self.assertEqual(persisted, ("pending", FAKE.submits[-1]["name"]))
        self.assertEqual(admission_of_id(admission["id"])["state"], "checking")
        self.assertEqual(job_of(admission["id"])["status"], "pending")
        fresh_worker_process()  # the worker dies and comes back
        drive(self.client, admission["id"])
        released = self.assert_released_once(message["id"], admission["id"])
        self.assertEqual(len([s for s in FAKE.submits if s["bytes"] == len(clip)]), 1, "resumed, not resubmitted")
        video_cap = released["assessment"]["capabilities"]["suitability.video"]
        self.assertEqual((video_cap["status"], video_cap["outcome"], video_cap["operationRef"]),
                         ("completed", "pass", persisted[1]))
        self.assertEqual(one("""SELECT status FROM media_screening_results WHERE sha256=%s
                                AND capability='suitability.video' AND owner_user_id=%s""", (video["sha256"], A))[0],
                         "completed")

    # (b) ──────────────────────────────────────────────────────────────────
    def test_b1_review_holds_quarantined_without_delivery(self):
        FAKE.vision_answer = {**FAKE.vision_answer, "adult": "POSSIBLE"}
        image = seed_object(A, "main/messages/883001/9301/b1.jpg", "image/jpeg", sm.jpeg(seed=3))
        message = send_main([image])
        admission = admission_of("main_dm_message", message["id"])
        drive(self.client, admission["id"])
        after = admission_of("main_dm_message", message["id"])
        self.assertEqual((after["state"], after["hold_reason"]), ("awaiting_review", "adult_policy_violation"))
        self.assertEqual(state_of("main_dm_message", message["id"]), ("quarantined", "pending_review", None,
                                                                         ["adult_policy_violation"]))
        self.assertEqual((outbox(admission["id"]), push_jobs(message["id"])), ([], []))
        self.assertIsNone(one("SELECT visible_at FROM main_messages WHERE id=%s", (message["id"],))[0])

    def test_b2_refusal_removes_without_delivery(self):
        FAKE.scenarios = [{"likelihood": "LIKELY", "duration_s": 4.2}]
        video = seed_object(A, "main/messages/883001/9301/b2.mp4", "video/mp4", fixture_clip("mp4_faststart.mp4"))
        message = send_main([video])
        admission = admission_of("main_dm_message", message["id"])
        drive(self.client, admission["id"])
        self.assertEqual(admission_of("main_dm_message", message["id"])["state"], "refused")
        self.assertEqual(state_of("main_dm_message", message["id"]), ("removed", "actioned", None, ["adult_policy_violation"]))
        self.assertEqual((outbox(admission["id"]), push_jobs(message["id"])), ([], []))

    # (d) ──────────────────────────────────────────────────────────────────
    def test_d1_human_hold_while_the_worker_holds_the_claim(self):
        video = seed_object(A, "main/messages/883001/9301/d1.webm", "video/webm", fixture_clip("webm_seekable.webm"))
        message = send_main([video])
        admission = admission_of("main_dm_message", message["id"])
        # Lands on the first poll, inside the worker's own pass (in-pass polling), job still claimed.
        FAKE.on_poll = lambda: human_decision(admission, "hold")
        one_round(self.client, fast_forward=False)  # submitted and polled in the same pass
        drive(self.client, admission["id"])
        after = admission_of("main_dm_message", message["id"])
        self.assertEqual((after["state"], after["human_decision"]["decision"]), ("awaiting_review", "hold"))
        self.assertEqual(state_of("main_dm_message", message["id"])[:3], ("soft_hidden", "pending_review", MOD))
        job = job_of(admission["id"])
        # The writer refuses the worker's late result; nothing the person set changes.
        self.assertEqual((job["status"], job["result"].get("outcome")), ("skipped", "admission_awaiting_review"))
        self.assertEqual(outbox(admission["id"]), [])

    def test_d2_person_action_on_the_subject_is_preserved(self):
        video = seed_object(A, "main/messages/883001/9301/d2.webm", "video/webm", fixture_clip("webm_vp9.webm"))
        message = send_main([video])
        admission = admission_of("main_dm_message", message["id"])
        FAKE.on_poll = lambda: q("""UPDATE moderation_subject_state SET visibility_state='quarantined',
                                    decision_state='pending_review', actioned_by=%s WHERE subject_type='main_dm_message'
                                    AND subject_id=%s""", (MOD, str(message["id"])))
        one_round(self.client, fast_forward=False)  # the person acts during the worker's in-pass wait
        one_round(self.client)
        job = job_of(admission["id"])
        self.assertEqual((job["status"], job["result"].get("outcome")), ("done", "human_decision_preserved"))
        self.assertEqual(admission_of("main_dm_message", message["id"])["state"], "checking")
        self.assertEqual(state_of("main_dm_message", message["id"])[:3], ("quarantined", "pending_review", MOD))
        self.assertEqual(outbox(admission["id"]), [])

    def test_d3_human_clear_mid_scan_releases_once_by_the_person(self):
        video = seed_object(A, "main/messages/883001/9301/d3.mov", "video/quicktime", fixture_clip("mov_default.mov"))
        message = send_main([video])
        admission = admission_of("main_dm_message", message["id"])
        self.assertEqual(admission["required"], ["suitability.video"])
        FAKE.on_poll = lambda: human_decision(admission, "clear")  # during the worker's in-pass wait
        one_round(self.client, fast_forward=False)
        one_round(self.client)
        self.assertEqual(admission_of("main_dm_message", message["id"])["state"], "released")
        self.assertEqual(job_of(admission["id"])["result"].get("outcome"), "already_released")
        self.assertEqual(outbox(admission["id"]), [("first_delivery",)])
        self.assertEqual(push_jobs(message["id"]), [("pending", 0)])
        self.assertEqual(state_of("main_dm_message", message["id"])[:3], ("visible", "clean", MOD))
        self.assertEqual(q("""SELECT actor_type FROM moderation_events WHERE subject_type='main_dm_message'
                              AND subject_id=%s AND event_type='cleared'""", (str(message["id"]),)), [("mod",)])

    # (e) ──────────────────────────────────────────────────────────────────
    def test_e1_verse_dm_media_url_is_held_and_released(self):
        subs = {}
        for index, user in enumerate((A, B)):
            subs[user] = 7_730_000 + index
            q("""INSERT INTO verse_sub_accounts (id, user_id, versetype, profiledata) OVERRIDING SYSTEM VALUE
                 VALUES (%s, %s, 'wk_rehearsal', '{}') ON CONFLICT (id) DO NOTHING""", (subs[user], user))
        thread = str(uuid.uuid4())
        q("INSERT INTO dm_threads (id, verse_type, is_group) VALUES (%s, 'wk_rehearsal', false)", (thread,))
        for user in (A, B):
            q("INSERT INTO dm_members (thread_id, subaccount_id, last_read_at) VALUES (%s, %s, '2026-01-01T00:00:00Z')",
              (thread, subs[user]))
        image = seed_object(A, "lookinto/9301/e1.jpg", "image/jpeg", sm.jpeg(seed=5))
        row = one("""INSERT INTO dm_messages (thread_id, sender_subaccount_id, content, media_url, media_type,
                       media_storage_provider, media_storage_bucket, media_storage_object_key)
                     VALUES (%s, %s, '[attachment]', %s, 'image', 'supabase', 'rora-media', %s)
                     RETURNING id::text, visible_at, media_admission""", (thread, subs[A], image["url"], image["key"]))
        self.assertIsNone(row[1])
        admission = admission_of("verse_dm_message", row[0])
        self.assertEqual((admission["state"], row[2]["admissionId"]), ("checking", admission["id"]))
        drive(self.client, admission["id"])
        self.assert_released_once(row[0], admission["id"], subject_type="verse_dm_message", push=False)
        self.assertIsNotNone(one("SELECT visible_at FROM dm_messages WHERE id=%s", (row[0],))[0])

    def test_e2_profile_picture_slot_is_installed_at_release(self):
        q("INSERT INTO user_profiles (user_id, profile_picture) VALUES (%s, '/old.jpg')", (A,))
        image = seed_object(A, "profiles/9301/avatar.jpg", "image/jpeg", sm.jpeg(seed=6))
        objects = [{"objectId": image["id"], "bucket": "rora-media", "objectKey": image["key"], "sha256": image["sha256"],
                    "mime": image["mime"], "class": "image", "bytes": image["bytes"]}]
        target = {"table": "user_profiles", "key": {"user_id": A}, "column": "profile_picture", "value": image["url"]}
        admission_id = one("""INSERT INTO media_admissions (subject_type, subject_id, revision, owner_user_id, state,
                                objects, required_capabilities, pending_target)
                              VALUES ('user_profile', %s, %s, %s, 'checking', %s::jsonb, '{suitability.image}', %s::jsonb)
                              RETURNING id::text""",
                           (str(A), hashlib.sha256(image["sha256"].encode()).hexdigest(), A, json.dumps(objects),
                            json.dumps(target)))[0]
        self.assertEqual(job_of(admission_id)["status"], "pending")
        self.assertEqual(one("SELECT profile_picture FROM user_profiles WHERE user_id=%s", (A,))[0], "/old.jpg")
        drive(self.client, admission_id)
        self.assertEqual(admission_of("user_profile", A)["state"], "released")
        self.assertEqual(one("SELECT profile_picture FROM user_profiles WHERE user_id=%s", (A,))[0], image["url"])
        self.assertEqual(outbox(admission_id), [("slot",)])

    # (f) ──────────────────────────────────────────────────────────────────
    def test_f_restricted_role_runs_the_admission_path_through_functions_only(self):
        q("CREATE ROLE rora_media_worker_login LOGIN IN ROLE rora_media_worker")
        restricted = DB.dsn("rora_media_worker_login")
        import psycopg
        for table in ("media_admissions", "moderation_media_jobs", "moderation_subject_state", "owned_media_objects",
                      "moderation_policy_versions", "main_messages"):
            with self.assertRaises(psycopg.errors.InsufficientPrivilege, msg=table):
                with psycopg.connect(restricted, autocommit=True) as conn:
                    conn.execute(f"SELECT 1 FROM public.{table} LIMIT 1")
        with psycopg.connect(restricted, autocommit=True) as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM public.media_safety_worker_legal_documents_v1()").fetchone()[0], 0)
        # The startup legal check's database fallback works for this role: the
        # function is permitted (a schema-only rehearsal has no documents, so the
        # selection is incomplete); the direct table read it replaces is denied.
        with self.assertRaises(ValueError) as raised:
            legal_release.selected_from_database(restricted)
        self.assertEqual(str(raised.exception), "selection_incomplete")
        with self.assertRaises(psycopg.errors.InsufficientPrivilege):
            with psycopg.connect(restricted, autocommit=True) as conn:
                conn.execute("SELECT 1 FROM public.legal_current_documents")
        previous = w.DATABASE_URL
        w.DATABASE_URL = restricted
        fresh_worker_process()
        try:
            self.assertTrue(w.admission_functions_available())
            self.assertFalse(w.legacy_queue_privileged())
            self.assertEqual(w.current_policy()["versionId"], POLICY)
            capabilities = self.client.get("/moderation/capabilities", headers=AUTH).json()
            self.assertEqual((capabilities["policy"]["versionId"], capabilities["screeningResults"]), (POLICY, True))
            image = seed_object(B, "main/messages/883001/9302/f.jpg", "image/jpeg", sm.jpeg(seed=7))
            clip = fixture_clip("mp4_default.mp4")  # same bytes as (a2), another owner: no reuse across owners
            video = seed_object(B, "main/messages/883001/9302/f.mp4", "video/mp4", clip)
            submits = len(FAKE.submits)
            message = send_main([image, video], sender=B, with_envelope=True)
            admission = admission_of("main_dm_message", message["id"])
            drive(self.client, admission["id"])
            self.assert_released_once(message["id"], admission["id"])
            self.assertEqual(len(FAKE.submits) - submits, 1)
            self.assertEqual(one("""SELECT status FROM media_screening_results WHERE sha256=%s
                                    AND capability='suitability.video' AND owner_user_id=%s""", (video["sha256"], B))[0],
                             "completed")
        finally:
            w.DATABASE_URL = previous
            fresh_worker_process()

    # everything ──────────────────────────────────────────────────────────
    def test_z_no_child_safety_code_anywhere(self):
        self.assertEqual(q("SELECT count(*) FROM moderation_subject_state WHERE reason_codes ?| %s", (RESTRICTED,))[0][0], 0)
        self.assertEqual(q("SELECT count(*) FROM moderation_events WHERE reason_codes ?| %s", (RESTRICTED,))[0][0], 0)
        self.assertEqual(q("""SELECT count(*) FROM media_admissions WHERE assessment->'suitability'->'reasonCodes' ?| %s
                              OR assessment->'decision'->'reasonCodes' ?| %s OR hold_reason = ANY(%s)""",
                           (RESTRICTED, RESTRICTED, RESTRICTED))[0][0], 0)
        self.assertEqual(q("SELECT count(*) FROM child_safety_cases")[0][0], 0)
        self.assertEqual(q("""SELECT count(*) FROM media_admissions WHERE assessment->'childSafety'->>'status'
                              NOT IN ('not_screened')""")[0][0], 0)
        self.assertNotIn("api_key_in_query", FAKE.rejected)
        self.assertNotIn("bad_bearer", FAKE.rejected)


if __name__ == "__main__":
    outcome = None
    try:
        outcome = unittest.main(verbosity=2, exit=False).result
    finally:
        w.reset_media_dispatcher()
        FAKE.stop()
        DB.stop()
    sys.exit(0 if outcome is not None and outcome.wasSuccessful() else 1)
