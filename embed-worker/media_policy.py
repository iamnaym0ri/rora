"""The versioned SFW suitability mapping and the shared media-safety vocabulary.

This is the Python mirror of the media-safety reason codes in
`backend-logic/moderationArch/shared/contracts.js` (IMPLEMENTATION-CONTRACTS §2).
Keep the two in step: both sides read the same reason codes, capability names,
statuses and restricted set.

WHAT A MAPPING IS
─────────────────
Google returns likelihood buckets (VERY_UNLIKELY … VERY_LIKELY), not scores.
Rora cannot retrain Google; what Rora owns is the mapping from those buckets to
pass / review / refuse. That mapping is data, versioned, and recorded on every
result, so a later threshold change is a new version rather than an edit that
silently re-judges history.

`sfw-2026-11-08.2` (the default since the PLATFORM-SWEEP 2.2.7 final additions;
owner decisions 8 Nov 2026): the certain-only rules of `.1`, and an image Vision
could not check PUBLISHES instead of going to review.

    adult    == VERY_LIKELY        refuse  adult_policy_violation
    violence == VERY_LIKELY        refuse  violent_imagery
    everything else                pass
    an image with a required
    dimension missing, UNKNOWN or
    unrecognised (no SafeSearch
    answer for it)                 pass    (unless a known dimension refuses);
                                           recorded as `unchecked`
    a video with a missing or
    UNKNOWN dimension              pass    recorded as `unchecked` (owner
                                           decision V-1, 8 Nov 2026: videos
                                           follow the image rule)

A Vision error or timeout on an image (the request, Google's answer, or Google's
per-image error), and a Video Intelligence error or timeout on a video, publish
too, once the normal bounded retries of a transient failure are spent, and for a
video only once every other required check on it (layer one: known-content and
child-safety) has completed clear: `media_assessment.apply_unchecked_rule` records the image
capability as a completed pass with an `unchecked` marker, so the stored result
says plainly that Vision gave no answer. Two failures are NOT an image Vision
could not check, and keep the existing retry-then-hold path: a Vision setup
failure (no key, 401, 403: no image is being checked at all) and Rora's own read
of the file (undecodable, over the frame limit, digest mismatch, unreadable).

`sfw-2026-11-08.1` (resolvable, never deployed as a default; owner decision
8 Nov 2026, "image moderation is too sensitive"): a post is refused, removed or
held ONLY when the answer is certain.

    adult    == VERY_LIKELY        refuse  adult_policy_violation
    violence == VERY_LIKELY        refuse  violent_imagery
    everything else                pass    (no review: adult LIKELY/POSSIBLE,
                                           violence LIKELY/POSSIBLE and racy at
                                           any level publish normally)
    a required dimension missing,
    UNKNOWN or unrecognised        review  screening_unavailable
                                           (unchanged fail-closed rule; unless a
                                           known dimension already refuses)

`sfw-2026-10-06.1` (the launch mapping; still resolvable, so results that name it
and a policy that pins it keep their meaning) preserved the enforcement live on
2026-10-06 and corrected two labels:

    adult    >= LIKELY             refuse  adult_policy_violation
    violence >= LIKELY             refuse  violent_imagery   (was credible_threat)
    adult    == POSSIBLE           review  adult_policy_violation
    racy     >= LIKELY             review  adult_policy_violation
    violence == POSSIBLE           review  violent_imagery   (was credible_threat)
    a required dimension missing,
    UNKNOWN or unrecognised        review  screening_unavailable
                                           (unless a known dimension already refuses)

No mapping touches known-content matching (Arachnid Shield, PhotoDNA,
Cloudflare) or any child-safety rule: those are separate capabilities and codes,
and they stay fail-closed.
The mapping has no age input; minor mode changes distribution, not screening.

THE CHILD-SAFETY BOUNDARY
─────────────────────────
An adult-content likelihood is not a child-safety finding. The previous worker
turned adult VERY_LIKELY into `csam_suspected_derived` plus a child-safety case;
that inference is gone. No general-classifier signal can produce a code in
CHILD_SAFETY_RESTRICTED_CODES — `decide_suitability` cannot express one, and
`assert_general_classifier_codes` is the guard the worker applies to anything a
general classifier hands back. `csam_suspected_derived` survives only as a
legacy code in the restricted/floor lists, so historic holds stay restricted.
"""

from __future__ import annotations

from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

