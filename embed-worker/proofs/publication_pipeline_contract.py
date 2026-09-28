"""Focused worker regressions; SQL/PostgREST acceptance is a separate proof."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import rora_embed_worker as worker


class PublicationPipeline(unittest.TestCase):
    def test_main_and_verse_formats(self):
        self.assertEqual(worker.extract_screenable_media({"visualMedia": [
            "https://fixture.invalid/a.jpg", "https://fixture.invalid/b.mp4"]}), [
                ("https://fixture.invalid/a.jpg", "image"),
                ("https://fixture.invalid/b.mp4", "video")])
        self.assertEqual(worker.extract_screenable_media([
            {"url": "https://fixture.invalid/no-extension", "type": "audio"}]), [
                ("https://fixture.invalid/no-extension", "audio")])

    def test_malformed_attachment_is_not_silently_clean(self):
        self.assertEqual(worker.extract_screenable_media([{}]), [("", "unknown")])

    def test_release_without_complete_source_proof_refuses(self):
        class Cursor:
            rowcount = 1
            def execute(self, *args):
                raise AssertionError("unproven release must not write")
        self.assertFalse(worker.release_publication_hold(Cursor(), 1))


if __name__ == "__main__":
    unittest.main()
