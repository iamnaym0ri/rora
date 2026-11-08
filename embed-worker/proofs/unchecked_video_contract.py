"""Owner decision V-1 (8 Nov 2026): VIDEOS follow the image rule under sfw-2026-11-08.2. Offline, stdlib only.

    python3 -I proofs/unchecked_video_contract.py

Certain results are blocked; uncertain is left alone, and only after layer one (every other required check on the
object: known-content and child-safety) has completed clear, which stays strict and fail-closed. The video decision,
in order:
  1. any RETURNED adult (pornography) or violence VERY_LIKELY, from a Video Intelligence frame (beside a per-video
     error, in a miscounted annotation list or in an incomplete coverage included: never resubmitted away) or from a
     supplementary sampler frame (PS-SAFE-WORKER-773: the sampler keeps every returned answer), refuses;
  2. else a setup failure (no credentials, 401, 403) or Rora's own read / limit (no operation store, over the inline
     limit) retries, then holds;
  3. else a transient failure with retries left retries;
  4. else (a missing or UNKNOWN likelihood, a Video Intelligence error or timeout, LIKELY or lower) publishes,
     recorded `unchecked`.
iMac #2285 (PS-SAFE-WORKER-774): RPC 7 / 16 inside an HTTP-200 finished operation or per-video result are setup
failures (the 403 / 401 equivalents) under rule 2.
Proved with the real media_policy, safety_providers (VideoIntelligenceAdapter end to end through a fake session
and an in-memory operation store; SupplementaryVideoFrames with a fake extractor and the real Vision adapter, its
image rendering stubbed), media_assessment, media_result, and the worker's screen_admission (compiled from
rora_embed_worker.py through scan_failed_contract's harness). The earlier mappings are unchanged; the image path is
unchanged (its own contract and the iMac's 45 reviewer cases cover it).
"""

import hashlib
import json
import logging
import os
import sys
import types
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import media_rendition as mr  # noqa: E402
import media_result as mres  # noqa: E402
import safety_providers as sp  # noqa: E402
from screening_store import InMemoryScreeningStore  # noqa: E402
from scan_failed_contract import worker_functions  # noqa: E402
from unchecked_image_contract import Batches, Response, answer, fake_render  # noqa: E402

logging.getLogger("embed_worker").setLevel(logging.CRITICAL)

CLIP = b"benign synthetic clip bytes"
SHA_V = hashlib.sha256(CLIP).hexdigest()
CERTAIN, LAUNCH, NOW = mp.MAPPING_VERSION_CERTAIN_ONLY, mp.MAPPING_VERSION_LAUNCH, mp.MAPPING_VERSION
DURATION_MS = 4000


def frames(*levels, step_s=0.5):
    return [{"timeOffset": f"{i * step_s}s", "pornographyLikelihood": level} for i, level in enumerate(levels)]


FULL = ("VERY_UNLIKELY",) * 9  # 0 s .. 4 s every 0.5 s: complete coverage of the 4 s probe


def result_entry(levels=FULL, error=None, segment_end="4s"):
    entry = {"segment": {"startTimeOffset": "0s", "endTimeOffset": segment_end},
             "explicitAnnotation": {"frames": frames(*levels)}}
    if error is not None:
        entry["error"] = error
    return entry


def done(*entries, op_error=None):
    body = {"done": True}
    if op_error is not None:
        body["error"] = op_error
    else:
        body["response"] = {"annotationResults": list(entries)}
    return Response(200, body)


def with_level(index, level, base=FULL):
    levels = list(base)
    levels[index] = level
    return tuple(levels)


class Session:
    """Video Intelligence over HTTP: POST submits (scripted), GET polls (scripted)."""

    def __init__(self, polls=(), submits=()):
        self.polls, self.submits, self.posted = list(polls), list(submits), 0

    def request(self, method, url, timeout=None, json=None, **_):
        if method == "POST":
            self.posted += 1
            reply = self.submits.pop(0) if self.submits else Response(200, {"name": f"projects/1/locations/l/operations/{self.posted}"})
        else:
            reply = self.polls.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