SCHEMA = "rora.media-safety.v1"
#: The launch mapping (kept resolvable).
MAPPING_VERSION_LAUNCH = "sfw-2026-10-06.1"
#: Certain-only (owner decision 8 Nov 2026); kept resolvable.
MAPPING_VERSION_CERTAIN_ONLY = "sfw-2026-11-08.1"
#: The default: certain-only, and an image Vision could not check publishes (owner decisions 8 Nov 2026).
MAPPING_VERSION = "sfw-2026-11-08.2"
#: Owner directives #416/#417 (25 Nov 2026): the media of a direct message whose conversation has a 16-17 (or an
#: unknown-age) participant gets the Vision NUDITY check only: VERY_LIKELY adult is refused; violence and racy are
#: never screened in any DM. (A DM between adults gets no general classifier at all: CSAM matching only.)
MAPPING_VERSION_DM_NUDITY = "sfw-2026-11-25.dm-nudity"
WRITER = "system:media-worker"

LIKELIHOOD_SCORE = {
    "UNKNOWN": 0,
    "VERY_UNLIKELY": 1,
    "UNLIKELY": 2,
    "POSSIBLE": 3,
    "LIKELY": 4,
    "VERY_LIKELY": 5,
}
LIKELIHOODS = tuple(LIKELIHOOD_SCORE)

# ── reason codes (contract §2) ───────────────────────────────────────────────
ADULT_POLICY_VIOLATION = "adult_policy_violation"
VIOLENT_IMAGERY = "violent_imagery"
SCREENING_UNAVAILABLE = "screening_unavailable"
COVERAGE_INCOMPLETE = "coverage_incomplete"
UNSUPPORTED_MEDIA_CLASS = "unsupported_media_class"
REQUIRED_CAPABILITY_UNAVAILABLE = "required_capability_unavailable"
EXTERNAL_MEDIA_UNVERIFIED = "external_media_unverified"

SUITABILITY_REASON_CODES = frozenset({
    ADULT_POLICY_VIOLATION, VIOLENT_IMAGERY, SCREENING_UNAVAILABLE, COVERAGE_INCOMPLETE,
    UNSUPPORTED_MEDIA_CLASS, REQUIRED_CAPABILITY_UNAVAILABLE, EXTERNAL_MEDIA_UNVERIFIED,
})

#: One shared set: worker, queue filters, clear guards and byte withholding.
CHILD_SAFETY_RESTRICTED_CODES = frozenset({
    "csam", "csam_match", "csam_uncertain", "csam_suspected_derived", "child_safety_review_priority",
    # PLATFORM-SWEEP CS-3 (owner, 31 Oct): a member's report of grooming or enticement of a child.
    "child_grooming",
})
#: Never emitted again. Kept so historic holds stay restricted and on the floor.
LEGACY_ONLY_CODES = frozenset({"csam_suspected_derived"})

# ── capabilities ─────────────────────────────────────────────────────────────
CAP_IMAGE = "suitability.image"
CAP_VIDEO = "suitability.video"
CAP_VIDEO_FRAMES = "suitability.video_frames_supplementary"
CAP_KNOWN_IMAGE = "child_safety.known_image"
CAP_KNOWN_VIDEO = "child_safety.known_video"
CAP_PRIORITY = "child_safety.priority"

SUITABILITY_CAPABILITIES = (CAP_IMAGE, CAP_VIDEO)
SPECIALIST_CAPABILITIES = (CAP_KNOWN_IMAGE, CAP_KNOWN_VIDEO, CAP_PRIORITY)
KNOWN_CAPABILITIES = frozenset((CAP_IMAGE, CAP_VIDEO, CAP_VIDEO_FRAMES) + SPECIALIST_CAPABILITIES)

#: The only codes a specialist capability may contribute, once a policy activates it.
SPECIALIST_CODES = {
    CAP_KNOWN_IMAGE: frozenset({"csam_match"}),
    CAP_KNOWN_VIDEO: frozenset({"csam_match"}),
    CAP_PRIORITY: frozenset({"child_safety_review_priority"}),
}

CAPABILITY_STATUSES = ("completed", "pending", "failed", "unavailable_required",
                       "unavailable_not_required", "not_applicable")
SUITABILITY_OUTCOMES = ("pass", "review", "refuse")
CHILD_SAFETY_STATUSES = ("match", "suspicion", "no_match", "unknown", "not_screened")
DECISION_ACTIONS = ("release", "hold_review", "refuse", "retry")

