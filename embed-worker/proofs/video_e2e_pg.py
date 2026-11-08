"""END TO END, no Google access: "when the key is plugged in, everything works".

    python3 proofs/video_e2e_pg.py        (needs Docker; skips if unavailable)

What is real:
  * the credential: a throwaway RSA key generated now, in Google's
    service-account JSON format, fed through the REAL loader by the REAL
    variable names (RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON, then the
    _FILE variant, then GOOGLE_APPLICATION_CREDENTIALS as a path);
  * google-auth signing an RS256 JWT and exchanging it at the key's token_uri;
  * the worker: FastAPI app, POST /moderation/dispatch (Bearer), the bounded
    lanes, the atomic claim, the Video Intelligence adapter, the persisted
    operation in media_screening_results, a simulated restart, the decision,
    and the call to media_safety_apply_automated_decision_v1;
  * PostgreSQL 17 (disposable), with production's schema-only table shapes.

What is fake, and local:
  * the OAuth token server, Video Intelligence and Storage (one 127.0.0.1
    server reproducing the documented REST shapes; it verifies the JWT and
    requires the Bearer token, and refuses `?key=`);
  * media_admissions / media_screening_results / the decision writer: TEST
    FIXTURES with the contract shape (proof_support.CONTRACT_FIXTURES_SQL);
    integration with the DB workstream's migration is pending.

The adapter's base URL is pointed at the fake through its constructor only.
"""

import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "tools"))

from proof_support import (CLOUD_PLATFORM, EXPECTED_PROJECT, GOOGLE_TOKEN_AUDIENCE, DisposablePostgres,  # noqa: E402
                           FakeGoogle, schema_dump_path, seed_database, throwaway_service_account)
import synthetic_media as sm  # noqa: E402

if not shutil.which("docker"):
    print("SKIP: docker unavailable")
    sys.exit(0)
if not schema_dump_path():
    print("SKIP: set PROOF_SCHEMA_DUMP to the production schema-only dump")
    sys.exit(0)

DB = DisposablePostgres("video-e2e").start()
FAKE = FakeGoogle().start()
try:
    POLICY_ID = seed_database(DB)
except Exception:
    FAKE.stop()
    DB.stop()
    raise
INFO, PUBLIC = throwaway_service_account(FAKE.token_uri)
FAKE.trust(INFO, PUBLIC)
RAW = json.dumps(INFO)
TMP = tempfile.mkdtemp(prefix="rora-e2e-")
KEY_FILE = os.path.join(TMP, "rora-media-screening.json")
with open(KEY_FILE, "w") as handle:
    handle.write(RAW)
os.chmod(KEY_FILE, 0o600)

TOKEN = "e2e-worker-token"
os.environ.update(DATABASE_URL=DB.dsn, SUPABASE_URL=FAKE.base_url, SUPABASE_SERVICE_ROLE_KEY=FAKE.service_key,
                  AUTH_TOKEN=TOKEN, RORA_MEDIA_DISPATCH_ON_STARTUP="0")
for name in ("GOOGLE_VISION_API_KEY", "GOOGLE_VIDEO_INTELLIGENCE_API_KEY", "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE",
             "GOOGLE_APPLICATION_CREDENTIALS"):
    os.environ.pop(name, None)
os.environ["RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON"] = RAW

from fastapi.testclient import TestClient  # noqa: E402

import google_credentials as gc  # noqa: E402
import media_result  # noqa: E402
import rora_embed_worker as w  # noqa: E402
import safety_providers as sp  # noqa: E402
from specialist_providers import default_specialists  # noqa: E402

AUTH = {"Authorization": f"Bearer {TOKEN}"}


def q(sql, args=None):
    return DB.execute(sql, args)


def fresh_worker_process(inline_poll_seconds=None):
    """What a restart leaves behind: nothing in memory. Credentials, token,
    session and adapter are rebuilt; only the database remembers.
    `inline_poll_seconds=0`: a worker that hands a running operation back to
    the queue, so the restart cases can die after the submit, before a poll."""
    w.reset_media_dispatcher()
    gc.reset_default_loader()
    sp.configure_providers(sp.ProviderSet(video=sp.VideoIntelligenceAdapter(base_url=FAKE.base_url,
                                                                            inline_poll_seconds=inline_poll_seconds),
                                          specialists=default_specialists({})))


