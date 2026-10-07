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


    def test_only_a_machine_hold_is_screened(self):
        self.assertTrue(worker.publication_hold_active({"visibility_state": "soft_hidden",
                                                        "decision_state": "pending_review", "actioned_by": None}))
        for state in (None, {}, {"visibility_state": "visible", "decision_state": "clean"},
                      {"visibility_state": "soft_hidden", "decision_state": "pending_review", "actioned_by": "x"},
                      {"visibility_state": "quarantined", "decision_state": "pending_review"}):
            self.assertFalse(worker.publication_hold_active(state), state)

    def test_general_results_cannot_carry_child_safety(self):
        self.assertEqual(worker.sanitize_general_result({"action": "remove", "reasonCodes": ["csam_suspected_derived"],
                                                         "opensChildSafetyCase": True}),
                         {"action": "review", "reasonCodes": ["screening_unavailable"], "opensChildSafetyCase": False})
        mixed = worker.sanitize_general_result({"action": "remove", "reasonCodes": ["adult_policy_violation",
                                                                                    "csam_match"],
                                                "opensChildSafetyCase": True})
        self.assertEqual((mixed["action"], mixed["reasonCodes"], mixed["opensChildSafetyCase"]),
                         ("remove", ["adult_policy_violation"], False))
        for broken in ({}, None, {"action": "approve"}, "pass"):
            self.assertEqual(worker.sanitize_general_result(broken)["action"], "review")

    def test_legacy_records_are_valid_media_safety_results(self):
        import media_result
        policy = worker.media_policy.resolve_policy(("p", "1", {}))
        for action in ("pass", "review", "remove", "manual", "pending"):
            obj = worker.legacy_object({"url": "u", "kind": "image", "sha256": "a" * 64, "mime": "image/png"},
                                       "image", {"action": action, "reasonCodes": [] if action == "pass"
                                                 else ["adult_policy_violation"]}, policy)
            record = worker.legacy_media_safety({"type": "post", "id": "1", "revision": None}, [obj],
                                                {"action": action, "reasonCodes": obj["capabilities"]
                                                 [worker.media_policy.CAP_IMAGE]["reasonCodes"]}, policy, (5, 1), {})
            self.assertEqual(media_result.validate_result(record), [], (action, record["decision"]))


    def test_post_tier_never_publishes_a_relaxation(self):
        mature = {"verse_id": 42, "status": "active", "governance": {"contentTier": "mature"}}
        with patch.dict("os.environ", {"RORA_MATURE_VERSES_ENABLED": "true"}), \
                patch.object(worker, "fetch_authoritative_verse_row", lambda verse_id: mature if str(verse_id) == "42" else None):
            held = worker.post_tier_disposition({"verse_id": "42"}, "remove", ["adult_policy_violation"])
            self.assertEqual((held["action"], held["tier"], held["tierHold"]), ("review", "mature", "mature_distribution_disabled"))
            self.assertEqual(worker.post_tier_disposition({"verse_id": "42"}, "remove", ["csam_match"])["action"], "remove")
            self.assertEqual(worker.post_tier_disposition({"verse_id": "aesthetics"}, "remove",
                                                          ["adult_policy_violation"])["action"], "remove")
            self.assertEqual(worker.post_tier_disposition({"verse_id": "42"}, "pass", [])["action"], "pass")
            self.assertEqual(worker.post_tier_disposition({"verse_id": "42"}, "manual", [])["action"], "manual")
        with patch.dict("os.environ", {"RORA_MATURE_VERSES_ENABLED": ""}):
            off = worker.post_tier_disposition({"verse_id": "42"}, "remove", ["adult_policy_violation"])
            self.assertEqual((off["action"], off["tier"]), ("remove", "standard"))
            self.assertIsNone(worker.fetch_authoritative_verse_row("42"))  # no read while the switch is off


if __name__ == "__main__":
    unittest.main()
