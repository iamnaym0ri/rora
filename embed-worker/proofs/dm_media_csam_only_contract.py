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


if __name__ == "__main__":
    unittest.main(verbosity=1)
