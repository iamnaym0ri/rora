"""Unanswered provider checks must never approve content. No network or DB.

Except, by the owner's decision of 8 Nov 2026 (mapping sfw-2026-11-08.2, the default): an IMAGE Vision could not
check publishes, recorded as `unchecked` (media_assessment.apply_unchecked_rule). Proved both ways below: under .2 it
releases; under .1 and the launch mapping it is held exactly as before. Video, Vision setup failures, Rora's own
read of the file and every known-content / child-safety specialist are unchanged.

Updated 2026-10-06: providers sit behind capability adapters; the dedicated
"CSAM provider" HTTP switch was replaced by specialist interfaces that cannot
activate without a policy, credentials and a vendor protocol.
"""

import hashlib
import json
import os
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import google_credentials as gc  # noqa: E402
import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import safety_providers as safety  # noqa: E402
import specialist_providers as spec  # noqa: E402
import synthetic_media as sm  # noqa: E402
from screening_store import InMemoryScreeningStore  # noqa: E402

CLEAN = {"adult": "VERY_UNLIKELY", "violence": "UNLIKELY", "racy": "UNLIKELY"}
IMAGE = sm.jpeg()


class Response:
    def __init__(self, status, payload):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class Transport:
    def __init__(self, answer):
        self.answer = answer

    def post(self, url, data=None, headers=None, timeout=None):
        count = len(json.loads(data)["requests"])
        return Response(200, {"responses": [{"safeSearchAnnotation": self.answer}] * count}
                        if not isinstance(self.answer, Response) else self.answer._payload) \
            if not isinstance(self.answer, Response) else self.answer


class VideoSession:
    def __init__(self, frames):
        self.frames = frames

    def request(self, method, url, timeout=None, json=None, **kw):
        if method == "POST":
            return Response(200, {"name": "projects/1/locations/l/operations/1"})
        return Response(200, {"done": True, "response": {"annotationResults": [{
            "segment": {"startTimeOffset": "0s", "endTimeOffset": "1s"},
            "explicitAnnotation": {"frames": self.frames}}]}})


EARLIER = (mp.MAPPING_VERSION_CERTAIN_ONLY, mp.MAPPING_VERSION_LAUNCH)


def decide_image(answer, mapping=mp.MAPPING_VERSION):
    """The worker's order on the last attempt: screen, apply the mapping's unchecked rule, decide."""
    adapter = safety.VisionSafeSearchAdapter("synthetic", transport=Transport(answer))
    result = adapter.screen(IMAGE, sha256=hashlib.sha256(IMAGE).hexdigest(), owner=1, store=None,
                            mapping_version=mapping)
    objects = [{"class": "image", "required": [mp.CAP_IMAGE], "capabilities": {mp.CAP_IMAGE: result}}]
    ma.apply_unchecked_rule(objects, policy={"mappingVersion": mapping}, attempt=3, max_attempts=3)
    decision = ma.decide_subject(objects, attempt=3)
    return {**decision, "unchecked": objects[0]["capabilities"][mp.CAP_IMAGE].get("unchecked")}


def decide_video(frames, mapping=mp.MAPPING_VERSION):
    loader = gc.GoogleCredentialLoader({gc.ENV_JSON: json.dumps({"type": "service_account", "client_email": "a",
                                                                 "private_key": "b", "token_uri": "c"})},
                                       from_info=lambda i, s: object(), session_factory=lambda c: VideoSession(frames))
    adapter = safety.VideoIntelligenceAdapter(loader=loader, probe=lambda d, m=None: {"durationMs": None,
                                                                                       "durationUnknown": True})
    store, result = InMemoryScreeningStore(), None
    for _ in range(4):
        result = adapter.screen(b"clip", sha256="c" * 64, owner=1, store=store, mapping_version=mapping)
        if result["status"] != "pending":
            break
    return ma.decide_subject([{"class": "video", "required": [mp.CAP_VIDEO], "capabilities": {mp.CAP_VIDEO: result}}],
                             attempt=3)


