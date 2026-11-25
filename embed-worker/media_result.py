"""The normalized result `rora.media-safety.v1` (contract §2): builder and validator.

Written to `moderation_media_jobs.result` and passed to
`media_safety_apply_automated_decision_v1`, which stores it in
`media_admissions.assessment`. The validator is what the proofs run against
every result the worker produces; the database function performs its own checks.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Dict, Iterable, List, Mapping, Optional

import media_policy as mp

_STATUS_RANK = {"unavailable_required": 5, "failed": 4, "pending": 3, "completed": 2,
                "unavailable_not_required": 1, "not_applicable": 0}
_HEX64 = re.compile(r"^[0-9a-f]{64}$")
_CHILD_RANK = {"not_screened": 0, "no_match": 1, "unknown": 1, "suspicion": 2, "match": 3}
TIMING_KEYS = ("enqueuedAt", "claimedAt", "workerBootAt", "fetchMs", "normalizeMs",
               "providerSubmitMs", "providerWaitMs", "applyMs")


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def iso(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, timezone.utc).isoformat().replace("+00:00", "Z")
    if isinstance(value, datetime):
        value = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    return str(value)


def aggregate_capabilities(objects: Iterable[Mapping[str, Any]]) -> Dict[str, Any]:
    """One entry per capability across all objects. `completed` only if every object completed it."""
    grouped: Dict[str, List[Mapping[str, Any]]] = {}
    for obj in objects:
        for capability, result in (obj.get("capabilities") or {}).items():
            grouped.setdefault(capability, []).append(result)
    out: Dict[str, Any] = {}
    for capability, results in grouped.items():
        status = max((r.get("status", "failed") for r in results), key=lambda s: _STATUS_RANK.get(s, 4))
        outcomes = [r.get("outcome") for r in results if r.get("status") == "completed" and r.get("outcome")]
        outcome = None
        if outcomes:
            outcome = max(outcomes, key=lambda o: mp.VERDICT_RANK.get(o, 1))
        coverages = [r.get("coverage") for r in results]
        refs = [r.get("operationRef") for r in results if r.get("operationRef")]
        entry = {
            "status": status,
            "outcome": outcome if status == "completed" or outcome in ("refuse", "review") else None,
            "provider": next((r.get("provider") for r in results if r.get("provider")), None),
            "model": next((r.get("model") for r in results if r.get("model")), None),
            "coverage": coverages[0] if len(coverages) == 1 else {
                "kind": "multi", "objects": coverages,
                "complete": all(isinstance(c, dict) and c.get("complete") is True for c in coverages)},
            "operationRef": refs[0] if len(refs) == 1 else (refs or None),
            "reasonCodes": sorted({code for r in results for code in r.get("reasonCodes") or []}),
            "startedAt": min((r.get("startedAt") for r in results if r.get("startedAt")), default=None),
            "completedAt": max((r.get("completedAt") for r in results if r.get("completedAt")), default=None)
            if status == "completed" else None,
            "attempt": max((r.get("attempt") or 1 for r in results), default=1),
        }
        findings = [r.get("childSafety") for r in results if r.get("childSafety")]
        if findings:
            entry["childSafety"] = max(findings, key=lambda f: _CHILD_RANK.get(f, 0))
        errors = [r.get("error") for r in results if r.get("error")]
        if errors:
            entry["error"] = errors[0]
        reasons = [r.get("reason") for r in results if r.get("reason")]
        if reasons:
            entry["reason"] = reasons[0]
        unchecked = [r.get("unchecked") for r in results if isinstance(r.get("unchecked"), dict)]
        if unchecked:
            # sfw-2026-11-08.2: how many objects published without a (full) Vision answer, and the first reason.
            entry["unchecked"] = {**unchecked[0], "objects": len(unchecked)}
        not_screened = [r.get("notScreened") for r in results if isinstance(r.get("notScreened"), dict)]
        if not_screened:
            # Owner decision 25 Nov 2026: how many objects of an adults-only DM the classifier was not given, and why.
            entry["notScreened"] = {**not_screened[0], "objects": len(not_screened)}
        partial = [r.get("partial") for r in results if isinstance(r.get("partial"), dict)]
        if partial:
            # iMac #2269: how many objects were refused on a refusal Vision returned beside a failure.
            entry["partial"] = {**partial[0], "objects": len(partial)}
        if status in ("unavailable_not_required", "not_applicable") and "reason" not in entry:
            entry["reason"] = "not_activated_by_policy" if capability in mp.SPECIALIST_CAPABILITIES else None
        out[capability] = entry
    return out


def build_result(*, subject: Mapping[str, Any], objects: List[Mapping[str, Any]], policy: Mapping[str, Any],
                 decision: Mapping[str, Any], timings: Mapping[str, Any], job_id: Optional[int],
                 legacy: Optional[Mapping[str, Any]] = None) -> Dict[str, Any]:
    required = sorted({cap for obj in objects for cap in obj.get("required") or []})
    result = {
        "schema": mp.SCHEMA,
        "subject": {"type": str(subject.get("type")), "id": str(subject.get("id")),
                    "revision": subject.get("revision")},
        "objects": [{"objectId": obj.get("objectId"), "sha256": obj.get("sha256"), "mime": obj.get("mime"),
                     "bytes": obj.get("bytes"), "class": obj.get("class"),
                     "capabilities": obj.get("capabilities") or {},
                     **({"providerGifL1": True} if obj.get("providerGifL1") is True else {}),
                     **({"coveredByParts": obj["covered"]} if obj.get("covered") else {}),
                     **({"partOf": obj["partOf"]} if obj.get("partOf") else {})} for obj in objects],
        "policy": {"versionId": policy.get("versionId"), "version": policy.get("version"),
                   "mappingVersion": policy.get("mappingVersion") or mp.MAPPING_VERSION, "required": required},
        "capabilities": aggregate_capabilities(objects),
        "suitability": dict(decision.get("suitability") or {"verdict": "review", "reasonCodes": []}),
        "childSafety": dict(decision.get("childSafety") or {"status": "not_screened", "restrictedReview": False,
                                                              "caseReference": None}),
        "decision": {"action": decision["action"], "complete": bool(decision.get("complete")),
                     "writer": mp.WRITER, "jobId": job_id, "decidedAt": iso_now(),
                     "reasonCodes": list(decision.get("reasonCodes") or [])},
        "timings": {key: timings.get(key) for key in TIMING_KEYS},
    }
    if decision.get("exhausted") is True:
        # PLATFORM-SWEEP 20 (CS-6 G2): the retries ran out; the writer may end a message as 'failed'.
        result["decision"]["exhausted"] = True
    if decision.get("retryAfterSeconds") is not None:
        result["decision"]["retryAfterSeconds"] = decision["retryAfterSeconds"]
        result["decision"]["retryKind"] = decision.get("retryKind")
    if legacy is not None:
        result["legacy"] = dict(legacy)
    return result


def _covered_in_result(obj: Any, objects: List[Any]) -> bool:
    """A PDF/audio object decided by its scanned parts (PLATFORM-SWEEP 15): marked coveredByParts n, with
    at least n distinct image parts of it (partOf = its sha256) in the same result."""
    if not isinstance(obj, Mapping) or obj.get("class") not in ("pdf", "audio"):
        return False
    count, parent = obj.get("coveredByParts"), str(obj.get("sha256") or "").lower()
    if isinstance(count, bool) or not isinstance(count, int) or count < 1 or not parent:
        return False
    parts = {str(o.get("sha256")) for o in objects if isinstance(o, Mapping) and o.get("class") == "image"
             and str(o.get("partOf") or "").lower() == parent and o.get("sha256")}
    return len(parts) >= count


def validate_result(result: Any) -> List[str]:
    """Every way a result can break the contract. Empty means valid."""
    errors: List[str] = []

    def need(condition, message):
        if not condition:
            errors.append(message)

    if not isinstance(result, dict):
        return ["result is not an object"]
    need(result.get("schema") == mp.SCHEMA, "schema")
    subject = result.get("subject") or {}
    need(isinstance(subject.get("type"), str) and subject.get("type"), "subject.type")
    need(isinstance(subject.get("id"), str) and subject.get("id"), "subject.id")
    need(subject.get("revision") is None or isinstance(subject.get("revision"), str), "subject.revision")
    objects = result.get("objects")
    need(isinstance(objects, list), "objects")
    for index, obj in enumerate(objects or []):
        need(isinstance(obj, dict), f"objects[{index}]")
        if not isinstance(obj, dict):
            continue
        need(obj.get("sha256") is None or bool(_HEX64.match(str(obj.get("sha256")))), f"objects[{index}].sha256")
        need(obj.get("class") in mp.MEDIA_CLASSES, f"objects[{index}].class")
        if "providerGifL1" in obj:
            need(obj["providerGifL1"] is True and obj.get("class") == "image"
                 and bool(obj.get("objectId")) and bool(obj.get("sha256"))
                 and obj.get("capabilities") == {} and not obj.get("partOf")
                 and not obj.get("coveredByParts"), f"objects[{index}].providerGifL1")
    policy = result.get("policy") or {}
    need(isinstance(policy.get("mappingVersion"), str), "policy.mappingVersion")
    need(isinstance(policy.get("required"), list) and set(policy.get("required") or []) <= mp.KNOWN_CAPABILITIES,
         "policy.required")
    capabilities = result.get("capabilities")
    need(isinstance(capabilities, dict), "capabilities")
    for name, cap in (capabilities or {}).items():
        need(name in mp.KNOWN_CAPABILITIES, f"capabilities.{name}: unknown capability")
        need(isinstance(cap, dict) and cap.get("status") in mp.CAPABILITY_STATUSES, f"capabilities.{name}.status")
        if not isinstance(cap, dict):
            continue
        need(cap.get("outcome") in (None,) + mp.SUITABILITY_OUTCOMES, f"capabilities.{name}.outcome")
        if name in mp.SUITABILITY_CAPABILITIES and cap.get("status") == "completed":
            need(cap.get("outcome") in mp.SUITABILITY_OUTCOMES, f"capabilities.{name}: completed without outcome")
        if name not in mp.SPECIALIST_CAPABILITIES:
            need(not set(cap.get("reasonCodes") or []) & mp.CHILD_SAFETY_RESTRICTED_CODES,
                 f"capabilities.{name}: general classifier carries a child-safety code")
    suitability = result.get("suitability") or {}
    need(suitability.get("verdict") in mp.SUITABILITY_OUTCOMES, "suitability.verdict")
    need(set(suitability.get("reasonCodes") or []) <= mp.SUITABILITY_REASON_CODES, "suitability.reasonCodes")
    child = result.get("childSafety") or {}
    need(child.get("status") in mp.CHILD_SAFETY_STATUSES, "childSafety.status")
    need(isinstance(child.get("restrictedReview"), bool), "childSafety.restrictedReview")
    if child.get("status") in ("match", "suspicion"):
        need(any(name in mp.SPECIALIST_CAPABILITIES and (cap or {}).get("status") == "completed"
                 for name, cap in (capabilities or {}).items()),
             "childSafety finding without a completed specialist capability")
    decision = result.get("decision") or {}
    need(decision.get("action") in mp.DECISION_ACTIONS, "decision.action")
    need(isinstance(decision.get("complete"), bool), "decision.complete")
    need(decision.get("writer") == mp.WRITER, "decision.writer")
    need(decision.get("jobId") is None or isinstance(decision.get("jobId"), int), "decision.jobId")
    if decision.get("action") == "release":
        need(decision.get("complete") is True, "release without a complete assessment")
        for name in policy.get("required") or []:
            cap = (capabilities or {}).get(name) or {}
            if name in mp.SPECIALIST_CAPABILITIES:
                need(cap.get("status") == "completed" and cap.get("childSafety") not in ("match", "suspicion"),
                     f"release with required {name} not completed clear of findings")
            else:
                need(cap.get("status") == "completed" and cap.get("outcome") == "pass",
                     f"release with required {name} not a completed pass")
        need(suitability.get("verdict") == "pass", "release with a non-pass verdict")
        need(child.get("status") not in ("match", "suspicion"), "release with a child-safety finding")
        need(all((o or {}).get("class") not in mp.UNSUPPORTED_CLASSES or _covered_in_result(o, objects or [])
                 for o in objects or []),
             "release with an unsupported media class")
    timings = result.get("timings")
    need(isinstance(timings, dict) and all(k in timings for k in TIMING_KEYS), "timings")
    for key in ("fetchMs", "normalizeMs", "providerSubmitMs", "providerWaitMs", "applyMs"):
        value = (timings or {}).get(key)
        need(value is None or (isinstance(value, (int, float)) and value >= 0), f"timings.{key}")
    return errors
