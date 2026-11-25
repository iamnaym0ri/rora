"""media_policy: the versioned SFW mappings, exhaustively, offline.

    python3 proofs/media_policy_contract.py

* sfw-2026-11-08.2 (the default; owner decisions 8 Nov 2026): certain-only, and
  an image Vision could not check publishes (`UncheckedPasses`): every image and
  video combination against its own oracle, the `unchecked` record, and the
  owner's table row by row (launch → .1 → .2).
* sfw-2026-11-08.1 (certain-only, still resolvable): every image and video
  combination against its own oracle, named explicitly (`CertainOnly`).
* sfw-2026-10-06.1 (the launch mapping, still resolvable): the checks below run
  with that version named explicitly, so a result or policy that names it keeps
  its meaning.

* Every bucket combination for images (adult × racy × violence, including
  UNKNOWN, missing and unrecognised values) and for video, against an
  independent oracle written from the rubric.
* The mapping preserves the enforcement that was live on 2026-10-06: for every
  fully-known combination the verdict equals the old `screen_image` /
  `screen_video` action; only the violence label changed (credible_threat →
  violent_imagery).
* Invariant: no general-classifier input — enumerated or random — produces a
  child-safety code. The old adult VERY_LIKELY ⇒ csam_suspected_derived path is gone.
* Policy resolution: floor capabilities cannot be removed, unknown capabilities
  hold, an absent policy is inactive, no specialist code is active at launch.
"""

import itertools
import os
import random
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import media_policy as mp  # noqa: E402

VALUES = ("UNKNOWN", "VERY_UNLIKELY", "UNLIKELY", "POSSIBLE", "LIKELY", "VERY_LIKELY", None, "bogus")
SCORE = {"VERY_UNLIKELY": 1, "UNLIKELY": 2, "POSSIBLE": 3, "LIKELY": 4, "VERY_LIKELY": 5}


def oracle(adult, racy, violence, modality="image"):
    dims = {"adult": adult} if modality == "video" else {"adult": adult, "racy": racy, "violence": violence}
    known = {k: SCORE[v] for k, v in dims.items() if v in SCORE}
    unknown = len(known) < len(dims)
    refuse = set()
    if known.get("adult", 0) >= 4:
        refuse.add("adult_policy_violation")
    if known.get("violence", 0) >= 4:
        refuse.add("violent_imagery")
    if refuse:
        return "refuse", sorted(refuse)
    review = set()
    if known.get("adult", 0) == 3 or known.get("racy", 0) >= 4:
        review.add("adult_policy_violation")
    if known.get("violence", 0) == 3:
        review.add("violent_imagery")
    if unknown:
        return "review", sorted(review | {"screening_unavailable"})
    if review:
        return "review", sorted(review)
    return "pass", []


def old_screen_image(adult, racy, violence):
    """The live decision before this change (safety_providers.screen_image @ HEAD)."""
    a, v, r = SCORE[adult], SCORE[violence], SCORE[racy]
    if a >= 4 or v >= 4:
        return "refuse"
    if a >= 3 or r >= 4 or v >= 3:
        return "review"
    return "pass"


LAUNCH = mp.MAPPING_VERSION_LAUNCH
CERTAIN = mp.MAPPING_VERSION_CERTAIN_ONLY


def certain_oracle(adult, racy, violence, modality="image"):
    """Owner decision 8 Nov 2026: refuse only VERY_LIKELY adult or violence; nothing is held on a likelihood."""
    dims = {"adult": adult} if modality == "video" else {"adult": adult, "racy": racy, "violence": violence}
    known = {k: SCORE[v] for k, v in dims.items() if v in SCORE}
    refuse = set()
    if known.get("adult", 0) == 5:
        refuse.add("adult_policy_violation")
    if known.get("violence", 0) == 5:
        refuse.add("violent_imagery")
    if refuse:
        return "refuse", sorted(refuse)
    if len(known) < len(dims):  # the fail-closed rule for a missing or unanswered dimension is unchanged
        return "review", ["screening_unavailable"]
    return "pass", []


