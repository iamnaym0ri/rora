"""Owner decision, 25 Nov 2026 (#2834): media in a DM between adults is matched for known child-abuse material only.

    python3 -I proofs/dm_media_csam_only_contract.py            (offline part; stdlib only)
    RORA_PROOF_DOCKER=1 python3 -I proofs/dm_media_csam_only_contract.py   (adds the participant-age SQL on a
                                                                 disposable postgres:17, through docker exec psql)

Proved with the real media_policy, media_assessment, media_result and safety_providers.capability_result:

  * assess_object(suitability_skip=...) never calls Vision, Video Intelligence or the supplementary frame sampler;
    the required suitability capability is a completed PASS that names the reason (`notScreened`); specialists are
    recorded exactly as without the skip.
  * The decided, built result validates and satisfies the database's release predicate
    (media_safety_assessment_releasable_v1, mirrored from unchecked_image_contract.py).
  * Without the skip, the same object still goes to Vision (the 16-17 exception and every non-DM subject).
  * dm_suitability_skip (compiled from rora_embed_worker.py with its real SQL): skip only when EVERY participant of
    the conversation is a known adult; a 16-17 participant, an unknown age, a missing account row, a missing
    message or an unreadable database keeps Vision. Main DMs (1:1 and group) and Verse DMs.

Owner directives #416/#417 (25 Nov 2026; release 2.2.19z.9):

  * A conversation with a 16-17 or unknown-age participant is screened under the DM nudity-only mapping
    (media_policy.MAPPING_VERSION_DM_NUDITY): VERY_LIKELY adult refuses; violence and racy are never screened, in any
    DM. Proved on the mapping, through the REAL Vision adapter's evaluation, and end to end through the real
    screen_admission (compiled from rora_embed_worker.py): the mapping Vision receives, the decision and the result
    the database writer is given.
  * A Vision refusal only refuses delivery: the decision is `refuse` with the adult code alone; childSafety stays
    not_screened with no restricted review and no case reference; screen_admission never reaches the case opener
    (open_derived_child_safety_case is not referenced by it, and a spy is never called). The database side (the live
    media_safety_apply_automated_decision_v1 refuse branch: admission refused, subject removed, one moderation event;
    no case, report, hold or suspension) is recorded in the 2.2.19z.9 report.
"""

import ast
import contextlib
import hashlib
import logging
import os
import subprocess
import sys
import time
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import media_result as mres  # noqa: E402
import safety_providers as sp  # noqa: E402

logging.getLogger("embed_worker").setLevel(logging.CRITICAL)

IMAGE = b"\xff\xd8 synthetic dm image \xff\xd9"
SHA = hashlib.sha256(IMAGE).hexdigest()
VIDEO = b"synthetic dm video bytes"
VSHA = hashlib.sha256(VIDEO).hexdigest()
POLICY = {"active": True, "versionId": "00000000-0000-4000-8000-000000002834", "version": "1.1.0",
          "mappingVersion": mp.MAPPING_VERSION, "required": [mp.CAP_IMAGE, mp.CAP_VIDEO]}
REASON = ma.NOT_SCREENED_PRIVATE_MESSAGE


class Calls:
    def __init__(self):
        self.vision = self.video = self.frames = 0


class Vision:
    def __init__(self, calls): self.calls = calls

    def screen(self, data, **_k):
        self.calls.vision += 1
        return sp.capability_result("completed", provider="google.vision", outcome="pass", attempt=1,
                                    mappingVersion=mp.MAPPING_VERSION)


class Video:
    def __init__(self, calls): self.calls = calls

    def screen(self, data, **_k):
        self.calls.video += 1
        return sp.capability_result("completed", provider="google.video", outcome="pass", attempt=1,
                                    coverage={"durationMs": 1000}, mappingVersion=mp.MAPPING_VERSION)


class Frames:
    enabled = True

    def __init__(self, calls): self.calls = calls

    def screen(self, data, **_k):
        self.calls.frames += 1
        return sp.capability_result("completed", provider="frames", outcome="pass", attempt=1)


def provider_set(calls):
    return sp.ProviderSet(vision=Vision(calls), video=Video(calls), video_frames=Frames(calls), specialists={})


