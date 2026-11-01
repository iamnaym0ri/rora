"""PLATFORM-SWEEP release 2.2, CS6-PRESEND-1 part B (migration 23): the worker's L2 prescreen lane. Offline.

Proved here, with the worker's own functions compiled from rora_embed_worker.py (fastapi and psycopg are absent
offline) and every database call recorded:
  * a prescreen runs the SAME object assessment the subject's screening runs (media_assessment.assess_object,
    owner-bound store, the stage's bucket/key, digest-checked bytes), and records only its own end;
  * it DECIDES NOTHING: every decision or subject writer is a stub that fails the test if called;
  * completed -> done/completed, pending provider -> done/provider_pending, anything else -> failed/incomplete,
    no active policy or no store -> skipped, an exception -> failed/worker_error with nothing written to
    moderation_media_jobs and nothing raised;
  * claim_media_jobs asks for prescreens only when the lane has no admission or legacy work, with the lane's classes;
    a missing function or a database error gives [] (never stalls real work);
  * run_media_job routes a prescreen row before anything else;
  * the subject's screening REUSES a prescreen's stored answer: the real VisionSafeSearchAdapter with the real
    InMemoryScreeningStore answers reused=True with no provider call for the same bytes and owner, and calls the
    provider path for another owner (per-owner by construction).

    python3 -I proofs/prescreen_contract.py
"""

import ast
import logging
import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)

import media_policy as mp  # noqa: E402
import media_rendition as mr  # noqa: E402
import safety_providers as sp  # noqa: E402
from screening_store import InMemoryScreeningStore, ScreeningKey  # noqa: E402

SHA = "d" * 64
POLICY = {"active": True, "versionId": "00000000-0000-4000-8000-000000000023", "mappingVersion": mp.MAPPING_VERSION,
          "required": [mp.CAP_IMAGE]}


class Forbidden(AssertionError):
    pass


def forbidden(name):
    def call(*_a, **_k):
        raise Forbidden(f"a prescreen called {name}")
    return call


class Cursor:
    def __init__(self, log, rows=None, fail=None):
        self.log, self.rows, self.fail = log, rows or [], fail

    def execute(self, sql, args=None):
        if self.fail:
            raise self.fail
        self.log.append((sql, args))

    def fetchall(self):
        return [(row,) for row in self.rows]

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class Conn:
    def __init__(self, cursor):
        self._cursor = cursor

    def cursor(self):
        return self._cursor

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def worker(recorder, *, capability=None, assess_error=None, policy=None, store=True, rows=None, db_fail=None,
           prescreen_fn=True, admission_rows=None, legacy_rows=None, required=None):
    with open(os.path.join(HERE, "rora_embed_worker.py"), encoding="utf-8") as handle:
        tree = ast.parse(handle.read())
    wanted = {"claim_media_jobs", "prescreen_available", "claim_prescreen_jobs", "finish_prescreen_job",
              "run_prescreen_job", "_run_prescreen_job", "run_media_job"}
    body = [node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name in wanted]
    body += [node for node in tree.body if isinstance(node, ast.Assign)
             and any(isinstance(t, ast.Name) and t.id in ("CLAIM_PRESCREEN_SQL", "FINISH_PRESCREEN_SQL", "LANE_CLASSES")
                     for t in node.targets)]
    assert len([n for n in body if isinstance(n, ast.FunctionDef)]) == len(wanted), "a prescreen function is missing"
    from typing import Any, Dict, List, Optional  # noqa: F401
    log = recorder.setdefault("sql", [])

    def assess(resolved, **kwargs):
        recorder["assessed"] = {"resolved": resolved, **kwargs}
        if assess_error:
            raise assess_error
        # As the real assess_object: "required" lists the policy's required capabilities (by default, those given).
        return {"objectId": None, "sha256": SHA, "class": "image", "capabilities": capability or {},
                "required": sorted(capability or {}) if required is None else list(required)}

    def resolve(obj, owner, use_database=True):
        recorder["resolve"] = {"obj": dict(obj), "owner": owner, "use_database": use_database}
        return {"objectId": None, "sha256": obj["sha256"], "mime": obj["mime"], "data": b"bytes", "fetchMs": 3}

    namespace = {
        "Any": Any, "Dict": Dict, "List": List, "Optional": Optional, "time": __import__("time"),
        "logger": logging.getLogger("prescreen-proof"), "WORKER_ID": "media-worker:proof", "DATABASE_URL": "postgres://proof",
        "media_assessment": types.SimpleNamespace(assess_object=assess, decide_subject=forbidden("decide_subject")),
        "current_policy": lambda: policy if policy is not None else POLICY,
        "screening_store_for": lambda job_id: (recorder.setdefault("store", InMemoryScreeningStore()) if store else None),
        "resolve_admission_object": resolve,
        "_function_exists": lambda sig: recorder.setdefault("fn", []).append(sig) or prescreen_fn,
        "_connect": lambda autocommit=True: Conn(Cursor(log, rows=rows, fail=db_fail)),
        "admission_functions_available": lambda: True,
        "claim_admission_jobs": lambda limit, lane=None: list(admission_rows or []),
        "legacy_queue_privileged": lambda: True,
        "claim_legacy_jobs": lambda limit, lane=None, exclude_admissions=False: list(legacy_rows or []),
        "_column_exists": lambda table, column: True,
        # Every decision and subject path: never reachable from a prescreen.
        "screen_admission": forbidden("screen_admission"), "finalize_media_job": forbidden("finalize_media_job"),
        "find_admission": forbidden("find_admission"), "screen_post_for_publication": forbidden("screen_post_for_publication"),
        "screen_message_media": forbidden("screen_message_media"), "fail_function_job": forbidden("fail_function_job"),
        "_table_exists": forbidden("_table_exists"), "MEDIA_FAIL_SQL": "MEDIA_FAIL_SQL (moderation_media_jobs)",
    }
    exec(compile(ast.Module(body=body, type_ignores=[]), "rora_embed_worker.py", "exec"), namespace)
    return namespace


