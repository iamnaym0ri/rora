"""Whole-subject assessment: every object, every required capability, one decision.

A subject (a message, a post, a profile picture change) is released only when
every object's every required capability has completed with a pass for the
exact bytes, under the active policy. Anything else holds it:

    any refusal                          → refuse        (no need to wait for the rest)
    a provider still working             → retry         (job requeued, no attempt spent)
    a provider failing / unconfigured    → retry         (attempt spent; at the limit → review)
    an image Vision could not check      → release       (sfw-2026-11-08.2, apply_unchecked_rule; recorded)
    review, coverage short, unsupported,
    undecodable, digest mismatch         → hold_review
    all required completed, all pass     → release

Optional capabilities (the supplementary frame sampler, specialists a policy
has not activated) can only make the outcome stricter. A general classifier
cannot produce a child-safety code; anything restricted it hands back is
dropped and logged, and the subject goes to review instead.
"""

from __future__ import annotations

import contextlib
import hashlib
import logging
import math
import threading
import time
from typing import Any, Dict, Iterable, List, Mapping, Optional

import media_policy as mp
import safety_providers as sp
from specialist_providers import normalize_specialist

logger = logging.getLogger("embed_worker.media_assessment")

MAX_ATTEMPTS = 3

_HOLD_FOR_FAILURE = {
    "coverage": mp.COVERAGE_INCOMPLETE,
    "timeout": mp.SCREENING_UNAVAILABLE,
    "permanent": mp.SCREENING_UNAVAILABLE,
}


def _object_class(mime: Optional[str], data: Optional[bytes], declared: Optional[str]) -> str:
    media_class = mp.class_for_mime(mime) if mime else mp.class_for_kind(declared)
    if media_class == "image" and data:
        # The decoder, not the label, says whether it moves.
        try:
            import media_rendition
            frames = media_rendition.inspect_image(data).frames_total
            return mp.class_for_mime(mime or "image/*", frames_total=frames)
        except Exception:  # noqa: BLE001 - undecodable images are still images; the adapter reports it
            return "image"
    return media_class


def _failed_all(required: Iterable[str], error: Dict[str, Any], attempt: int) -> Dict[str, Any]:
    return {cap: sp.capability_result("failed", provider=None, error=error, attempt=attempt) for cap in required}


#: Owner decision, 25 Nov 2026: media in a private message between adults is matched against known child-abuse
#: material only (pipeline L1, Arachnid Shield and PhotoDNA, in the API before anything is stored); the general
#: suitability classifiers (Vision, Video Intelligence) do not look at it. The required suitability capability is
#: recorded as a completed pass that says so (`notScreened`), as the unchecked rule records an image Vision could not
#: check, so the database's release check and the stored result agree and stay truthful.
NOT_SCREENED_PRIVATE_MESSAGE = "private_message_csam_only"