def releasable(result, required):
    """media_safety_assessment_releasable_v1, mirrored (unchecked_image_contract.py)."""
    caps = result.get("capabilities") or {}
    return (result.get("schema") == "rora.media-safety.v1"
            and result["decision"].get("action") == "release" and result["decision"].get("complete") is True
            and result["suitability"].get("verdict") == "pass" and len(required) > 0
            and all((caps.get(cap) or {}).get("status") == "completed" and (caps.get(cap) or {}).get("outcome") == "pass"
                    for cap in required))


def assess(data, sha, mime, *, skip, calls):
    return ma.assess_object({"objectId": "obj-1", "sha256": sha, "mime": mime, "data": data, "class": None},
                            policy=POLICY, owner=28, store=None, provider_set=provider_set(calls), attempt=1,
                            suitability_skip=skip)


class Assessment(unittest.TestCase):
    def test_skip_never_calls_a_general_classifier_and_records_why(self):
        for data, sha, mime, cap in ((IMAGE, SHA, "image/jpeg", mp.CAP_IMAGE), (VIDEO, VSHA, "video/mp4", mp.CAP_VIDEO)):
            with self.subTest(mime):
                calls = Calls()
                record = assess(data, sha, mime, skip=REASON, calls=calls)
                self.assertEqual((calls.vision, calls.video, calls.frames), (0, 0, 0))
                self.assertIn(cap, record["required"])
                result = record["capabilities"][cap]
                self.assertEqual((result["status"], result["outcome"], result["provider"]), ("completed", "pass", None))
                self.assertEqual(result["notScreened"], {"reason": REASON})
                self.assertNotIn(mp.CAP_VIDEO_FRAMES, record["capabilities"])

    def test_without_the_skip_the_same_object_goes_to_vision(self):
        calls = Calls()
        record = assess(IMAGE, SHA, "image/jpeg", skip=None, calls=calls)
        self.assertEqual(calls.vision, 1)
        self.assertNotIn("notScreened", record["capabilities"][mp.CAP_IMAGE])
        calls = Calls()
        assess(VIDEO, VSHA, "video/mp4", skip=None, calls=calls)
        self.assertEqual((calls.video, calls.frames), (1, 1))

    def test_the_decided_result_validates_and_the_database_would_release_it(self):
        calls = Calls()
        objects = [assess(IMAGE, SHA, "image/jpeg", skip=REASON, calls=calls)]
        ma.apply_unchecked_rule(objects, policy=POLICY, attempt=1)
        decision = ma.decide_subject(objects, attempt=1, max_attempts=ma.MAX_ATTEMPTS)
        self.assertEqual((decision["action"], decision["complete"]), ("release", True))
        subject = {"type": "main_dm_message", "id": "11111111-2222-4333-8444-555555555555", "revision": "c" * 64}
        result = mres.build_result(subject=subject, objects=objects, policy=POLICY, decision=decision, timings={}, job_id=7)
        self.assertEqual(mres.validate_result(result), [])
        self.assertTrue(releasable(result, [mp.CAP_IMAGE]))
        self.assertEqual(result["capabilities"][mp.CAP_IMAGE].get("notScreened"), {"reason": REASON, "objects": 1})


# ---------------- dm_suitability_skip, compiled from the worker with its real SQL ----------------

def worker_skip(connect):
    with open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8") as handle:
        tree = ast.parse(handle.read())
    body = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "dm_suitability_skip"]
    body += [n for n in tree.body if isinstance(n, ast.Assign) and any(getattr(t, "id", None) == "_DM_ADULTS_SQL" for t in n.targets)]
    assert len(body) == 2, "dm_suitability_skip and _DM_ADULTS_SQL must exist in the worker"
    from typing import Any, Optional  # noqa: F401
    namespace = {"Any": Any, "Optional": Optional, "media_assessment": ma, "logger": logging.getLogger("proof"),
                 "_connect": connect}
    exec(compile(ast.Module(body=body, type_ignores=[]), "rora_embed_worker.py", "exec"), namespace)
    return namespace["dm_suitability_skip"], namespace["_DM_ADULTS_SQL"]


class Unreadable(unittest.TestCase):
    def test_an_unreadable_database_keeps_vision(self):
        def connect(**_k):
            raise RuntimeError("permission denied for table rora")
        skip, _ = worker_skip(connect)
        self.assertIsNone(skip("main_dm_message", "x"))
        self.assertIsNone(skip("verse_dm_message", "x"))
        self.assertIsNone(skip("verse_chat_message", "x"))
        self.assertIsNone(skip("main_dm_message", None))


