"""Specialist interfaces (inactive), the whole-subject decision, and rora.media-safety.v1. Offline.

    python3 proofs/specialist_and_result_contract.py
"""

import hashlib
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))

import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import media_result as mres  # noqa: E402
import safety_providers as sp  # noqa: E402
import specialist_providers as spec  # noqa: E402
import synthetic_media as sm  # noqa: E402

LAUNCH = mp.resolve_policy(("00000000-0000-4000-8000-000000000001", "1.1.0", {}))


def cap(status, outcome=None, codes=(), kind=None, **extra):
    return sp.capability_result(status, provider="fixture", outcome=outcome, reason_codes=codes,
                                error={"kind": kind, "code": "x"} if kind else None, **extra)


def obj(media_class, caps, required=None):
    return {"objectId": None, "sha256": "a" * 64, "mime": None, "bytes": 1, "class": media_class,
            "required": required if required is not None else mp.required_for_class(media_class, LAUNCH),
            "capabilities": caps}


class StubVision:
    def __init__(self, outcome="pass"):
        self.outcome, self.calls = outcome, 0

    def configured(self):
        return True

    def screen(self, data, **kw):
        self.calls += 1
        return cap("completed", self.outcome, [] if self.outcome == "pass" else ["adult_policy_violation"])


class Specialists(unittest.TestCase):
    def test_real_adapters_refuse_to_activate(self):
        for adapter in spec.default_specialists({}).values():
            self.assertEqual(adapter.activation(LAUNCH), {"active": False, "status": "unavailable_not_required",
                                                          "reason": "not_activated_by_policy"})
            required = {**LAUNCH, "required": LAUNCH["required"] + [adapter.capability]}
            self.assertEqual(adapter.activation(required)["reason"], "credentials_missing")
            env = {name: "fixture" for name in adapter.credential_env}
            configured = type(adapter)(env)
            self.assertEqual(configured.activation(required)["reason"], "vendor_protocol_pending_access")
            with self.assertRaises(NotImplementedError) as raised:
                configured.screen(b"x", sha256="0" * 64, mime="image/png")
            self.assertEqual(str(raised.exception), "vendor protocol pending access")
            self.assertNotIn("fixture", str(configured.describe(required)))  # names only, never values

    def test_unrequired_specialists_are_recorded_never_passed(self):
        assessed = ma.assess_object({"sha256": hashlib.sha256(sm.jpeg()).hexdigest(), "mime": "image/jpeg",
                                     "data": sm.jpeg()}, policy=LAUNCH, owner=1, store=None,
                                    provider_set=sp.ProviderSet(vision=StubVision(), specialists=spec.default_specialists({})))
        self.assertEqual(assessed["capabilities"][mp.CAP_KNOWN_IMAGE]["status"], "unavailable_not_required")
        self.assertEqual(assessed["capabilities"][mp.CAP_PRIORITY]["status"], "unavailable_not_required")
        decision = ma.decide_subject([assessed])
        self.assertEqual((decision["action"], decision["childSafety"]["status"]), ("release", "not_screened"))

    def test_required_but_unavailable_specialist_holds(self):
        policy = {**LAUNCH, "required": LAUNCH["required"] + [mp.CAP_KNOWN_IMAGE]}
        assessed = ma.assess_object({"mime": "image/jpeg", "data": sm.jpeg()}, policy=policy, owner=1, store=None,
                                    provider_set=sp.ProviderSet(vision=StubVision(), specialists=spec.default_specialists({})))
        self.assertEqual(assessed["capabilities"][mp.CAP_KNOWN_IMAGE]["status"], "unavailable_required")
        self.assertEqual(ma.decide_subject([assessed], attempt=1)["action"], "retry")
        held = ma.decide_subject([assessed], attempt=3)
        self.assertEqual((held["action"], held["reasonCodes"]), ("hold_review", ["required_capability_unavailable"]))

    def test_mock_specialists_only_make_things_stricter(self):
        policy = {**LAUNCH, "required": LAUNCH["required"] + [mp.CAP_KNOWN_IMAGE, mp.CAP_PRIORITY]}
        cases = [({"match": True}, {"priority": "routine"}, "refuse", "match"),
                 ({"match": False}, {"priority": "high"}, "hold_review", "suspicion"),
                 ({"match": False}, {"priority": "routine"}, "release", "no_match")]
        for known, priority, action, child in cases:
            specialists = {mp.CAP_KNOWN_IMAGE: spec.MockSpecialistAdapter(mp.CAP_KNOWN_IMAGE, known),
                           mp.CAP_PRIORITY: spec.MockSpecialistAdapter(mp.CAP_PRIORITY, priority)}
            assessed = ma.assess_object({"mime": "image/png", "data": sm.jpeg()}, policy=policy, owner=1, store=None,
                                        provider_set=sp.ProviderSet(vision=StubVision(), specialists=specialists))
            decision = ma.decide_subject([assessed])
            self.assertEqual((decision["action"], decision["childSafety"]["status"]), (action, child), known)
            result = mres.build_result(subject={"type": "main_dm_message", "id": "1", "revision": "r"},
                                       objects=[assessed], policy=policy, decision=decision, timings={}, job_id=1)
            self.assertEqual(mres.validate_result(result), [])
            if action != "release":
                self.assertTrue(decision["childSafety"]["restrictedReview"])
                self.assertFalse(set(result["suitability"]["reasonCodes"]) & mp.CHILD_SAFETY_RESTRICTED_CODES)
        # A routine band is never a clearance.
        self.assertEqual(spec.normalize_specialist(mp.CAP_PRIORITY, {"priority": "routine"}, provider="m")["childSafety"],
                         "unknown")
        self.assertEqual(spec.normalize_specialist(mp.CAP_KNOWN_IMAGE, {"match": "no"}, provider="m")["status"], "failed")

    def test_unconfigured_mock_cannot_activate(self):
        mock = spec.MockSpecialistAdapter(mp.CAP_KNOWN_VIDEO, {"match": False}, configured=False)
        policy = {**LAUNCH, "required": LAUNCH["required"] + [mp.CAP_KNOWN_VIDEO]}
        self.assertEqual(mock.activation(policy)["reason"], "credentials_missing")

    def test_a_general_classifier_code_smuggled_in_is_dropped(self):
        class Smuggler(StubVision):
            def screen(self, data, **kw):
                return cap("completed", "pass", ["csam_suspected_derived"])
        assessed = ma.assess_object({"mime": "image/png", "data": sm.jpeg()}, policy=LAUNCH, owner=1, store=None,
                                    provider_set=sp.ProviderSet(vision=Smuggler(), specialists={}))
        result = assessed["capabilities"][mp.CAP_IMAGE]
        self.assertEqual((result["reasonCodes"], result["outcome"]), (["screening_unavailable"], "review"))
        self.assertEqual(ma.decide_subject([assessed])["action"], "hold_review")


