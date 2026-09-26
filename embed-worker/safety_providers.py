"""Per-format safety screening, with a switchable CSAM backend.

WHAT THIS IS FOR
────────────────
Three formats, three different products, one decision vocabulary:

    image  → Cloud Vision  SAFE_SEARCH_DETECTION
    video  → Video Intelligence  EXPLICIT_CONTENT_DETECTION
    csam   → a SEPARATE axis, run in addition to the above, whose provider is
             switchable so a dedicated program can replace the interim one by
             changing an environment variable and nothing else.

Every screen returns the same triple — (action, reason_codes, detail) — where
action is one of:

    "remove"  extreme or illegal material. Taken down automatically.
    "review"  uncertain, or the provider could not answer. A human decides.
    "manual"  no provider is configured for this format at all. A human decides,
              and the record says so rather than implying a clean scan.
    "pass"    screened, and nothing found.

"manual" and "pass" are deliberately different values. Collapsing them is the
false-coverage bug this whole module exists to avoid: an unscreened video and a
screened-clean video must never look the same in the record.

THE BYTES NEVER LEAVE BY REFERENCE
──────────────────────────────────
Both classifiers are given the object inline, base64-encoded, rather than a URL
they fetch themselves. Handing Google an `imageUri` or `inputUri` would require
Rora media to be publicly reachable, which is exactly what the private data
plane exists to prevent. The worker already runs inside that network, so it
reads the object and posts the bytes. Reads are streamed under a hard cap so a
hostile URL cannot make the worker buy an unbounded body.

FAILURE IS NOT A PASS
─────────────────────
If a provider errors, times out or returns something unparseable, the result is
"review", never "pass". The previous image path counted an error and moved on,
which meant a Vision outage published everything it touched. An unanswered
question is not a negative answer.

CONFIGURATION
─────────────
    GOOGLE_VISION_API_KEY               images. Absent → images are "manual".
    RORA_SCAN_MAX_INLINE_BYTES          cap on an object read for inline scanning
    GOOGLE_VIDEO_INTELLIGENCE_API_KEY   video.  Absent → video  is "manual".
    RORA_CSAM_PROVIDER                  "derived" (default) | "dedicated"
    RORA_CSAM_ENDPOINT                  dedicated program endpoint
    RORA_CSAM_API_KEY                   dedicated program credential

THE CSAM AXIS, STATED HONESTLY
──────────────────────────────
In "derived" mode this module does NOT detect child sexual abuse material, and
nothing in it should ever be described as doing so. Vision and Video
Intelligence report how likely an image or frame is to be sexual; neither
estimates age, and neither performs hash matching against a known-material
corpus. What "derived" gives is a *suspicion* raised from the strongest sexual
signal the general classifier can produce — which is worth acting on, because
the action is removal plus a child-safety case for a human operator, and that
is exactly the workflow a suspicion should enter.

It will miss material those classifiers do not score as explicit, and it will
raise cases on adult pornography that involves no minor. Both are expected. The
reason code says `csam_suspected_derived` precisely so a reviewer reading a case
knows which of the two they are looking at, and so no report to an external
authority is ever generated from this signal alone.

"dedicated" mode is the real thing: a hash-matching or purpose-built classifier
reached over HTTP. The switch exists so that acquiring that program is a
configuration change, not a rewrite.
"""

from __future__ import annotations

import logging
import os
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)

# Shared with the worker; repeated here so this module imports cleanly on its own.
LIKELIHOOD_SCORE = {
    "UNKNOWN": 0,
    "VERY_UNLIKELY": 1,
    "UNLIKELY": 2,
    "POSSIBLE": 3,
    "LIKELY": 4,
    "VERY_LIKELY": 5,
}

ACTION_PRIORITY = {"pass": 0, "manual": 1, "review": 2, "remove": 3}

#: At or above this, the material is treated as extreme/illegal and removed
#: without a human in the loop. Matches the image thresholds already in
#: production so video does not become quietly stricter or laxer than images.
REMOVE_AT = LIKELIHOOD_SCORE["LIKELY"]
#: At or above this, a human looks at it.
REVIEW_AT = LIKELIHOOD_SCORE["POSSIBLE"]
#: Sexual signal strong enough to raise a child-safety case in derived mode.
CSAM_DERIVED_AT = LIKELIHOOD_SCORE["VERY_LIKELY"]