class Loader:
    def __init__(self, session, configured=True):
        self._session, self._configured = session, configured

    def configured(self):
        return self._configured

    def session(self):
        return self._session

    def status(self):
        return types.SimpleNamespace(status="missing", reason=None, public=lambda: {})


class Clock:
    def __init__(self, start=1_000_000.0):
        self.now = start

    def __call__(self):
        return self.now


def screen_video(polls=(), submits=(), *, mapping=NOW, data=CLIP, store=..., configured=True, clock=None,
                 max_submissions=2, advance=0.0):
    session = Session(polls, submits)
    clock = clock or Clock()
    adapter = sp.VideoIntelligenceAdapter(loader=Loader(session, configured), clock=clock, inline_poll_seconds=0,
                                          max_submissions=max_submissions, inline_max_bytes=1024,
                                          probe=lambda d, m=None: {"durationMs": DURATION_MS, "method": "fixture"})
    store = InMemoryScreeningStore() if store is ... else store
    result = None
    for _ in range(8):
        result = adapter.screen(data, sha256=hashlib.sha256(data).hexdigest(), owner=30, store=store, mime="video/mp4",
                                mapping_version=mapping)
        clock.now += advance
        if result["status"] != "pending":
            break
    return result, session


def video_object(result, required=(mp.CAP_VIDEO,), extra=None):
    capabilities = {mp.CAP_VIDEO: dict(result)}
    capabilities.update(extra or {})
    return {"objectId": "v1", "sha256": SHA_V, "mime": "video/mp4", "bytes": len(CLIP), "class": "video",
            "required": list(required), "capabilities": capabilities}


def policy_for(mapping=NOW, required=(mp.CAP_VIDEO,)):
    return {"active": True, "versionId": "00000000-0000-4000-8000-000000000501", "version": "1.1.0",
            "mappingVersion": mapping, "required": list(required)}


def decide(objects, policy, attempt=1, max_attempts=ma.MAX_ATTEMPTS):
    published = ma.apply_unchecked_rule(objects, policy=policy, attempt=attempt, max_attempts=max_attempts)
    decision = ma.decide_subject(objects, attempt=attempt, max_attempts=max_attempts)
    subject = {"type": "verse_post", "id": "501", "revision": "c" * 64}
    built = mres.build_result(subject=subject, objects=objects, policy=policy, decision=decision, timings={}, job_id=9)
    return published, decision, built


def releasable(built, required):
    caps = built.get("capabilities") or {}
    return (built["decision"].get("action") == "release" and built["decision"].get("complete") is True
            and built["suitability"].get("verdict") == "pass"
            and all((caps.get(c) or {}).get("status") == "completed" and (caps.get(c) or {}).get("outcome") == "pass"
                    for c in required))


class Outcomes(unittest.TestCase):
    def outcome(self, result, attempt=1, mapping=NOW, required=(mp.CAP_VIDEO,), extra=None):
        return decide([video_object(result, required, extra)], policy_for(mapping, required), attempt=attempt)[1]["action"]


class CompleteAnswers(Outcomes):
    def test_a_complete_answer_decides_by_certainty_only(self):
        for level, expected in (("VERY_LIKELY", "refuse"), ("LIKELY", "release"), ("POSSIBLE", "release"),
                                ("VERY_UNLIKELY", "release")):
            with self.subTest(level=level):
                result, _ = screen_video([done(result_entry(with_level(4, level)))])
                self.assertEqual(result["status"], "completed")
                self.assertNotIn("unchecked", result)
                self.assertEqual(self.outcome(result), expected)

    def test_an_unknown_or_missing_likelihood_is_an_unchecked_pass_under_2_only(self):
        for level in ("UNKNOWN", None, "bogus"):
            with self.subTest(level=level):
                now, _ = screen_video([done(result_entry(with_level(2, level)))])
                self.assertEqual((now["status"], now["outcome"]), ("completed", "pass"))
                self.assertEqual(now["unchecked"], {"reason": "videointelligence_incomplete", "frames": 1})
                self.assertEqual(self.outcome(now), "release")
                before, _ = screen_video([done(result_entry(with_level(2, level)))], mapping=CERTAIN)
                self.assertEqual((before["outcome"], before["reasonCodes"]), ("review", ["screening_unavailable"]))
                self.assertEqual(self.outcome(before, mapping=CERTAIN), "hold_review")