def use_credentials(variant):
    for name in ("RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON", "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE",
                 "GOOGLE_APPLICATION_CREDENTIALS"):
        os.environ.pop(name, None)
    os.environ[{"env_json": "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON",
                "env_file": "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE",
                "adc": "GOOGLE_APPLICATION_CREDENTIALS"}[variant]] = RAW if variant == "env_json" else KEY_FILE
    fresh_worker_process()


def admit_clip(subject_id, seed):
    clip = sm.mjpeg_avi([sm.jpeg(160, 120, seed=seed + i, quality=70) for i in range(6)], fps=2)
    object_id, owner = str(uuid.uuid4()), 42
    key = f"{owner}/{object_id}"
    digest = hashlib.sha256(clip).hexdigest()
    q("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id) VALUES (%s,'rora-media',%s,%s)",
      (object_id, key, owner))
    q("""INSERT INTO media_upload_stages(request_key, object_id, bucket, object_key, owner_user_id, authority,
                                         intended_use, intended_audience, sha256, size_bytes, mime_type, status)
         VALUES (%s,%s,'rora-media',%s,%s,'owned','message','owner',%s,%s,'video/x-msvideo','stored')""",
      (uuid.uuid4().hex, object_id, key, owner, digest, len(clip)))
    FAKE.objects[f"rora-media/{key}"] = clip
    objects = [{"objectId": object_id, "sha256": digest, "mime": "video/x-msvideo", "class": "video", "bytes": len(clip)}]
    revision = hashlib.sha256(f"{subject_id}:{digest}".encode()).hexdigest()
    admission = q("""INSERT INTO media_admissions(subject_type, subject_id, revision, owner_user_id, state,
                     required_capabilities, objects, policy_version_id, mapping_version)
                     VALUES ('main_dm_message',%s,%s,%s,'checking','{suitability.video}',%s::jsonb,%s,
                             'sfw-2026-10-06.1') RETURNING id::text""",
                  (str(subject_id), revision, owner, json.dumps(objects), POLICY_ID))[0][0]
    job = q("""INSERT INTO moderation_media_jobs(subject_type, subject_id, media_url, media_type, user_id)
               VALUES ('main_dm_message',%s,%s,'video',%s) RETURNING id""",
            (str(subject_id), f"admission://{object_id}", owner))[0][0]
    return admission, revision, job, digest