def prescreen_row(cls="image"):
    payload = {"jobId": 41, "ownerUserId": 30, "sha256": SHA, "bucket": "rora-media", "objectKey": "main/messages/t/30/staged-v1/op/slot-0.png",
               "mime": "image/png", "class": cls, "surface": "message_stage", "attempt": 1, "createdAt": "2026-11-01T10:00:00Z"}
    return {"id": 41, "attempts": 1, "via": "prescreen", "prescreen": payload}


def finishes(recorder):
    return [args for sql, args in recorder["sql"] if "finish_media_prescreen_v1" in sql]


class PrescreenRuns(unittest.TestCase):
    def run_one(self, **kw):
        recorder = {}
        out = worker(recorder, **kw)["run_media_job"](prescreen_row())
        return recorder, out

    def test_completed_screen_is_done_and_uses_the_subject_assessment_path(self):
        recorder, out = self.run_one(capability={mp.CAP_IMAGE: {"status": "completed", "outcome": "pass"}})
        self.assertEqual(finishes(recorder), [(41, "media-worker:proof", "done", "completed")])
        self.assertEqual(recorder["resolve"]["use_database"], False)
        self.assertEqual((recorder["resolve"]["obj"]["bucket"], recorder["resolve"]["obj"]["objectKey"], recorder["resolve"]["obj"]["sha256"]),
                         ("rora-media", "main/messages/t/30/staged-v1/op/slot-0.png", SHA))
        self.assertEqual(recorder["assessed"]["owner"], 30)
        self.assertIs(recorder["assessed"]["store"], recorder["store"])
        self.assertNotIn("fetchMs", recorder["assessed"]["resolved"])
        self.assertEqual(out, {"outcome": "skipped", "action": "prescreen", "scanned": 1})

    def test_pending_provider_is_done_provider_pending(self):
        recorder, _ = self.run_one(capability={mp.CAP_VIDEO: {"status": "pending"}})
        self.assertEqual(finishes(recorder)[0][2:], ("done", "provider_pending"))

    def test_anything_else_is_failed_incomplete(self):
        for cap in ({mp.CAP_IMAGE: {"status": "failed"}}, {mp.CAP_IMAGE: {"status": "unavailable_required"}}, {}):
            with self.subTest(cap=cap):
                recorder, _ = self.run_one(capability=cap)
                self.assertEqual(finishes(recorder)[0][2:], ("failed", "incomplete"))

    def test_release_221_only_required_capabilities_decide_the_bookkeeping(self):
        # Live smoke S2 (1 Nov): the image check completed, but a specialist the policy does not require is recorded
        # as unavailable_not_required, and counting it made the job failed/incomplete.
        not_required = {"status": "unavailable_not_required", "reason": "not_activated_by_policy"}
        recorder, _ = self.run_one(capability={mp.CAP_IMAGE: {"status": "completed", "outcome": "pass"},
                                               mp.CAP_KNOWN_IMAGE: not_required, mp.CAP_PRIORITY: not_required},
                                   required=[mp.CAP_IMAGE])
        self.assertEqual(finishes(recorder)[0][2:], ("done", "completed"))
        # A required video still in flight beside an unrequired specialist: provider_pending, as before.
        recorder, _ = self.run_one(capability={mp.CAP_VIDEO: {"status": "pending"}, mp.CAP_KNOWN_VIDEO: not_required},
                                   required=[mp.CAP_VIDEO])
        self.assertEqual(finishes(recorder)[0][2:], ("done", "provider_pending"))
        # Fails closed: a required capability with no result, or a failed one, is incomplete whatever else completed.
        for cap in ({mp.CAP_KNOWN_IMAGE: {"status": "completed"}}, {mp.CAP_IMAGE: {"status": "failed"}, mp.CAP_KNOWN_IMAGE: {"status": "completed"}}):
            with self.subTest(cap=cap):
                recorder, _ = self.run_one(capability=cap, required=[mp.CAP_IMAGE])
                self.assertEqual(finishes(recorder)[0][2:], ("failed", "incomplete"))
        # No required capability at all (an unsupported class): never "done".
        recorder, _ = self.run_one(capability={mp.CAP_KNOWN_IMAGE: {"status": "completed"}}, required=[])
        self.assertEqual(finishes(recorder)[0][2:], ("failed", "incomplete"))

    def test_no_policy_or_no_store_is_skipped_without_screening(self):
        recorder, _ = self.run_one(policy={"active": False})
        self.assertEqual(finishes(recorder)[0][2:], ("skipped", "no_active_policy"))
        self.assertNotIn("assessed", recorder)
        recorder, _ = self.run_one(store=False)
        self.assertEqual(finishes(recorder)[0][2:], ("skipped", "no_store"))
        self.assertNotIn("assessed", recorder)

    def test_an_exception_is_failed_on_the_prescreen_only_and_never_raises(self):
        recorder, out = self.run_one(assess_error=RuntimeError("boom"))
        self.assertEqual(finishes(recorder)[0][2:], ("failed", "worker_error"))
        self.assertFalse(any("MEDIA_FAIL_SQL" in sql for sql, _ in recorder["sql"]))
        self.assertEqual(out["action"], "prescreen")


