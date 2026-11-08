"""sfw-2026-11-08.2 (owner decisions 8 Nov 2026): an image Vision could not check PUBLISHES. Offline, stdlib only.

    python3 -I proofs/unchecked_image_contract.py

Proved with the real media_policy, safety_providers (VisionSafeSearchAdapter.screen and annotate; only
media_rendition.render is stubbed, because Pillow is not in the CI job), media_assessment, media_result and the
worker's screen_admission (compiled from rora_embed_worker.py through scan_failed_contract's harness):

  * Which Vision failures carry `visionUnanswered` (the request to Vision or Google's answer) and which do not
    (no key, Rora's decoder, the frame limit, Rora's own request-budget guard).
  * No SafeSearch answer, or a missing / UNKNOWN / unrecognised dimension: a completed PASS recorded `unchecked`
    under .2; review under .1 and the launch mapping. A certain answer still refuses.
  * apply_unchecked_rule: permanent, timeout and coverage failures publish at once; a transient failure after its
    bounded retries; a Vision setup failure (401 auth, 403 config, no key) never; Rora's own read never; the earlier
    mappings never; a known-content or child-safety capability never (it stays fail-closed beside a published image).
  * The built result validates, records the marker, and satisfies the database's release predicate
    (media_safety_assessment_releasable_v1, mirrored below from MEDIA_SAFETY_2026-10-06_07_release.sql).
  * Both worker paths apply it: screen_admission (admissions) and screen_reference (the per-URL post and message path).
  * iMac #2269: a refusal Vision returned survives another frame's or batch's failure, in either order and across
    batches (PS-SAFE-WORKER-770), and a malformed per-image error is an ordinary per-image error through the same
    rule (PS-FUNC-WORKER-771).
  * iMac #2273: an annotation beside an error or in a miscounted response still counts (770), and every failure
    counts in the coordinator's precedence (772): a returned refusal wins; then a setup failure (or Rora's own
    guard) holds; then a transient failure with retries left retries; else an unchecked pass.
"""

import hashlib
import json
import logging
import os
import sys
import unittest

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import media_rendition as mr  # noqa: E402
import media_result as mres  # noqa: E402
import safety_providers as sp  # noqa: E402
from scan_failed_contract import worker_functions  # noqa: E402

logging.getLogger("embed_worker").setLevel(logging.CRITICAL)  # quiet; the warning itself is asserted below

IMAGE = b"\xff\xd8 synthetic image bytes \xff\xd9"
SHA = hashlib.sha256(IMAGE).hexdigest()
POLICY_ID = "00000000-0000-4000-8000-000000000208"
CLEAN = {"adult": "VERY_UNLIKELY", "racy": "UNLIKELY", "violence": "VERY_UNLIKELY"}
CERTAIN, LAUNCH = mp.MAPPING_VERSION_CERTAIN_ONLY, mp.MAPPING_VERSION_LAUNCH


def fake_render(data, *, frame_limit=mr.ANIMATED_FRAME_LIMIT, budget=mr.REQUEST_BUDGET_BYTES):
    """media_rendition.render without Pillow: one still frame, two distinct frames, or the decoder's two refusals."""
    if data == b"undecodable":
        raise mr.DecodeError("open_failed:UnidentifiedImageError")
    if data == TWO_FRAMES:
        return mr.ImageInspection("GIF", 2, 8, 8), [mr.Rendition(0, b"frame one", 8, 8), mr.Rendition(1, b"frame two", 8, 8)]
    inspection = mr.ImageInspection("JPEG", 99 if data == b"too-many-frames" else 1, 8, 8)
    if inspection.frames_total > frame_limit:
        return inspection, None
    return inspection, [mr.Rendition(0, b"rendition:" + data, 8, 8)]


TWO_FRAMES = b"two distinct frames"


class Response:
    def __init__(self, status, payload):
        self.status_code, self._payload = status, payload

    def json(self):
        if isinstance(self._payload, Exception):
            raise self._payload
        return self._payload


class Vision:
    """The images:annotate transport: an answer per request, a Response, or an exception."""

    def __init__(self, answer):
        self.answer, self.calls = answer, 0

    def post(self, url, data=None, headers=None, timeout=None):
        self.calls += 1
        if isinstance(self.answer, Exception):
            raise self.answer
        if isinstance(self.answer, Response):
            return self.answer
        count = len(json.loads(data)["requests"])
        entry = {"safeSearchAnnotation": self.answer} if self.answer is not ... else {}
        return Response(200, {"responses": [entry] * count})