def settle(timeout=8.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        if q("SELECT count(*) FROM moderation_media_jobs WHERE status='claimed'")[0][0] == 0 and \
                w.media_dispatcher().idle():
            return
        time.sleep(0.02)
    raise AssertionError("worker did not settle")


def one_round(client, fast_forward=True):
    """The API's dispatch call, as after a commit; then let the lanes finish."""
    if fast_forward:  # stands in for the wall clock reaching available_at
        q("UPDATE moderation_media_jobs SET available_at = now() WHERE status='pending'")
    response = client.post("/moderation/dispatch", headers=AUTH)
    assert response.status_code == 202, response.text
    time.sleep(0.05)
    settle()


def apply_calls(admission):
    return q("SELECT job_id, worker_id, attempt, revision, policy_version_id::text, result, outcome "
             "FROM fixture_apply_calls WHERE admission_id=%s ORDER BY id", (admission,))


def job_state(job):
    return q("SELECT status, attempts, result FROM moderation_media_jobs WHERE id=%s", (job,))[0]


class EndToEnd(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(w.app)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def setUp(self):
        FAKE.token_mode, FAKE.api_mode = "ok", "ok"
        FAKE.scenarios = [{"likelihood": "VERY_UNLIKELY"}]
        use_credentials("env_json")

    def run_to_decision(self, admission, rounds=12, restart_after_first=True):
        submits_before = len(FAKE.submits)
        polls_before = FAKE.polls
        if restart_after_first:
            fresh_worker_process(inline_poll_seconds=0)  # this worker dies after its submit
        one_round(self.client, fast_forward=False)
        first = {"submits": len(FAKE.submits) - submits_before, "polls": FAKE.polls - polls_before}
        persisted = q("SELECT operation_name FROM media_screening_results ORDER BY submitted_at DESC LIMIT 1")
        if restart_after_first:
            fresh_worker_process()
        for _ in range(rounds):
            if apply_calls(admission):
                break
            one_round(self.client)
        return first, persisted

    def assert_shape(self, call, admission_revision, job):
        job_id, worker_id, attempt, revision, policy_id, result, outcome = call
        self.assertEqual((job_id, worker_id, revision, policy_id), (job, w.WORKER_ID, admission_revision, POLICY_ID))
        self.assertIsInstance(attempt, int)
        self.assertEqual(media_result.validate_result(result), [])
        self.assertEqual(result["schema"], "rora.media-safety.v1")
        self.assertEqual(result["policy"]["required"], ["suitability.video"])
        self.assertEqual(result["capabilities"]["child_safety.known_video"]["status"], "unavailable_not_required")
        return result, outcome

    def test_clean_clip_releases_after_restart_with_one_submit(self):
        for index, variant in enumerate(("env_json", "env_file", "adc")):
            with self.subTest(credentials=variant):
                use_credentials(variant)
                status = gc.default_loader().status()
                self.assertEqual((status.status, status.source), ("configured", variant))
                assertions_before = len(FAKE.assertions)
                admission, revision, job, digest = admit_clip(81000 + index, seed=10 * index + 1)
                first, persisted = self.run_to_decision(admission)
                # Submitted on the first pass, operation persisted, nothing polled yet.
                self.assertEqual((first["submits"], first["polls"]), (1, 0))
                self.assertEqual(persisted[0][0], FAKE.submits[-1]["name"])
                calls = apply_calls(admission)
                self.assertEqual(len(calls), 1)
                result, outcome = self.assert_shape(calls[0], revision, job)
                self.assertEqual((result["decision"]["action"], outcome), ("release", "released"))
                video = result["capabilities"]["suitability.video"]
                self.assertEqual((video["status"], video["outcome"], video["provider"], video["operationRef"]),
                                 ("completed", "pass", "google.videointelligence", FAKE.submits[-1]["name"]))
                self.assertTrue(video["coverage"]["complete"])
                self.assertEqual(video["coverage"]["durationMs"], 3000)
                self.assertEqual(len([s for s in FAKE.submits if s["bytes"] == result["objects"][0]["bytes"]]), 1,
                                 "the restart resumed the operation instead of submitting again")
                self.assertEqual(q("SELECT state FROM media_admissions WHERE id=%s", (admission,))[0][0], "released")
                # The real JWT exchange happened, after the restart, with the key from this variant.
                minted = FAKE.assertions[assertions_before:]
                self.assertGreaterEqual(len(minted), 2)
                for verified in minted:
                    self.assertEqual(verified["header"]["alg"], "RS256")
                    self.assertEqual(verified["claims"]["iss"], INFO["client_email"])
                    self.assertEqual(verified["claims"]["scope"], CLOUD_PLATFORM)
                    self.assertEqual(verified["claims"]["aud"], GOOGLE_TOKEN_AUDIENCE)
                self.assertNotIn("api_key_in_query", FAKE.rejected)
                self.assertNotIn("bad_bearer", FAKE.rejected)

    def test_in_pass_polling_releases_a_clean_clip_in_one_pass(self):
        # The production default: the pass keeps polling the running operation
        # (1 s steps) and decides as soon as it finishes; no 5 s queue retry.
        use_credentials("env_json")
        admission, revision, job, _ = admit_clip(81900, seed=901)
        submits_before, polls_before = len(FAKE.submits), FAKE.polls
        one_round(self.client, fast_forward=False)
        calls = apply_calls(admission)
        self.assertEqual(len(calls), 1, "decided in the first pass")
        result, outcome = self.assert_shape(calls[0], revision, job)
        self.assertEqual((result["decision"]["action"], outcome), ("release", "released"))
        self.assertEqual(len(FAKE.submits) - submits_before, 1)
        self.assertGreaterEqual(FAKE.polls - polls_before, 1)
        self.assertEqual(q("SELECT state FROM media_admissions WHERE id=%s", (admission,))[0][0], "released")

    # The default mapping sfw-2026-11-08.2 (owner decisions 8 Nov 2026; complete-answer video rules as .1): only a certain answer refuses; nothing is held
    # for review on a likelihood (the launch mapping held POSSIBLE and refused LIKELY).
    def test_possible_and_likely_are_released_under_certain_only(self):
        for clip, seed, likelihood in ((82001, 101, "POSSIBLE"), (82006, 601, "LIKELY")):
            FAKE.scenarios = [{"likelihood": likelihood}]
            admission, revision, job, _ = admit_clip(clip, seed=seed)
            self.run_to_decision(admission)
            result, outcome = self.assert_shape(apply_calls(admission)[0], revision, job)
            self.assertEqual((result["decision"]["action"], outcome), ("release", "released"), likelihood)

    def test_very_likely_is_refused_without_a_child_safety_code(self):
        FAKE.scenarios = [{"likelihood": "VERY_LIKELY"}]
        admission, revision, job, _ = admit_clip(82002, seed=201)
        self.run_to_decision(admission)
        result, outcome = self.assert_shape(apply_calls(admission)[0], revision, job)
        self.assertEqual((result["decision"]["action"], outcome), ("refuse", "refused"))
        self.assertEqual(result["suitability"]["reasonCodes"], ["adult_policy_violation"])
        self.assertEqual((result["childSafety"]["status"], result["childSafety"]["restrictedReview"]),
                         ("not_screened", False))

    def test_partial_error_retries_then_publishes_unchecked(self):
        # Owner decision V-1 (8 Nov 2026): after the one bounded resubmission, a Video Intelligence error with no
        # returned certain result publishes, recorded unchecked (no layer-one specialist is required here).
        FAKE.scenarios = [{"video_error": True, "covered_fraction": 0.5}, {"video_error": True}]
        submits_before = len(FAKE.submits)
        admission, revision, job, _ = admit_clip(82003, seed=301)
        self.run_to_decision(admission, rounds=16)
        result, outcome = self.assert_shape(apply_calls(admission)[0], revision, job)
        self.assertEqual((result["decision"]["action"], result["decision"]["reasonCodes"], outcome),
                         ("release", [], "released"))
        self.assertEqual(len(FAKE.submits) - submits_before, 2)  # one bounded resubmission, then the rule decides
        cap = result["capabilities"]["suitability.video"]
        self.assertEqual((cap["status"], cap["outcome"], cap["unchecked"]["reason"]),
                         ("completed", "pass", "videointelligence_unanswered"))

    def test_token_failure_keeps_the_item_held_and_retries(self):
        FAKE.token_mode = "fail"
        fresh_worker_process()
        admission, _, job, _ = admit_clip(82004, seed=401)
        one_round(self.client, fast_forward=False)
        status, attempts, result = job_state(job)
        video = result["capabilities"]["suitability.video"]
        self.assertEqual((status, attempts, video["status"], video["error"]["code"]),
                         ("pending", 1, "failed", "token_refresh_failed"))
        self.assertEqual(apply_calls(admission), [])
        self.assertEqual(q("SELECT state FROM media_admissions WHERE id=%s", (admission,))[0][0], "checking")
        # The key starts working: the same item proceeds, nothing was lost.
        FAKE.token_mode = "ok"
        fresh_worker_process()
        for _ in range(10):
            if apply_calls(admission):
                break
            one_round(self.client)
        self.assertEqual(apply_calls(admission)[0][6], "released")

    def test_api_disabled_is_unavailable_and_stays_held(self):
        FAKE.api_mode = "disabled"
        admission, revision, job, _ = admit_clip(82005, seed=501)
        one_round(self.client, fast_forward=False)
        status, attempts, result = job_state(job)
        video = result["capabilities"]["suitability.video"]
        self.assertEqual((status, video["status"], video["error"]["code"], video["error"]["reason"]),
                         ("pending", "unavailable_required", "api_disabled", "SERVICE_DISABLED"))
        self.assertEqual(apply_calls(admission), [])
        for _ in range(4):  # attempts run out: a person decides, still never released
            if apply_calls(admission):
                break
            one_round(self.client)
        result, outcome = self.assert_shape(apply_calls(admission)[0], revision, job)
        self.assertEqual((result["decision"]["action"], result["decision"]["reasonCodes"], outcome),
                         ("hold_review", ["required_capability_unavailable"], "held"))

    def test_capabilities_endpoint_is_non_secret(self):
        response = self.client.get("/moderation/capabilities", headers=AUTH)
        self.assertEqual(response.status_code, 200)
        video = response.json()["capabilities"]["suitability.video"]
        self.assertEqual((video["status"], video["source"], video["projectId"], video["principal"]),
                         ("configured", "env_json", EXPECTED_PROJECT, INFO["client_email"]))
        text = response.text
        for secret in (INFO["private_key"].splitlines()[3], INFO["private_key_id"], FAKE.service_key):
            self.assertNotIn(secret, text)
        self.assertEqual(self.client.get("/moderation/capabilities").status_code, 401)
        self.assertEqual(self.client.post("/moderation/dispatch").status_code, 401)


if __name__ == "__main__":
    outcome = None
    try:
        outcome = unittest.main(verbosity=2, exit=False).result
    finally:
        w.reset_media_dispatcher()
        FAKE.stop()
        DB.stop()
        os.unlink(KEY_FILE)
        os.rmdir(TMP)
    sys.exit(0 if outcome is not None and outcome.wasSuccessful() else 1)
