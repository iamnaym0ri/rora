"""Mirror of backend-logic/moderationArch/moderation/verseContentTier.js.

THAT FILE IS THE AUTHORITY. This exists because the decision is applied in two
places — the Node publication gate at insert, and this worker when a scan comes
back — and a worker that had to call the backend to ask "may this Verse host
adult material" would be a network round trip inside a scan loop.

Keep the two in step. The rules mirrored here:

  * the floor removes regardless of tier
  * a restricted child-safety code is never relaxed: it goes to restricted
    review (or stays removed), in every tier
  * a verdict mixing a floor code with a relaxable one still removes
  * a MATURE relaxation is `classify_mature` — an upward classification —
    NEVER `pass`; the SFW launch holds it for review (mature distribution is
    disabled everywhere)
  * `manual` never becomes anything but `manual`
  * the tier comes only from the AUTHORITATIVE Verse row for the content's own
    numeric verse id; anything else is STANDARD, which relaxes nothing

`proofs/content_tier_contract.py` asserts the Node contract cases in the same
order AND runs both implementations over the same input grid (through node),
so a divergence fails a proof rather than showing up in production.
"""

import json
import os
from typing import Any, Dict, List, Mapping, Optional

from media_policy import CHILD_SAFETY_RESTRICTED_CODES

STANDARD = "standard"
MATURE = "mature"

PASS = "pass"
REVIEW = "review"
REMOVE = "remove"
MANUAL = "manual"
CLASSIFY_MATURE = "classify_mature"

FLOOR_REASON_CODES = (
    "csam_match",
    "csam_suspected_derived",
    "csam_uncertain",
    "non_consensual_sexual_content",
    "extreme_gore",
    "illegal_content",
)

TIER_RELAXABLE = ("adult_policy_violation",)

MATURE_CAPABLE_SURFACES = ("verse_post",)
ALWAYS_SFW_SURFACES = (
    "main_post", "main_dm", "look_into_dm", "verse_dm", "verse_chat", "channel_hub",
    "user_profile", "verse_profile", "board_cover", "verse_visual", "verse_resource",
    "discovery", "search", "comment",
)

_MAX_SAFE_INTEGER = 2 ** 53 - 1


def _env(env: Optional[Mapping[str, str]]) -> Mapping[str, str]:
    return os.environ if env is None else env


def mature_verses_enabled(env: Optional[Mapping[str, str]] = None) -> bool:
    return str(_env(env).get("RORA_MATURE_VERSES_ENABLED", "") or "").strip().lower() == "true"


def mature_distribution_enabled(env: Optional[Mapping[str, str]] = None) -> bool:
    """Disabled everywhere at launch, whatever the tier switch says."""
    return False


def resolve_tier(governance: Optional[Dict[str, Any]], env: Optional[Mapping[str, str]] = None) -> str:
    """STANDARD for everything while the switch is off, whatever the Verse stores."""
    if not mature_verses_enabled(env):
        return STANDARD
    stored = str(((governance or {}) if isinstance(governance, dict) else {}).get("contentTier") or "").strip().lower()
    return MATURE if stored == MATURE else STANDARD


def positive_verse_id(value: Any) -> Optional[int]:
    """Number(value) in JS terms, accepted only as a positive safe integer; booleans refused."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        number = float(value)
    elif isinstance(value, float):
        number = value
    elif isinstance(value, str):
        text = value.strip()
        if not text:
            return None  # JS: Number("") and Number("  ") are 0, which is not positive
        try:
            number = float(text)
        except ValueError:
            return None
    else:
        return None
    if number != number or not number.is_integer() or not 0 < number <= _MAX_SAFE_INTEGER:
        return None
    return int(number)


def resolve_authoritative_tier(content_verse_id: Any = None, verse_row: Optional[Dict[str, Any]] = None,
                               env: Optional[Mapping[str, str]] = None) -> str:
    """The tier from the content's own numeric verse id and THAT Verse's row only.

    A missing id, a slug, a row for a different Verse, an inactive Verse or a
    client-supplied governance blob is STANDARD. STANDARD relaxes nothing, so a
    missing answer can only be stricter.
    """
    verse_id = positive_verse_id(content_verse_id)
    if verse_id is None or not isinstance(verse_row, dict):
        return STANDARD
    if positive_verse_id(verse_row.get("verse_id")) != verse_id:
        return STANDARD
    if str(verse_row.get("status") or "active").lower() != "active":
        return STANDARD
    return resolve_tier(verse_row.get("governance"), env)


def _js_string(value: Any) -> str:
    """String(value ?? "") for the JSON values a reason-code column can hold."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, float):
        return str(int(value)) if value.is_integer() else repr(value)
    if isinstance(value, dict):
        return "[object Object]"
    if isinstance(value, list):
        return ",".join(_js_string(item) for item in value)
    return str(value)


def reason_code_list(value: Any) -> List[str]:
    """Mirror of contracts.js reasonCodeList: any stored jsonb shape → clean strings."""
    codes = value
    if isinstance(codes, str):
        try:
            codes = json.loads(codes)
        except ValueError:
            codes = [codes]
    if not isinstance(codes, list):
        return []
    out = []
    for code in codes:
        text = _js_string(code).strip()
        if text:
            out.append(text)
    return out