def screen(answer, data=IMAGE, mapping=mp.MAPPING_VERSION, key="synthetic"):
    adapter = sp.VisionSafeSearchAdapter(key, transport=Vision(answer))
    return adapter.screen(data, sha256=hashlib.sha256(data).hexdigest(), owner=30, store=None,
                          mapping_version=mapping)


class Batches:
    """One reply per request, in order: a list of response entries (HTTP 200), a Response, or an exception."""

    def __init__(self, *replies):
        self.replies, self.calls = list(replies), 0

    def post(self, url, data=None, headers=None, timeout=None):
        self.calls += 1
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        if isinstance(reply, Response):
            return reply
        assert len(reply) == len(json.loads(data)["requests"]), "the fixture answers each request exactly"
        return Response(200, {"responses": reply})


def screen_frames(*replies, batch=16, mapping=mp.MAPPING_VERSION):
    transport = Batches(*replies)
    adapter = sp.VisionSafeSearchAdapter("synthetic", transport=transport, max_batch=batch)
    result = adapter.screen(TWO_FRAMES, sha256=hashlib.sha256(TWO_FRAMES).hexdigest(), owner=30, store=None,
                            mapping_version=mapping)
    return result, transport.calls


def answer(**dims):
    return {"safeSearchAnnotation": {**CLEAN, **dims}}


MALFORMED_ERRORS = ("malformed", ["malformed"], {"code": []}, {"code": True}, {"code": "13"}, {"code": 13.0},
                    {"message": "no code"})


def image_object(result, required=(mp.CAP_IMAGE,)):
    return {"objectId": "o1", "sha256": SHA, "mime": "image/jpeg", "bytes": len(IMAGE), "class": "image",
            "required": list(required), "capabilities": {mp.CAP_IMAGE: dict(result)}}


def policy_for(mapping=mp.MAPPING_VERSION, required=(mp.CAP_IMAGE,)):
    return {"active": True, "versionId": POLICY_ID, "version": "1.1.0", "mappingVersion": mapping,
            "required": list(required)}


def releasable(result, required):
    """media_safety_assessment_releasable_v1, mirrored: what the database checks before any automated release."""
    caps = result.get("capabilities") or {}
    return (result.get("schema") == "rora.media-safety.v1"
            and result["decision"].get("action") == "release" and result["decision"].get("complete") is True
            and result["suitability"].get("verdict") == "pass" and len(required) > 0
            and all((caps.get(cap) or {}).get("status") == "completed" and (caps.get(cap) or {}).get("outcome") == "pass"
                    for cap in required))


def decide(objects, policy, attempt=1, max_attempts=ma.MAX_ATTEMPTS):
    published = ma.apply_unchecked_rule(objects, policy=policy, attempt=attempt, max_attempts=max_attempts)
    decision = ma.decide_subject(objects, attempt=attempt, max_attempts=max_attempts)
    subject = {"type": "verse_post", "id": "208", "revision": "b" * 64}
    result = mres.build_result(subject=subject, objects=objects, policy=policy, decision=decision, timings={}, job_id=7)
    return published, decision, result


class StubbedRender(unittest.TestCase):
    def setUp(self):
        self._render = mr.render
        mr.render = fake_render

    def tearDown(self):
        mr.render = self._render