def unchecked_oracle(adult, racy, violence, modality="image"):
    """Owner decisions 8 Nov 2026 (sfw-2026-11-08.2): certain-only, and an image Vision could not check publishes.

    Returns (verdict, reasonCodes, unchecked)."""
    dims = {"adult": adult} if modality == "video" else {"adult": adult, "racy": racy, "violence": violence}
    known = {k: SCORE[v] for k, v in dims.items() if v in SCORE}
    refuse = set()
    if known.get("adult", 0) == 5:
        refuse.add("adult_policy_violation")
    if known.get("violence", 0) == 5:
        refuse.add("violent_imagery")
    if refuse:
        return "refuse", sorted(refuse), False
    if len(known) < len(dims):
        # No (full) answer: publish, recorded as unchecked (images; videos too by owner decision V-1, 8 Nov 2026).
        return "pass", [], True
    return "pass", [], False


class UncheckedPasses(unittest.TestCase):
    """sfw-2026-11-08.2, the default."""

    def test_it_is_the_default_and_the_earlier_mappings_stay_resolvable(self):
        self.assertEqual(mp.MAPPING_VERSION, "sfw-2026-11-08.2")
        self.assertEqual(CERTAIN, "sfw-2026-11-08.1")
        self.assertTrue(mp.known_mapping(LAUNCH) and mp.known_mapping(CERTAIN))
        self.assertEqual(mp.resolve_policy(None)["mappingVersion"], "sfw-2026-11-08.2")
        for pinned in (LAUNCH, CERTAIN):
            self.assertEqual(mp.resolve_policy(("id", "2", {"mediaSafety": {"mappingVersion": pinned}}))["mappingVersion"],
                             pinned)
        # #416/#417: the DM nudity-only mapping publishes an unchecked image the same way.
        self.assertEqual([v for v in mp.MAPPINGS if mp.unchecked_image_passes(v)], ["sfw-2026-11-25.dm-nudity", "sfw-2026-11-08.2"])
        self.assertFalse(mp.unchecked_image_passes("sfw-2099-01-01.9"))
        self.assertFalse(mp.unchecked_image_passes(None))

    def test_the_likelihood_rules_equal_certain_only(self):
        self.assertEqual(mp.MAPPINGS[mp.MAPPING_VERSION]["rules"], mp.MAPPINGS[CERTAIN]["rules"])
        self.assertEqual(mp.MAPPINGS[mp.MAPPING_VERSION]["required_dimensions"], mp.MAPPINGS[CERTAIN]["required_dimensions"])

    def test_every_image_combination_matches_the_oracle(self):
        count = 0
        for adult, racy, violence in itertools.product(VALUES, repeat=3):
            signals = {"modality": "image"}
            for key, value in (("adult", adult), ("racy", racy), ("violence", violence)):
                if value is not None:
                    signals[key] = value
            got = mp.decide_suitability(signals)
            verdict, codes, unchecked = unchecked_oracle(adult, racy, violence)
            self.assertEqual((got["verdict"], got["reasonCodes"]), (verdict, codes), (adult, racy, violence))
            self.assertEqual(got.get("unchecked") is True, unchecked, (adult, racy, violence))
            self.assertEqual(got["mappingVersion"], "sfw-2026-11-08.2")
            self.assertNotEqual(got["verdict"], "review", "nothing on an image goes to review")
            count += 1
        self.assertEqual(count, 512)

    def test_every_video_combination_follows_the_image_rule(self):
        # Owner decision V-1 (8 Nov 2026): a certain result refuses; an uncertain one (UNKNOWN, missing, unrecognised,
        # LIKELY or lower) publishes, an incomplete answer recorded unchecked. .1 keeps its review for incomplete.
        self.assertEqual([v for v in mp.MAPPINGS if mp.unchecked_passes(v, "video")], ["sfw-2026-11-25.dm-nudity", "sfw-2026-11-08.2"])
        for adult in VALUES:
            got = mp.decide_suitability({"modality": "video", "adult": adult})
            verdict, codes, unchecked = unchecked_oracle(adult, None, None, "video")
            self.assertEqual((got["verdict"], got["reasonCodes"]), (verdict, codes), adult)
            self.assertEqual(got.get("unchecked") is True, unchecked, adult)
            self.assertNotEqual(got["verdict"], "review", adult)
            before = mp.decide_suitability({"modality": "video", "adult": adult}, CERTAIN)
            if adult in SCORE:  # a complete answer decides exactly as .1
                self.assertEqual((got["verdict"], got["reasonCodes"]), (before["verdict"], before["reasonCodes"]), adult)
            else:
                self.assertEqual((before["verdict"], got["verdict"]), ("review", "pass"), adult)

    def test_the_owner_table_row_by_row(self):
        # (dimension, likelihood) -> (launch, .1, .2); the other dimensions VERY_UNLIKELY. None = the dimension is absent.
        table = {
            ("adult", "VERY_LIKELY"): ("refuse", "refuse", "refuse"),
            ("adult", "LIKELY"): ("refuse", "pass", "pass"),
            ("adult", "POSSIBLE"): ("review", "pass", "pass"),
            ("adult", "UNLIKELY"): ("pass", "pass", "pass"),
            ("adult", "VERY_UNLIKELY"): ("pass", "pass", "pass"),
            ("violence", "VERY_LIKELY"): ("refuse", "refuse", "refuse"),
            ("violence", "LIKELY"): ("refuse", "pass", "pass"),
            ("violence", "POSSIBLE"): ("review", "pass", "pass"),
            ("violence", "UNLIKELY"): ("pass", "pass", "pass"),
            ("racy", "VERY_LIKELY"): ("review", "pass", "pass"),
            ("racy", "LIKELY"): ("review", "pass", "pass"),
            ("racy", "POSSIBLE"): ("pass", "pass", "pass"),
            ("adult", "UNKNOWN"): ("review", "review", "pass"),
            ("violence", "UNKNOWN"): ("review", "review", "pass"),
            ("racy", "UNKNOWN"): ("review", "review", "pass"),
            ("adult", None): ("review", "review", "pass"),
            ("racy", "bogus"): ("review", "review", "pass"),
        }
        for (dimension, likelihood), expected in table.items():
            signals = {"modality": "image", "adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY",
                       dimension: likelihood}
            if likelihood is None:
                del signals[dimension]
            got = tuple(mp.decide_suitability(signals, version)["verdict"] for version in (LAUNCH, CERTAIN, mp.MAPPING_VERSION))
            self.assertEqual(got, expected, (dimension, likelihood))
        no_answer = {"modality": "image"}  # Vision answered without a safeSearchAnnotation
        self.assertEqual([mp.decide_suitability(no_answer, v)["verdict"] for v in (LAUNCH, CERTAIN, mp.MAPPING_VERSION)],
                         ["review", "review", "pass"])
        self.assertIs(mp.decide_suitability(no_answer)["unchecked"], True)
        for likelihood, expected in {"VERY_LIKELY": ("refuse", "refuse", "refuse"), "LIKELY": ("refuse", "pass", "pass"),
                                     "POSSIBLE": ("review", "pass", "pass"),
                                     "UNKNOWN": ("review", "review", "pass"),  # V-1: videos follow the image rule
                                     None: ("review", "review", "pass")}.items():
            got = tuple(mp.decide_suitability({"modality": "video", "adult": likelihood}, version)["verdict"]
                        for version in (LAUNCH, CERTAIN, mp.MAPPING_VERSION))
            self.assertEqual(got, expected, ("video", likelihood))

    def test_a_certain_answer_still_refuses_beside_an_unknown_one(self):
        for dims in ({"adult": "VERY_LIKELY", "violence": "UNKNOWN"}, {"violence": "VERY_LIKELY"},
                     {"adult": "VERY_LIKELY", "racy": "bogus", "violence": "VERY_LIKELY"}):
            got = mp.decide_suitability({"modality": "image", **dims})
            self.assertEqual(got["verdict"], "refuse", dims)
            self.assertNotIn("unchecked", got)

    def test_malformed_input_is_still_review(self):
        # Not a Vision answer at all: a caller bug or an unsupported modality.
        for signals in (None, [], "x", {"modality": "audio"}):
            self.assertEqual(mp.decide_suitability(signals)["verdict"], "review", signals)
        self.assertEqual(mp.decide_suitability({"modality": "image", "adult": "VERY_UNLIKELY"}, "sfw-2099-01-01.9")["verdict"],
                         "review")


