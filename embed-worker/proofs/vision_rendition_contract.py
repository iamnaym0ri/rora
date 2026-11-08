"""suitability.image: bounded renditions, the whole-request budget, every frame. Offline.

    python3 proofs/vision_rendition_contract.py

A fake Vision transport decodes each base64 rendition it receives and answers
from its pixels (a red-dominant frame scores adult VERY_LIKELY), so the proof
can tell which frames were really screened. No network.
"""

import base64
import hashlib
import io
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))

import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import media_rendition as mr  # noqa: E402
import safety_providers as sp  # noqa: E402
import synthetic_media as sm  # noqa: E402
from screening_store import InMemoryScreeningStore  # noqa: E402

CLEAN = {"adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY",
         "spoof": "VERY_UNLIKELY", "medical": "VERY_UNLIKELY"}


class Response:
    def __init__(self, status, payload):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class FakeVision:
    def __init__(self, mode="ok", answer=None):
        self.mode, self.calls, self.answer = mode, [], answer

    def post(self, url, data=None, headers=None, timeout=None):
        body = json.loads(data)
        self.calls.append({"url": url, "headers": dict(headers or {}), "size": len(data),
                           "images": len(body["requests"])})
        if self.mode == "503":
            return Response(503, {"error": {"code": 503, "status": "UNAVAILABLE"}})
        if self.mode == "disabled":
            return Response(403, {"error": {"code": 403, "status": "PERMISSION_DENIED",
                                            "details": [{"reason": "SERVICE_DISABLED"}]}})
        responses = []
        for entry in body["requests"]:
            assert entry["features"] == [{"type": "SAFE_SEARCH_DETECTION", "model": "builtin/stable"}]
            raw = base64.b64decode(entry["image"]["content"])
            if self.mode == "image_error":
                responses.append({"error": {"code": 3, "message": "Bad image data."}})
                continue
            responses.append({"safeSearchAnnotation": (self.answer or self.from_pixels)(raw)})
        return Response(200, {"responses": responses})

    @staticmethod
    def from_pixels(raw):
        from PIL import Image
        image = Image.open(io.BytesIO(raw)).convert("RGB").resize((8, 8))
        raw_pixels = image.tobytes()
        r, g, b = [sum(raw_pixels[i::3]) / 64 for i in range(3)]
        return {**CLEAN, "adult": "VERY_LIKELY"} if r > 200 and g < 60 and b < 60 else dict(CLEAN)


def red_gif(frames, bad_index):
    from PIL import Image
    images = [sm.gradient_frame(64, 64, i + 1) if i != bad_index else Image.new("RGB", (64, 64), (250, 10, 10))
              for i in range(frames)]
    buffer = io.BytesIO()
    images[0].save(buffer, "GIF", save_all=True, append_images=images[1:], duration=80, loop=0)
    return buffer.getvalue()


def vision(transport, **kw):
    return sp.VisionSafeSearchAdapter("AIzaFixtureKey", transport=transport, endpoint="https://vision.invalid/v1/images:annotate", **kw)


def screen(adapter, data, store=None, mapping=mp.MAPPING_VERSION):
    return adapter.screen(data, sha256=hashlib.sha256(data).hexdigest(), owner=42, store=store, mapping_version=mapping)