SCHEMA = """
CREATE TABLE rora (id bigint PRIMARY KEY, is_minor boolean, age_band text);
CREATE TABLE main_messages (id uuid PRIMARY KEY, thread_id bigint NOT NULL);
CREATE TABLE main_message_participants (thread_id bigint, user_id bigint, closed_at timestamptz);
CREATE TABLE verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint);
CREATE TABLE dm_messages (id uuid PRIMARY KEY, thread_id bigint NOT NULL);
CREATE TABLE dm_members (thread_id bigint, subaccount_id bigint);
INSERT INTO rora VALUES (1, false, 'adult'), (2, false, 'adult'), (3, true, '16_17'), (4, NULL, NULL), (5, false, 'adult');
-- 1:1 adults; adult + 16-17; adult + unknown age; group of three adults; adult + a participant with no account row
INSERT INTO main_messages VALUES ('00000000-0000-4000-8000-000000000001', 101), ('00000000-0000-4000-8000-000000000002', 102),
  ('00000000-0000-4000-8000-000000000003', 103), ('00000000-0000-4000-8000-000000000004', 104),
  ('00000000-0000-4000-8000-000000000005', 105);
INSERT INTO main_message_participants VALUES (101,1,NULL),(101,2,NULL),(102,1,NULL),(102,3,NULL),(103,1,NULL),(103,4,NULL),
  (104,1,NULL),(104,2,NULL),(104,5,now()),(105,1,NULL),(105,99,NULL);
INSERT INTO verse_sub_accounts VALUES (11,1),(12,2),(13,3);
INSERT INTO dm_messages VALUES ('00000000-0000-4000-8000-000000000011', 201), ('00000000-0000-4000-8000-000000000012', 202);
INSERT INTO dm_members VALUES (201,11),(201,12),(202,11),(202,13);
"""