VISION_ENDPOINT = "https://vision.googleapis.com/v1/images:annotate"
VIDEO_ENDPOINT = "https://videointelligence.googleapis.com/v1/videos:annotate"


def _env(name: str) -> str:
    return os.environ.get(name, "").strip()


def _requests():
    import requests  # imported lazily so the module is importable without it
    return requests


def strongest(a: str, b: str) -> str:
    """The more serious of two actions."""
    return a if ACTION_PRIORITY[a] >= ACTION_PRIORITY[b] else b


# ── capability reporting ─────────────────────────────────────────────────────

def image_screening_available() -> bool:
    return bool(_env("GOOGLE_VISION_API_KEY"))


def video_screening_available() -> bool:
    return bool(_env("GOOGLE_VIDEO_INTELLIGENCE_API_KEY"))


def csam_provider() -> str:
    """`dedicated` only when it is both selected AND actually configured.

    Selecting a provider whose credentials are missing must not silently fall
    back to the weaker one while the configuration claims otherwise, so this
    reports what is genuinely usable and the caller logs the discrepancy.
    """
    choice = (_env("RORA_CSAM_PROVIDER") or "derived").lower()
    if choice == "dedicated":
        if _env("RORA_CSAM_ENDPOINT") and _env("RORA_CSAM_API_KEY"):
            return "dedicated"
        logger.error(
            "RORA_CSAM_PROVIDER=dedicated but endpoint/key are missing; "
            "falling back to derived screening and flagging the gap",
        )
        return "derived_misconfigured"
    return "derived"


def capability_report() -> Dict[str, Any]:
    """What is actually screened right now. For the operator surface."""
    return {
        "image": "vision_safesearch" if image_screening_available() else "manual_review",
        "video": "video_intelligence" if video_screening_available() else "manual_review",
        "csam": csam_provider(),
        "audio": "manual_review",
        "text": "policy_blocklist",
        "note": "csam=derived means a sexual-content suspicion raised from a general "
                "classifier, not child-abuse detection and not hash matching.",
    }


# ── image ────────────────────────────────────────────────────────────────────

#: Vision accepts up to 20 MB of image. Base64 inflates by a third, so the raw
#: cap is set below that and an object over it is a human's problem rather than
#: a silently truncated scan.
MAX_INLINE_BYTES = int(os.environ.get("RORA_SCAN_MAX_INLINE_BYTES", str(12 * 1024 * 1024)))


def _fetch_bytes(url: str, max_bytes: int = MAX_INLINE_BYTES) -> Optional[bytes]:
    """Read the object HERE, so the classifier never needs to reach it.

    Handing Vision an `imageUri` makes Google fetch the URL, which requires the
    media to be publicly reachable — the opposite of the private data plane.
    The worker already sits inside that network, so it fetches the bytes and
    posts them inline instead. Nothing about the object's location leaves.

    Streamed with a hard cap: an attacker-supplied URL must not be able to make
    the worker buy an unbounded body.
    """
    try:
        with _requests().get(url, timeout=20, stream=True) as response:
            response.raise_for_status()
            declared = response.headers.get("Content-Length")
            if declared and int(declared) > max_bytes:
                logger.warning("Object too large to screen inline",
                               extra={"extra": {"bytes": declared, "cap": max_bytes}})
                return None
            buffer = bytearray()
            for chunk in response.iter_content(chunk_size=65536):
                buffer.extend(chunk)
                if len(buffer) > max_bytes:
                    logger.warning("Object exceeded the inline cap while streaming",
                                   extra={"extra": {"cap": max_bytes}})
                    return None
            return bytes(buffer)
    except Exception as exc:  # noqa: BLE001
        logger.error("Could not read object for screening", extra={"extra": {"error": str(exc)}})
        return None


def _vision_safesearch(url: str, key: str) -> Optional[Dict[str, str]]:
    import base64

    raw = _fetch_bytes(url)
    if raw is None:
        return None  # unread is unanswered, and the caller turns that into review
    try:
        response = _requests().post(
            f"{VISION_ENDPOINT}?key={key}",
            json={"requests": [{
                "image": {"content": base64.b64encode(raw).decode("ascii")},
                "features": [{"type": "SAFE_SEARCH_DETECTION"}],
            }]},
            timeout=30,
        )
        response.raise_for_status()
        payload = (response.json().get("responses") or [{}])[0]
        if payload.get("error"):
            logger.error("Vision returned an error payload",
                         extra={"extra": {"error": payload["error"]}})
            return None
        return payload.get("safeSearchAnnotation") or {}
    except Exception as exc:  # noqa: BLE001 - any failure is "unanswered"
        logger.error("Vision SafeSearch call failed", extra={"extra": {"error": str(exc)}})
        return None