class TheAdapterMarksOnlyVisionFailures(StubbedRender):
    def test_the_request_or_googles_answer_failing_is_marked(self):
        cases = {
            "transport error": (ConnectionError("simulated outage"), "failed", "transient"),
            "HTTP 503": (Response(503, {}), "failed", "transient"),
            "HTTP 429": (Response(429, {}), "failed", "transient"),
            "HTTP 400": (Response(400, {"error": {"status": "INVALID_ARGUMENT"}}), "failed", "permanent"),
            "HTTP 413": (Response(413, {}), "failed", "coverage"),
            "HTTP 401": (Response(401, {}), "failed", "auth"),
            "HTTP 403 disabled": (Response(403, {"error": {"status": "SERVICE_DISABLED"}}), "unavailable_required", "config"),
            "malformed body": (Response(200, ValueError("not json")), "failed", "transient"),
            "no responses": (Response(200, {"responses": []}), "failed", "transient"),
            "per-image INTERNAL": (Response(200, {"responses": [{"error": {"code": 13}}]}), "failed", "transient"),
            "per-image INVALID_ARGUMENT": (Response(200, {"responses": [{"error": {"code": 3}}]}), "failed", "permanent"),
        }
        for name, (answer, status, kind) in cases.items():
            with self.subTest(name):
                result = screen(answer)
                self.assertEqual((result["status"], result["error"]["kind"]), (status, kind))
                self.assertIs(result.get("visionUnanswered"), True)

    def test_roras_own_read_and_setup_are_not_marked(self):
        unconfigured = screen(CLEAN, key="")
        self.assertEqual((unconfigured["status"], unconfigured["error"]["code"]), ("unavailable_required", "credentials_missing"))
        undecodable = screen(CLEAN, data=b"undecodable")
        self.assertEqual(undecodable["error"]["code"], "decode_failed")
        frames = screen(CLEAN, data=b"too-many-frames")
        self.assertEqual(frames["error"]["code"], "frame_limit_exceeded")
        original = mr.request_body
        mr.request_body = lambda batch: b"x" * (mr.REQUEST_BUDGET_BYTES + 1)  # Rora's own budget guard
        try:
            over = screen(CLEAN)
        finally:
            mr.request_body = original
        self.assertEqual(over["error"]["code"], "request_over_budget")
        for result in (unconfigured, undecodable, frames, over):
            self.assertNotIn("visionUnanswered", result)

    def test_no_safesearch_answer_is_an_unchecked_pass_under_2_only(self):
        for answer in (..., None, {}, [], "invalid", {"adult": "UNLIKELY"}, {**CLEAN, "adult": "UNKNOWN"},
                       {**CLEAN, "violence": "unexpected"}):
            with self.subTest(answer=answer):
                now = screen(answer)
                self.assertEqual((now["status"], now["outcome"], now["reasonCodes"]), ("completed", "pass", []))
                self.assertEqual(now["unchecked"], {"reason": "safesearch_incomplete", "frames": 1})
                for earlier in (CERTAIN, LAUNCH):
                    before = screen(answer, mapping=earlier)
                    self.assertEqual((before["outcome"], before["reasonCodes"]), ("review", ["screening_unavailable"]))
                    self.assertNotIn("unchecked", before)

    def test_a_certain_answer_still_refuses_and_a_full_answer_is_not_unchecked(self):
        refused = screen({"adult": "VERY_LIKELY", "racy": "UNKNOWN"})
        self.assertEqual((refused["outcome"], refused["reasonCodes"]), ("refuse", ["adult_policy_violation"]))
        self.assertNotIn("unchecked", refused)
        clean = screen({"adult": "LIKELY", "racy": "VERY_LIKELY", "violence": "POSSIBLE"})
        self.assertEqual((clean["outcome"], clean.get("unchecked")), ("pass", None))


