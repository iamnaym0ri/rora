"""PLATFORM-SWEEP 20 (CS-6 item 2 gap G2, PS-SAFE-API-912): the worker's half of 'failed'. Offline.

The database ends a MESSAGE as admission 'failed' only when the worker's result says decision.exhausted: every
hold reason came from retries that ran out (a provider or configuration failure on the last attempt) and
nothing else was found, refused or is still pending. Proved here, with the real media_assessment,
media_policy and media_result:
  * decide_subject sets exhausted only in that case (never with a policy code, a refusal, another hold reason,
    a pending provider, a child-safety signal, or attempts left);
  * build_result carries it to the writer and validate_result accepts it;
  * screen_admission (compiled from rora_embed_worker.py; fastapi is absent offline) hands it to the writer,
    and the writer's 'screening_failed' becomes the job action 'failed';
  * finalize_function_job maps the job writer's 'screening_failed' to 'failed' (counted as failed).

    python3 -I proofs/scan_failed_contract.py
"""

import ast
import logging
import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)

import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import media_result as mres  # noqa: E402

POLICY_ID = "00000000-0000-4000-8000-000000000020"
SHA = "c" * 64


def image(result, required=True):
    return {"class": "image", "sha256": SHA, "required": [mp.CAP_IMAGE] if required else [],
            "capabilities": {mp.CAP_IMAGE: result}}


FAILED = {"status": "failed", "error": {"kind": "transient"}}
CONFIG = {"status": "failed", "error": {"kind": "config"}}
UNAVAILABLE = {"status": "unavailable_required"}
REVIEW = {"status": "completed", "outcome": "review", "reasonCodes": ["adult_policy_violation"]}
REFUSE = {"status": "completed", "outcome": "refuse", "reasonCodes": ["adult_policy_violation"]}
PASS = {"status": "completed", "outcome": "pass", "reasonCodes": []}
TIMEOUT = {"status": "failed", "error": {"kind": "timeout"}}
PENDING = {"status": "pending", "retryAfterSeconds": 5}


def worker_functions(recorder):
    """screen_admission, finalize_function_job and their helpers from rora_embed_worker.py, I/O recorded."""
    with open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8") as handle:
        tree = ast.parse(handle.read())
    wanted = {"screen_admission", "_apply_outcome", "_timings", "_sum_timing", "_job_meta", "finalize_function_job"}
    body = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in wanted]
    body += [node for node in tree.body if isinstance(node, ast.Assign)
             and any(isinstance(t, ast.Name) and t.id in ("_APPLIED_ACTIONS", "_STALE_SETTLED", "_OUTCOME_COUNTER")
                     for t in node.targets)]
    assert len([n for n in body if isinstance(n, ast.FunctionDef)]) == len(wanted)
    from typing import Any, Dict, List, Optional, Tuple  # noqa: F401
    assessment = types.SimpleNamespace(
        covered_by_parts=ma.covered_by_parts, covered_object=ma.covered_object, decide_subject=ma.decide_subject,
        apply_unchecked_rule=ma.apply_unchecked_rule,
        legacy_action=ma.legacy_action, MAX_ATTEMPTS=ma.MAX_ATTEMPTS,
        assess_object=lambda resolved, **_k: {**image(recorder["capability"]), "objectId": resolved.get("objectId")})
    namespace = {"Any": Any, "Dict": Dict, "List": List, "Optional": Optional, "Tuple": Tuple,
                 "media_policy": mp, "media_assessment": assessment, "media_result": mres, "json": __import__("json"),
                 "time": __import__("time"), "logger": logging.getLogger("proof"), "FUNCTION_MAX_ATTEMPTS": 8,
                 "WORKER_ID": "media-worker:proof", "WORKER_BOOT_AT": None,
                 "current_policy": lambda: {"active": True, "versionId": POLICY_ID, "version": "1.1.0",
                                            "mappingVersion": mp.MAPPING_VERSION, "required": [mp.CAP_IMAGE]},
                 "screening_store_for": lambda job_id: None,
                 "provider_gif_objects": lambda admission: ([], None),
                 "dm_suitability_skip": lambda subject_type, subject_id: recorder.get("dm_skip"),
                 "resolve_admission_object": lambda item, owner, use_database=True: dict(item),
                 "_call_apply": lambda job_id, attempts, admission, policy, result: (
                     recorder.__setitem__("applied", result) or {"outcome": recorder.get("writer", "held_for_review")}, None, 1),
                 "fail_function_job": lambda row, reason: recorder.get("job_writer", {"outcome": "retry_scheduled"})}
    exec(compile(ast.Module(body=body, type_ignores=[]), "rora_embed_worker.py", "exec"), namespace)
    return namespace