def screen_image(url: str) -> Tuple[str, List[str], Dict[str, Any]]:
    key = _env("GOOGLE_VISION_API_KEY")
    if not key:
        return "manual", [], {"provider": "none", "reason": "GOOGLE_VISION_API_KEY not set"}

    annotation = _vision_safesearch(url, key)
    if annotation is None:
        return "review", ["screening_unavailable"], {"provider": "vision_safesearch", "error": True}

    adult = LIKELIHOOD_SCORE.get(annotation.get("adult", "UNKNOWN"), 0)
    violence = LIKELIHOOD_SCORE.get(annotation.get("violence", "UNKNOWN"), 0)
    racy = LIKELIHOOD_SCORE.get(annotation.get("racy", "UNKNOWN"), 0)
    detail = {"provider": "vision_safesearch", "adult": adult, "violence": violence, "racy": racy}

    reasons: List[str] = []
    if adult >= REMOVE_AT:
        reasons.append("adult_policy_violation")
    if violence >= REMOVE_AT:
        reasons.append("credible_threat")
    if reasons:
        return "remove", sorted(set(reasons)), detail

    if adult >= REVIEW_AT or racy >= REMOVE_AT:
        reasons.append("adult_policy_violation")
    if violence >= REVIEW_AT:
        reasons.append("credible_threat")
    if reasons:
        return "review", sorted(set(reasons)), detail

    return "pass", [], detail


# ── video ────────────────────────────────────────────────────────────────────

def _video_explicit_content(url: str, key: str) -> Optional[List[Dict[str, Any]]]:
    """Start an EXPLICIT_CONTENT_DETECTION annotation and return its frames.

    `videos:annotate` is a long-running operation: it returns an operation name
    that has to be polled. The poll loop is bounded — an annotation that has not
    finished by the deadline is an unanswered question, so the caller turns it
    into "review" rather than waiting forever on a worker tick.
    """
    import base64

    requests = _requests()
    # Same reasoning as images: the bytes are read inside the network and posted
    # inline, so Video Intelligence never needs to reach a Rora URL. `inputUri`
    # would only accept a GCS path anyway, which would mean staging every clip
    # in a public-ish bucket to screen it.
    raw = _fetch_bytes(url)
    if raw is None:
        return None
    try:
        started = requests.post(
            f"{VIDEO_ENDPOINT}?key={key}",
            json={"inputContent": base64.b64encode(raw).decode("ascii"),
                  "features": ["EXPLICIT_CONTENT_DETECTION"]},
            timeout=60,
        )
        started.raise_for_status()
        operation = started.json().get("name")
        if not operation:
            return None

        import time
        deadline = time.time() + float(_env("RORA_VIDEO_SCAN_TIMEOUT_SECONDS") or 120)
        poll_url = f"https://videointelligence.googleapis.com/v1/{operation}?key={key}"
        while time.time() < deadline:
            time.sleep(5)
            polled = requests.get(poll_url, timeout=20)
            polled.raise_for_status()
            body = polled.json()
            if body.get("error"):
                logger.error("Video Intelligence operation failed",
                             extra={"extra": {"error": body["error"]}})
                return None
            if body.get("done"):
                results = (body.get("response") or {}).get("annotationResults") or [{}]
                return (results[0].get("explicitAnnotation") or {}).get("frames") or []
        logger.warning("Video Intelligence did not finish before the deadline",
                       extra={"extra": {"url": url}})
        return None
    except Exception as exc:  # noqa: BLE001
        logger.error("Video Intelligence call failed", extra={"extra": {"error": str(exc)}})
        return None