class ReturnedRefusalsSurvive(Outcomes):
    refusing = with_level(4, "VERY_LIKELY")

    def assert_refused_once(self, result, session):
        self.assertEqual((result["status"], result["returned"]["verdict"]), ("failed", "refuse"))
        self.assertEqual(session.posted, 1, "a returned certain refusal is never resubmitted away")
        for attempt in (1, 3):
            published, decision, built = decide([video_object(result)], policy_for(), attempt=attempt)
            self.assertEqual((published, decision["action"], decision["reasonCodes"]),
                             (0, "refuse", [mp.ADULT_POLICY_VIOLATION]))
            cap = built["capabilities"][mp.CAP_VIDEO]
            self.assertEqual((cap["status"], cap["outcome"], cap["partial"]["reason"]),
                             ("completed", "refuse", "videointelligence_partial_answer"))
            self.assertEqual(mres.validate_result(built), [])

    def test_beside_a_per_video_error(self):
        for error in ({"code": 13}, {"code": 3}, "malformed", {"code": []}):
            with self.subTest(error=error):
                result, session = screen_video([done(result_entry(self.refusing, error=error))])
                self.assertEqual(result["error"]["code"], "video_error")
                self.assert_refused_once(result, session)

    def test_in_a_miscounted_annotation_list(self):
        for entries in ((result_entry(self.refusing), result_entry()), (result_entry(), result_entry(self.refusing))):
            with self.subTest(order=[e["explicitAnnotation"]["frames"][4]["pornographyLikelihood"] for e in entries]):
                result, session = screen_video([done(*entries)])
                self.assertEqual(result["error"]["code"], "malformed_annotation_results")
                self.assert_refused_once(result, session)

    def test_in_an_incomplete_coverage(self):
        result, session = screen_video([done(result_entry(("VERY_UNLIKELY", "VERY_LIKELY"), segment_end="0.5s"))])
        self.assertEqual(result["error"]["code"], "coverage_incomplete")
        self.assert_refused_once(result, session)

    def test_the_earlier_mappings_still_resubmit_and_hold(self):
        for mapping in (CERTAIN, LAUNCH):
            with self.subTest(mapping=mapping):
                failed = done(result_entry(self.refusing, error={"code": 13}))
                result, session = screen_video([failed, failed], mapping=mapping)
                self.assertEqual((session.posted, result["status"], result["returned"]["verdict"]), (2, "failed", "refuse"))
                self.assertEqual(self.outcome(result, attempt=3, mapping=mapping), "hold_review")

    def test_a_response_body_that_is_not_an_object_never_crashes(self):
        result, _ = screen_video([Response(200, {"done": True, "response": ["x"]}),
                                  Response(200, {"done": True, "response": ["x"]})])
        self.assertEqual((result["status"], result["error"]["code"]), ("failed", "malformed_annotation_results"))