def assess_object(obj: Mapping[str, Any], *, policy: Mapping[str, Any], owner: Optional[int], store,
                  provider_set: Optional[sp.ProviderSet] = None, attempt: int = 1,
                  suitability_skip: Optional[str] = None) -> Dict[str, Any]:
    """One object → its class, its required capabilities and their results.

    `obj` = {objectId, sha256 (expected), mime, data, declaredClass, resolveError}.
    `suitability_skip` (a reason, e.g. NOT_SCREENED_PRIVATE_MESSAGE): the suitability classifiers are not called;
    their required capabilities are recorded as completed passes naming the reason. Specialists are unchanged.
    """
    current = provider_set or sp.providers()
    data: Optional[bytes] = obj.get("data")
    expected = obj.get("sha256")
    actual = hashlib.sha256(data).hexdigest() if data is not None else None
    media_class = obj.get("class") or _object_class(obj.get("mime"), data, obj.get("declaredClass"))
    mapping = policy.get("mappingVersion") or mp.MAPPING_VERSION
    required = mp.required_for_class(media_class, policy) + list(policy.get("unknownRequired") or [])
    out = {"objectId": obj.get("objectId"), "sha256": expected or actual, "mime": obj.get("mime"),
           "bytes": len(data) if data is not None else obj.get("bytes"), "class": media_class,
           "required": sorted(set(required)) if media_class not in mp.UNSUPPORTED_CLASSES else [],
           "capabilities": {}}
    if media_class in mp.UNSUPPORTED_CLASSES:
        return out
    if obj.get("resolveError"):
        out["capabilities"] = _failed_all(out["required"], dict(obj["resolveError"]), attempt)
        return out
    if data is None:
        out["capabilities"] = _failed_all(out["required"], {"kind": "transient", "code": "object_unreadable"}, attempt)
        return out
    if expected and actual != expected:
        # The stored bytes are not the bytes that were admitted. Never a pass.
        logger.error("Object digest does not match its admission",
                     extra={"extra": {"objectId": obj.get("objectId")}})
        out["sha256"] = expected
        out["capabilities"] = _failed_all(out["required"], {"kind": "permanent", "code": "object_digest_mismatch"},
                                          attempt)
        return out

    sha = expected or actual
    results: Dict[str, Any] = {}
    for capability in out["required"]:
        if suitability_skip and capability in mp.SUITABILITY_CAPABILITIES:
            results[capability] = sp.capability_result("completed", provider=None, outcome="pass", attempt=attempt,
                                                       mappingVersion=mapping, notScreened={"reason": suitability_skip})
        elif capability == mp.CAP_IMAGE:
            results[capability] = current.vision.screen(data, sha256=sha, owner=owner, store=store,
                                                        attempt=attempt, mapping_version=mapping)
        elif capability == mp.CAP_VIDEO:
            results[capability] = current.video.screen(data, sha256=sha, owner=owner, store=store,
                                                       mime=obj.get("mime"), attempt=attempt,
                                                       mapping_version=mapping)
        elif capability in current.specialists:
            results[capability] = _run_specialist(current.specialists[capability], policy, data, sha,
                                                  obj.get("mime"), attempt)
        else:
            results[capability] = sp.capability_result(
                "unavailable_required", provider=None, attempt=attempt,
                error={"kind": "config", "code": "capability_not_implemented"})
    # Specialists the policy does not require: recorded as unavailable, never as a pass.
    for capability, adapter in current.specialists.items():
        if capability not in results and media_class in mp.CAPABILITY_CLASSES.get(capability, ()):
            state = adapter.activation(policy)
            results[capability] = sp.capability_result(state["status"], provider=adapter.vendor, attempt=attempt,
                                                       reason=state["reason"])
    # The supplementary sampler runs once, after the required check finished.
    if media_class == "video" and current.video_frames.enabled and not suitability_skip and \
            results.get(mp.CAP_VIDEO, {}).get("status") == "completed":
        duration = (results[mp.CAP_VIDEO].get("coverage") or {}).get("durationMs")
        results[mp.CAP_VIDEO_FRAMES] = current.video_frames.screen(data, duration_ms=duration, attempt=attempt,
                                                                   mapping_version=mapping)
    for capability, result in results.items():
        if capability not in mp.SPECIALIST_CAPABILITIES:
            allowed, dropped = mp.assert_general_classifier_codes(result.get("reasonCodes") or [])
            if dropped:
                logger.error("A general classifier returned a child-safety code; dropped",
                             extra={"extra": {"capability": capability, "codes": dropped}})
                result["reasonCodes"] = allowed or [mp.SCREENING_UNAVAILABLE]
                if result.get("outcome") in (None, "pass"):
                    result["outcome"] = "review"
    out["capabilities"] = results
    return out