class TheRule(StubbedRender):
    def test_permanent_timeout_and_coverage_publish_at_once(self):
        timeout = sp.capability_result("failed", provider="google.vision", error={"kind": "timeout", "code": "read_timeout"},
                                       visionUnanswered=True)
        for name, result in (("HTTP 400", screen(Response(400, {}))), ("HTTP 413", screen(Response(413, {}))),
                             ("per-image error", screen(Response(200, {"responses": [{"error": {"code": 3}}]}))),
                             ("timeout", timeout)):
            with self.subTest(name):
                objects = [image_object(result)]
                published, decision, built = decide(objects, policy_for(), attempt=1)
                self.assertEqual((published, decision["action"]), (1, "release"))
                cap = built["capabilities"][mp.CAP_IMAGE]
                self.assertEqual((cap["status"], cap["outcome"], cap["unchecked"]["reason"], cap["unchecked"]["objects"]),
                                 ("completed", "pass", "vision_unanswered", 1))
                self.assertEqual(cap["unchecked"]["kind"], result["error"]["kind"])
                self.assertEqual(built["objects"][0]["capabilities"][mp.CAP_IMAGE]["unchecked"]["code"],
                                 result["error"]["code"])
                self.assertEqual(mres.validate_result(built), [])
                self.assertTrue(releasable(built, [mp.CAP_IMAGE]))

    def test_a_transient_failure_keeps_its_retries_then_publishes(self):
        outage = screen(ConnectionError("simulated outage"))
        for attempt in (1, 2):
            published, decision, built = decide([image_object(outage)], policy_for(), attempt=attempt, max_attempts=3)
            self.assertEqual((published, decision["action"], decision["retryKind"]), (0, "retry", "failure"))
            self.assertFalse(releasable(built, [mp.CAP_IMAGE]))
        with self.assertLogs("embed_worker.media_assessment", "WARNING") as logged:
            published, decision, built = decide([image_object(outage)], policy_for(), attempt=3, max_attempts=3)
        self.assertEqual([r.getMessage() for r in logged.records], ["Images published without a Vision answer"])
        self.assertEqual(logged.records[0].extra, {"objects": 1, "mapping": "sfw-2026-11-08.2", "attempt": 3})
        self.assertEqual((published, decision["action"]), (1, "release"))
        self.assertNotIn("exhausted", decision)
        self.assertTrue(releasable(built, [mp.CAP_IMAGE]))
        # A visible message (maxAttempts 1) is not retried while visible: it publishes on the first failure.
        self.assertEqual(decide([image_object(outage)], policy_for(), attempt=1, max_attempts=1)[1]["action"], "release")

    def test_a_vision_setup_failure_still_retries_then_holds(self):
        for answer, code in ((Response(401, {}), mp.SCREENING_UNAVAILABLE),
                             (Response(403, {"error": {"status": "SERVICE_DISABLED"}}), mp.REQUIRED_CAPABILITY_UNAVAILABLE)):
            with self.subTest(code=code):
                result = screen(answer)
                self.assertEqual(decide([image_object(result)], policy_for(), attempt=1)[1]["action"], "retry")
                published, decision, built = decide([image_object(result)], policy_for(), attempt=3)
                self.assertEqual((published, decision["action"], decision["reasonCodes"]), (0, "hold_review", [code]))
                self.assertFalse(releasable(built, [mp.CAP_IMAGE]))
        unconfigured = screen(CLEAN, key="")
        self.assertEqual(decide([image_object(unconfigured)], policy_for(), attempt=3)[1]["action"], "hold_review")

    def test_roras_own_read_still_holds(self):
        for data in (b"undecodable", b"too-many-frames"):
            with self.subTest(data=data):
                published, decision, _ = decide([image_object(screen(CLEAN, data=data))], policy_for(), attempt=3)
                self.assertEqual((published, decision["action"]), (0, "hold_review"))
        mismatch = ma.assess_object({"objectId": "o1", "sha256": "0" * 64, "mime": "image/jpeg", "data": IMAGE},
                                    policy=policy_for(), owner=30, store=None,
                                    provider_set=sp.ProviderSet(vision=sp.VisionSafeSearchAdapter("k", transport=Vision(CLEAN)),
                                                                specialists={}))
        self.assertEqual(mismatch["capabilities"][mp.CAP_IMAGE]["error"]["code"], "object_digest_mismatch")
        self.assertEqual(decide([mismatch], policy_for(), attempt=3)[1]["action"], "hold_review")

    def test_the_earlier_mappings_never_publish_unchecked(self):
        failed = screen(Response(400, {}))
        for mapping in (CERTAIN, LAUNCH, "sfw-2099-01-01.9"):
            with self.subTest(mapping=mapping):
                published, decision, _ = decide([image_object(failed)], policy_for(mapping), attempt=3)
                self.assertEqual((published, decision["action"]), (0, "hold_review"))

    def test_known_content_and_child_safety_stay_fail_closed(self):
        required = (mp.CAP_IMAGE, mp.CAP_KNOWN_IMAGE)
        for name, known in (
                ("known-content unanswered", {"status": "failed", "error": {"kind": "transient", "code": "specialist_error"},
                                              "visionUnanswered": True}),
                ("known-content not configured", {"status": "unavailable_required", "error": {"kind": "config"}}),
                ("known-content match", {"status": "completed", "childSafety": "match", "reasonCodes": ["csam_match"]})):
            with self.subTest(name):
                objects = [image_object(screen(Response(400, {})), required=required)]
                objects[0]["capabilities"][mp.CAP_KNOWN_IMAGE] = dict(known)
                published, decision, built = decide(objects, policy_for(required=required), attempt=3)
                self.assertEqual(published, 1, "the Vision half is published unchecked")
                self.assertNotEqual(decision["action"], "release")
                self.assertEqual(objects[0]["capabilities"][mp.CAP_KNOWN_IMAGE], known, "never touched")
                self.assertFalse(releasable(built, list(required)))
        self.assertEqual(decision["action"], "refuse")

    def test_a_refusal_elsewhere_still_wins(self):
        refused = sp.capability_result("completed", provider="google.vision", outcome="refuse",
                                       reason_codes=["violent_imagery"])
        objects = [image_object(screen(Response(400, {}))), {**image_object(refused), "objectId": "o2"}]
        published, decision, _ = decide(objects, policy_for(), attempt=1)
        self.assertEqual((published, decision["action"], decision["reasonCodes"]), (1, "refuse", ["violent_imagery"]))

    def test_only_a_required_image_capability_is_converted(self):
        failed = screen(Response(400, {}))
        optional = image_object(failed, required=())
        self.assertEqual(ma.apply_unchecked_rule([optional], policy=policy_for(), attempt=3), 0)
        self.assertEqual(optional["capabilities"][mp.CAP_IMAGE]["status"], "failed")
        unmarked = image_object({**failed, "visionUnanswered": None})
        self.assertEqual(ma.apply_unchecked_rule([unmarked], policy=policy_for(), attempt=3), 0)
        self.assertEqual(ma.apply_unchecked_rule([None, "x", {}], policy=policy_for(), attempt=3), 0)