class ExhaustedFlag(unittest.TestCase):
    def decide(self, objects, attempt=8, max_attempts=8):
        return ma.decide_subject(objects, attempt=attempt, max_attempts=max_attempts)

    def test_retries_that_ran_out_are_flagged(self):
        for name, result, code in (("transient", FAILED, mp.SCREENING_UNAVAILABLE),
                                   ("config", CONFIG, mp.REQUIRED_CAPABILITY_UNAVAILABLE),
                                   ("unavailable", UNAVAILABLE, mp.REQUIRED_CAPABILITY_UNAVAILABLE)):
            with self.subTest(name):
                d = self.decide([image(result)])
                self.assertEqual(d["action"], "hold_review")
                self.assertIs(d.get("exhausted"), True)
                self.assertEqual(d["reasonCodes"], [code])
        two = self.decide([image(FAILED), image(PASS)])
        self.assertIs(two.get("exhausted"), True, "another object passed: still only the exhausted reason")

    def test_attempts_left_retry_without_the_flag(self):
        d = self.decide([image(FAILED)], attempt=3)
        self.assertEqual(d["action"], "retry")
        self.assertNotIn("exhausted", d)

    def test_anything_else_found_or_pending_is_not_flagged(self):
        cases = {"policy review": [image(FAILED), image(REVIEW)], "refusal": [image(FAILED), image(REFUSE)],
                 "an immediate hold (timeout)": [image(FAILED), image(TIMEOUT)], "pending provider": [image(FAILED), image(PENDING)],
                 "no required capability": [image(FAILED), image(PASS, required=False)], "nothing assessed": []}
        for name, objects in cases.items():
            with self.subTest(name):
                self.assertNotIn("exhausted", self.decide(objects))

    def test_a_child_safety_signal_is_never_flagged(self):
        suspicion = {"status": "completed", "childSafety": "suspicion", "reasonCodes": ["child_safety_review_priority"]}
        objects = [image(FAILED)]
        objects[0]["capabilities"][mp.CAP_KNOWN_IMAGE] = suspicion
        self.assertNotIn("exhausted", self.decide(objects))

    def test_the_result_carries_it_and_validates(self):
        decision = self.decide([image(FAILED)])
        subject = {"type": "main_dm_message", "id": "1", "revision": "a" * 64}
        policy = {"versionId": POLICY_ID, "version": "1.1.0", "mappingVersion": mp.MAPPING_VERSION, "required": [mp.CAP_IMAGE]}
        result = mres.build_result(subject=subject, objects=[image(FAILED)], policy=policy, decision=decision, timings={}, job_id=1)
        self.assertIs(result["decision"]["exhausted"], True)
        self.assertEqual(mres.validate_result(result), [])
        plain = mres.build_result(subject=subject, objects=[image(REVIEW)], policy=policy,
                                  decision=self.decide([image(REVIEW)]), timings={}, job_id=1)
        self.assertNotIn("exhausted", plain["decision"])


class WorkerPath(unittest.TestCase):
    ADMISSION = {"id": "00000000-0000-4000-8000-0000000000aa", "state": "checking", "subject_type": "main_dm_message",
                 "subject_id": "1", "revision": "a" * 64, "owner_user_id": 30, "required_capabilities": [mp.CAP_IMAGE],
                 "objects": [{"objectId": "o1", "sha256": SHA, "mime": "image/png", "class": "image"}]}

    def test_screen_admission_hands_the_flag_and_maps_screening_failed(self):
        recorder = {"capability": FAILED, "writer": "screening_failed"}
        fns = worker_functions(recorder)
        out = fns["screen_admission"]((7, 8, {}), dict(self.ADMISSION), function_mode=True)
        self.assertIs(recorder["applied"]["decision"]["exhausted"], True)
        self.assertEqual(out["action"], "failed")
        self.assertEqual(fns["_OUTCOME_COUNTER"]["failed"], "failed")

    def test_an_older_database_keeps_todays_hold(self):
        recorder = {"capability": FAILED, "writer": "held_for_review"}
        out = worker_functions(recorder)["screen_admission"]((7, 8, {}), dict(self.ADMISSION), function_mode=True)
        self.assertEqual(out["action"], "review")

    def test_the_job_writers_screening_failed_is_failed(self):
        fns = worker_functions({"job_writer": {"outcome": "screening_failed"}})
        out = fns["finalize_function_job"]({"id": 7, "attempts": 8, "via": "function"}, {"action": "retry", "reason": "boom"})
        self.assertEqual((out["action"], out["outcome"], out["retryAfterSeconds"]), ("failed", "failed", None))
        held = worker_functions({"job_writer": {"outcome": "held_for_review"}})["finalize_function_job"](
            {"id": 7, "attempts": 8, "via": "function"}, {"action": "retry", "reason": "boom"})
        self.assertEqual(held["action"], "review")


if __name__ == "__main__":
    unittest.main(verbosity=1)