class Container:
    def __init__(self):
        self.name = f"rora-wk-dm2834-{os.getpid()}-{int(time.time() * 1000) % 100000000}"

    def __enter__(self):
        subprocess.run(["docker", "run", "-d", "--rm", "--name", self.name, "--network", "none", "--memory=512m",
                        "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "--label", "rora.proof=embed-worker", "postgres:17"],
                       check=True, capture_output=True)
        for _ in range(120):
            if subprocess.run(["docker", "exec", self.name, "pg_isready", "-U", "postgres"], capture_output=True).returncode == 0 \
                    and self.psql("select 1") == "1":
                return self
            time.sleep(0.5)
        raise RuntimeError("postgres did not start")

    def psql(self, sql):
        out = subprocess.run(["docker", "exec", "-i", self.name, "psql", "-U", "postgres", "-At", "-F", ",", "-v",
                              "ON_ERROR_STOP=1", "-f", "-"], input=sql, capture_output=True, text=True)
        return out.stdout.strip() if out.returncode == 0 else None

    def __exit__(self, *_exc):
        subprocess.run(["docker", "rm", "-f", self.name], capture_output=True)


@unittest.skipUnless(os.environ.get("RORA_PROOF_DOCKER") == "1", "set RORA_PROOF_DOCKER=1 for the database part")
class ParticipantAges(unittest.TestCase):
    def test_the_real_sql_on_a_disposable_postgres(self):
        with Container() as db:
            self.assertIsNotNone(db.psql(SCHEMA))

            class Cursor:
                def execute(self, sql, params):
                    literal = "'" + str(params[0]).replace("'", "''") + "'"
                    self.row = db.psql(sql.replace("%s", literal))

                def fetchone(self):
                    return tuple(int(v) for v in self.row.split(",")) if self.row else None

            @contextlib.contextmanager
            def connect(**_k):
                class Conn:
                    def cursor(self):
                        return contextlib.nullcontext(Cursor())
                yield Conn()

            skip, _ = worker_skip(connect)
            cases = {
                ("main_dm_message", "00000000-0000-4000-8000-000000000001"): REASON,  # 1:1, both adults
                ("main_dm_message", "00000000-0000-4000-8000-000000000002"): None,    # adult + 16-17
                ("main_dm_message", "00000000-0000-4000-8000-000000000003"): None,    # adult + unknown age
                ("main_dm_message", "00000000-0000-4000-8000-000000000004"): REASON,  # group, all adults (one left)
                ("main_dm_message", "00000000-0000-4000-8000-000000000005"): None,    # a participant with no account row
                ("main_dm_message", "00000000-0000-4000-8000-0000000000ff"): None,    # no such message
                ("verse_dm_message", "00000000-0000-4000-8000-000000000011"): REASON, # Verse DM, both adults
                ("verse_dm_message", "00000000-0000-4000-8000-000000000012"): None,   # Verse DM with a 16-17 persona
            }
            for (subject_type, subject_id), expected in cases.items():
                with self.subTest(subject_type=subject_type, subject_id=subject_id[-2:]):
                    self.assertEqual(skip(subject_type, subject_id), expected)


# ---------------- #416/#417: 16-17 / unknown-age conversations: Vision nudity only, no violence ----------------

DM_MAPPING = mp.MAPPING_VERSION_DM_NUDITY
CERTAIN = {"adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY"}


def vision_verdict(frame, mapping):
    """The real VisionSafeSearchAdapter evaluation of one image's SafeSearch answer under `mapping`."""
    adapter = sp.VisionSafeSearchAdapter(api_key="proof")
    common = dict(provider=adapter.provider, model=adapter.model, started_at=0, attempt=1)
    return adapter._evaluate({"frames": [{"index": 0, **frame}]}, {"kind": "image", "framesTotal": 1, "complete": True},
                             mapping, common, reused=False, timings={})


class NudityOnlyMapping(unittest.TestCase):
    def test_the_mapping_refuses_certain_nudity_and_nothing_else(self):
        self.assertTrue(mp.known_mapping(DM_MAPPING))
        cases = [({"adult": "VERY_LIKELY"}, "refuse", [mp.ADULT_POLICY_VIOLATION]),
                 ({"violence": "VERY_LIKELY"}, "pass", []), ({"racy": "VERY_LIKELY"}, "pass", []),
                 ({"adult": "LIKELY", "violence": "VERY_LIKELY", "racy": "VERY_LIKELY"}, "pass", []),
                 ({"violence": "UNKNOWN", "racy": "UNKNOWN"}, "pass", [])]
        for change, verdict, codes in cases:
            with self.subTest(change):
                got = mp.decide_suitability({"modality": "image", **CERTAIN, **change}, DM_MAPPING)
                self.assertEqual((got["verdict"], got["reasonCodes"]), (verdict, codes))
                self.assertNotIn("unchecked", got)  # violence and racy are not required, so never "incomplete"
        self.assertEqual(mp.decide_suitability({"modality": "video", "adult": "VERY_LIKELY"}, DM_MAPPING)["verdict"], "refuse")
        # The default mapping (public media) still refuses certain violence: only DMs change.
        self.assertEqual(mp.decide_suitability({"modality": "image", **CERTAIN, "violence": "VERY_LIKELY"})["verdict"], "refuse")
        self.assertEqual(mp.dm_nudity_policy({"versionId": "p", "mappingVersion": mp.MAPPING_VERSION}),
                         {"versionId": "p", "mappingVersion": DM_MAPPING})

    def test_through_the_real_vision_adapter(self):
        violent = vision_verdict({**CERTAIN, "violence": "VERY_LIKELY"}, DM_MAPPING)
        self.assertEqual((violent["status"], violent["outcome"], violent["reasonCodes"]), ("completed", "pass", []))
        self.assertEqual(violent["mappingVersion"], DM_MAPPING)
        nude = vision_verdict({**CERTAIN, "adult": "VERY_LIKELY"}, DM_MAPPING)
        self.assertEqual((nude["outcome"], nude["reasonCodes"]), ("refuse", [mp.ADULT_POLICY_VIOLATION]))
        self.assertNotIn("childSafety", nude)
        control = vision_verdict({**CERTAIN, "violence": "VERY_LIKELY"}, mp.MAPPING_VERSION)
        self.assertEqual((control["outcome"], control["reasonCodes"]), ("refuse", [mp.VIOLENT_IMAGERY]))


class TeenConversationEndToEnd(unittest.TestCase):
    """The real screen_admission for a Main DM, with the participant-age answer, Vision and the writer recorded."""

    def run_dm(self, frame, *, skip=None):
        import scan_parts_contract as harness  # the compiled-worker harness (resolve_admission_object, screen_admission)
        recorder = {"bytes": {"dm/28/photo.jpg": IMAGE}, "dm_skip": skip}
        fns = harness.worker_functions(recorder)
        cases_opened = []
        fns["provider_gif_objects"] = lambda _admission: ([], None)
        fns["open_derived_child_safety_case"] = lambda *a, **k: cases_opened.append(a) or "CASE"
        seen = {"mappings": []}

        class FrameVision:
            def screen(self, data, *, sha256, owner, store, attempt=1, mapping_version=mp.MAPPING_VERSION):
                seen["mappings"].append(mapping_version)
                return vision_verdict(frame, mapping_version)

        calls = Calls()
        previous = sp.providers()
        sp.configure_providers(sp.ProviderSet(vision=FrameVision(), video=Video(calls), video_frames=Frames(calls),
                                              specialists={}))
        try:
            admission = {"id": "22222222-2222-4222-8222-222222222222", "subject_type": "main_dm_message",
                         "subject_id": "00000000-0000-4000-8000-000000000002", "revision": "d" * 64,
                         "owner_user_id": 28, "state": "checking", "human_decision": None,
                         "required_capabilities": [mp.CAP_IMAGE],
                         "objects": [{"objectId": None, "bucket": "private-media", "objectKey": "dm/28/photo.jpg",
                                      "sha256": SHA, "mime": "image/jpeg", "class": "image", "bytes": len(IMAGE)}]}
            answer = fns["screen_admission"]((1, 1), admission, function_mode=True)
        finally:
            sp.configure_providers(previous)
        return answer, recorder, seen, cases_opened

    def test_certain_violence_in_a_teen_dm_is_delivered(self):
        _answer, rec, seen, cases = self.run_dm({**CERTAIN, "violence": "VERY_LIKELY"})
        self.assertEqual(seen["mappings"], [DM_MAPPING])
        applied = rec["applied"]
        self.assertEqual(applied["decision"]["action"], "release")
        self.assertEqual(applied["policy"]["mappingVersion"], DM_MAPPING)
        self.assertEqual(mres.validate_result(applied), [])
        self.assertTrue(releasable(applied, [mp.CAP_IMAGE]))
        self.assertEqual(cases, [])

    def test_certain_nudity_in_a_teen_dm_only_refuses_delivery(self):
        _answer, rec, seen, cases = self.run_dm({**CERTAIN, "adult": "VERY_LIKELY"})
        self.assertEqual(seen["mappings"], [DM_MAPPING])
        decision = rec["applied"]["decision"]
        self.assertEqual(decision["action"], "refuse")
        self.assertEqual(sorted(decision["reasonCodes"]), [mp.ADULT_POLICY_VIOLATION])
        self.assertEqual(rec["applied"]["suitability"], {"verdict": "refuse", "reasonCodes": [mp.ADULT_POLICY_VIOLATION]})
        self.assertEqual(rec["applied"]["childSafety"], {"status": "not_screened", "restrictedReview": False,
                                                         "caseReference": None})
        self.assertFalse(set(decision["reasonCodes"]) & mp.CHILD_SAFETY_RESTRICTED_CODES)
        self.assertEqual(mres.validate_result(rec["applied"]), [])
        self.assertEqual(cases, [], "no child-safety case is opened")
        with open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8") as handle:
            tree = ast.parse(handle.read())
        fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "screen_admission")
        names = {n.id for n in ast.walk(fn) if isinstance(n, ast.Name)} | {n.attr for n in ast.walk(fn) if isinstance(n, ast.Attribute)}
        self.assertNotIn("open_derived_child_safety_case", names)

    def test_an_adults_only_dm_is_never_given_to_vision(self):
        _answer, rec, seen, _cases = self.run_dm({**CERTAIN, "adult": "VERY_LIKELY"}, skip=REASON)
        self.assertEqual(seen["mappings"], [])
        self.assertEqual(rec["applied"]["decision"]["action"], "release")
        self.assertEqual(rec["applied"]["policy"]["mappingVersion"], mp.MAPPING_VERSION)


if __name__ == "__main__":
    unittest.main(verbosity=1)