def _run_specialist(adapter, policy, data, sha, mime, attempt) -> Dict[str, Any]:
    state = adapter.activation(policy)
    if not state["active"]:
        return sp.capability_result(state["status"], provider=adapter.vendor, attempt=attempt, reason=state["reason"],
                                    error={"kind": "config", "code": state["reason"]}
                                    if state["status"] == "unavailable_required" else None)
    started = time.time()
    try:
        raw = adapter.screen(data, sha256=sha, mime=mime or "")
    except NotImplementedError:
        return sp.capability_result("unavailable_required", provider=adapter.vendor, attempt=attempt,
                                    error={"kind": "config", "code": "vendor_protocol_pending_access"})
    except Exception as exc:  # noqa: BLE001
        return sp.capability_result("failed", provider=adapter.vendor, attempt=attempt,
                                    error={"kind": "transient", "code": "specialist_error",
                                           "reason": type(exc).__name__})
    normalized = normalize_specialist(adapter.capability, raw, provider=adapter.vendor)
    status = normalized.pop("status")
    error = normalized.pop("error", None)
    child = normalized.pop("childSafety", None)
    codes = normalized.pop("reasonCodes", [])
    return sp.capability_result(status, provider=adapter.vendor, attempt=attempt, error=error,
                                reason_codes=[c for c in codes if c in mp.SPECIALIST_CODES.get(adapter.capability, ())],
                                started_at=started, completed_at=time.time() if status == "completed" else None,
                                childSafety=child)


#: sfw-2026-11-08.2 (owner decision 8 Nov 2026): the Vision failure kinds an image publishes through. A transient
#: failure keeps its normal bounded retries first. Not here, so they keep the retry-then-hold path: `auth` and
#: `config` (a Vision setup failure: no image is being checked at all).
_UNCHECKED_PASS_KINDS = frozenset({"transient", "timeout", "permanent", "coverage"})
_UNCHECKED_RETRIED_KINDS = frozenset({"transient"})
#: The only codes a refusal Vision did return may carry onto the image (the mapping's two refusal codes).
_RETURNED_REFUSAL_CODES = frozenset({mp.ADULT_POLICY_VIOLATION, mp.VIOLENT_IMAGERY})


def _observed_failures(result: Mapping[str, Any]) -> List[Dict[str, Any]]:
    """Every failure the Vision adapter observed (PS-SAFE-WORKER-772); the deciding one alone for an older shape."""
    listed = result.get("failures")
    if isinstance(listed, list) and listed:
        return [f if isinstance(f, dict) else {} for f in listed]
    error = result.get("error") if isinstance(result.get("error"), dict) else {}
    return [{"status": result.get("status"), **error}]


#: (capability, modality, the adapter's marker for a provider-side failure, the label in the stored marker).
_UNCHECKED_CAPABILITIES = ((mp.CAP_IMAGE, "image", "visionUnanswered", "vision"),
                           (mp.CAP_VIDEO, "video", "videoUnanswered", "videointelligence"))


def _layer_one_passed(obj: Mapping[str, Any], capability: str) -> bool:
    """Owner decision V-1: every OTHER required check on the object (layer one: known-content and child-safety
    specialists, any policy-required capability) completed, and no capability reports a child-safety finding."""
    capabilities = obj.get("capabilities") if isinstance(obj.get("capabilities"), dict) else {}
    if obj.get("resolveError"):
        return False
    for required in obj.get("required") or []:
        if required == capability:
            continue
        result = capabilities.get(required)
        if not isinstance(result, dict) or result.get("status") != "completed":
            return False
    for result in capabilities.values():
        if isinstance(result, dict) and (result.get("childSafety") in ("match", "suspicion")
                                         or set(result.get("reasonCodes") or []) & mp.CHILD_SAFETY_RESTRICTED_CODES):
            return False
    return True