class CertainOnly(unittest.TestCase):
    """sfw-2026-11-08.1, named explicitly (certain-only; resolvable)."""

    def test_every_image_combination_matches_the_certain_only_oracle(self):
        count = 0
        for adult, racy, violence in itertools.product(VALUES, repeat=3):
            signals = {"modality": "image"}
            for key, value in (("adult", adult), ("racy", racy), ("violence", violence)):
                if value is not None:
                    signals[key] = value
            got = mp.decide_suitability(signals, CERTAIN)
            self.assertEqual((got["verdict"], got["reasonCodes"]), certain_oracle(adult, racy, violence),
                             (adult, racy, violence))
            self.assertEqual(got["mappingVersion"], "sfw-2026-11-08.1")
            count += 1
        self.assertEqual(count, 512)

    def test_every_video_combination_matches_the_certain_only_oracle(self):
        for adult in VALUES:
            got = mp.decide_suitability({"modality": "video", "adult": adult}, CERTAIN)
            self.assertEqual((got["verdict"], got["reasonCodes"]), certain_oracle(adult, None, None, "video"), adult)

    def test_the_owner_table_row_by_row(self):
        # (dimension, likelihood) -> (launch action, new action); the other dimensions VERY_UNLIKELY.
        table = {
            ("adult", "VERY_LIKELY"): ("refuse", "refuse"),
            ("adult", "LIKELY"): ("refuse", "pass"),
            ("adult", "POSSIBLE"): ("review", "pass"),
            ("adult", "UNLIKELY"): ("pass", "pass"),
            ("adult", "VERY_UNLIKELY"): ("pass", "pass"),
            ("violence", "VERY_LIKELY"): ("refuse", "refuse"),
            ("violence", "LIKELY"): ("refuse", "pass"),
            ("violence", "POSSIBLE"): ("review", "pass"),
            ("violence", "UNLIKELY"): ("pass", "pass"),
            ("racy", "VERY_LIKELY"): ("review", "pass"),
            ("racy", "LIKELY"): ("review", "pass"),
            ("racy", "POSSIBLE"): ("pass", "pass"),
            ("adult", "UNKNOWN"): ("review", "review"),
            ("violence", "UNKNOWN"): ("review", "review"),
            ("racy", "UNKNOWN"): ("review", "review"),
        }
        for (dimension, likelihood), (before, after) in table.items():
            signals = {"modality": "image", "adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY",
                       dimension: likelihood}
            self.assertEqual(mp.decide_suitability(signals, LAUNCH)["verdict"], before, (dimension, likelihood, "launch"))
            self.assertEqual(mp.decide_suitability(signals, CERTAIN)["verdict"], after, (dimension, likelihood, "certain-only"))
        for likelihood, (before, after) in {"VERY_LIKELY": ("refuse", "refuse"), "LIKELY": ("refuse", "pass"),
                                            "POSSIBLE": ("review", "pass"), "UNKNOWN": ("review", "review")}.items():
            self.assertEqual(mp.decide_suitability({"modality": "video", "adult": likelihood}, LAUNCH)["verdict"], before)
            self.assertEqual(mp.decide_suitability({"modality": "video", "adult": likelihood}, CERTAIN)["verdict"], after)

    def test_racy_never_acts_and_certain_wins_over_unknown(self):
        for racy in ("POSSIBLE", "LIKELY", "VERY_LIKELY"):
            got = mp.decide_suitability({"modality": "image", "adult": "LIKELY", "racy": racy, "violence": "LIKELY"}, CERTAIN)
            self.assertEqual((got["verdict"], got["reasonCodes"]), ("pass", []))
        got = mp.decide_suitability({"modality": "image", "adult": "VERY_LIKELY", "violence": "UNKNOWN"}, CERTAIN)
        self.assertEqual((got["verdict"], got["reasonCodes"]), ("refuse", ["adult_policy_violation"]))