def is_floor_violation(reason_codes: Any) -> bool:
    return any(code in FLOOR_REASON_CODES for code in reason_code_list(reason_codes))


def is_restricted_child_safety(reason_codes: Any) -> bool:
    return any(code in CHILD_SAFETY_RESTRICTED_CODES for code in reason_code_list(reason_codes))


def apply_tier(scan_action: str, reason_codes: Any, tier: str = STANDARD) -> Dict[str, Any]:
    codes = reason_code_list(reason_codes)
    if is_floor_violation(codes):
        return {"action": REMOVE, "floor": True, "reasonCodes": codes}
    if is_restricted_child_safety(codes):
        action = REMOVE if scan_action == REMOVE else REVIEW
        return {"action": action, "floor": False, "restricted": True, "reasonCodes": codes}

    if tier != MATURE:
        return {"action": scan_action, "floor": False, "reasonCodes": codes}

    relaxable = bool(codes) and all(c in TIER_RELAXABLE for c in codes)
    if scan_action in (REMOVE, REVIEW) and relaxable:
        return {"action": CLASSIFY_MATURE, "floor": False, "reasonCodes": codes, "relaxedBy": MATURE}
    return {"action": scan_action, "floor": False, "reasonCodes": codes}


def launch_disposition(tier_result: Optional[Dict[str, Any]], distribution_enabled: Optional[bool] = None) -> Dict[str, Any]:
    """What the SFW-only launch does with a tier verdict. Only a screener `pass` publishes."""
    if distribution_enabled is None:
        distribution_enabled = mature_distribution_enabled()
    action = (tier_result or {}).get("action") if isinstance(tier_result, dict) else None
    if action == PASS:
        return {"action": PASS, "publish": True}
    if action == REMOVE:
        return {"action": REMOVE, "publish": False}
    if action == CLASSIFY_MATURE:
        if distribution_enabled:
            return {"action": CLASSIFY_MATURE, "publish": False, "classification": "mature", "audienceGate": True}
        return {"action": REVIEW, "publish": False, "reason": "mature_distribution_disabled"}
    return {"action": MANUAL if action == MANUAL else REVIEW, "publish": False}


def evaluate_mature_eligibility(suitability: Optional[Dict[str, Any]] = None,
                                child_safety: Optional[Dict[str, Any]] = None,
                                audience: Optional[Dict[str, Any]] = None,
                                env: Optional[Mapping[str, str]] = None,
                                distribution_enabled: Optional[bool] = None) -> Dict[str, Any]:
    """Suitability, child safety and audience, answered separately; restricted wins over all."""
    suitability = suitability if suitability is not None else {"verdict": "review", "reasonCodes": []}
    child_safety = child_safety if child_safety is not None else {"status": "not_screened", "restrictedReview": False}
    audience = audience if audience is not None else {}
    if distribution_enabled is None:
        distribution_enabled = mature_distribution_enabled(env)
    surface = str(audience.get("surface") or "")
    tier = MATURE if audience.get("tier") == MATURE and mature_verses_enabled(env) else STANDARD
    codes = reason_code_list(suitability.get("reasonCodes"))
    restricted = (child_safety.get("restrictedReview") is True
                  or str(child_safety.get("status") or "") in ("match", "suspicion")
                  or is_restricted_child_safety(codes))
    eligibility = audience.get("viewerEligibility") if isinstance(audience.get("viewerEligibility"), dict) else {}
    axes = {
        "suitability": {"verdict": suitability.get("verdict") or "review", "reasonCodes": codes},
        "childSafety": {"status": child_safety.get("status") or "not_screened", "restricted": restricted},
        "audience": {"surface": surface, "tier": tier, "matureCapableSurface": surface in MATURE_CAPABLE_SURFACES,
                     "viewerMayViewMature": eligibility.get("mayViewMature") is True,
                     "viewerOptedIn": audience.get("websiteOptIn") is True},
    }

    def answer(distribute, as_, reason):
        return {"axes": axes, "distribute": distribute, "as": as_, "reason": reason}

    if restricted:
        return answer(False, None, "child_safety_restricted")
    adult_only = bool(codes) and all(c in TIER_RELAXABLE for c in codes)
    if is_floor_violation(codes) or (suitability.get("verdict") == "refuse" and not adult_only):
        return answer(False, None, "suitability_refused")
    if suitability.get("verdict") == "pass" and not codes:
        return answer(True, "general", None)
    if not adult_only:
        return answer(False, None, "suitability_review")
    if not axes["audience"]["matureCapableSurface"]:
        return answer(False, None, "sfw_surface")
    if tier != MATURE:
        return answer(False, None, "standard_tier")
    if not distribution_enabled:
        return answer(False, None, "mature_distribution_disabled")
    if not axes["audience"]["viewerMayViewMature"] or not axes["audience"]["viewerOptedIn"]:
        return answer(False, "mature", "audience_ineligible")
    return answer(True, "mature", None)