class UnansweredScreening(unittest.TestCase):
    def test_incomplete_image_scores_require_review_except_under_2(self):
        for answer in ({}, [], "invalid", {"adult": "UNLIKELY"}, {**CLEAN, "adult": "UNKNOWN"},
                       {**CLEAN, "violence": "unexpected"}, None):
            with self.subTest(answer=answer):
                for mapping in EARLIER:
                    self.assertEqual(decide_image(answer, mapping)["action"], "hold_review")
                now = decide_image(answer)
                self.assertEqual((now["action"], now["unchecked"]["reason"]), ("release", "safesearch_incomplete"))

    def test_image_transport_failures_never_pass_except_under_2(self):
        for response in (Response(500, {}), Response(200, {"responses": []}), Response(200, "garbage"),
                         Response(200, {"responses": [{"error": {"code": 13}}]})):
            with self.subTest(status=response.status_code):
                for mapping in EARLIER:
                    self.assertNotEqual(decide_image(response, mapping)["action"], "release")
                now = decide_image(response)
                self.assertEqual((now["action"], now["unchecked"]["reason"]), ("release", "vision_unanswered"))

    def test_a_vision_setup_failure_never_passes(self):
        for response in (Response(401, {}), Response(403, {"error": {"status": "SERVICE_DISABLED"}})):
            with self.subTest(status=response.status_code):
                self.assertEqual(decide_image(response)["action"], "hold_review")

    def test_incomplete_video_scores_require_review_except_under_2(self):
        # The provider answered nothing usable: never a release on the decision alone (the .2 unchecked rule for a
        # FAILED check lives in apply_unchecked_rule and is proved in unchecked_video_contract).
        for frames in ([], {}, "invalid", [{}], [None]):
            with self.subTest(frames=frames):
                self.assertNotEqual(decide_video(frames)["action"], "release")
        # A complete answer with an UNKNOWN or unrecognised likelihood: review under .1 and launch; under .2 it
        # publishes recorded unchecked (owner decision V-1, 8 Nov 2026: videos follow the image rule).
        for frames in ([{"timeOffset": "0s", "pornographyLikelihood": "UNKNOWN"}],
                       [{"timeOffset": "0s", "pornographyLikelihood": "unexpected"}]):
            with self.subTest(frames=frames):
                for mapping in EARLIER:
                    self.assertNotEqual(decide_video(frames, mapping)["action"], "release")
                self.assertEqual(decide_video(frames)["action"], "release")

    def test_selected_but_unavailable_specialist_cannot_pass(self):
        policy = mp.resolve_policy(("id", "v", {"mediaSafety": {"required": [mp.CAP_KNOWN_IMAGE]}}))
        current = safety.ProviderSet(vision=safety.VisionSafeSearchAdapter("synthetic", transport=Transport(CLEAN)),
                                     specialists=spec.default_specialists({"RORA_PHOTODNA_SUBSCRIPTION_KEY": "x",
                                                                           "RORA_PHOTODNA_ENDPOINT": "y"}))
        assessed = ma.assess_object({"mime": "image/jpeg", "data": IMAGE}, policy=policy, owner=1, store=None,
                                    provider_set=current)
        self.assertEqual(assessed["capabilities"][mp.CAP_KNOWN_IMAGE]["status"], "unavailable_required")
        self.assertEqual(ma.decide_subject([assessed], attempt=3)["action"], "hold_review")

    def test_specialist_requires_explicit_boolean_verdict(self):
        for payload in ({}, {"match": None}, {"match": "false"}, [], None):
            with self.subTest(payload=payload):
                self.assertEqual(spec.normalize_specialist(mp.CAP_KNOWN_IMAGE, payload, provider="x")["status"], "failed")


if __name__ == "__main__":
    os.environ.pop("GOOGLE_VISION_API_KEY", None)
    unittest.main()