class FailurePrecedence(Outcomes):
    def test_setup_failures_retry_then_hold(self):
        unconfigured, _ = screen_video(configured=False)
        for name, result in (("no credentials", unconfigured),
                             ("HTTP 401 on submit", screen_video(submits=[Response(401, {})])[0]),
                             ("HTTP 403 on submit", screen_video(submits=[Response(403, {})])[0])):
            with self.subTest(name):
                self.assertEqual((self.outcome(result, 1), self.outcome(result, 3)), ("retry", "hold_review"))

    def test_roras_own_read_or_limit_holds(self):
        for name, result in (("over the inline limit", screen_video(data=b"x" * 2048)[0]),
                             ("no operation store", screen_video(store=None)[0])):
            with self.subTest(name):
                self.assertIs(result.get("ownFailure"), True)
                self.assertNotEqual(self.outcome(result, 3), "release")

    def test_a_transient_failure_retries_then_publishes(self):
        for name, result in (("transport on submit", screen_video(submits=[ConnectionError("simulated outage")])[0]),
                             ("HTTP 503 on submit", screen_video(submits=[Response(503, {})])[0])):
            with self.subTest(name):
                self.assertIs(result.get("videoUnanswered"), True)
                self.assertEqual((self.outcome(result, 1), self.outcome(result, 3)), ("retry", "release"))

    def test_errors_and_timeouts_publish_unchecked(self):
        clean_error = done(result_entry(error={"code": 3}))
        clock = Clock()
        cases = {
            "per-video error twice (resubmitted once)": screen_video([clean_error, clean_error])[0],
            "no frames": screen_video([done(result_entry(()))])[0],
            "permanent operation error": screen_video([done(op_error={"code": 3})])[0],
            "operation window exceeded": screen_video([Response(200, {"done": False})] * 3, clock=clock, advance=700)[0],
        }
        for name, result in cases.items():
            with self.subTest(name):
                self.assertEqual(result["status"], "failed")
                self.assertIs(result.get("videoUnanswered"), True)
                published, decision, built = decide([video_object(result)], policy_for(), attempt=1)
                self.assertEqual((published, decision["action"]), (1, "release"))
                cap = built["capabilities"][mp.CAP_VIDEO]
                self.assertEqual(cap["unchecked"]["reason"], "videointelligence_unanswered")
                self.assertTrue(releasable(built, [mp.CAP_VIDEO]))
                self.assertEqual(mres.validate_result(built), [])
        self.assertEqual(cases["operation window exceeded"]["error"]["kind"], "timeout")

    def test_the_earlier_mappings_never_publish_unchecked(self):
        result, _ = screen_video([done(result_entry(()))])
        for mapping in (CERTAIN, LAUNCH, "sfw-2099-01-01.9"):
            with self.subTest(mapping=mapping):
                self.assertEqual(self.outcome(result, 3, mapping=mapping), "hold_review")


class SetupRpcCodes(Outcomes):
    """iMac #2285, PS-SAFE-WORKER-774: RPC 7 (PERMISSION_DENIED, the 403 equivalent) and 16 (UNAUTHENTICATED, the 401
    equivalent) inside an HTTP-200 finished operation or a per-video result are setup failures: retry, then hold;
    never resubmitted, never an unchecked pass. A certain refusal returned beside them still wins."""
    required = (mp.CAP_VIDEO, mp.CAP_KNOWN_VIDEO)
    clear = {mp.CAP_KNOWN_VIDEO: {"status": "completed", "childSafety": "no_match", "reasonCodes": []}}

    def cases(self, entry_levels=FULL):
        for rpc, status, kind in ((7, "unavailable_required", "config"), (16, "failed", "auth")):
            yield f"operation RPC {rpc}", rpc, status, kind, "operation_error", done(op_error={"code": rpc})
            yield f"per-video RPC {rpc}", rpc, status, kind, "video_error", done(result_entry(entry_levels, error={"code": rpc}))

    def test_initial_and_exhausted_attempts_hold(self):
        for name, rpc, status, kind, code, reply in self.cases():
            with self.subTest(name):
                result, session = screen_video([reply, reply])
                self.assertEqual((result["status"], result["error"]), (status, {"kind": kind, "code": code, "rpcCode": rpc}))
                self.assertEqual(session.posted, 1, "a setup failure is not resubmitted")
                self.assertIs(result.get("videoUnanswered"), True)
                for attempt, expected in ((1, "retry"), (3, "hold_review")):
                    published, decision, built = decide([video_object(result, self.required, self.clear)],
                                                        policy_for(required=self.required), attempt=attempt)
                    self.assertEqual((published, decision["action"]), (0, expected), attempt)
                    self.assertFalse(releasable(built, list(self.required)))

    def test_a_refusal_returned_beside_them_still_refuses(self):
        for name, rpc, status, kind, code, reply in self.cases(with_level(4, "VERY_LIKELY")):
            if code != "video_error":
                continue  # an operation-level error carries no frames
            with self.subTest(name):
                result, session = screen_video([reply])
                self.assertEqual((result["returned"]["verdict"], session.posted), ("refuse", 1))
                for attempt in (1, 3):
                    self.assertEqual(self.outcome(result, attempt, required=self.required, extra=self.clear), "refuse")

    def test_clean_frames_beside_them_still_hold(self):
        for name, rpc, status, kind, code, reply in self.cases():
            if code != "video_error":
                continue
            with self.subTest(name):
                result, _ = screen_video([reply])
                self.assertEqual(result["returned"]["verdict"], "pass")
                self.assertEqual(self.outcome(result, 3, required=self.required, extra=self.clear), "hold_review")

    def test_other_and_malformed_operation_codes_keep_their_rule(self):
        for code, expected in ((3, "release"), ([], "release"), (True, "release"), ("16", "release")):
            with self.subTest(code=code):
                result, _ = screen_video([done(op_error={"code": code})])
                self.assertEqual(result["error"]["kind"], "permanent")
                self.assertEqual(self.outcome(result, 1, required=self.required, extra=self.clear), expected)