class ReturnedAnswersSurvive(StubbedRender):
    """iMac #2269: PS-SAFE-WORKER-770 (a refusal Vision returned survives any other frame's or batch's failure) and
    PS-FUNC-WORKER-771 (a malformed per-image error is an ordinary per-image error, through the same rule)."""

    def assert_refused(self, result, code, attempt=1):
        published, decision, built = decide([image_object(result)], policy_for(), attempt=attempt)
        self.assertEqual((published, decision["action"], decision["reasonCodes"]), (0, "refuse", [code]))
        cap = built["capabilities"][mp.CAP_IMAGE]
        self.assertEqual((cap["status"], cap["outcome"], cap["partial"]["reason"]),
                         ("completed", "refuse", "vision_partial_answer"))
        self.assertNotIn("unchecked", cap)
        self.assertEqual(mres.validate_result(built), [])
        self.assertFalse(releasable(built, [mp.CAP_IMAGE]))

    def test_same_response_either_order(self):
        for dimension, code in (("adult", mp.ADULT_POLICY_VIOLATION), ("violence", mp.VIOLENT_IMAGERY)):
            for error in ({"code": 3}, {"code": 13}) + MALFORMED_ERRORS:
                for order in ("refusal first", "error first"):
                    with self.subTest(dimension=dimension, error=error, order=order):
                        pair = [answer(**{dimension: "VERY_LIKELY"}), {"error": error}]
                        result, calls = screen_frames(pair if order == "refusal first" else pair[::-1])
                        self.assertEqual((result["status"], calls), ("failed", 1))
                        self.assertEqual(result["returned"], {"verdict": "refuse", "reasonCodes": [code],
                                                              "refusalsReturned": 1, "framesAnswered": 1,
                                                              "framesTotal": 2})
                        for attempt in (1, 3):  # a returned refusal needs no retry
                            self.assert_refused(result, code, attempt)

    def test_across_batches(self):
        refused, failing = [answer(adult="VERY_LIKELY")], [{"error": {"code": 13}}]
        cases = {
            "refusal, then a per-image error": (refused, failing),
            "a per-image error, then the refusal (the next batch is still asked)": (failing, refused),
            "refusal, then HTTP 503": (refused, Response(503, {})),
            "refusal, then a transport error": (refused, ConnectionError("simulated outage")),
            "refusal, then a malformed body": (refused, Response(200, {"responses": "x"})),
            "refusal, then HTTP 401 (setup)": (refused, Response(401, {})),
            "refusal, then HTTP 403 (setup)": (refused, Response(403, {"error": {"status": "SERVICE_DISABLED"}})),
        }
        for name, replies in cases.items():
            with self.subTest(name):
                result, calls = screen_frames(*replies, batch=1)
                self.assertEqual(calls, 2)
                self.assertEqual(result["returned"]["verdict"], "refuse")
                self.assert_refused(result, mp.ADULT_POLICY_VIOLATION)

    def test_a_batch_level_failure_stops_and_only_returned_answers_count(self):
        # Google answered nothing for the image yet: the refusal in the unsent batch was never returned.
        result, calls = screen_frames(Response(503, {}), [answer(adult="VERY_LIKELY")], batch=1)
        self.assertEqual((calls, result["error"]["code"], result.get("returned")), (1, "http_503", None))
        self.assertEqual(decide([image_object(result)], policy_for(), attempt=1)[1]["action"], "retry")
        published, decision, _ = decide([image_object(result)], policy_for(), attempt=3)
        self.assertEqual((published, decision["action"]), (1, "release"))
        # One frame answered clean, the other's batch failed: published unchecked, with the count answered.
        result, _ = screen_frames([answer()], Response(503, {}), batch=1)
        published, decision, built = decide([image_object(result)], policy_for(), attempt=3)
        self.assertEqual((published, decision["action"]), (1, "release"))
        self.assertEqual(built["capabilities"][mp.CAP_IMAGE]["unchecked"],
                         {"reason": "vision_unanswered", "kind": "transient", "code": "http_503", "failures": 1,
                          "framesAnswered": 1, "framesTotal": 2, "objects": 1})

    def test_malformed_errors_are_ordinary_per_image_errors(self):
        for error in MALFORMED_ERRORS:
            with self.subTest(error=error):
                result = screen(Response(200, {"responses": [{"error": error}]}))
                self.assertEqual((result["status"], result["error"]), ("failed", {"kind": "permanent", "code": "image_error",
                                                                                 "rpcCode": None}))
                self.assertIs(result["visionUnanswered"], True)
                published, decision, built = decide([image_object(result)], policy_for(), attempt=1)
                self.assertEqual((published, decision["action"]), (1, "release"))
                self.assertEqual(built["capabilities"][mp.CAP_IMAGE]["unchecked"]["kind"], "permanent")
        for entry in ("x", None, 5, []):
            with self.subTest(entry=entry):
                result = screen(Response(200, {"responses": [entry]}))
                self.assertEqual(result["error"]["rpcCode"], None)
                self.assertEqual(decide([image_object(result)], policy_for(), attempt=1)[1]["action"], "release")
        transient = screen(Response(200, {"responses": [{"error": {"code": 14}}]}))
        self.assertEqual(transient["error"], {"kind": "transient", "code": "image_error", "rpcCode": 14})

    def test_the_earlier_mappings_hold_exactly_as_before(self):
        for mapping in (CERTAIN, LAUNCH):
            with self.subTest(mapping=mapping):
                result, _ = screen_frames([answer(adult="VERY_LIKELY"), {"error": {"code": 3}}], mapping=mapping)
                self.assertEqual(result["returned"]["verdict"], "refuse")  # recorded, not acted on by .1 / launch
                published, decision, _ = decide([image_object(result)], policy_for(mapping), attempt=3)
                self.assertEqual((published, decision["action"]), (0, "hold_review"))

    def test_nothing_but_a_returned_pass_or_refusal_is_converted(self):
        base = screen(Response(400, {}))
        for returned in ({"verdict": "review", "reasonCodes": ["screening_unavailable"]},
                         {"verdict": "refuse", "reasonCodes": ["csam_match"]},
                         {"verdict": "refuse", "reasonCodes": []}, {"verdict": None}):
            with self.subTest(returned=returned):
                objects = [image_object({**base, "returned": returned})]
                published, decision, _ = decide(objects, policy_for(), attempt=3)
                self.assertEqual((published, decision["action"]), (0, "hold_review"))
                self.assertEqual(objects[0]["capabilities"][mp.CAP_IMAGE]["status"], "failed")


