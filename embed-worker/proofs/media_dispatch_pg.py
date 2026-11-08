"""Dispatch, atomic claims, the N² fix and admissions — against a real, disposable Postgres.

    python3 proofs/media_dispatch_pg.py        (needs Docker; skips if unavailable)

The database is postgres:17 in Docker on an internal network, destroyed at the
end. Its tables come from the production SCHEMA-ONLY dump (no rows), plus
TEST FIXTURES with the contract shape for media_admissions,
media_screening_results and media_safety_apply_automated_decision_v1 (see
proof_support.CONTRACT_FIXTURES_SQL) — the DB workstream's real migrations are
pending integration by the lead. Providers are local fakes; no network leaves
this machine.
"""

import hashlib
import json
import os
import random
import shutil
import sys
import threading
import time
import unittest
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "tools"))

from proof_support import DisposablePostgres, FakeGoogle, schema_dump_path, seed_database  # noqa: E402
import synthetic_media as sm  # noqa: E402

if not shutil.which("docker"):
    print("SKIP: docker unavailable")
    sys.exit(0)
if not schema_dump_path():
    print("SKIP: set PROOF_SCHEMA_DUMP to the production schema-only dump")
    sys.exit(0)

DB = DisposablePostgres("dispatch").start()
FAKE = FakeGoogle().start()
try:
    POLICY_ID = seed_database(DB)
except Exception:
    FAKE.stop()
    DB.stop()
    raise
os.environ.update(DATABASE_URL=DB.dsn, SUPABASE_URL=FAKE.base_url, SUPABASE_SERVICE_ROLE_KEY=FAKE.service_key,
                  AUTH_TOKEN="dispatch-proof-token", RORA_MEDIA_DISPATCH_ON_STARTUP="0")
os.environ.pop("GOOGLE_VISION_API_KEY", None)

import media_policy as mp  # noqa: E402
import media_result  # noqa: E402
import rora_embed_worker as w  # noqa: E402
import safety_providers as sp  # noqa: E402
from media_dispatch import MediaDispatcher  # noqa: E402
from specialist_providers import default_specialists  # noqa: E402

CLEAN = {"adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY"}


class Response:
    def __init__(self, status, payload):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class Vision:
    def __init__(self):
        self.calls = 0
        self.answer = dict(CLEAN)

    def post(self, url, data=None, headers=None, timeout=None):
        self.calls += 1
        count = len(json.loads(data)["requests"])
        return Response(200, {"responses": [{"safeSearchAnnotation": self.answer}] * count})


VISION = Vision()
sp.configure_providers(sp.ProviderSet(vision=sp.VisionSafeSearchAdapter("vision-fixture-key", transport=VISION),
                                      specialists=default_specialists({})))


def q(sql, args=None):
    return DB.execute(sql, args)


def add_job(subject_type, subject_id, url, media_type="image", available_in=0, user_id=42):
    return q("""INSERT INTO moderation_media_jobs(subject_type, subject_id, media_url, media_type, user_id, available_at)
                VALUES (%s,%s,%s,%s,%s, now() + (%s * interval '1 second')) RETURNING id""",
             (subject_type, str(subject_id), url, media_type, user_id, available_in))[0][0]


def add_object(owner, data, mime):
    object_id = str(uuid.uuid4())
    key = f"{owner}/{object_id}"
    q("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id) VALUES (%s,'rora-media',%s,%s)",
      (object_id, key, owner))
    digest = hashlib.sha256(data).hexdigest()
    q("""INSERT INTO media_upload_stages(request_key, object_id, bucket, object_key, owner_user_id, authority,
                                         intended_use, intended_audience, sha256, size_bytes, mime_type, status)
         VALUES (%s,%s,'rora-media',%s,%s,'owned','message','owner',%s,%s,%s,'stored')""",
      (uuid.uuid4().hex, object_id, key, owner, digest, len(data), mime))
    FAKE.objects[f"rora-media/{key}"] = data
    return {"objectId": object_id, "sha256": digest, "mime": mime, "class": mime.split("/")[0], "bytes": len(data)}


def add_admission(subject_type, subject_id, objects, owner=42, human=None):
    revision = hashlib.sha256(json.dumps([o["sha256"] for o in objects]).encode()).hexdigest()
    admission = q("""INSERT INTO media_admissions(subject_type, subject_id, revision, owner_user_id, state,
                     required_capabilities, objects, policy_version_id, mapping_version, human_decision)
                     VALUES (%s,%s,%s,%s,'checking',%s,%s::jsonb,%s,'sfw-2026-10-06.1',%s::jsonb) RETURNING id::text""",
                  (subject_type, str(subject_id), revision, owner, [], json.dumps(objects), POLICY_ID,
                   json.dumps(human) if human else None))[0][0]
    for index, obj in enumerate(objects):
        add_job(subject_type, subject_id, f"admission://{obj['objectId']}",
                "video" if obj["mime"].startswith("video") else obj["mime"].split("/")[0])
    return admission, revision