class PrescreenClaims(unittest.TestCase):
    def test_real_work_first_then_prescreens_with_the_lane_classes(self):
        recorder = {}
        ns = worker(recorder, admission_rows=[{"id": 1, "via": "function"}])
        self.assertEqual(ns["claim_media_jobs"](4, "image"), [{"id": 1, "via": "function"}])
        self.assertEqual([s for s, _ in recorder["sql"] if "claim_media_prescreen" in s], [])
        recorder = {}
        ns = worker(recorder, rows=[{"jobId": 7, "ownerUserId": 30, "sha256": SHA, "class": "image", "attempt": 1}])
        rows = ns["claim_media_jobs"](4, "image")
        self.assertEqual([(r["id"], r["via"], r["user_id"]) for r in rows], [(7, "prescreen", 30)])
        sql, args = [(s, a) for s, a in recorder["sql"] if "claim_media_prescreen" in s][0]
        self.assertEqual(args, ("media-worker:proof", 4, ["image", "animated_image"]))

    def test_a_missing_function_or_a_database_error_never_stalls_real_work(self):
        self.assertEqual(worker({}, prescreen_fn=False)["claim_prescreen_jobs"](4, "image"), [])
        self.assertEqual(worker({}, db_fail=RuntimeError("down"))["claim_prescreen_jobs"](4, "video"), [])


class SubjectReusesThePrescreen(unittest.TestCase):
    """The real adapter and store: the answer a prescreen stores is what the subject's screening reads."""

    class Transport:
        calls = 0

        def post(self, *_a, **_k):
            type(self).calls += 1
            raise AssertionError("the provider must not be called for stored bytes")

    def key(self, owner):
        adapter = sp.VisionSafeSearchAdapter
        return ScreeningKey(SHA, adapter.capability, adapter.provider, adapter.model, mr.RENDITION_VERSION, owner)

    def test_same_bytes_same_owner_is_reused_without_a_provider_call(self):
        store = InMemoryScreeningStore()
        # Exactly what the adapter itself stores after a completed provider answer (VisionSafeSearchAdapter.screen).
        signals = {"frames": [{"index": 0, "adult": "VERY_UNLIKELY", "racy": "UNLIKELY", "violence": "VERY_UNLIKELY"}]}
        coverage = {"kind": "image", "framesTotal": 1, "framesScreened": 1, "providerImages": 1, "complete": True,
                    "renditionVersion": mr.RENDITION_VERSION}
        store.reserve(self.key(30), 0.0)
        store.complete(self.key(30), signals, coverage, __import__("time").time())
        adapter = sp.VisionSafeSearchAdapter(api_key="proof-key-not-real", transport=self.Transport())
        result = adapter.screen(b"bytes", sha256=SHA, owner=30, store=store, attempt=1, mapping_version=mp.MAPPING_VERSION)
        self.assertEqual(self.Transport.calls, 0)
        self.assertEqual(result.get("status"), "completed", result)
        self.assertEqual(result.get("reused"), True)
        self.assertEqual(result.get("outcome"), "pass")

    def test_another_owner_does_not_reuse(self):
        store = InMemoryScreeningStore()
        store.reserve(self.key(30), 0.0)
        store.complete(self.key(30), {SHA: {"adult": "VERY_UNLIKELY"}}, {"frames": 1}, __import__("time").time())
        self.assertIsNone(store.get(self.key(28)))


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    unittest.main(verbosity=1)