class EveryAnswerAndFailureCounts(StubbedRender):
    """iMac #2273: PS-SAFE-WORKER-770 residual (an annotation beside an error in the same entry, or in a response
    whose count is wrong, is still Vision's answer) and PS-SAFE-WORKER-772 (every failure counts, in the
    coordinator's precedence: a returned refusal wins; then a setup failure holds; then a transient one with retries
    left retries; else an unchecked pass)."""

    def outcome(self, result, attempt):
        return decide([image_object(result)], policy_for(), attempt=attempt)[1]["action"]

    def test_an_annotation_beside_an_error_in_the_same_entry(self):
        for dimension, code in (("adult", mp.ADULT_POLICY_VIOLATION), ("violence", mp.VIOLENT_IMAGERY)):
            for error in ({"code": 3}, {"code": 13}, "malformed", {"code": []}):
                with self.subTest(dimension=dimension, error=error):
                    entry = {**answer(**{dimension: "VERY_LIKELY"}), "error": error}
                    result = screen(Response(200, {"responses": [entry]}))
                    self.assertEqual((result["returned"]["verdict"], result["returned"]["framesAnswered"]), ("refuse", 0))
                    for attempt in (1, 3):
                        self.assertEqual(self.outcome(result, attempt), "refuse")
        # A clean annotation beside an error is not an answered pass: the error's own rule decides.
        clean = screen(Response(200, {"responses": [{**answer(), "error": {"code": 3}}]}))
        self.assertNotIn("returned", clean)
        self.assertEqual(self.outcome(clean, 1), "release")
        transient = screen(Response(200, {"responses": [{**answer(), "error": {"code": 13}}]}))
        self.assertEqual((self.outcome(transient, 1), self.outcome(transient, 3)), ("retry", "release"))

    def test_a_response_whose_count_is_wrong(self):
        refused = answer(adult="VERY_LIKELY")
        for name, entries in (("short", [refused]), ("extra", [answer(), refused, answer()]),
                              ("short, refusal beside an error", [{**refused, "error": {"code": 3}}])):
            with self.subTest(name):
                result, calls = screen_frames(Response(200, {"responses": entries}))
                self.assertEqual((calls, result["error"]["code"]), (1, "malformed_response"))
                self.assertEqual(result["returned"]["verdict"], "refuse")
                self.assertEqual(self.outcome(result, 1), "refuse")
        for entries in ([answer()], [answer(), answer(), answer()]):
            with self.subTest(clean=len(entries)):
                result, _ = screen_frames(Response(200, {"responses": entries}))
                self.assertNotIn("returned", result)  # a miscounted batch gives no attributable pass answers
                self.assertEqual((self.outcome(result, 1), self.outcome(result, 3)), ("retry", "release"))

    def test_every_failure_counts_in_the_coordinators_precedence(self):
        permanent = [{"error": {"code": 3}}]
        later = {"HTTP 401": (Response(401, {}), "setup"), "HTTP 403": (Response(403, {}), "setup"),
                 "HTTP 503": (Response(503, {}), "transient"), "RPC 13": ([{"error": {"code": 13}}], "transient"),
                 "transport": (ConnectionError("simulated outage"), "transient"),
                 "malformed body": (Response(200, {"responses": "x"}), "transient")}
        expected = {"setup": ("retry", "hold_review"), "transient": ("retry", "release")}
        for name, (reply, klass) in later.items():
            with self.subTest(order=f"RPC 3, then {name}"):
                result, calls = screen_frames(permanent, reply, batch=1)
                self.assertEqual(calls, 2)
                self.assertEqual([f["code"] for f in result["failures"]][0], "image_error")
                self.assertEqual(len(result["failures"]), 2)
                self.assertEqual((self.outcome(result, 1), self.outcome(result, 3)), expected[klass])
            with self.subTest(order=f"{name}, then RPC 3"):
                result, calls = screen_frames(reply, permanent, batch=1)
                # a per-image reply continues to the next batch; a batch-level failure stops there
                self.assertEqual(calls, 2 if isinstance(reply, list) else 1)
                self.assertEqual((self.outcome(result, 1), self.outcome(result, 3)), expected[klass])
        for pair in ([{"error": {"code": 3}}, {"error": {"code": 13}}], [{"error": {"code": 13}}, {"error": {"code": 3}}]):
            with self.subTest(same_response=pair):
                result, _ = screen_frames(pair)
                self.assertEqual((result["error"]["rpcCode"], [f["rpcCode"] for f in result["failures"]]),
                                 (13, [pair[0]["error"]["code"], pair[1]["error"]["code"]]))
                self.assertEqual((self.outcome(result, 1), self.outcome(result, 3)), ("retry", "release"))
        alone = screen(Response(400, {}))
        self.assertEqual((self.outcome(alone, 1), alone["failures"]), ("release", [
            {"status": "failed", "kind": "permanent", "code": "http_400", "reason": None}]))

    def test_roras_own_guard_beside_a_vision_failure_never_publishes(self):
        original, calls = mr.request_body, {"n": 0}

        def body(batch):
            calls["n"] += 1
            return original(batch) if calls["n"] == 1 else b"x" * (mr.REQUEST_BUDGET_BYTES + 1)
        mr.request_body = body
        try:
            mixed, _ = screen_frames([{"error": {"code": 13}}], [answer()], batch=1)
            calls["n"] = 0
            refusal, _ = screen_frames([answer(violence="VERY_LIKELY")], [answer()], batch=1)
        finally:
            mr.request_body = original
        self.assertEqual((mixed.get("visionUnanswered"), mixed.get("ownFailure")), (True, True))
        self.assertEqual([f.get("own") for f in mixed["failures"]], [None, True])
        self.assertEqual((self.outcome(mixed, 1), self.outcome(mixed, 3)), ("retry", "hold_review"))
        self.assertEqual(self.outcome(refusal, 1), "refuse", "a returned refusal still wins over Rora's own guard")