# ── media classes (contract §1) ──────────────────────────────────────────────
MEDIA_CLASSES = ("image", "animated_image", "video", "audio", "pdf", "text", "unknown")
UNSUPPORTED_CLASSES = frozenset({"audio", "pdf", "text", "unknown"})

CAPABILITY_CLASSES = {
    CAP_IMAGE: frozenset({"image", "animated_image"}),
    CAP_VIDEO: frozenset({"video"}),
    CAP_VIDEO_FRAMES: frozenset({"video"}),
    CAP_KNOWN_IMAGE: frozenset({"image", "animated_image"}),
    CAP_KNOWN_VIDEO: frozenset({"video"}),
    CAP_PRIORITY: frozenset({"image", "animated_image"}),
}

#: The launch floor. A policy may add capabilities; it can never remove these,
#: because a policy that dropped `suitability.image` would approve images
#: unscreened — the single fail-open lever the investigation found.
BASE_REQUIRED = (CAP_IMAGE, CAP_VIDEO)

_STILL_IMAGE_MIMES = frozenset({"image/jpeg", "image/png", "image/webp", "image/gif",
                                "image/bmp", "image/heic", "image/heif", "image/avif"})
_VIDEO_MIMES = frozenset({"video/mp4", "video/quicktime", "video/webm", "video/x-m4v"})


def class_for_mime(mime: Optional[str], *, frames_total: Optional[int] = None) -> str:
    """Media class from the authoritative stage MIME, refined by the decoder.

    `frames_total` comes from the decoder, never from a sample count. A GIF or
    WebP with more than one frame is `animated_image`.
    """
    value = str(mime or "").split(";")[0].strip().lower()
    if value.startswith("image/"):
        if frames_total is not None and frames_total > 1:
            return "animated_image"
        return "image"
    if value in _VIDEO_MIMES or value.startswith("video/"):
        return "video"
    if value.startswith("audio/"):
        return "audio"
    if value == "application/pdf":
        return "pdf"
    if value.startswith("text/"):
        return "text"
    return "unknown"


def class_for_kind(kind: Optional[str]) -> str:
    """Legacy queue `media_type` ('image', 'video', 'audio', 'unknown', or a MIME)."""
    value = str(kind or "").strip().lower()
    if "/" in value:
        return class_for_mime(value)
    if value in ("image", "video", "audio", "pdf", "text"):
        return value
    return "unknown"


# ── the mapping ──────────────────────────────────────────────────────────────

#: (dimension, minimum bucket, verdict, reason). Each rule reads one dimension,
#: so deciding per frame and taking the strongest is the same as deciding on
#: the per-dimension peak — except that an UNKNOWN frame stays visible.
MAPPINGS: Dict[str, Dict[str, Any]] = {
    MAPPING_VERSION_DM_NUDITY: {
        # Owner directives #416/#417: nudity only (the certain answer, as everywhere); no violence or racy rule, and
        # the only required dimension is `adult`. A refusal only refuses delivery: the mapping cannot express a
        # child-safety code, a hold or a review.
        "rules": (
            ("adult", "VERY_LIKELY", "refuse", ADULT_POLICY_VIOLATION),
        ),
        "required_dimensions": {"image": ("adult",), "video": ("adult",)},
        "unchecked_passes": ("image", "video"),
    },
    MAPPING_VERSION: {
        # Owner decisions 8 Nov 2026: refuse only a certain answer; nothing is held for review on a likelihood;
        # an image Vision could not check publishes (`unchecked_passes`).
        "rules": (
            ("adult", "VERY_LIKELY", "refuse", ADULT_POLICY_VIOLATION),
            ("violence", "VERY_LIKELY", "refuse", VIOLENT_IMAGERY),
        ),
        "required_dimensions": {"image": ("adult", "racy", "violence"), "video": ("adult",)},
        # Owner decision V-1 (8 Nov 2026): videos follow the image rule (never deployed before V-1).
        "unchecked_passes": ("image", "video"),
    },
    MAPPING_VERSION_CERTAIN_ONLY: {
        # Owner decision 8 Nov 2026: refuse only a certain answer; nothing is held for review on a likelihood.
        "rules": (
            ("adult", "VERY_LIKELY", "refuse", ADULT_POLICY_VIOLATION),
            ("violence", "VERY_LIKELY", "refuse", VIOLENT_IMAGERY),
        ),
        "required_dimensions": {"image": ("adult", "racy", "violence"), "video": ("adult",)},
    },
    MAPPING_VERSION_LAUNCH: {
        "rules": (
            ("adult", "LIKELY", "refuse", ADULT_POLICY_VIOLATION),
            ("violence", "LIKELY", "refuse", VIOLENT_IMAGERY),
            ("adult", "POSSIBLE", "review", ADULT_POLICY_VIOLATION),
            ("racy", "LIKELY", "review", ADULT_POLICY_VIOLATION),
            ("violence", "POSSIBLE", "review", VIOLENT_IMAGERY),
        ),
        # Video Intelligence EXPLICIT_CONTENT_DETECTION reports one dimension
        # (pornographyLikelihood), carried here as `adult`. It has no violence
        # or racy coverage; that is a stated limit, not a pass.
        "required_dimensions": {"image": ("adult", "racy", "violence"), "video": ("adult",)},
    },
}