def apply_unchecked_rule(objects: Iterable[Any], *, policy: Mapping[str, Any], attempt: int = 1,
                         max_attempts: int = MAX_ATTEMPTS) -> int:
    """sfw-2026-11-08.2: an image Vision, or (owner decision V-1) a video Video Intelligence, could not check
    publishes instead of going to review.

    For each object that requires `suitability.image` (or `suitability.video`) and whose provider check failed, in
    this order (the coordinator's precedence for the .2 decision; iMac #2269/#2273; V-1 for video):

      1. the provider RETURNED a refusal for any frame (`returned.verdict == "refuse"`, from any annotation it sent
         back, PS-SAFE-WORKER-770): refused at once, whatever failed and whatever the attempt, with the returned
         refusal codes and a `partial` marker.
      2. (video only) layer one has not passed: every other required check must have completed with no
         child-safety finding; otherwise left as it is (it waits, retries or holds as before).
      3. any observed failure is a provider setup failure (no key, 401, 403: `auth` / `config` /
         `unavailable_required`), or Rora's own (its read of the file, its request guard or limit): left as it is,
         so it retries and then holds (PS-SAFE-WORKER-772: never masked by another failure).
      4. any observed failure is transient and retries remain: left as it is, so it retries.
      5. otherwise, if every frame the provider answered cleanly passed (or it answered none) and every failure is
         one that publishes (transient once retried, timeout, permanent, coverage): recorded as a completed pass
         with an `unchecked` marker naming the deciding failure.

    The database's release check and the stored result agree and stay truthful. Known-content and child-safety
    specialists are never changed, and every other mapping is left exactly as it is. Changes `objects` in place;
    returns how many objects it published unchecked.
    """
    mapping = (policy or {}).get("mappingVersion") or mp.MAPPING_VERSION
    published = {"image": 0, "video": 0}
    refused = {"image": 0, "video": 0}
    for obj in objects or []:
        if not isinstance(obj, dict):
            continue
        for capability, modality, marker, label in _UNCHECKED_CAPABILITIES:
            if not mp.unchecked_passes(mapping, modality) or capability not in (obj.get("required") or []):
                continue
            capabilities = obj.get("capabilities")
            result = capabilities.get(capability) if isinstance(capabilities, dict) else None
            if not isinstance(result, dict) or result.get("status") not in ("failed", "unavailable_required"):
                continue
            error = result.get("error") if isinstance(result.get("error"), dict) else {}
            kind = error.get("kind")
            returned = result.get("returned") if isinstance(result.get("returned"), dict) else None
            answered = {key: returned.get(key) for key in ("framesAnswered", "framesTotal", "framesReturned")
                        if key in returned} if returned else {}
            # 1. a refusal the provider returned wins
            if returned is not None and returned.get("verdict") == "refuse":
                codes = sorted(set(returned.get("reasonCodes") or []) & _RETURNED_REFUSAL_CODES)
                if codes:
                    capabilities[capability] = {**result, "status": "completed", "outcome": "refuse",
                                                "reasonCodes": codes, "error": None, "mappingVersion": mapping,
                                                "partial": {"reason": f"{label}_partial_answer", "kind": kind,
                                                            "code": error.get("code"), **answered}}
                    refused[modality] += 1
                continue
            if result.get(marker) is not True or result.get("ownFailure") is True:
                continue  # not a provider failure, or Rora's own guard or limit failed too: holds as before
            # 2. (video) layer one must have passed
            if modality == "video" and not _layer_one_passed(obj, capability):
                continue
            failures = _observed_failures(result)
            kinds = {f.get("kind") for f in failures}
            # 3. a setup failure holds (retry, then hold)
            if any(f.get("status") == "unavailable_required" for f in failures) or kinds & {"auth", "config"} \
                    or any(f.get("own") for f in failures):
                continue
            # 4. a transient failure with retries left retries
            if kinds & _UNCHECKED_RETRIED_KINDS and attempt < max_attempts:
                continue
            # 5. otherwise an unchecked pass, only over clean answers and only through the publishable kinds
            if result.get("status") != "failed" or (returned is not None and returned.get("verdict") != "pass") \
                    or not kinds <= _UNCHECKED_PASS_KINDS:
                continue
            capabilities[capability] = {**result, "status": "completed", "outcome": "pass", "reasonCodes": [],
                                        "error": None, "mappingVersion": mapping,
                                        "unchecked": {"reason": f"{label}_unanswered", "kind": kind,
                                                      "code": error.get("code"), "failures": len(failures),
                                                      **answered}}
            published[modality] += 1
    for modality, published_message, refused_message in (
            ("image", "Images published without a Vision answer", "Images refused on a partial Vision answer"),
            ("video", "Videos published without a Video Intelligence answer",
             "Videos refused on a partial Video Intelligence answer")):
        if published[modality]:
            logger.warning(published_message, extra={"extra": {
                "objects": published[modality], "mapping": mapping, "attempt": attempt}})
        if refused[modality]:
            logger.warning(refused_message, extra={"extra": {
                "objects": refused[modality], "mapping": mapping, "attempt": attempt}})
    return published["image"] + published["video"]