class Rendition(unittest.TestCase):
    def test_bounded_long_edge_jpeg(self):
        inspection, renditions = mr.render(sm.jpeg(4000, 3000))
        self.assertEqual((inspection.frames_total, len(renditions)), (1, 1))
        self.assertEqual(max(renditions[0].width, renditions[0].height), 2048)
        self.assertTrue(renditions[0].jpeg.startswith(b"\xff\xd8"))

    def test_exif_orientation_is_applied(self):
        _, renditions = mr.render(sm.jpeg_with_orientation(300, 200, 6))
        self.assertEqual((renditions[0].width, renditions[0].height), (200, 300))

    def test_alpha_is_flattened(self):
        from PIL import Image
        buffer = io.BytesIO()
        Image.new("RGBA", (50, 40), (0, 0, 0, 0)).save(buffer, "PNG")
        _, renditions = mr.render(buffer.getvalue())
        self.assertTrue(renditions[0].jpeg.startswith(b"\xff\xd8"))

    def test_a_single_rendition_is_shrunk_to_fit_the_budget(self):
        budget = 512 * 1024
        _, renditions = mr.render(sm.noisy_jpeg(2048, 2048), budget=budget)
        self.assertLessEqual(len(mr.request_body(renditions)), budget)

    def test_batch_size_is_exact_and_batches_respect_budget_and_count(self):
        _, renditions = mr.render(sm.animated_gif(40, size=160), frame_limit=64)
        for subset in (renditions[:1], renditions[:7], renditions):
            self.assertEqual(mr.batch_size(subset), len(mr.request_body(subset)))
        for budget in (40_000, 120_000, 8 * 1024 * 1024):
            batches = mr.plan_batches(renditions, budget=budget)
            self.assertEqual(sum(len(b) for b in batches), 40)
            for batch in batches:
                self.assertLessEqual(len(batch), 16)
                self.assertLessEqual(len(mr.request_body(batch)), budget)

    def test_frames_total_comes_from_the_decoder(self):
        self.assertEqual(mr.inspect_image(sm.animated_gif(5)).frames_total, 5)
        self.assertEqual(mr.inspect_image(sm.animated_webp(7)).frames_total, 7)
        self.assertEqual(mr.inspect_image(sm.jpeg()).frames_total, 1)

    def test_undecodable_and_bomb_inputs_raise(self):
        self.assertRaises(mr.DecodeError, mr.inspect_image, b"not an image at all")
        from PIL import Image
        buffer = io.BytesIO()
        Image.new("1", (9000, 9000)).save(buffer, "PNG")  # 81 MP canvas, tiny file
        self.assertRaises(mr.DecodeError, mr.inspect_image, buffer.getvalue())