def drain(limit=50):
    totals = {}
    for _ in range(limit):
        counts = w.process_media_scan_jobs(max_jobs=50)
        for k, v in counts.items():
            if isinstance(v, int):
                totals[k] = totals.get(k, 0) + v
        if not counts.get("claimed"):
            break
    return totals


class Claims(unittest.TestCase):
    def setUp(self):
        q("DELETE FROM moderation_media_jobs")

    def test_concurrent_claimers_never_overlap_a_subject_or_double_claim(self):
        subjects = [("main_dm_message", str(9000 + i)) for i in range(25)]
        for subject_type, subject_id in subjects:
            for n in range(3):
                add_job(subject_type, subject_id, f"https://fixture.invalid/{subject_id}/{n}.jpg")
        lock, inflight, claimed, overlaps = threading.Lock(), set(), [], []

        def worker():
            idle = 0
            while idle < 5:
                rows = w.claim_media_jobs(3)
                if not rows:
                    idle += 1
                    time.sleep(0.02)
                    continue
                idle = 0
                for row in rows:
                    key = (row["subject_type"], row["subject_id"])
                    with lock:
                        if key in inflight:
                            overlaps.append(key)
                        inflight.add(key)
                        claimed.append(row["id"])
                    time.sleep(random.uniform(0, 0.01))
                    with lock:
                        inflight.discard(key)
                    q(w.MEDIA_DONE_SQL, ("done", "{}", row["id"], w.WORKER_ID, row["attempts"]))

        threads = [threading.Thread(target=worker) for _ in range(8)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(overlaps, [])
        self.assertEqual(len(claimed), 75)
        self.assertEqual(len(set(claimed)), 75)
        self.assertEqual(q("SELECT count(*) FROM moderation_media_jobs WHERE status='done' AND attempts=1")[0][0], 75)

    def test_one_job_per_subject_per_claim_and_available_at_respected(self):
        add_job("main_dm_message", "1", "a.jpg")
        add_job("main_dm_message", "1", "b.jpg")
        later = add_job("main_dm_message", "2", "c.jpg", available_in=3600)
        rows = w.claim_media_jobs(10)
        self.assertEqual([r["subject_id"] for r in rows], ["1"])
        self.assertEqual(w.claim_media_jobs(10), [])  # sibling waits while "1" is claimed
        self.assertNotIn(later, [r["id"] for r in rows])

    def test_lanes_split_video_from_everything_else(self):
        add_job("main_dm_message", "3", "v.mp4", "video")
        add_job("main_dm_message", "4", "i.jpg", "image")
        self.assertEqual([r["media_type"] for r in w.claim_media_jobs(10, "video")], ["video"])
        self.assertEqual([r["media_type"] for r in w.claim_media_jobs(10, "image")], ["image"])

    def test_pending_requeue_returns_the_attempt_and_merges_the_result(self):
        job = add_job("main_dm_message", "5", "v.mp4", "video")
        q("UPDATE moderation_media_jobs SET result='{\"screening\":{\"k\":1}}' WHERE id=%s", (job,))
        row = w.claim_media_jobs(1)[0]
        outcome = w.finalize_media_job(row, {"action": "pending", "retryAfterSeconds": 5,
                                             "mediaSafety": {"schema": "rora.media-safety.v1"}})
        state = q("SELECT status, attempts, result, available_at > now() FROM moderation_media_jobs WHERE id=%s", (job,))[0]
        self.assertEqual((state[0], state[1], state[2]["screening"], state[2]["schema"], state[3]),
                         ("pending", 0, {"k": 1}, "rora.media-safety.v1", True))
        self.assertEqual(outcome["retryAfterSeconds"], 5.0)

    def test_the_dispatcher_is_bounded_and_drains_everything(self):
        for i in range(12):
            add_job("main_dm_message", str(100 + i), "i.jpg", "image")
        for i in range(5):
            add_job("main_dm_message", str(200 + i), "v.mp4", "video")
        lock, seen = threading.Lock(), []

        def run(row):
            with lock:
                seen.append(row["media_type"])
            time.sleep(0.05)
            q(w.MEDIA_DONE_SQL, ("done", "{}", row["id"], w.WORKER_ID, row["attempts"]))
            return {"outcome": "passed"}

        dispatcher = MediaDispatcher(lambda lane, limit: w.claim_media_jobs(limit, lane), run,
                                     image_concurrency=4, video_concurrency=2)
        dispatcher.wake("proof")
        for _ in range(200):
            if len(seen) == 17 and dispatcher.idle():
                break
            time.sleep(0.05)
        stats = dispatcher.stats()
        dispatcher.stop()
        self.assertEqual(len(seen), 17)
        self.assertLessEqual(stats["image"]["maxInflight"], 4)
        self.assertLessEqual(stats["video"]["maxInflight"], 2)
        self.assertEqual(q("SELECT count(*) FROM moderation_media_jobs WHERE status<>'done'")[0][0], 0)


def held_post(urls):
    post = {"text_content": "fixture caption", "media": [{"url": u, "kind": "image"} for u in urls], "metadata": {}}
    gate = {"hold": True, "reasonCodes": [], "holdReason": "uncertain_result",
            "checks": {"sourceRevision": w.post_source_revision(post), "policy": {"active": True},
                       "hardPolicy": {"ran": True}, "text": {"enabled": True, "hits": 0}, "media": {"required": True}}}
    post_id = q("""INSERT INTO rora_posts(user_id, post_type, text_content, media, metadata)
                   VALUES (42, 'post', %s, %s::jsonb, %s::jsonb) RETURNING id""",
                (post["text_content"], json.dumps(post["media"]), json.dumps({"moderationGate": gate})))[0][0]
    q("""INSERT INTO moderation_subject_state(subject_type, subject_id, origin_architecture, owner_user_id,
                                              visibility_state, decision_state, metadata)
         VALUES ('post', %s, 'main', 42, 'soft_hidden', 'pending_review', %s::jsonb)""",
      (str(post_id), json.dumps({"publicationGate": gate})))
    for url in urls:
        add_job("post", post_id, url)
    return post_id


class Posts(unittest.TestCase):
    def setUp(self):
        q("DELETE FROM moderation_media_jobs")
        self.calls = []
        self.real_screen, self.real_resolve = sp.screen_media, w.resolve_screening_target

        def screen(url, kind):
            self.calls.append(url)
            return {"action": "pass", "reasonCodes": [], "opensChildSafetyCase": False}

        w.safety_providers.screen_media = screen
        w.resolve_screening_target = lambda url, owner: {"url": url, "kind": "image", "sha256": "b" * 64,
                                                         "mime": "image/png"}

    def tearDown(self):
        w.safety_providers.screen_media = self.real_screen
        w.resolve_screening_target = self.real_resolve

    def test_a_three_attachment_post_is_scanned_once_not_three_times(self):
        urls = [f"https://fixture.invalid/p/{i}.png" for i in range(3)]
        post_id = held_post(urls)
        totals = drain()
        self.assertEqual(len(self.calls), 3)  # one whole-post pass: 3 objects, not 3 × 3
        self.assertEqual(totals.get("passed"), 1)
        self.assertEqual(totals.get("skipped"), 2)
        state = q("SELECT visibility_state, decision_state FROM moderation_subject_state WHERE subject_id=%s",
                  (str(post_id),))[0]
        self.assertEqual(state, ("visible", "clean"))
        reasons = [r[0]["reason"] for r in q("""SELECT result->'legacy' FROM moderation_media_jobs
                                                WHERE subject_id=%s AND status='skipped'""", (str(post_id),))
                   if r[0]] + [r[0] for r in q("""SELECT result->>'reason' FROM moderation_media_jobs
                                                  WHERE subject_id=%s AND status='skipped'""", (str(post_id),)) if r[0]]
        self.assertEqual(reasons, ["gate_not_pending", "gate_not_pending"])
        record = q("SELECT result FROM moderation_media_jobs WHERE subject_id=%s AND status='done'", (str(post_id),))[0][0]
        self.assertEqual(media_result.validate_result(record), [])
        self.assertEqual(record["decision"]["action"], "release")

    def test_visible_posts_are_never_rescreened(self):
        post_id = q("""INSERT INTO rora_posts(user_id, post_type, text_content, media)
                       VALUES (42,'post','old', '[{"url":"https://fixture.invalid/old.png","kind":"image"}]')
                       RETURNING id""")[0][0]
        add_job("post", post_id, "https://fixture.invalid/old.png")
        drain()
        self.assertEqual(self.calls, [])
        self.assertEqual(w.screen_post_from_embedding(post_id), {"action": "skipped", "reason": "no_active_hold"})
        held = held_post(["https://fixture.invalid/h.png"])
        self.assertEqual(w.screen_post_from_embedding(held)["reason"], "media_job_queued")


class Admissions(unittest.TestCase):
    def setUp(self):
        q("DELETE FROM moderation_media_jobs")
        VISION.calls = 0
        VISION.answer = dict(CLEAN)

    def calls_for(self, admission):
        return q("SELECT job_id, worker_id, attempt, revision, policy_version_id::text, result, outcome "
                 "FROM fixture_apply_calls WHERE admission_id=%s ORDER BY id", (admission,))

    def test_one_decision_per_admission_revision(self):
        objects = [add_object(42, sm.jpeg(seed=s), "image/jpeg") for s in (1, 2)]
        objects.append(add_object(42, sm.animated_gif(4), "image/gif"))
        admission, revision = add_admission("main_dm_message", "70001", objects)
        dispatcher = w.media_dispatcher()
        dispatcher.wake("proof")
        for _ in range(200):
            if q("SELECT count(*) FROM moderation_media_jobs WHERE status IN ('pending','claimed')")[0][0] == 0 \
                    and dispatcher.idle():
                break
            time.sleep(0.05)
        calls = self.calls_for(admission)
        self.assertEqual(len(calls), 1)
        job_id, worker_id, attempt, called_revision, policy_id, result, outcome = calls[0]
        self.assertEqual((worker_id, attempt, called_revision, policy_id, outcome),
                         (w.WORKER_ID, 1, revision, POLICY_ID, "released"))
        self.assertEqual(media_result.validate_result(result), [])
        self.assertEqual([o["class"] for o in result["objects"]], ["image", "image", "animated_image"])
        self.assertEqual(result["objects"][2]["capabilities"]["suitability.image"]["coverage"]["framesTotal"], 4)
        # The policy names no mapping, so the worker's default applies (sfw-2026-11-08.2 since the owner's 8 Nov decisions).
        self.assertEqual(result["policy"]["mappingVersion"], mp.MAPPING_VERSION)
        self.assertEqual(result["capabilities"]["child_safety.known_image"]["status"], "unavailable_not_required")
        self.assertEqual(q("SELECT state FROM media_admissions WHERE id=%s", (admission,))[0][0], "released")
        statuses = sorted(r[0] for r in q("SELECT status FROM moderation_media_jobs WHERE subject_id='70001'"))
        self.assertEqual(statuses, ["done", "skipped", "skipped"])
        for key in ("enqueuedAt", "claimedAt", "workerBootAt"):
            self.assertIsNotNone(result["timings"][key])

    def test_holds_refusals_and_bindings(self):
        audio = add_object(42, b"ID3fixture-audio", "audio/mpeg")
        held, _ = add_admission("main_dm_message", "70002", [audio])
        VISION.answer = {**CLEAN, "adult": "VERY_LIKELY"}
        refused, _ = add_admission("main_dm_message", "70003", [add_object(42, sm.jpeg(seed=5), "image/jpeg")])
        drain()
        VISION.answer = dict(CLEAN)
        tampered_obj = add_object(42, sm.jpeg(seed=6), "image/jpeg")
        FAKE.objects[f"rora-media/42/{tampered_obj['objectId']}"] = sm.jpeg(seed=7)  # stored bytes ≠ admitted bytes
        tampered, _ = add_admission("main_dm_message", "70004", [tampered_obj])
        human, _ = add_admission("main_dm_message", "70005", [add_object(42, sm.jpeg(seed=8), "image/jpeg")],
                                 human={"actor": "root", "decision": "approve"})
        foreign, _ = add_admission("main_dm_message", "70006", [add_object(43, sm.jpeg(seed=9), "image/jpeg")])
        drain()
        outcome = {a: (self.calls_for(a)[0][5]["decision"]["action"], self.calls_for(a)[0][5]["decision"]["reasonCodes"])
                   for a in (held, refused, tampered, foreign)}
        self.assertEqual(outcome[held], ("hold_review", ["unsupported_media_class"]))
        self.assertEqual(outcome[refused], ("refuse", ["adult_policy_violation"]))
        self.assertEqual(outcome[tampered], ("hold_review", ["screening_unavailable"]))
        self.assertEqual(outcome[foreign], ("hold_review", ["screening_unavailable"]))
        self.assertEqual(self.calls_for(refused)[0][5]["childSafety"]["status"], "not_screened")
        self.assertEqual(self.calls_for(human)[0][6], "human_decision_preserved")  # the writer refuses; nothing changes
        self.assertEqual(q("SELECT state FROM media_admissions WHERE id=%s", (human,))[0][0], "checking")


if __name__ == "__main__":
    outcome = None
    try:
        outcome = unittest.main(verbosity=1, exit=False).result
    finally:
        w.reset_media_dispatcher()
        FAKE.stop()
        DB.stop()
    sys.exit(0 if outcome is not None and outcome.wasSuccessful() else 1)