_CHILD_RANK = {"not_screened": 0, "unknown": 1, "no_match": 1, "suspicion": 2, "match": 3}


#: Classes whose own bytes no screen reads; their scanned part images can decide them (PLATFORM-SWEEP 15).
PART_COVERED_CLASSES = frozenset({"pdf", "audio"})


def covered_by_parts(obj: Mapping[str, Any], objects: List[Any]) -> bool:
    """True when a PDF or audio object's scanned part images are ALL in this admission.

    The database's builder marks such a parent `coveredByParts: n` and appends its n parts as image
    objects with `partOf` = the parent's sha256 (PLATFORM-SWEEP 15). Anything less (no mark, a wrong
    count, a part missing or not an image) is not covered: the parent stays an unsupported class and
    the subject is held for a person, as before.
    """
    count = obj.get("coveredByParts")
    if obj.get("class") not in PART_COVERED_CLASSES or isinstance(count, bool) or not isinstance(count, int) or count < 1:
        return False
    parent = str(obj.get("sha256") or "").lower()
    if not parent:
        return False
    parts = {str(o.get("sha256") or "").lower() + ":" + str(o.get("partOrdinal"))
             for o in objects if isinstance(o, Mapping) and str(o.get("partOf") or "").lower() == parent
             and o.get("class") == "image" and o.get("sha256") and o.get("partKey") and not o.get("partUnavailable")}
    return len(parts) >= count


def covered_object(obj: Mapping[str, Any]) -> Dict[str, Any]:
    """The assessment entry of a part-covered parent: no capability of its own; its parts carry them."""
    return {"objectId": obj.get("objectId"), "sha256": obj.get("sha256"), "mime": obj.get("mime"),
            "bytes": obj.get("bytes"), "class": obj.get("class"), "required": [], "capabilities": {},
            "covered": int(obj.get("coveredByParts"))}


