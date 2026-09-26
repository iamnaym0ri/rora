"""Mirror of backend-logic/moderationArch/moderation/verseContentTier.js.

THAT FILE IS THE AUTHORITY. This exists because the decision is applied in two
places — the Node publication gate at insert, and this worker when a scan comes
back — and a worker that had to call the backend to ask "may this Verse host
adult material" would be a network round trip inside a scan loop.

Keep the two in step. The constants and the three rules below are deliberately
small so that staying in step is cheap:

  * the floor removes regardless of tier
  * a verdict mixing a floor code with a relaxable one still removes
  * `manual` never becomes `pass`

`proofs/content_tier_contract.py` asserts the same cases as the Node contract
test, in the same order, so a divergence shows up as a failing proof on one
side rather than as different behaviour in production.
"""

import os
from typing import Any, Dict, List, Optional

STANDARD = "standard"
MATURE = "mature"

FLOOR_REASON_CODES = (
    "csam_match",
    "csam_suspected_derived",
    "csam_uncertain",
    "non_consensual_sexual_content",
    "extreme_gore",
    "illegal_content",
)

TIER_RELAXABLE = ("adult_policy_violation",)


def mature_verses_enabled() -> bool:
    return os.environ.get("RORA_MATURE_VERSES_ENABLED", "").strip().lower() == "true"


def resolve_tier(governance: Optional[Dict[str, Any]]) -> str:
    """STANDARD for everything while the switch is off, whatever the Verse stores."""
    if not mature_verses_enabled():
        return STANDARD
    stored = str((governance or {}).get("contentTier") or "").strip().lower()
    return MATURE if stored == MATURE else STANDARD


def is_floor_violation(reason_codes: List[str]) -> bool:
    return any(code in FLOOR_REASON_CODES for code in reason_codes)


def apply_tier(scan_action: str, reason_codes: List[str], tier: str = STANDARD) -> Dict[str, Any]:
    codes = list(reason_codes or [])
    if is_floor_violation(codes):
        return {"action": "remove", "floor": True, "reasonCodes": codes}

    if tier != MATURE:
        return {"action": scan_action, "floor": False, "reasonCodes": codes}

    relaxable = bool(codes) and all(c in TIER_RELAXABLE for c in codes)
    if scan_action in ("remove", "review") and relaxable:
        return {"action": "pass", "floor": False, "reasonCodes": codes, "relaxedBy": MATURE}
    return {"action": scan_action, "floor": False, "reasonCodes": codes}
