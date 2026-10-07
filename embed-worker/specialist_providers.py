"""Specialist child-safety capabilities: interfaces now, vendor protocols later.

    child_safety.known_image   PhotoDNA            images
    child_safety.known_video   Google CSAI Match   video
    child_safety.priority      Content Safety API  images (prioritisation, never a clearance)

What exists: the capability names, the normalized result, the credential hooks
(environment variable NAMES only), the staged activation check, and mock
adapters for contract tests. What does not exist, on purpose: any vendor
endpoint, SDK, fingerprinter or request format. Those come from each vendor's
private documentation after approval; inventing them would produce a module
that looks finished and is not. `screen()` on a real adapter raises
`NotImplementedError('vendor protocol pending access')`.

ACTIVATION IS STAGED AND CAN ONLY MAKE THINGS STRICTER
──────────────────────────────────────────────────────
A capability the active policy does not require is `unavailable_not_required`:
recorded, never shown as a pass, never blocking. A capability the policy DOES
require but that cannot run — no credentials, or no vendor protocol yet — is
`unavailable_required`, and the item stays held for a person. Nothing here can
release anything: a `no_match` adds nothing, a routine priority band is
`unknown` (never "cleared"), and only a `match` or `suspicion` changes the
outcome, always toward refusal or restricted review.

A general classifier never produces these results. Only an activated specialist
adapter can, and none is activatable in this build.
"""

from __future__ import annotations

import os
from typing import Any, Dict, Mapping, Optional, Sequence

import media_policy as mp

VENDOR_PROTOCOL_PENDING = "vendor protocol pending access"


class SpecialistAdapter:
    capability: str = ""
    vendor: str = ""
    credential_env: Sequence[str] = ()
    #: False until the vendor's protocol is implemented from its own documentation.
    protocol_available: bool = False

    def __init__(self, env: Optional[Mapping[str, str]] = None):
        self._env = env if env is not None else os.environ

    def configured(self) -> bool:
        return bool(self.credential_env) and all(str(self._env.get(name) or "").strip()
                                                 for name in self.credential_env)

    def activation(self, policy: Mapping[str, Any]) -> Dict[str, Any]:
        """Whether this capability runs for the given policy, and why not."""
        required = self.capability in (policy.get("required") or [])
        if not required:
            return {"active": False, "status": "unavailable_not_required", "reason": "not_activated_by_policy"}
        if not self.configured():
            return {"active": False, "status": "unavailable_required", "reason": "credentials_missing"}
        if not self.protocol_available:
            return {"active": False, "status": "unavailable_required", "reason": "vendor_protocol_pending_access"}
        return {"active": True, "status": "pending", "reason": None}

    def describe(self, policy: Optional[Mapping[str, Any]] = None) -> Dict[str, Any]:
        """Non-secret: names of the variables, never their values."""
        state = self.activation(policy or {"required": []})
        return {"vendor": self.vendor, "credentialEnv": list(self.credential_env),
                "credentialsPresent": self.configured(), "protocol": "available" if self.protocol_available
                else "pending_vendor_access", "status": state["status"], "reason": state["reason"]}

    def screen(self, data: bytes, *, sha256: str, mime: str) -> Dict[str, Any]:
        raise NotImplementedError(VENDOR_PROTOCOL_PENDING)


class PhotoDnaAdapter(SpecialistAdapter):
    capability = mp.CAP_KNOWN_IMAGE
    vendor = "microsoft.photodna"
    credential_env = ("RORA_PHOTODNA_SUBSCRIPTION_KEY", "RORA_PHOTODNA_ENDPOINT")


class CsaiMatchAdapter(SpecialistAdapter):
    capability = mp.CAP_KNOWN_VIDEO
    vendor = "google.csai_match"
    credential_env = ("RORA_CSAI_MATCH_CREDENTIALS_FILE",)


class ContentSafetyApiAdapter(SpecialistAdapter):
    capability = mp.CAP_PRIORITY
    vendor = "google.content_safety_api"
    credential_env = ("RORA_CONTENT_SAFETY_API_KEY",)


def default_specialists(env: Optional[Mapping[str, str]] = None) -> Dict[str, SpecialistAdapter]:
    return {adapter.capability: adapter for adapter in
            (PhotoDnaAdapter(env), CsaiMatchAdapter(env), ContentSafetyApiAdapter(env))}


def normalize_specialist(capability: str, raw: Any, *, provider: str) -> Dict[str, Any]:
    """Vendor-neutral answer → capability result. Malformed is `failed`, never a pass.

    Accepted shapes (what a future adapter must return):
      known-match:  {"match": bool}
      priority:     {"priority": "high" | "routine"}
    """
    base = {"provider": provider, "model": None}
    if capability in (mp.CAP_KNOWN_IMAGE, mp.CAP_KNOWN_VIDEO):
        if not isinstance(raw, dict) or not isinstance(raw.get("match"), bool):
            return {**base, "status": "failed", "error": {"kind": "transient", "code": "malformed_specialist_answer"}}
        if raw["match"]:
            return {**base, "status": "completed", "childSafety": "match", "reasonCodes": ["csam_match"]}
        return {**base, "status": "completed", "childSafety": "no_match", "reasonCodes": []}
    if capability == mp.CAP_PRIORITY:
        band = raw.get("priority") if isinstance(raw, dict) else None
        if band == "high":
            return {**base, "status": "completed", "childSafety": "suspicion",
                    "reasonCodes": ["child_safety_review_priority"]}
        if band == "routine":
            # A routine band is not a clearance: it is "unknown", and adds nothing.
            return {**base, "status": "completed", "childSafety": "unknown", "reasonCodes": []}
        return {**base, "status": "failed", "error": {"kind": "transient", "code": "malformed_specialist_answer"}}
    return {**base, "status": "failed", "error": {"kind": "permanent", "code": "unknown_capability"}}


class MockSpecialistAdapter(SpecialistAdapter):
    """Contract tests only. Never registered by the worker itself."""

    protocol_available = True

    def __init__(self, capability: str, answer: Any, *, configured: bool = True, raises: bool = False):
        super().__init__({})
        self.capability = capability
        self.vendor = f"mock.{capability}"
        self.credential_env = ("RORA_MOCK_SPECIALIST_KEY",)
        self._configured = configured
        self.answer = answer
        self.raises = raises
        self.calls = 0

    def configured(self) -> bool:
        return self._configured

    def screen(self, data, *, sha256, mime):
        self.calls += 1
        if self.raises:
            raise RuntimeError("mock specialist outage")
        return self.answer