def decide_subject(objects: List[Mapping[str, Any]], *, attempt: int = 1,
                   max_attempts: int = MAX_ATTEMPTS) -> Dict[str, Any]:
    refuse, hold = set(), set()
    exhausted_failure = set()
    pending_delays: List[float] = []
    failure_retry = False
    complete = True
    suitability_decisions = []
    child = {"status": "not_screened", "restrictedReview": False, "caseReference": None}
    any_specialist_ran = False

    if not objects:
        # Nothing assessed is nothing proven. Release is never the default.
        hold.add(mp.SCREENING_UNAVAILABLE)
        complete = False
    for obj in objects:
        if obj.get("covered"):
            continue  # a part-covered PDF/audio parent: its parts are assessed as objects of their own
        if obj.get("class") in mp.UNSUPPORTED_CLASSES:
            hold.add(mp.UNSUPPORTED_MEDIA_CLASS)
            complete = False
            continue
        if not obj.get("required"):
            hold.add(mp.REQUIRED_CAPABILITY_UNAVAILABLE)
            complete = False
        capabilities = obj.get("capabilities") or {}
        for capability in obj.get("required") or []:
            if capability not in capabilities:
                hold.add(mp.REQUIRED_CAPABILITY_UNAVAILABLE)
                complete = False
        for capability, result in capabilities.items():
            required = capability in (obj.get("required") or [])
            status = result.get("status")
            codes = set(result.get("reasonCodes") or [])
            if capability in mp.SPECIALIST_CAPABILITIES and status == "completed":
                any_specialist_ran = True
                finding = result.get("childSafety") or "unknown"
                if _CHILD_RANK.get(finding, 0) > _CHILD_RANK.get(child["status"], 0):
                    child["status"] = finding
                if finding == "match":
                    refuse |= codes
                    child["restrictedReview"] = True
                elif finding == "suspicion":
                    hold |= codes
                    child["restrictedReview"] = True
                continue
            if status == "completed":
                outcome = result.get("outcome")
                if capability in mp.SUITABILITY_CAPABILITIES or capability == mp.CAP_VIDEO_FRAMES:
                    if required:
                        suitability_decisions.append({"verdict": outcome, "reasonCodes": list(codes)})
                    if outcome == "refuse":
                        refuse |= codes or {mp.SCREENING_UNAVAILABLE}
                    elif outcome == "review" or outcome not in mp.SUITABILITY_OUTCOMES:
                        hold |= codes or {mp.SCREENING_UNAVAILABLE}
                continue
            if not required:
                continue  # optional and unfinished: adds nothing, blocks nothing
            complete = False
            error = result.get("error") or {}
            if status == "pending":
                pending_delays.append(float(result.get("retryAfterSeconds") or 5.0))
            elif status == "unavailable_required" or error.get("kind") == "config" or \
                    (status == "failed" and error.get("kind") in ("transient", "auth")):
                # A service or configuration failure: retried while attempts
                # remain, then held for a person under a reason that says so.
                if attempt < max_attempts:
                    failure_retry = True
                elif status == "unavailable_required" or error.get("kind") == "config":
                    exhausted_failure.add(mp.REQUIRED_CAPABILITY_UNAVAILABLE)
                else:
                    exhausted_failure.add(mp.SCREENING_UNAVAILABLE)
            elif status == "failed":
                hold.add(_HOLD_FOR_FAILURE.get(error.get("kind"), mp.SCREENING_UNAVAILABLE))
            else:
                hold.add(mp.REQUIRED_CAPABILITY_UNAVAILABLE)

    # PLATFORM-SWEEP 20 (CS-6 G2): every hold reason came from retries that ran out (a provider or
    # configuration failure on the last attempt), and nothing else was found or is still pending. The
    # database ends such a MESSAGE as admission 'failed' (never delivered; the sender sees "Couldn't be
    # sent"); anything else it still holds for a person. An older database ignores the flag.
    only_exhausted = bool(exhausted_failure) and not hold and not refuse and not pending_delays and not failure_retry
    hold |= exhausted_failure
    suitability_refuse = refuse - mp.CHILD_SAFETY_RESTRICTED_CODES
    suitability_hold = hold - mp.CHILD_SAFETY_RESTRICTED_CODES
    if refuse:
        action, reasons = "refuse", refuse
    elif pending_delays or failure_retry:
        action, reasons = "retry", hold | ({mp.SCREENING_UNAVAILABLE} if failure_retry else set())
    elif hold:
        action, reasons = "hold_review", hold
    elif complete:
        action, reasons = "release", set()
    else:
        action, reasons = "hold_review", {mp.SCREENING_UNAVAILABLE}

    if suitability_refuse:
        verdict = {"verdict": "refuse", "reasonCodes": sorted(suitability_refuse)}
    elif suitability_hold or action != "release":
        verdict = {"verdict": "review", "reasonCodes": sorted(suitability_hold)}
    else:
        verdict = mp.combine_suitability(suitability_decisions) if suitability_decisions else \
            {"verdict": "pass", "reasonCodes": []}
    if not any_specialist_ran:
        child["status"] = "not_screened"
    decision = {"action": action, "complete": complete and not pending_delays,
                "reasonCodes": sorted(reasons), "suitability": verdict, "childSafety": child}
    if action == "hold_review" and only_exhausted and child["status"] not in ("match", "suspicion") \
            and not child.get("restrictedReview"):
        decision["exhausted"] = True
    if action == "retry":
        decision["retryKind"] = "pending" if pending_delays and not failure_retry else "failure"
        # Whole seconds, at least 5: the database's retry writer casts it to integer.
        delay = min(pending_delays) if pending_delays and not failure_retry else float(120 * max(1, attempt))
        decision["retryAfterSeconds"] = max(5, int(math.ceil(delay)))
    return decision