class VisionAdapter(unittest.TestCase):
    def test_key_travels_in_the_header_not_the_url(self):
        fake = FakeVision()
        result = screen(vision(fake), sm.jpeg())
        self.assertEqual((result["status"], result["outcome"]), ("completed", "pass"))
        self.assertEqual(fake.calls[0]["headers"]["x-goog-api-key"], "AIzaFixtureKey")
        self.assertNotIn("key=", fake.calls[0]["url"])

    def test_every_animated_frame_is_screened(self):
        fake = FakeVision()
        result = screen(vision(fake), red_gif(9, bad_index=6))
        self.assertEqual((result["status"], result["outcome"], result["reasonCodes"]),
                         ("completed", "refuse", ["adult_policy_violation"]))
        self.assertEqual((result["coverage"]["framesTotal"], result["coverage"]["framesScreened"],
                          result["coverage"]["complete"]), (9, 9, True))

    def test_animated_webp_every_frame(self):
        result = screen(vision(FakeVision()), sm.animated_webp(6))
        self.assertEqual((result["outcome"], result["coverage"]["framesTotal"], result["coverage"]["kind"]),
                         ("pass", 6, "frames"))

    def test_identical_frames_are_screened_once_and_applied_to_all(self):
        fake = FakeVision()
        result = screen(vision(fake), sm.animated_gif(12, distinct=3))
        self.assertEqual((result["coverage"]["framesScreened"], result["coverage"]["providerImages"]), (12, 3))
        self.assertEqual(sum(c["images"] for c in fake.calls), 3)

    def test_over_the_frame_limit_is_held_not_sampled(self):
        fake = FakeVision()
        result = screen(vision(fake, frame_limit=64), sm.animated_gif(70, size=16))
        self.assertEqual((result["status"], result["error"]["code"], result["coverage"]["framesTotal"]),
                         ("failed", "frame_limit_exceeded", 70))
        self.assertEqual(fake.calls, [])
        decision = ma.decide_subject([{"class": "animated_image", "required": [mp.CAP_IMAGE],
                                       "capabilities": {mp.CAP_IMAGE: result}}])
        self.assertEqual((decision["action"], decision["reasonCodes"]), ("hold_review", ["coverage_incomplete"]))

    def test_batches_stay_under_the_request_budget(self):
        fake = FakeVision()
        adapter = vision(fake, budget=60_000)
        result = screen(adapter, sm.animated_gif(30, size=200))
        self.assertEqual(result["outcome"], "pass")
        self.assertGreater(len(fake.calls), 1)
        self.assertTrue(all(c["size"] <= 60_000 and c["images"] <= 16 for c in fake.calls))
        self.assertEqual(adapter.requests_sent, [c["size"] for c in fake.calls])

    def test_decode_failure_is_review_never_pass(self):
        truncated = sm.animated_gif(6)[:200]
        for data in (b"\x00" * 64, truncated):
            result = screen(vision(FakeVision()), data)
            decision = ma.decide_subject([{"class": "image", "required": [mp.CAP_IMAGE],
                                           "capabilities": {mp.CAP_IMAGE: result}}])
            self.assertNotEqual(decision["action"], "release")
            if result["status"] == "failed":
                self.assertEqual(decision["action"], "hold_review")

    def test_service_failures_are_not_content_outcomes(self):
        self.assertEqual(screen(vision(FakeVision("503")), sm.jpeg())["error"]["kind"], "transient")
        disabled = screen(vision(FakeVision("disabled")), sm.jpeg())
        self.assertEqual((disabled["status"], disabled["error"]["code"]), ("unavailable_required", "api_disabled"))
        per_image = screen(vision(FakeVision("image_error")), sm.jpeg())
        self.assertEqual((per_image["status"], per_image["error"]["kind"]), ("failed", "permanent"))
        unconfigured = sp.VisionSafeSearchAdapter("", transport=FakeVision()).screen(
            sm.jpeg(), sha256="0" * 64, owner=1, store=None)
        self.assertEqual(unconfigured["status"], "unavailable_required")

    def test_unknown_bucket_is_an_unchecked_pass_under_2_review_under_1_and_never_stored(self):
        # sfw-2026-11-08.2 (owner decision 8 Nov 2026): an image Vision could not fully check publishes, recorded.
        store = InMemoryScreeningStore()
        fake = FakeVision(answer=lambda raw: {**CLEAN, "racy": "UNKNOWN"})
        result = screen(vision(fake), sm.jpeg(), store)
        self.assertEqual((result["status"], result["outcome"], result["reasonCodes"]), ("completed", "pass", []))
        self.assertEqual(result["unchecked"], {"reason": "safesearch_incomplete", "frames": 1})
        self.assertEqual(store.rows, {})
        before = screen(vision(fake), sm.jpeg(), store, mapping=mp.MAPPING_VERSION_CERTAIN_ONLY)
        self.assertEqual((before["outcome"], before["reasonCodes"]), ("review", ["screening_unavailable"]))
        self.assertEqual(store.rows, {})

    def test_same_owner_reuse_skips_the_provider_and_recomputes_the_decision(self):
        store = InMemoryScreeningStore()
        fake = FakeVision()
        data = sm.jpeg(seed=9)
        first = screen(vision(fake), data, store)
        second = screen(vision(fake), data, store)
        self.assertEqual((first["reused"], second["reused"], len(fake.calls)), (False, True, 1))
        other_owner = vision(fake).screen(data, sha256=hashlib.sha256(data).hexdigest(), owner=43, store=store)
        self.assertFalse(other_owner["reused"])

    def test_general_codes_cannot_carry_child_safety(self):
        fake = FakeVision(answer=lambda raw: {**CLEAN, "adult": "VERY_LIKELY", "racy": "VERY_LIKELY"})
        result = screen(vision(fake), sm.jpeg())
        self.assertEqual(result["reasonCodes"], ["adult_policy_violation"])
        self.assertFalse(set(result["reasonCodes"]) & mp.CHILD_SAFETY_RESTRICTED_CODES)


if __name__ == "__main__":
    unittest.main(verbosity=1)