class Decision(unittest.TestCase):
    def test_release_requires_every_object_complete_and_pass(self):
        self.assertEqual(ma.decide_subject([obj("image", {mp.CAP_IMAGE: cap("completed", "pass")}),
                                            obj("video", {mp.CAP_VIDEO: cap("completed", "pass")})])["action"], "release")
        self.assertEqual(ma.decide_subject([obj("image", {mp.CAP_IMAGE: cap("completed", "pass")}),
                                            obj("video", {mp.CAP_VIDEO: cap("pending", retry_after=5)})])["action"], "retry")

    def test_release_is_never_the_default(self):
        self.assertEqual(ma.decide_subject([])["action"], "hold_review")
        self.assertEqual(ma.decide_subject([obj("image", {}, required=[])])["action"], "hold_review")
        self.assertEqual(ma.decide_subject([obj("image", {})])["action"], "hold_review")  # required, never run

    def test_refusal_does_not_wait_for_pending(self):
        decision = ma.decide_subject([obj("image", {mp.CAP_IMAGE: cap("completed", "refuse", ["adult_policy_violation"])}),
                                      obj("video", {mp.CAP_VIDEO: cap("pending", retry_after=5)})])
        self.assertEqual((decision["action"], decision["complete"]), ("refuse", False))

    def test_unsupported_classes_hold(self):
        for media_class in ("audio", "pdf", "text", "unknown"):
            decision = ma.decide_subject([obj(media_class, {})])
            self.assertEqual((decision["action"], decision["reasonCodes"]), ("hold_review", ["unsupported_media_class"]))
            self.assertEqual(ma.legacy_action(decision), "manual")

    def test_transient_failures_retry_then_hold(self):
        failing = [obj("image", {mp.CAP_IMAGE: cap("failed", kind="transient")})]
        first = ma.decide_subject(failing, attempt=1)
        self.assertEqual((first["action"], first["retryKind"]), ("retry", "failure"))
        last = ma.decide_subject(failing, attempt=3)
        self.assertEqual((last["action"], last["reasonCodes"]), ("hold_review", ["screening_unavailable"]))

    def test_optional_supplementary_is_stricter_only(self):
        base = {mp.CAP_VIDEO: cap("completed", "pass")}
        self.assertEqual(ma.decide_subject([obj("video", {**base, mp.CAP_VIDEO_FRAMES: cap("completed", "review",
                                                                                             ["violent_imagery"])})])["action"],
                         "hold_review")
        self.assertEqual(ma.decide_subject([obj("video", {**base, mp.CAP_VIDEO_FRAMES: cap("failed", kind="transient")})])["action"],
                         "release")
        # Supplementary pass can never stand in for the required check.
        self.assertNotEqual(ma.decide_subject([obj("video", {mp.CAP_VIDEO: cap("unavailable_required", kind="config"),
                                                             mp.CAP_VIDEO_FRAMES: cap("completed", "pass")})], attempt=3)["action"],
                            "release")

    def test_supplementary_sampler_is_off_and_never_complete(self):
        sampler = sp.SupplementaryVideoFrames(sp.VisionSafeSearchAdapter("k"), enabled=None)
        self.assertFalse(sampler.enabled)

        class Extractor:
            def available(self):
                return True

            def extract(self, data, stamps):
                return [(s, sm.jpeg(seed=s % 7 + 1)) for s in stamps]

        class Vision(sp.VisionSafeSearchAdapter):
            def annotate(self, renditions):
                return {r.sha256: {"adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "POSSIBLE"}
                        for r in renditions}

        on = sp.SupplementaryVideoFrames(Vision("k"), enabled=True, extractor=Extractor(), max_samples=8)
        # violence POSSIBLE: review under the launch mapping, a pass under the certain-only default (owner, 8 Nov).
        result = on.screen(b"video", duration_ms=20000, mapping_version=mp.MAPPING_VERSION_LAUNCH)
        self.assertEqual((result["outcome"], result["coverage"]["complete"]), ("review", False))
        self.assertEqual(on.screen(b"video", duration_ms=20000)["outcome"], "pass")
        self.assertEqual(result["coverage"]["sampleTimestampsMs"], [1250 + 2500 * i for i in range(8)])
        self.assertNotIn("framesTotal", result["coverage"])


class ResultSchema(unittest.TestCase):
    def build(self, objects, policy=LAUNCH):
        decision = ma.decide_subject(objects)
        return mres.build_result(subject={"type": "main_dm_message", "id": "278", "revision": "f" * 64},
                                 objects=objects, policy=policy, decision=decision,
                                 timings={"enqueuedAt": "2026-10-06T00:00:00Z", "fetchMs": 3, "applyMs": None},
                                 job_id=17)

    def test_valid_results(self):
        for objects in ([obj("image", {mp.CAP_IMAGE: cap("completed", "pass")})],
                        [obj("video", {mp.CAP_VIDEO: cap("completed", "refuse", ["adult_policy_violation"])})],
                        [obj("video", {mp.CAP_VIDEO: cap("pending", retry_after=5)})],
                        [obj("audio", {})]):
            result = self.build(objects)
            self.assertEqual(mres.validate_result(result), [], result["decision"])
            self.assertEqual(result["schema"], "rora.media-safety.v1")
            self.assertEqual(result["decision"]["writer"], "system:media-worker")
            self.assertEqual(set(result["timings"]), set(mres.TIMING_KEYS))

    def test_validator_catches_contract_breaks(self):
        good = self.build([obj("image", {mp.CAP_IMAGE: cap("completed", "pass")})])
        broken = {**good, "decision": {**good["decision"], "complete": False}}
        self.assertIn("release without a complete assessment", mres.validate_result(broken))
        tainted = self.build([obj("image", {mp.CAP_IMAGE: cap("completed", "pass")})])
        tainted["capabilities"][mp.CAP_IMAGE]["reasonCodes"] = ["csam_suspected_derived"]
        self.assertTrue(any("child-safety" in p for p in mres.validate_result(tainted)))
        fake_finding = {**good, "childSafety": {"status": "match", "restrictedReview": True, "caseReference": None}}
        self.assertTrue(any("specialist" in p for p in mres.validate_result(fake_finding)))
        bad_class = self.build([obj("image", {mp.CAP_IMAGE: cap("completed", "pass")})])
        bad_class["objects"][0]["class"] = "hologram"
        self.assertIn("objects[0].class", mres.validate_result(bad_class))
        self.assertEqual(mres.validate_result("x"), ["result is not an object"])

    def test_aggregate_is_completed_only_when_every_object_completed(self):
        result = self.build([obj("image", {mp.CAP_IMAGE: cap("completed", "pass")}),
                             obj("image", {mp.CAP_IMAGE: cap("pending", retry_after=5)})])
        self.assertEqual(result["capabilities"][mp.CAP_IMAGE]["status"], "pending")
        self.assertEqual(result["decision"]["action"], "retry")
        self.assertEqual(mres.validate_result(result), [])


if __name__ == "__main__":
    unittest.main(verbosity=1)