def legacy_action(decision: Mapping[str, Any]) -> str:
    action = decision["action"]
    if action == "refuse":
        return "remove"
    if action == "release":
        return "pass"
    if action == "retry":
        return "pending" if decision.get("retryKind") == "pending" else "retry"
    reasons = set(decision.get("reasonCodes") or [])
    if reasons and reasons <= {mp.UNSUPPORTED_MEDIA_CLASS, mp.REQUIRED_CAPABILITY_UNAVAILABLE}:
        return "manual"
    return "review"


# ── the legacy per-reference seam ────────────────────────────────────────────
#
# `safety_providers.screen_media(url, kind)` keeps its two-argument contract
# (proof harnesses double it). What the worker knows beyond the URL — the
# owner, the registered digest, the policy, the store and the attempt — rides
# in a thread-local context for the duration of one call.

_context = threading.local()


@contextlib.contextmanager
def screening_context(**values):
    previous = getattr(_context, "values", None)
    _context.values = values
    try:
        yield
    finally:
        _context.values = previous


def current_context() -> Dict[str, Any]:
    return dict(getattr(_context, "values", None) or {})


def screen_reference(target: Mapping[str, Any]) -> Dict[str, Any]:
    ctx = current_context()
    policy = ctx.get("policy") or mp.resolve_policy(None)
    kind = str(target.get("kind") or ctx.get("kind") or "").lower()
    mime = ctx.get("mime") or (kind if "/" in kind else None)
    declared = kind.split("/")[0] if kind else "image"
    if declared not in ("image", "video", "audio", "pdf", "text"):
        declared = "unknown" if kind else "image"
    data = None
    timings = {}
    screenable = (mp.class_for_mime(mime) if mime else declared) not in mp.UNSUPPORTED_CLASSES
    if screenable:
        t0 = time.monotonic()
        data = sp._fetch_bytes(target["url"])
        timings["fetchMs"] = int((time.monotonic() - t0) * 1000)
    obj = {"objectId": ctx.get("objectId"), "sha256": ctx.get("sha256"), "mime": mime,
           "declaredClass": declared, "data": data}
    if not mime and declared == "video":
        obj["mime"] = "video/*"
    attempt, max_attempts = int(ctx.get("attempt") or 1), int(ctx.get("maxAttempts") or MAX_ATTEMPTS)
    assessed = assess_object(obj, policy=policy, owner=ctx.get("owner"), store=ctx.get("store"), attempt=attempt)
    apply_unchecked_rule([assessed], policy=policy, attempt=attempt, max_attempts=max_attempts)
    decision = decide_subject([assessed], attempt=attempt, max_attempts=max_attempts)
    action = legacy_action(decision)
    return {"action": action, "reasonCodes": list(decision["reasonCodes"]) if action != "pass" else [],
            "opensChildSafetyCase": False, "decision": decision, "assessment": assessed, "timings": timings,
            "detail": {"class": assessed["class"],
                       "capabilities": {k: {"status": v.get("status"), "outcome": v.get("outcome")}
                                        for k, v in assessed["capabilities"].items()}}}