VERDICT_RANK = {"pass": 0, "review": 1, "refuse": 2}


def dm_nudity_policy(policy: Mapping[str, Any]) -> Dict[str, Any]:
    """The policy a DM with a 16-17 or unknown-age participant is screened under (#416/#417): the same policy with
    the nudity-only mapping, so every capability result and the stored admission record which mapping decided."""
    return {**(policy or {}), "mappingVersion": MAPPING_VERSION_DM_NUDITY}


def known_mapping(mapping_version: Optional[str]) -> bool:
    return mapping_version in MAPPINGS


def unchecked_image_passes(mapping_version: Optional[str]) -> bool:
    """True when this mapping publishes an image Vision could not check (sfw-2026-11-08.2)."""
    return unchecked_passes(mapping_version, "image")


def unchecked_passes(mapping_version: Optional[str], modality: str) -> bool:
    """True when this mapping publishes this modality unchecked (sfw-2026-11-08.2: images, and videos by V-1)."""
    return known_mapping(mapping_version) and modality in MAPPINGS[mapping_version].get("unchecked_passes", ())


def decide_suitability(signals: Mapping[str, Any], mapping_version: str = MAPPING_VERSION) -> Dict[str, Any]:
    """Pure: likelihood buckets in, pass / review / refuse out.

    `signals` is `{"modality": "image"|"video", "adult": bucket, "racy": bucket,
    "violence": bucket}`; video needs only `adult`. Nothing outside the mapping
    table can change the answer, and nothing in it can produce a child-safety
    code.
    """
    if not known_mapping(mapping_version):
        # A policy naming a mapping this worker does not have cannot be applied,
        # and an unapplied mapping is not a pass.
        return {"verdict": "review", "reasonCodes": [SCREENING_UNAVAILABLE],
                "mappingVersion": mapping_version, "mappingKnown": False}
    mapping = MAPPINGS[mapping_version]
    if not isinstance(signals, Mapping):
        return {"verdict": "review", "reasonCodes": [SCREENING_UNAVAILABLE],
                "mappingVersion": mapping_version, "mappingKnown": True}
    modality = signals.get("modality") or "image"
    required = mapping["required_dimensions"].get(modality)
    if required is None:
        return {"verdict": "review", "reasonCodes": [SCREENING_UNAVAILABLE],
                "mappingVersion": mapping_version, "mappingKnown": True}

    scores: Dict[str, int] = {}
    incomplete = False
    for dimension in required:
        value = signals.get(dimension)
        if not isinstance(value, str) or value not in LIKELIHOOD_SCORE or value == "UNKNOWN":
            incomplete = True
            continue
        scores[dimension] = LIKELIHOOD_SCORE[value]

    found: Dict[str, set] = {"refuse": set(), "review": set()}
    for dimension, minimum, verdict, reason in mapping["rules"]:
        if dimension in scores and scores[dimension] >= LIKELIHOOD_SCORE[minimum]:
            found[verdict].add(reason)

    unchecked_passes = incomplete and modality in mapping.get("unchecked_passes", ())
    if found["refuse"]:
        verdict, reasons = "refuse", found["refuse"]
    elif incomplete and not unchecked_passes:
        verdict, reasons = "review", found["review"] | {SCREENING_UNAVAILABLE}
    elif found["review"]:
        verdict, reasons = "review", found["review"]
    else:
        verdict, reasons = "pass", set()
    codes = sorted(reasons)
    assert not set(codes) & CHILD_SAFETY_RESTRICTED_CODES  # the mapping cannot express one
    decision = {"verdict": verdict, "reasonCodes": codes, "mappingVersion": mapping_version, "mappingKnown": True}
    if unchecked_passes and verdict == "pass":
        # sfw-2026-11-08.2: published without a full answer; the record says so.
        decision["unchecked"] = True
    return decision