class BothWorkerPaths(StubbedRender):
    ADMISSION = {"id": "00000000-0000-4000-8000-0000000002a8", "state": "checking", "subject_type": "verse_post",
                 "subject_id": "208", "revision": "b" * 64, "owner_user_id": 30, "required_capabilities": [mp.CAP_IMAGE],
                 "objects": [{"objectId": "o1", "sha256": SHA, "mime": "image/jpeg", "class": "image"}]}

    def test_screen_admission_hands_the_writer_a_releasable_unchecked_result(self):
        recorder = {"capability": screen(Response(400, {})), "writer": "released"}
        out = worker_functions(recorder)["screen_admission"]((7, 1, {}), dict(self.ADMISSION), function_mode=True)
        applied = recorder["applied"]
        self.assertEqual(applied["decision"]["action"], "release")
        self.assertEqual(applied["capabilities"][mp.CAP_IMAGE]["unchecked"]["reason"], "vision_unanswered")
        self.assertEqual(applied["policy"]["mappingVersion"], "sfw-2026-11-08.2")
        self.assertEqual(mres.validate_result(applied), [])
        self.assertTrue(releasable(applied, [mp.CAP_IMAGE]))
        self.assertNotEqual(out.get("action"), "review")

    def test_screen_admission_keeps_a_setup_failure_held(self):
        recorder = {"capability": screen(Response(401, {})), "writer": "held_for_review"}
        out = worker_functions(recorder)["screen_admission"]((7, 8, {}), dict(self.ADMISSION), function_mode=True)
        self.assertEqual(recorder["applied"]["decision"]["action"], "hold_review")
        self.assertEqual(out["action"], "review")

    def test_the_per_url_path_publishes_an_unchecked_image(self):
        original = sp._fetch_bytes
        sp._fetch_bytes = lambda url, max_bytes=sp.MAX_INLINE_BYTES: IMAGE
        try:
            sp.configure_providers(sp.ProviderSet(vision=sp.VisionSafeSearchAdapter("k", transport=Vision(Response(400, {}))),
                                                  specialists={}))
            with ma.screening_context(owner=30, store=None, attempt=1, maxAttempts=1, policy=policy_for()):
                now = sp.screen_media("u/image.jpg", "image")
            with ma.screening_context(owner=30, store=None, attempt=1, maxAttempts=1, policy=policy_for(CERTAIN)):
                before = sp.screen_media("u/image.jpg", "image")
        finally:
            sp._fetch_bytes = original
            sp.configure_providers(None)
        self.assertEqual((now["action"], now["reasonCodes"]), ("pass", []))
        self.assertEqual(now["detail"]["capabilities"][mp.CAP_IMAGE], {"status": "completed", "outcome": "pass"})
        self.assertEqual(now["assessment"]["capabilities"][mp.CAP_IMAGE]["unchecked"]["kind"], "permanent")
        self.assertEqual(before["action"], "review")


if __name__ == "__main__":
    unittest.main(verbosity=1)