class Mapping(unittest.TestCase):
    """sfw-2026-10-06.1, named explicitly (the launch mapping)."""

    def test_every_image_combination_matches_the_oracle(self):
        count = 0
        for adult, racy, violence in itertools.product(VALUES, repeat=3):
            signals = {"modality": "image"}
            for key, value in (("adult", adult), ("racy", racy), ("violence", violence)):
                if value is not None:
                    signals[key] = value
            got = mp.decide_suitability(signals, LAUNCH)
            self.assertEqual((got["verdict"], got["reasonCodes"]), oracle(adult, racy, violence),
                             (adult, racy, violence))
            count += 1
        self.assertEqual(count, 512)

    def test_every_video_combination_matches_the_oracle(self):
        for adult in VALUES:
            got = mp.decide_suitability({"modality": "video", "adult": adult}, LAUNCH)
            self.assertEqual((got["verdict"], got["reasonCodes"]), oracle(adult, None, None, "video"), adult)

    def test_current_enforcement_is_preserved(self):
        known = [v for v in VALUES if v in SCORE]
        for adult, racy, violence in itertools.product(known, repeat=3):
            got = mp.decide_suitability({"modality": "image", "adult": adult, "racy": racy, "violence": violence}, LAUNCH)
            self.assertEqual(got["verdict"], old_screen_image(adult, racy, violence), (adult, racy, violence))
            self.assertNotIn("credible_threat", got["reasonCodes"])
        for adult in known:  # old screen_video: peak >= LIKELY remove, >= POSSIBLE review
            got = mp.decide_suitability({"modality": "video", "adult": adult}, LAUNCH)
            expected = "refuse" if SCORE[adult] >= 4 else "review" if SCORE[adult] >= 3 else "pass"
            self.assertEqual(got["verdict"], expected)

    def test_violence_uses_the_imagery_code(self):
        got = mp.decide_suitability({"modality": "image", "adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY",
                                     "violence": "VERY_LIKELY"}, LAUNCH)
        self.assertEqual(got, {"verdict": "refuse", "reasonCodes": ["violent_imagery"],
                               "mappingVersion": LAUNCH, "mappingKnown": True})

    def test_unknown_mapping_version_is_never_a_pass(self):
        got = mp.decide_suitability({"modality": "image", "adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY",
                                     "violence": "VERY_UNLIKELY"}, "sfw-2099-01-01.9")
        self.assertEqual((got["verdict"], got["mappingKnown"]), ("review", False))

    def test_malformed_signals_are_review(self):
        for signals in (None, [], "x", {"modality": "audio"}, {}):
            self.assertEqual(mp.decide_suitability(signals, LAUNCH)["verdict"], "review", signals)