def combine_suitability(decisions: Iterable[Mapping[str, Any]]) -> Dict[str, Any]:
    """The strongest verdict wins; reasons are those at the winning level."""
    verdict, reasons = "pass", set()
    for decision in decisions:
        candidate = decision.get("verdict", "review")
        if candidate not in VERDICT_RANK:
            candidate = "review"
        codes = set(decision.get("reasonCodes") or [])
        if VERDICT_RANK[candidate] > VERDICT_RANK[verdict]:
            verdict, reasons = candidate, codes
        elif candidate == verdict:
            reasons |= codes
    return {"verdict": verdict, "reasonCodes": sorted(reasons)}


def assert_general_classifier_codes(codes: Iterable[str]) -> Tuple[List[str], List[str]]:
    """Split a general classifier's codes into (allowed, dropped-restricted).

    The worker calls this on anything a general classifier returns. A dropped
    code is logged by the caller and never reaches a subject, case or report.
    """
    allowed, dropped = [], []
    for code in codes or []:
        (dropped if code in CHILD_SAFETY_RESTRICTED_CODES else allowed).append(code)
    return allowed, dropped


# ── the active policy ────────────────────────────────────────────────────────

def resolve_policy(row: Optional[Sequence[Any]]) -> Dict[str, Any]:
    """Interpret one `moderation_policy_versions` row (id, version, policy_config).

    `policy_config.mediaSafety = {mappingVersion, required}` is optional. With no
    block the launch defaults apply. `required` can only ADD to BASE_REQUIRED.
    A required capability this worker does not know is kept as `unknownRequired`
    and holds every subject, because the policy demands a check nobody runs.
    """
    if not row:
        return {"active": False, "versionId": None, "version": None, "mappingVersion": MAPPING_VERSION,
                "required": list(BASE_REQUIRED), "unknownRequired": [], "configured": False}
    version_id, version, config = row[0], row[1], row[2]
    config = config if isinstance(config, dict) else {}
    block = config.get("mediaSafety") if isinstance(config.get("mediaSafety"), dict) else {}
    mapping = block.get("mappingVersion")
    mapping = mapping if isinstance(mapping, str) and mapping.strip() else MAPPING_VERSION
    listed = block.get("required") if isinstance(block.get("required"), list) else []
    listed = [c for c in listed if isinstance(c, str)]
    required = sorted(set(BASE_REQUIRED) | {c for c in listed if c in KNOWN_CAPABILITIES and c != CAP_VIDEO_FRAMES})
    unknown = sorted({c for c in listed if c not in KNOWN_CAPABILITIES})
    return {"active": True, "versionId": str(version_id) if version_id is not None else None,
            "version": str(version) if version is not None else None, "mappingVersion": mapping,
            "required": required, "unknownRequired": unknown, "configured": bool(block)}


ACTIVE_POLICY_SQL = """
SELECT id::text, version, policy_config
  FROM public.moderation_policy_versions
 WHERE is_active
 LIMIT 2
"""


def read_active_policy(cur) -> Dict[str, Any]:
    """The active policy, or an inactive placeholder that can never release."""
    cur.execute(ACTIVE_POLICY_SQL)
    rows = cur.fetchall() or []
    return resolve_policy(rows[0] if len(rows) == 1 else None)


def required_for_class(media_class: str, policy: Mapping[str, Any]) -> List[str]:
    """The capabilities that must complete for one object of this class."""
    if media_class in UNSUPPORTED_CLASSES:
        return []
    return sorted(cap for cap in policy.get("required") or BASE_REQUIRED
                  if media_class in CAPABILITY_CLASSES.get(cap, ()))


def active_specialist_codes(active_capabilities: Iterable[str]) -> frozenset:
    """Restricted codes whose case handoff the worker may retry.

    Only codes from specialist capabilities a policy has actually activated. At
    launch none are active, so a legacy `csam_suspected_derived` hold is left
    exactly as it is: no new case, no retry loop.
    """
    codes = set()
    for capability in active_capabilities:
        codes |= SPECIALIST_CODES.get(capability, frozenset())
    return frozenset(codes)