class LayerOne(Outcomes):
    required = (mp.CAP_VIDEO, mp.CAP_KNOWN_VIDEO)

    def test_layer_one_not_passed_or_failed_never_publishes(self):
        failed_vi, _ = screen_video([done(result_entry(()))])
        incomplete_vi, _ = screen_video([done(result_entry(with_level(2, "UNKNOWN")))])
        known = {
            "pending": {"status": "pending", "retryAfterSeconds": 5},
            "failed": {"status": "failed", "error": {"kind": "transient", "code": "specialist_error"}},
            "not configured": {"status": "unavailable_required", "error": {"kind": "config"}},
            "missing": None,
        }
        for name, state in known.items():
            for label, vi in (("failed VI", failed_vi), ("incomplete VI", incomplete_vi)):
                with self.subTest(layer_one=name, vi=label):
                    extra = {} if state is None else {mp.CAP_KNOWN_VIDEO: dict(state)}
                    objects = [video_object(vi, self.required, extra)]
                    published, decision, built = decide(objects, policy_for(required=self.required), attempt=3)
                    self.assertEqual(published, 0)
                    self.assertNotEqual(decision["action"], "release")
                    self.assertFalse(releasable(built, list(self.required)))
                    if state is not None:
                        self.assertEqual(objects[0]["capabilities"][mp.CAP_KNOWN_VIDEO], state, "layer one untouched")

    def test_a_layer_one_finding_refuses_or_restricts(self):
        failed_vi, _ = screen_video([done(result_entry(()))])
        match = {mp.CAP_KNOWN_VIDEO: {"status": "completed", "childSafety": "match", "reasonCodes": ["csam_match"]}}
        published, decision, _ = decide([video_object(failed_vi, self.required, match)],
                                        policy_for(required=self.required), attempt=3)
        self.assertEqual((published, decision["action"]), (0, "refuse"))
        self.assertIs(decision["childSafety"]["restrictedReview"], True)

    def test_layer_one_completed_clear_lets_the_rule_publish(self):
        failed_vi, _ = screen_video([done(result_entry(()))])
        clear = {mp.CAP_KNOWN_VIDEO: {"status": "completed", "childSafety": "no_match", "reasonCodes": []}}
        published, decision, built = decide([video_object(failed_vi, self.required, clear)],
                                            policy_for(required=self.required), attempt=1)
        self.assertEqual((published, decision["action"]), (1, "release"))
        self.assertEqual(mres.validate_result(built), [])