class ChildSafetyBoundary(unittest.TestCase):
    def test_no_general_signal_yields_a_restricted_code(self):
        for version, modality in itertools.product(mp.MAPPINGS, ("image", "video")):
            for adult, racy, violence in itertools.product(VALUES, repeat=3):
                got = mp.decide_suitability({"modality": modality, "adult": adult, "racy": racy,
                                             "violence": violence}, version)
                self.assertFalse(set(got["reasonCodes"]) & mp.CHILD_SAFETY_RESTRICTED_CODES)
        rng = random.Random(20261006)
        for _ in range(5000):
            signals = {k: rng.choice(VALUES + ("LIKELY ", 3, [], {})) for k in ("adult", "racy", "violence",
                                                                             "spoof", "medical")}
            signals["modality"] = rng.choice(("image", "video", None, "x"))
            got = mp.decide_suitability(signals)
            self.assertFalse(set(got["reasonCodes"]) & mp.CHILD_SAFETY_RESTRICTED_CODES)
            self.assertTrue(set(got["reasonCodes"]) <= mp.SUITABILITY_REASON_CODES)

    def test_adult_very_likely_is_an_adult_refusal_not_csam(self):
        got = mp.decide_suitability({"modality": "image", "adult": "VERY_LIKELY", "racy": "VERY_LIKELY",
                                     "violence": "VERY_UNLIKELY"})
        self.assertEqual(got["reasonCodes"], ["adult_policy_violation"])

    def test_the_guard_drops_restricted_codes(self):
        allowed, dropped = mp.assert_general_classifier_codes(["adult_policy_violation", "csam_suspected_derived",
                                                               "csam_match"])
        self.assertEqual((allowed, sorted(dropped)), (["adult_policy_violation"],
                                                       ["csam_match", "csam_suspected_derived"]))

    def test_the_restricted_set_is_the_contract_set(self):
        # PLATFORM-SWEEP CS-3 (owner, 31 Oct): a member's child_grooming report is restricted too (migration 18).
        self.assertEqual(mp.CHILD_SAFETY_RESTRICTED_CODES, {"csam", "csam_match", "csam_uncertain",
                                                            "csam_suspected_derived", "child_safety_review_priority",
                                                            "child_grooming"})
        self.assertIn("csam_suspected_derived", mp.LEGACY_ONLY_CODES)

    def test_combine_takes_the_strongest(self):
        self.assertEqual(mp.combine_suitability([{"verdict": "pass", "reasonCodes": []},
                                                 {"verdict": "review", "reasonCodes": ["violent_imagery"]},
                                                 {"verdict": "refuse", "reasonCodes": ["adult_policy_violation"]}]),
                         {"verdict": "refuse", "reasonCodes": ["adult_policy_violation"]})
        self.assertEqual(mp.combine_suitability([])["verdict"], "pass")


