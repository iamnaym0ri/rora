"""Unanswered provider checks must never approve content. No network or DB."""

import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import safety_providers as safety


class UnansweredScreening(unittest.TestCase):
    def setUp(self):
        self.environment = patch.dict(os.environ, {
            "GOOGLE_VISION_API_KEY": "synthetic",
            "GOOGLE_VIDEO_INTELLIGENCE_API_KEY": "synthetic",
            "RORA_CSAM_PROVIDER": "derived",
            "RORA_CSAM_ENDPOINT": "",
            "RORA_CSAM_API_KEY": "",
        })
        self.environment.start()
        self.addCleanup(self.environment.stop)

    def test_incomplete_image_scores_require_review(self):
        clean = {"adult": "VERY_UNLIKELY", "violence": "UNLIKELY", "racy": "UNLIKELY"}
        for result in ({}, [], "invalid", {"adult": "UNLIKELY"},
                       {**clean, "adult": "UNKNOWN"}, {**clean, "violence": "unexpected"}):
            with self.subTest(result=result), patch.object(safety, "_vision_safesearch", return_value=result):
                self.assertEqual(safety.screen_media("https://fixture.invalid/image", "image")["action"], "review")

    def test_incomplete_video_scores_require_review(self):
        for result in ([], {}, "invalid", [{}], [None],
                       [{"pornographyLikelihood": "UNKNOWN"}],
                       [{"pornographyLikelihood": "unexpected"}]):
            with self.subTest(result=result), patch.object(safety, "_video_explicit_content", return_value=result):
                self.assertEqual(safety.screen_media("https://fixture.invalid/video", "video")["action"], "review")

    def test_selected_but_unavailable_dedicated_provider_cannot_pass(self):
        with patch.dict(os.environ, {"RORA_CSAM_PROVIDER": "dedicated"}), patch.object(
            safety, "_vision_safesearch", return_value={
                "adult": "UNLIKELY", "violence": "UNLIKELY", "racy": "UNLIKELY",
            },
        ):
            self.assertEqual(safety.screen_media("https://fixture.invalid/image", "image")["action"], "review")

    def test_dedicated_provider_requires_explicit_boolean_verdict(self):
        class Response:
            def raise_for_status(self):
                pass

            def json(self):
                return self.payload

        class Transport:
            def post(self, *args, **kwargs):
                return response

        response = Response()
        for payload in ({}, {"match": None}, {"match": "false"},
                        {"match": False, "uncertain": "false"}, []):
            response.payload = payload
            with self.subTest(payload=payload), patch.object(safety, "_requests", return_value=Transport()):
                self.assertEqual(safety._dedicated_csam("https://fixture.invalid/image", "image")[0], "review")


if __name__ == "__main__":
    unittest.main()