class SamplerKeepsReturnedAnswers(unittest.TestCase):
    """PS-SAFE-WORKER-773: the supplementary sampler keeps every answer Vision returned."""

    def setUp(self):
        self._render = mr.render
        mr.render = fake_render

    def tearDown(self):
        mr.render = self._render

    def sampler(self, *replies, batch=16):
        extractor = types.SimpleNamespace(available=lambda: True,
                                          extract=lambda data, stamps: [(s, f"frame {i}".encode()) for i, s in enumerate(stamps[:2])])
        vision = sp.VisionSafeSearchAdapter("synthetic", transport=Batches(*replies), max_batch=batch)
        frames_adapter = sp.SupplementaryVideoFrames(vision, enabled=True, extractor=extractor)
        return frames_adapter.screen(CLIP, duration_ms=DURATION_MS)

    def subject(self, sampler_result):
        vi, _ = screen_video([done(result_entry())])
        obj = video_object(vi, extra={mp.CAP_VIDEO_FRAMES: sampler_result})
        return decide([obj], policy_for(), attempt=1)[1]

    def test_a_refusal_beside_an_error_or_in_a_miscounted_response_refuses(self):
        for dimension, code in (("adult", mp.ADULT_POLICY_VIOLATION), ("violence", mp.VIOLENT_IMAGERY)):
            refused = answer(**{dimension: "VERY_LIKELY"})
            cases = {"beside an error": [[{**refused, "error": {"code": 13}}, answer()]],
                     "another frame's error": [[refused, {"error": {"code": 3}}]],
                     "a miscounted response": [Response(200, {"responses": [refused]})],
                     "a later failed batch": [[refused], Response(503, {})]}
            for name, replies in cases.items():
                with self.subTest(dimension=dimension, case=name):
                    result = self.sampler(*replies, batch=1 if name == "a later failed batch" else 16)
                    self.assertEqual((result["status"], result["outcome"], result["reasonCodes"]),
                                     ("completed", "refuse", [code]))
                    self.assertEqual(result["partial"]["reason"], "vision_partial_answer")
                    self.assertEqual((self.subject(result)["action"], self.subject(result)["reasonCodes"]),
                                     ("refuse", [code]))

    def test_without_a_refusal_the_supplementary_failure_adds_nothing(self):
        result = self.sampler([answer(), {"error": {"code": 3}}])
        self.assertEqual(result["status"], "failed")
        self.assertEqual(self.subject(result)["action"], "release")

    def test_a_complete_sampler_answer_is_unchanged(self):
        self.assertEqual(self.sampler([answer(), answer(violence="VERY_LIKELY")])["outcome"], "refuse")
        self.assertEqual(self.sampler([answer(), answer(adult="LIKELY")])["outcome"], "pass")


class BothWorkerPaths(unittest.TestCase):
    ADMISSION = {"id": "00000000-0000-4000-8000-0000000005a1", "state": "checking", "subject_type": "verse_post",
                 "subject_id": "501", "revision": "c" * 64, "owner_user_id": 30, "required_capabilities": [mp.CAP_VIDEO],
                 "objects": [{"objectId": "v1", "sha256": SHA_V, "mime": "video/mp4", "class": "video"}]}

    def run_admission(self, capability, writer, attempt):
        recorder = {"capability": capability, "writer": writer}
        fns = worker_functions(recorder)
        namespace = fns["media_assessment"]
        fns["media_assessment"] = types.SimpleNamespace(
            **{k: getattr(namespace, k) for k in ("covered_by_parts", "covered_object", "decide_subject", "legacy_action",
                                                   "MAX_ATTEMPTS", "apply_unchecked_rule")},
            assess_object=lambda resolved, **_k: {**video_object(capability), "objectId": resolved.get("objectId")})
        fns["current_policy"] = lambda: {**policy_for(), "versionId": "00000000-0000-4000-8000-000000000020"}
        out = fns["screen_admission"]((7, attempt, {}), dict(self.ADMISSION), function_mode=True)
        return recorder["applied"], out

    def test_screen_admission_publishes_an_unchecked_video_and_holds_a_setup_failure(self):
        failed_vi, _ = screen_video([done(result_entry(()))])
        applied, _ = self.run_admission(failed_vi, "released", 1)
        self.assertEqual(applied["decision"]["action"], "release")
        self.assertEqual(applied["capabilities"][mp.CAP_VIDEO]["unchecked"]["reason"], "videointelligence_unanswered")
        self.assertEqual(mres.validate_result(applied), [])
        setup, _ = screen_video(submits=[Response(401, {})])
        held, out = self.run_admission(setup, "held_for_review", 8)
        self.assertEqual(held["decision"]["action"], "hold_review")

    def test_the_image_path_is_unchanged_by_the_video_rule(self):
        image = {"class": "image", "required": [mp.CAP_IMAGE], "capabilities": {
            mp.CAP_IMAGE: {"status": "failed", "error": {"kind": "permanent", "code": "http_400"}, "visionUnanswered": True}}}
        self.assertEqual(ma.apply_unchecked_rule([image], policy=policy_for(), attempt=1), 1)
        self.assertEqual(image["capabilities"][mp.CAP_IMAGE]["unchecked"]["reason"], "vision_unanswered")


if __name__ == "__main__":
    unittest.main(verbosity=1)