class Policy(unittest.TestCase):
    def test_no_active_policy_is_inactive_with_launch_defaults(self):
        policy = mp.resolve_policy(None)
        self.assertFalse(policy["active"])
        self.assertEqual(policy["required"], [mp.CAP_IMAGE, mp.CAP_VIDEO])

    def test_policy_without_a_block_uses_defaults_and_records_identity(self):
        policy = mp.resolve_policy(("6f1c0000-0000-4000-8000-000000000001", "1.1.0", {"classifiers": {}}))
        self.assertEqual((policy["active"], policy["version"], policy["mappingVersion"], policy["required"]),
                         (True, "1.1.0", mp.MAPPING_VERSION, [mp.CAP_IMAGE, mp.CAP_VIDEO]))

    def test_a_policy_cannot_remove_the_floor(self):
        policy = mp.resolve_policy(("id", "2", {"mediaSafety": {"required": [], "mappingVersion": "sfw-x"}}))
        self.assertEqual(policy["required"], [mp.CAP_IMAGE, mp.CAP_VIDEO])
        self.assertEqual(policy["mappingVersion"], "sfw-x")

    def test_a_policy_may_add_specialists_and_unknowns_are_kept(self):
        policy = mp.resolve_policy(("id", "2", {"mediaSafety": {"required": [mp.CAP_KNOWN_IMAGE, "vendor.future"]}}))
        self.assertIn(mp.CAP_KNOWN_IMAGE, policy["required"])
        self.assertEqual(policy["unknownRequired"], ["vendor.future"])

    def test_required_per_class(self):
        policy = mp.resolve_policy(("id", "2", {"mediaSafety": {"required": [mp.CAP_KNOWN_VIDEO]}}))
        self.assertEqual(mp.required_for_class("video", policy), [mp.CAP_KNOWN_VIDEO, mp.CAP_VIDEO])
        self.assertEqual(mp.required_for_class("animated_image", policy), [mp.CAP_IMAGE])
        for unsupported in ("audio", "pdf", "text", "unknown"):
            self.assertEqual(mp.required_for_class(unsupported, policy), [])

    def test_no_specialist_code_is_active_at_launch(self):
        self.assertEqual(mp.active_specialist_codes([]), frozenset())
        self.assertEqual(mp.active_specialist_codes([mp.CAP_KNOWN_IMAGE]), frozenset({"csam_match"}))

    def test_classes_from_mime_and_decoder(self):
        self.assertEqual(mp.class_for_mime("image/gif", frames_total=1), "image")
        self.assertEqual(mp.class_for_mime("image/webp", frames_total=7), "animated_image")
        self.assertEqual(mp.class_for_mime("video/quicktime"), "video")
        self.assertEqual(mp.class_for_mime("audio/mpeg"), "audio")
        self.assertEqual(mp.class_for_mime("application/pdf"), "pdf")
        self.assertEqual(mp.class_for_mime("text/plain"), "text")
        self.assertEqual(mp.class_for_mime("application/octet-stream"), "unknown")


if __name__ == "__main__":
    unittest.main(verbosity=1)