def screen_video(url: str) -> Tuple[str, List[str], Dict[str, Any]]:
    """Default is manual review until a key exists — and it says so."""
    key = _env("GOOGLE_VIDEO_INTELLIGENCE_API_KEY")
    if not key:
        return "manual", [], {
            "provider": "none",
            "reason": "GOOGLE_VIDEO_INTELLIGENCE_API_KEY not set; video goes to human review",
        }

    frames = _video_explicit_content(url, key)
    if frames is None:
        return "review", ["screening_unavailable"], {"provider": "video_intelligence", "error": True}

    # One frame of extreme material condemns the video, so the peak is what
    # matters, not an average over a long clip that is mostly innocuous.
    peak = 0
    for frame in frames:
        peak = max(peak, LIKELIHOOD_SCORE.get(frame.get("pornographyLikelihood", "UNKNOWN"), 0))
    detail = {"provider": "video_intelligence", "frames": len(frames), "peakPornography": peak}

    if peak >= REMOVE_AT:
        return "remove", ["adult_policy_violation"], detail
    if peak >= REVIEW_AT:
        return "review", ["adult_policy_violation"], detail
    return "pass", [], detail


# ── csam, switchable ─────────────────────────────────────────────────────────

def _dedicated_csam(url: str, kind: str) -> Tuple[str, List[str], Dict[str, Any]]:
    endpoint, key = _env("RORA_CSAM_ENDPOINT"), _env("RORA_CSAM_API_KEY")
    try:
        response = _requests().post(
            endpoint,
            json={"url": url, "kind": kind},
            headers={"Authorization": f"Bearer {key}"},
            timeout=30,
        )
        response.raise_for_status()
        body = response.json()
        detail = {"provider": "dedicated", "matched": bool(body.get("match")),
                  "classification": body.get("classification")}
        if body.get("match"):
            return "remove", ["csam_match"], detail
        if body.get("uncertain"):
            return "review", ["csam_uncertain"], detail
        return "pass", [], detail
    except Exception as exc:  # noqa: BLE001
        logger.error("Dedicated CSAM provider call failed", extra={"extra": {"error": str(exc)}})
        # Never a pass. A child-safety screen that cannot run is a human's problem.
        return "review", ["csam_screening_unavailable"], {"provider": "dedicated", "error": True}


def screen_csam(url: str, kind: str, general: Optional[Dict[str, Any]] = None
                ) -> Tuple[str, List[str], Dict[str, Any]]:
    """The CSAM axis. In derived mode it reuses the general classifier's signal.

    `general` is the detail dict from screen_image/screen_video, so derived mode
    costs no extra API call — it reinterprets a score that was already paid for.
    """
    provider = csam_provider()
    if provider == "dedicated":
        return _dedicated_csam(url, kind)

    detail: Dict[str, Any] = {"provider": provider, "derivedFrom": (general or {}).get("provider")}
    if not general or general.get("error"):
        # No usable general signal means the derived axis has nothing to read.
        return "manual", [], {**detail, "reason": "no general classifier result to derive from"}

    peak = max(int(general.get("adult", 0) or 0), int(general.get("peakPornography", 0) or 0))
    detail["peakSexualSignal"] = peak
    if peak >= CSAM_DERIVED_AT:
        # Removal plus a case. The reason code names the derivation so nobody
        # reads this as a child-abuse determination or reports it as one.
        return "remove", ["csam_suspected_derived"], detail
    return "pass", [], detail


# ── one call per object ──────────────────────────────────────────────────────

def screen_media(url: str, kind: str) -> Dict[str, Any]:
    """Screen one object across every axis that applies to it."""
    kind = (kind or "").lower()
    if kind.startswith("video"):
        action, reasons, detail = screen_video(url)
    elif kind.startswith("image") or not kind:
        action, reasons, detail = screen_image(url)
    elif kind.startswith("audio"):
        return {"action": "manual", "reasonCodes": [], "opensChildSafetyCase": False,
                "detail": {"provider": "none", "reason": "no audio classifier in this deployment"}}
    else:
        return {"action": "manual", "reasonCodes": [], "opensChildSafetyCase": False,
                "detail": {"provider": "none", "reason": f"unscreenable kind: {kind}"}}

    csam_action, csam_reasons, csam_detail = screen_csam(url, kind, detail)

    return {
        "action": strongest(action, csam_action),
        "reasonCodes": sorted(set(reasons) | set(csam_reasons)),
        # The one signal the caller must act on beyond visibility: a suspected
        # child-safety matter enters the operator case workflow.
        "opensChildSafetyCase": any(
            r in ("csam_match", "csam_suspected_derived", "csam_uncertain")
            for r in csam_reasons
        ),
        "detail": {"general": detail, "csam": csam_detail},
    }
