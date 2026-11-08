"""Media screening providers behind capability interfaces.

    suitability.image                       Cloud Vision SAFE_SEARCH_DETECTION on a bounded rendition
    suitability.video                       Video Intelligence EXPLICIT_CONTENT_DETECTION (service account)
    suitability.video_frames_supplementary  optional Vision on sampled frames; off by default; never "complete"
    child_safety.*                          specialist_providers.py (interfaces + mocks; inactive)

Each adapter returns one capability result (contract §2):

    {"status": completed|pending|failed|unavailable_required|unavailable_not_required|not_applicable,
     "outcome": pass|review|refuse|None, "reasonCodes": [...], "provider", "model",
     "coverage", "operationRef", "startedAt", "completedAt", "attempt", "error", ...}

The mapping from Google's likelihoods to an outcome is media_policy.decide_suitability,
versioned and pure. No adapter can produce a child-safety code: an adult score
is not a child-safety finding, and the old "adult VERY_LIKELY ⇒ suspected CSAM"
derivation is gone.

FAILURE IS NOT A PASS
─────────────────────
An error, a timeout, a partial answer, an unknown bucket, an undecodable file
or a frame count over the limit is never `pass`. Service failures are `failed`
(retryable) or `unavailable_required` (configuration), so they can be retried
and then held for a person; content outcomes are `review` / `refuse`. The two
are kept apart so a reviewer can tell "Google was down" from "this looked
explicit".

THE BYTES NEVER LEAVE BY REFERENCE
──────────────────────────────────
Both classifiers get the object inline. Handing Google a URL would require Rora
media to be publicly reachable, which the private data plane exists to prevent.
The worker reads the object from inside that network under a hard cap.

CONFIGURATION (names only; values are never logged)
───────────────────────────────────────────────────
    GOOGLE_VISION_API_KEY                         images (sent as the x-goog-api-key header)
    RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON  video (see google_credentials.py for the order)
    RORA_SCAN_MAX_INLINE_BYTES                    cap on an object read for screening (12 MiB)
    RORA_VIDEO_INLINE_MAX_BYTES                   largest clip sent inline (12 MiB); larger → held
    RORA_VIDEO_OPERATION_WINDOW_SECONDS           how long an operation may run before review (600)
    RORA_VIDEO_MAX_SUBMISSIONS                    submissions per digest after partial results (2)
    RORA_VIDEO_INLINE_POLL_SECONDS                how long one pass polls a running operation itself (30; 0 = off)
    RORA_VIDEO_FRAME_SAMPLING                     "on" enables the supplementary sampler (off)
    GOOGLE_VIDEO_INTELLIGENCE_API_KEY             IGNORED (logged once, by name)
    RORA_CSAM_PROVIDER / _ENDPOINT / _API_KEY     IGNORED (the derived axis and its HTTP switch are gone)

The provider endpoints are constants. Tests point an adapter elsewhere only
through its constructor (`endpoint=` / `base_url=`); no environment variable
can redirect production traffic.
"""

from __future__ import annotations

import base64
import logging
import math
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Mapping, Optional, Sequence, Tuple
from urllib.parse import quote, unquote, urlsplit, urlunsplit

import media_policy as mp
import media_rendition as mr
import video_probe
from google_credentials import CredentialsUnavailable, GoogleCredentialLoader, default_loader
from screening_store import ScreeningKey, ScreeningStore, reusable
from specialist_providers import default_specialists

logger = logging.getLogger("embed_worker.safety_providers")

# Shared with the worker; repeated in media_policy so that module stands alone.
LIKELIHOOD_SCORE = mp.LIKELIHOOD_SCORE

#: Legacy action vocabulary used by the post and per-URL message paths.
#: `pending` = a provider is still working (no attempt consumed);
#: `retry`   = a provider failed transiently (attempt consumed, then review).
ACTION_PRIORITY = {"pass": 0, "pending": 1, "retry": 2, "manual": 3, "review": 4, "remove": 5}

VISION_ENDPOINT = "https://vision.googleapis.com/v1/images:annotate"
VIDEO_BASE_URL = "https://videointelligence.googleapis.com"


def _env(name: str) -> str:
    return os.environ.get(name, "").strip()


def _int_env(name: str, default: int, low: int, high: int) -> int:
    try:
        value = int(_env(name) or default)
    except ValueError:
        value = default
    return max(low, min(high, value))


def _requests():
    import requests  # imported lazily so the module is importable without it
    return requests


def _iso(epoch: Optional[float]) -> Optional[str]:
    if epoch is None:
        return None
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat().replace("+00:00", "Z")


def strongest(a: str, b: str) -> str:
    """The more serious of two legacy actions."""
    return a if ACTION_PRIORITY.get(a, 4) >= ACTION_PRIORITY.get(b, 4) else b


def capability_result(status: str, *, provider: Optional[str], model: Optional[str] = None,
                      outcome: Optional[str] = None, reason_codes: Sequence[str] = (),
                      coverage: Any = None, operation_ref: Optional[str] = None,
                      started_at: Optional[float] = None, completed_at: Optional[float] = None,
                      attempt: int = 1, error: Optional[Dict[str, Any]] = None,
                      retry_after: Optional[float] = None, **extra) -> Dict[str, Any]:
    result = {"status": status, "outcome": outcome, "reasonCodes": sorted(set(reason_codes)),
              "provider": provider, "model": model, "coverage": coverage, "operationRef": operation_ref,
              "startedAt": _iso(started_at), "completedAt": _iso(completed_at), "attempt": attempt,
              "error": error}
    if retry_after is not None:
        result["retryAfterSeconds"] = round(float(retry_after), 3)
    result.update(extra)
    return result


# ── the object read ──────────────────────────────────────────────────────────

#: Vision accepts up to 20 MB of image and the upload limit is 12 MB. An object
#: over the cap is a human's problem rather than a silently truncated scan.
MAX_INLINE_BYTES = int(os.environ.get("RORA_SCAN_MAX_INLINE_BYTES", str(12 * 1024 * 1024)))


def _fetch_bytes(url: str, max_bytes: int = MAX_INLINE_BYTES) -> Optional[bytes]:
    """Read the object HERE, so the classifier never needs to reach it.

    Streamed with a hard cap: an attacker-supplied URL must not be able to make
    the worker buy an unbounded body. Only our configured Storage origin is
    authenticated, and never across a redirect.
    """
    try:
        headers = {}
        parsed = urlsplit(url)
        origin = urlsplit(_env("SUPABASE_URL"))
        if parsed.username or parsed.password or parsed.scheme not in ("http", "https"):
            return None
        # Stored references can retain the old /public/ spelling even though
        # the bucket is private. Authenticate only to our configured upstream,
        # never to an arbitrary attachment host or a redirect destination.
        if origin.netloc and (parsed.scheme, parsed.netloc) == (origin.scheme, origin.netloc):
            prefix = "/storage/v1/object/public/"
            if not parsed.path.startswith(prefix):
                return None
            parts = [unquote(part) for part in parsed.path[len(prefix):].split("/")]
            if len(parts) < 2 or any(not part or part in (".", "..") or "/" in part
                                     or "\\" in part or any(ord(c) < 32 for c in part) for part in parts):
                return None
            key = _env("SUPABASE_SERVICE_ROLE_KEY")
            if not key:
                return None
            url = urlunsplit((origin.scheme, origin.netloc,
                              "/storage/v1/object/" + "/".join(quote(part, safe="") for part in parts), "", ""))
            headers = {"Authorization": f"Bearer {key}", "apikey": key}
        with _requests().get(url, headers=headers, timeout=20, stream=True, allow_redirects=False) as response:
            response.raise_for_status()
            if response.status_code != 200:
                return None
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
        logger.error("Could not read object for screening", extra={"extra": {"error_type": type(exc).__name__}})
        return None


def storage_reference(bucket: str, object_key: str) -> Optional[str]:
    """The internal reference `_fetch_bytes` converts to an authenticated read."""
    base = _env("SUPABASE_URL")
    if not base or not bucket or not object_key:
        return None
    return base.rstrip("/") + "/storage/v1/object/public/" + quote(bucket, safe="") + "/" + quote(object_key, safe="/")


# ── HTTP error classification shared by both Google adapters ─────────────────

_TRANSIENT_HTTP = {408, 429, 500, 502, 503, 504}
_TRANSIENT_RPC = {4, 8, 10, 13, 14}  # DEADLINE_EXCEEDED, RESOURCE_EXHAUSTED, ABORTED, INTERNAL, UNAVAILABLE


def _error_reason(body: Any) -> Optional[str]:
    try:
        for detail in body["error"].get("details") or []:
            if isinstance(detail, dict) and detail.get("reason"):
                return str(detail["reason"])
        return str(body["error"].get("status") or "") or None
    except (KeyError, TypeError, AttributeError):
        return None


def classify_http_failure(status_code: int, body: Any) -> Tuple[str, Dict[str, Any]]:
    """(capability status, error) for a non-200 Google response."""
    reason = _error_reason(body)
    if status_code in _TRANSIENT_HTTP:
        return "failed", {"kind": "transient", "code": f"http_{status_code}", "reason": reason}
    if status_code == 401:
        return "failed", {"kind": "auth", "code": "http_401", "reason": reason}
    if status_code == 403:
        code = "api_disabled" if reason in ("SERVICE_DISABLED", "ACCESS_NOT_CONFIGURED", "API_KEY_SERVICE_BLOCKED") \
            else "permission_denied"
        return "unavailable_required", {"kind": "config", "code": code, "reason": reason}
    if status_code == 413:
        return "failed", {"kind": "coverage", "code": "request_too_large", "reason": reason}
    return "failed", {"kind": "permanent", "code": f"http_{status_code}", "reason": reason}


def _safe_json(response) -> Any:
    try:
        return response.json()
    except Exception:  # noqa: BLE001
        return None


# ── suitability.image : Cloud Vision SafeSearch ──────────────────────────────

class VisionSafeSearchAdapter:
    capability = mp.CAP_IMAGE
    provider = "google.vision"
    model = "builtin/stable"

    def __init__(self, api_key: Optional[str] = None, *, transport: Any = None,
                 endpoint: str = VISION_ENDPOINT, budget: int = mr.REQUEST_BUDGET_BYTES,
                 max_batch: int = mr.MAX_BATCH_IMAGES, frame_limit: int = mr.ANIMATED_FRAME_LIMIT,
                 timeout: float = 30.0, clock: Callable[[], float] = time.time):
        self._api_key = api_key
        self._transport = transport
        self.endpoint = endpoint
        self.budget = budget
        self.max_batch = max_batch
        self.frame_limit = frame_limit
        self.timeout = timeout
        self.clock = clock
        self.requests_sent: List[int] = []  # serialized sizes, for proofs

    @property
    def api_key(self) -> str:
        return self._api_key if self._api_key is not None else _env("GOOGLE_VISION_API_KEY")

    def configured(self) -> bool:
        return bool(self.api_key)

    def describe(self) -> Dict[str, Any]:
        return {"provider": self.provider, "model": self.model, "auth": "api_key_header",
                "status": "configured" if self.configured() else "missing",
                "credentialEnv": ["GOOGLE_VISION_API_KEY"], "requestBudgetBytes": self.budget,
                "maxBatchImages": self.max_batch, "animatedFrameLimit": self.frame_limit,
                "renditionVersion": mr.RENDITION_VERSION}

    def _post(self, body: bytes):
        transport = self._transport or _requests()
        return transport.post(self.endpoint, data=body, timeout=self.timeout,
                              headers={"x-goog-api-key": self.api_key, "Content-Type": "application/json"})

    def annotate(self, renditions: Sequence[mr.Rendition]) -> Dict[str, Any]:
        """digest → safeSearchAnnotation; raises _ProviderFailure if any rendition went unanswered.

        Nothing Google returned is discarded because something else failed (iMac #2269/#2273, PS-SAFE-WORKER-770):
          * `answers`: digest → annotation for every rendition answered cleanly (no error, the response count matched);
          * `observed`: EVERY safeSearchAnnotation object Google returned, including one beside a per-image error
            (Google's AnnotateImageResponse: filled-in annotations are correct even when `error` is set) and one in a
            response whose count does not match the request. Every rendition in a request is a frame of the same
            image, so a refusal in it is this image's, whichever position it came back in;
          * `failures`: EVERY failure observed, in order (PS-SAFE-WORKER-772), so a later setup failure or transient
            error is never masked by an earlier one.
        A per-image error does not stop the remaining images or batches; a batch-level failure (transport, HTTP,
        malformed body) stops further requests. The failure raised is the one that decides the retry path, by
        precedence: a setup failure, then a transient one, then the rest (first wins within a rank); it carries all
        three collections. A malformed per-image error is an ordinary per-image error (PS-FUNC-WORKER-771).
        """
        answers: Dict[str, Any] = {}
        observed: List[Dict[str, Any]] = []
        failures: List[_ProviderFailure] = []
        for batch in mr.plan_batches(renditions, budget=self.budget, max_images=self.max_batch):
            body = mr.request_body(batch)
            if len(body) > self.budget:  # the plan is exact; this is the belt to its braces
                failures.append(_ProviderFailure("failed", {"kind": "permanent", "code": "request_over_budget"},
                                                 own=True))
                break
            self.requests_sent.append(len(body))
            try:
                response = self._post(body)
            except Exception as exc:  # noqa: BLE001
                failures.append(_ProviderFailure("failed", {"kind": "transient", "code": "transport_error",
                                                            "reason": type(exc).__name__}))
                break
            payload = _safe_json(response)
            if response.status_code != 200:
                status, error = classify_http_failure(response.status_code, payload)
                failures.append(_ProviderFailure(status, error))
                break
            entries = payload.get("responses") if isinstance(payload, dict) else None
            observed.extend(entry["safeSearchAnnotation"] for entry in (entries if isinstance(entries, list) else [])
                            if isinstance(entry, dict) and isinstance(entry.get("safeSearchAnnotation"), dict))
            if not isinstance(entries, list) or len(entries) != len(batch):
                failures.append(_ProviderFailure("failed", {"kind": "transient", "code": "malformed_response"}))
                break
            for rendition, entry in zip(batch, entries):
                error = entry.get("error") if isinstance(entry, dict) else None
                if not isinstance(entry, dict) or error:
                    failures.append(_ProviderFailure("failed", _image_error(error)))
                    continue
                answers[rendition.sha256] = entry.get("safeSearchAnnotation")
        if failures:
            deciding = max(failures, key=_failure_rank)  # max() keeps the first of equal rank
            deciding.answers, deciding.observed, deciding.failures = answers, observed, failures
            raise deciding
        return answers

    def screen(self, data: bytes, *, sha256: str, owner: Optional[int], store: Optional[ScreeningStore],
               attempt: int = 1, mapping_version: str = mp.MAPPING_VERSION) -> Dict[str, Any]:
        started = self.clock()
        common = dict(provider=self.provider, model=self.model, started_at=started, attempt=attempt)
        key = ScreeningKey(sha256, self.capability, self.provider, self.model, mr.RENDITION_VERSION, int(owner)) \
            if store is not None and owner is not None else None
        if key is not None:
            stored = store.get(key)
            if reusable(stored, started):
                return self._evaluate(stored["signals"], stored.get("coverage"), mapping_version,
                                      common, reused=True, timings={"normalizeMs": 0, "providerSubmitMs": 0})
        if not self.configured():
            return capability_result("unavailable_required", error={"kind": "config", "code": "credentials_missing"},
                                     **common)
        t0 = time.monotonic()
        try:
            inspection, renditions = mr.render(data, frame_limit=self.frame_limit, budget=self.budget)
        except mr.DecodeError as exc:
            return capability_result("failed", error={"kind": "permanent", "code": "decode_failed",
                                                      "reason": str(exc).split(":")[0]},
                                     completed_at=self.clock(), **common)
        normalize_ms = int((time.monotonic() - t0) * 1000)
        if renditions is None:
            return capability_result("failed", completed_at=self.clock(),
                                     error={"kind": "coverage", "code": "frame_limit_exceeded"},
                                     coverage={"kind": "frames", "framesTotal": inspection.frames_total,
                                               "framesScreened": 0, "frameLimit": self.frame_limit,
                                               "complete": False}, **common)
        unique, by_frame = mr.unique_renditions(renditions)
        t1 = time.monotonic()
        try:
            answers = self.annotate(unique)
        except _ProviderFailure as failure:
            # `visionUnanswered`: the request to Vision, or Vision's own answer, failed for this image (not Rora's
            # read of the file). sfw-2026-11-08.2 may publish it (media_assessment.apply_unchecked_rule), but never
            # over a refusal Vision did return for another frame: `returned` carries the answered frames' verdict.
            extra: Dict[str, Any] = {"failures": [{"status": f.status, **f.error, **({"own": True} if f.own else {})}
                                                  for f in failure.failures]}
            if any(not f.own for f in failure.failures):
                extra["visionUnanswered"] = True
            if any(f.own for f in failure.failures):
                extra["ownFailure"] = True  # Rora's own guard failed too: never an unchecked pass
            returned = _returned_verdict(failure.answers, failure.observed, by_frame, inspection.frames_total,
                                         mapping_version)
            if returned:
                extra["returned"] = returned
            return capability_result(failure.status, error=failure.error, completed_at=self.clock(), **extra,
                                     **common)
        except mr.DecodeError as exc:
            return capability_result("failed", error={"kind": "permanent", "code": "decode_failed",
                                                      "reason": str(exc)}, completed_at=self.clock(), **common)
        submit_ms = int((time.monotonic() - t1) * 1000)
        frames = []
        for index in range(inspection.frames_total):
            annotation = answers.get(by_frame.get(index))
            annotation = annotation if isinstance(annotation, dict) else {}  # malformed → UNKNOWN → review
            frames.append({"index": index, **{d: annotation.get(d) for d in ("adult", "racy", "violence")}})
        coverage = {"kind": "frames" if inspection.animated else "image", "framesTotal": inspection.frames_total,
                    "framesScreened": len(frames), "providerImages": len(unique), "complete": True,
                    "renditionVersion": mr.RENDITION_VERSION}
        signals = {"frames": frames}
        complete = all(isinstance(f.get(d), str) and f.get(d) in LIKELIHOOD_SCORE and f.get(d) != "UNKNOWN"
                       for f in frames for d in ("adult", "racy", "violence"))
        if key is not None and complete:
            store.complete(key, signals, coverage, self.clock())
        return self._evaluate(signals, coverage, mapping_version, common, reused=False,
                              timings={"normalizeMs": normalize_ms, "providerSubmitMs": submit_ms})

    def _evaluate(self, signals, coverage, mapping_version, common, *, reused, timings):
        decisions = [mp.decide_suitability({"modality": "image", **frame}, mapping_version)
                     for frame in (signals or {}).get("frames") or []]
        if not decisions:
            return capability_result("failed", error={"kind": "permanent", "code": "no_frames"},
                                     completed_at=self.clock(), **common)
        verdict = mp.combine_suitability(decisions)
        unchecked = sum(1 for decision in decisions if decision.get("unchecked"))
        extra = {"unchecked": {"reason": "safesearch_incomplete", "frames": unchecked}} \
            if unchecked and verdict["verdict"] == "pass" else {}
        return capability_result("completed", outcome=verdict["verdict"], reason_codes=verdict["reasonCodes"],
                                 coverage=coverage, completed_at=self.clock(), reused=reused,
                                 mappingVersion=mapping_version, timings=timings, **extra, **common)


class _ProviderFailure(Exception):
    def __init__(self, status: str, error: Dict[str, Any], *, own: bool = False):
        super().__init__(error.get("code"))
        self.status = status
        self.error = error
        #: True for Rora's own guard (not the provider's answer or the transport to it).
        self.own = own
        #: digest → safeSearchAnnotation for every rendition Vision answered cleanly before or beside the failure.
        self.answers: Dict[str, Any] = {}
        #: every safeSearchAnnotation Google returned (beside an error or in a miscounted response included).
        self.observed: List[Dict[str, Any]] = []
        #: every failure observed, in order (this one included).
        self.failures: List["_ProviderFailure"] = [self]


#: google.rpc.Code inside an HTTP-200 Video Intelligence answer that means a setup failure (PS-SAFE-WORKER-774).
_RPC_PERMISSION_DENIED, _RPC_UNAUTHENTICATED = 7, 16


def _rpc_setup_failure(code: Optional[int], name: str) -> Optional[Tuple[str, Dict[str, Any]]]:
    """(capability status, error) for an RPC setup failure, as the HTTP 403 / 401 equivalents; None otherwise."""
    if code == _RPC_PERMISSION_DENIED:
        return "unavailable_required", {"kind": "config", "code": name, "rpcCode": code}
    if code == _RPC_UNAUTHENTICATED:
        return "failed", {"kind": "auth", "code": name, "rpcCode": code}
    return None


def _video_returned_verdict(results: Any, mapping_version: str) -> Optional[Dict[str, Any]]:
    """The verdict of every frame Video Intelligence returned, in any annotation result; None when none."""
    decisions = []
    for entry in results if isinstance(results, list) else []:
        explicit = entry.get("explicitAnnotation") if isinstance(entry, dict) else None
        frames = explicit.get("frames") if isinstance(explicit, dict) else None
        for frame in frames if isinstance(frames, list) else []:
            if isinstance(frame, dict):
                decisions.append(mp.decide_suitability({"modality": "video", "adult": frame.get("pornographyLikelihood")},
                                                       mapping_version))
    if not decisions:
        return None
    refusals = [d for d in decisions if d["verdict"] == "refuse"]
    verdict = {"verdict": "refuse", "reasonCodes": sorted({c for d in refusals for c in d["reasonCodes"]})} \
        if refusals else mp.combine_suitability(decisions)
    return {"verdict": verdict["verdict"], "reasonCodes": verdict["reasonCodes"], "framesReturned": len(decisions)}


def _failure_rank(failure: "_ProviderFailure") -> int:
    """Which failure decides the retry path (PS-SAFE-WORKER-772): setup, then transient, then the rest."""
    kind = (failure.error or {}).get("kind")
    if failure.status == "unavailable_required" or kind in ("config", "auth"):
        return 2
    return 1 if kind == "transient" else 0


def _image_error(error: Any) -> Dict[str, Any]:
    """A per-image Vision error, whatever its shape: only an integer RPC code is read (PS-FUNC-WORKER-771)."""
    code = error.get("code") if isinstance(error, dict) else None
    code = code if isinstance(code, int) and not isinstance(code, bool) else None
    return {"kind": "transient" if code in _TRANSIENT_RPC else "permanent", "code": "image_error", "rpcCode": code}


def _returned_verdict(answers: Mapping[str, Any], observed: Sequence[Any], by_frame: Mapping[int, str],
                      frames_total: int, mapping_version: str) -> Optional[Dict[str, Any]]:
    """What Vision did return when something failed; None when it returned nothing usable.

    A refusal in ANY returned annotation (PS-SAFE-WORKER-770) makes the verdict `refuse` with those codes. Otherwise
    the verdict is that of the frames answered cleanly (`framesAnswered`); a frame whose entry carried an error is
    never counted as an answered pass."""
    def decide(annotation: Any) -> Dict[str, Any]:
        annotation = annotation if isinstance(annotation, dict) else {}
        return mp.decide_suitability({"modality": "image", **{d: annotation.get(d) for d in ("adult", "racy", "violence")}},
                                     mapping_version)

    refusals = [d for d in (decide(a) for a in observed or [] if isinstance(a, dict)) if d["verdict"] == "refuse"]
    decisions = [decide(answers[by_frame[index]]) for index in range(frames_total)
                 if by_frame.get(index) is not None and by_frame[index] in (answers or {})]
    if refusals:
        return {"verdict": "refuse", "reasonCodes": sorted({c for d in refusals for c in d["reasonCodes"]}),
                "refusalsReturned": len(refusals), "framesAnswered": len(decisions), "framesTotal": frames_total}
    if not decisions:
        return None
    verdict = mp.combine_suitability(decisions)
    return {"verdict": verdict["verdict"], "reasonCodes": verdict["reasonCodes"], "framesAnswered": len(decisions),
            "framesTotal": frames_total}


# ── suitability.video : Video Intelligence ───────────────────────────────────

_DURATION_RE = re.compile(r"^(-?\d+(?:\.\d+)?)s$")


def parse_offset_ms(value: Any) -> Optional[int]:
    """Google's JSON Duration ("9.5s"), or the {seconds, nanos} object form."""
    if isinstance(value, str):
        match = _DURATION_RE.match(value.strip())
        return int(round(float(match.group(1)) * 1000)) if match else None
    if isinstance(value, dict):
        try:
            return int(int(value.get("seconds", 0)) * 1000 + int(value.get("nanos", 0)) / 1_000_000)
        except (TypeError, ValueError):
            return None
    return None


VIDEO_START_TOLERANCE_MS = _int_env("RORA_VIDEO_START_TOLERANCE_MS", 500, 0, 5000)
VIDEO_EDGE_TOLERANCE_MS = _int_env("RORA_VIDEO_EDGE_TOLERANCE_MS", 1500, 250, 10000)
VIDEO_FRAME_GAP_MAX_MS = _int_env("RORA_VIDEO_FRAME_GAP_MAX_MS", 2500, 500, 30000)


def video_coverage(segment: Any, offsets_ms: Sequence[int], duration_ms: Optional[int]) -> Dict[str, Any]:
    """Whether the provider's frames cover the whole clip, stated with its numbers.

    Against the probed duration when there is one. Without it, the provider's
    own segment is the only reference and the record says so
    (`durationUnknown`). Missing both, coverage cannot be established.
    """
    segment = segment if isinstance(segment, dict) else {}
    seg_start = parse_offset_ms(segment.get("startTimeOffset")) if segment else None
    seg_end = parse_offset_ms(segment.get("endTimeOffset")) if segment else None
    offsets = sorted(o for o in offsets_ms if isinstance(o, int))
    reference = duration_ms if duration_ms else seg_end
    coverage = {"kind": "provider_frames", "durationMs": duration_ms, "durationUnknown": not duration_ms,
                "segmentStartMs": seg_start, "segmentEndMs": seg_end,
                "firstOffsetMs": offsets[0] if offsets else None, "lastOffsetMs": offsets[-1] if offsets else None,
                "frames": len(offsets), "maxGapMs": None, "complete": False, "shortfall": None}
    if not offsets:
        coverage["shortfall"] = "no_frames"
        return coverage
    gaps = [b - a for a, b in zip(offsets, offsets[1:])]
    coverage["maxGapMs"] = max(gaps) if gaps else 0
    edge = max(VIDEO_EDGE_TOLERANCE_MS, int((reference or 0) * 0.02))
    if reference is None:
        coverage["shortfall"] = "no_reference_duration"
    elif seg_start is not None and seg_start > VIDEO_START_TOLERANCE_MS:
        coverage["shortfall"] = "segment_starts_late"
    elif duration_ms and seg_end is not None and seg_end < duration_ms - edge:
        coverage["shortfall"] = "segment_ends_early"
    elif offsets[0] > VIDEO_EDGE_TOLERANCE_MS:
        coverage["shortfall"] = "first_frame_late"
    elif offsets[-1] < reference - edge:
        coverage["shortfall"] = "last_frame_early"
    elif coverage["maxGapMs"] > VIDEO_FRAME_GAP_MAX_MS:
        coverage["shortfall"] = "frame_gap"
    else:
        coverage["complete"] = True
    return coverage


class VideoIntelligenceAdapter:
    capability = mp.CAP_VIDEO
    provider = "google.videointelligence"
    model = "builtin/stable"
    rendition_version = "inline-original-v1"

    def __init__(self, *, loader: Optional[GoogleCredentialLoader] = None, base_url: str = VIDEO_BASE_URL,
                 inline_max_bytes: Optional[int] = None, operation_window_seconds: Optional[int] = None,
                 max_submissions: Optional[int] = None, lost_reservation_seconds: float = 120.0,
                 request_timeout: float = 60.0, clock: Callable[[], float] = time.time,
                 probe: Callable[..., Dict[str, Any]] = video_probe.probe_duration,
                 inline_poll_seconds: Optional[float] = None, sleep: Callable[[float], None] = time.sleep,
                 monotonic: Callable[[], float] = time.monotonic):
        self._loader = loader
        self.base_url = base_url.rstrip("/")
        self.inline_max_bytes = inline_max_bytes or _int_env("RORA_VIDEO_INLINE_MAX_BYTES", 12 * 1024 * 1024,
                                                             1024, 64 * 1024 * 1024)
        self.window = operation_window_seconds or _int_env("RORA_VIDEO_OPERATION_WINDOW_SECONDS", 600, 30, 3600)
        self.max_submissions = max_submissions or _int_env("RORA_VIDEO_MAX_SUBMISSIONS", 2, 1, 5)
        self.lost_reservation_seconds = lost_reservation_seconds
        self.timeout = request_timeout
        self.clock = clock
        self.probe = probe
        # How long one pass keeps polling a running operation itself before it
        # hands the job back to the queue (whose retries are whole seconds, at
        # least 5, and re-read the object). Google's processing time is not
        # shortened; only the wait after it finishes is. 0 turns it off.
        self.inline_poll_seconds = (_int_env("RORA_VIDEO_INLINE_POLL_SECONDS", 30, 0, 60)
                                    if inline_poll_seconds is None else max(0.0, float(inline_poll_seconds)))
        self.sleep = sleep
        self.monotonic = monotonic
        self.submits = 0
        self.polls = 0

    @property
    def loader(self) -> GoogleCredentialLoader:
        return self._loader or default_loader()

    def configured(self) -> bool:
        return self.loader.configured()

    def describe(self) -> Dict[str, Any]:
        return {"provider": self.provider, "model": self.model, "auth": "service_account_oauth",
                **{k: v for k, v in self.loader.status().public().items() if k != "scope"},
                "credentialEnv": ["RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON",
                                  "RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE", "GOOGLE_APPLICATION_CREDENTIALS"],
                "inlineMaxBytes": self.inline_max_bytes, "operationWindowSeconds": self.window,
                "maxSubmissions": self.max_submissions, "inlinePollSeconds": self.inline_poll_seconds,
                "durationProbe": "ffprobe" if shutil.which("ffprobe") else "container_parser"}

    def poll_delay(self, elapsed: float) -> float:
        if elapsed < 30:
            return 5.0
        if elapsed < 120:
            return 10.0
        return 20.0

    def inline_step(self, elapsed: float) -> float:
        """The wait between two polls inside one pass (seconds since the submit)."""
        if elapsed < 10:
            return 1.0
        if elapsed < 30:
            return 2.0
        return 3.0

    # ── HTTP ────────────────────────────────────────────────────────────────

    def _request(self, method: str, url: str, **kwargs):
        try:
            session = self.loader.session()
        except CredentialsUnavailable as exc:
            raise _ProviderFailure("unavailable_required", {"kind": "config", "code": "credentials_" + exc.status.status,
                                                            "reason": exc.status.reason}) from exc
        try:
            return session.request(method, url, timeout=self.timeout, **kwargs)
        except Exception as exc:  # noqa: BLE001
            if type(exc).__name__ in ("RefreshError", "TransportError") or "google.auth" in type(exc).__module__:
                # The token endpoint refused or could not be reached. Stated as
                # an authentication failure; the item stays held and retries.
                raise _ProviderFailure("failed", {"kind": "auth", "code": "token_refresh_failed",
                                                  "reason": type(exc).__name__}) from exc
            raise _ProviderFailure("failed", {"kind": "transient", "code": "transport_error",
                                              "reason": type(exc).__name__}) from exc

    def submit(self, data: bytes) -> str:
        body = {"inputContent": base64.b64encode(data).decode("ascii"),
                "features": ["EXPLICIT_CONTENT_DETECTION"],
                "videoContext": {"explicitContentDetectionConfig": {"model": self.model}}}
        response = self._request("POST", f"{self.base_url}/v1/videos:annotate", json=body)
        payload = _safe_json(response)
        if response.status_code != 200:
            status, error = classify_http_failure(response.status_code, payload)
            raise _ProviderFailure(status, error)
        name = payload.get("name") if isinstance(payload, dict) else None
        if not isinstance(name, str) or "/operations/" not in name:
            raise _ProviderFailure("failed", {"kind": "transient", "code": "malformed_operation"})
        self.submits += 1
        return name

    def fetch_operation(self, name: str) -> Tuple[int, Any]:
        self.polls += 1
        response = self._request("GET", f"{self.base_url}/v1/{name}")
        return response.status_code, _safe_json(response)

    # ── the capability ──────────────────────────────────────────────────────

    def screen(self, data: bytes, *, sha256: str, owner: Optional[int], store: Optional[ScreeningStore],
               mime: Optional[str] = None, attempt: int = 1,
               mapping_version: str = mp.MAPPING_VERSION) -> Dict[str, Any]:
        now = self.clock()
        common = dict(provider=self.provider, model=self.model, started_at=now, attempt=attempt)
        t0 = time.monotonic()
        probe = self.probe(data, mime)
        normalize_ms = int((time.monotonic() - t0) * 1000)
        context = {"probe": probe, "normalizeMs": normalize_ms, "mapping": mapping_version, "common": common}
        if store is None or owner is None:
            # Operation names must be persisted before polling. Without a store
            # there is nowhere to persist one, so nothing is submitted. Rora's own: never an unchecked pass.
            return capability_result("failed", error={"kind": "transient", "code": "no_operation_store"},
                                     ownFailure=True, **common)
        key = ScreeningKey(sha256, self.capability, self.provider, self.model, self.rendition_version, int(owner))
        row = store.get(key)
        if reusable(row, now):
            return self._evaluate_frames(key, store, row["signals"], context, reused=True, row=row)
        if not self.configured():
            status = self.loader.status()
            return capability_result("unavailable_required",
                                     error={"kind": "config", "code": "credentials_" + status.status,
                                            "reason": status.reason}, **common)
        if len(data) > self.inline_max_bytes:
            # Rora's own limit (the bytes are never sent): never an unchecked pass.
            return capability_result("failed", completed_at=now, coverage={
                "kind": "provider_frames", "complete": False, "shortfall": "inline_size_exceeded",
                "bytes": len(data), "inlineMaxBytes": self.inline_max_bytes},
                error={"kind": "coverage", "code": "inline_size_exceeded"}, ownFailure=True, **common)
        try:
            result = self._advance(key, store, row, data, context, now)
        except _ProviderFailure as failure:
            # `videoUnanswered`: the request to Video Intelligence, or its answer, failed (owner decision V-1:
            # media_assessment.apply_unchecked_rule decides; a setup failure still holds).
            return capability_result(failure.status, error=failure.error, videoUnanswered=True, **common)
        result = self._settle_inline(key, store, data, context, result)
        if result.get("status") in ("failed", "unavailable_required"):
            result.setdefault("videoUnanswered", True)
        return result

    def _advance(self, key, store, row, data, context, now):
        """One step: submit, take over an abandoned reservation, or poll once."""
        common = context["common"]
        if row and row.get("status") == "pending":
            if row.get("operationName"):
                return self._poll(key, store, row, data, context)
            if now - (row.get("submittedAt") or now) < self.lost_reservation_seconds:
                # Another worker reserved these bytes and is submitting now.
                return capability_result("pending", retry_after=5.0, error=None,
                                         coverage=None, waitingFor="reservation", **common)
            # A reservation without an operation outlived its grace period:
            # its submitter died before persisting. Take it over.
            store.requeue(key, {"kind": "transient", "code": "reservation_abandoned"}, now)
            return self._submit(key, store, data, context, submissions=(row.get("error") or {}).get("submissions", 0))
        row, owned = store.reserve(key, now)
        if not owned:
            if reusable(row, now):
                return self._evaluate_frames(key, store, row["signals"], context, reused=True, row=row)
            if row and row.get("operationName"):
                return self._poll(key, store, row, data, context)
            return capability_result("pending", retry_after=5.0, waitingFor="reservation", **common)
        return self._submit(key, store, data, context, submissions=(row.get("error") or {}).get("submissions", 0))

    def _settle_inline(self, key, store, data, context, result):
        """Keep polling a running operation for up to `inline_poll_seconds`.

        The operation name is already persisted, so a worker that dies here
        resumes it on the next pass; nothing is released before the operation
        has finished with complete coverage (the same _poll decides). On a
        transport or credential failure the pass stops and the pending result
        goes back to the queue's retry, as it always did.
        """
        if self.inline_poll_seconds <= 0:
            return result
        deadline = self.monotonic() + self.inline_poll_seconds
        while result.get("status") == "pending" and result.get("operationRef"):
            row = store.get(key)
            if not row or row.get("status") != "pending" or not row.get("operationName"):
                break
            elapsed = self.clock() - (row.get("submittedAt") or self.clock())
            step = self.inline_step(elapsed)
            if self.monotonic() + step > deadline:
                break
            self.sleep(step)
            try:
                result = self._poll(key, store, row, data, context)
            except _ProviderFailure:
                break
        return result

    def _submit(self, key, store, data, context, *, submissions: int):
        common = context["common"]
        if submissions >= self.max_submissions:
            store.fail(key, {"kind": "coverage", "code": "submissions_exhausted"}, self.clock())
            return capability_result("failed", error={"kind": "coverage", "code": "submissions_exhausted"},
                                     completed_at=self.clock(), **common)
        t0 = time.monotonic()
        try:
            name = self.submit(data)
        except _ProviderFailure as failure:
            # Nothing billable was created; the reservation is released for a retry.
            store.fail(key, failure.error, self.clock())
            raise
        submit_ms = int((time.monotonic() - t0) * 1000)
        # Persist BEFORE polling: a restart from here resumes this operation.
        store.set_operation(key, name, submissions + 1, self.clock())
        logger.info("Video Intelligence operation submitted",
                    extra={"extra": {"operation": name.rsplit("/", 1)[-1], "submission": submissions + 1}})
        return capability_result("pending", operation_ref=name, retry_after=self.poll_delay(0),
                                 timings={"normalizeMs": context["normalizeMs"], "providerSubmitMs": submit_ms},
                                 **common)

    def _resubmit_or_fail(self, key, store, row, data, context, error, returned=None):
        if returned is not None and returned.get("verdict") == "refuse" \
                and mp.unchecked_passes(context["mapping"], "video"):
            # Owner decision V-1: a certain refusal Video Intelligence DID return is final; never resubmitted away.
            store.fail(key, error, self.clock())
            return capability_result("failed", error=error, completed_at=self.clock(), returned=returned,
                                     operation_ref=row.get("operationName"), **context["common"])
        submissions = (row.get("error") or {}).get("submissions", 0)
        if submissions < self.max_submissions:
            store.requeue(key, error, self.clock())
            logger.warning("Video Intelligence result incomplete; resubmitting once",
                           extra={"extra": {"code": error.get("code"), "submissions": submissions}})
            return self._submit(key, store, data, context, submissions=submissions)
        store.fail(key, error, self.clock())
        return capability_result("failed", error=error, completed_at=self.clock(),
                                 **({"returned": returned} if returned else {}), **context["common"])

    def _poll(self, key, store, row, data, context):
        common = context["common"]
        name = row["operationName"]
        submitted = row.get("submittedAt") or self.clock()
        elapsed = self.clock() - submitted
        status_code, body = self.fetch_operation(name)
        if status_code == 404:
            return self._resubmit_or_fail(key, store, row, data, context,
                                          {"kind": "transient", "code": "operation_not_found"})
        if status_code != 200:
            status, error = classify_http_failure(status_code, body)
            if status == "failed" and error["kind"] == "transient" and elapsed < self.window:
                return capability_result("pending", operation_ref=name, retry_after=self.poll_delay(elapsed),
                                         error=error, **common)
            return capability_result(status, operation_ref=name, error=error, **common)
        if not isinstance(body, dict) or not body.get("done"):
            if elapsed >= self.window:
                error = {"kind": "timeout", "code": "operation_window_exceeded", "elapsedSeconds": int(elapsed)}
                store.fail(key, error, self.clock())
                return capability_result("failed", operation_ref=name, error=error, completed_at=self.clock(), **common)
            progress = None
            try:
                progress = body["metadata"]["annotationProgress"][0].get("progressPercent")
            except (KeyError, IndexError, TypeError, AttributeError):
                pass
            return capability_result("pending", operation_ref=name, retry_after=self.poll_delay(elapsed),
                                     progressPercent=progress, **common)
        if body.get("error"):
            code = body["error"].get("code") if isinstance(body["error"], dict) else None
            code = code if isinstance(code, int) and not isinstance(code, bool) else None
            setup = _rpc_setup_failure(code, "operation_error")
            if setup is not None:
                # PS-SAFE-WORKER-774: RPC 7 / 16 inside a finished operation is a setup failure (403 / 401): it
                # retries, then holds; never resubmitted, never an unchecked pass.
                status, error = setup
                store.fail(key, error, self.clock())
                return capability_result(status, operation_ref=name, error=error, completed_at=self.clock(), **common)
            error = {"kind": "transient" if code in _TRANSIENT_RPC else "permanent",
                     "code": "operation_error", "rpcCode": code}
            if error["kind"] == "transient":
                return self._resubmit_or_fail(key, store, row, data, context, error)
            store.fail(key, error, self.clock())
            return capability_result("failed", operation_ref=name, error=error, completed_at=self.clock(), **common)
        response = body.get("response") if isinstance(body.get("response"), dict) else {}
        results = response.get("annotationResults")
        # Owner decision V-1: every frame Video Intelligence returned counts, in any annotation result, beside an
        # error or in a miscounted list included; a certain refusal among them is never discarded.
        returned = _video_returned_verdict(results, context["mapping"])
        if not isinstance(results, list) or len(results) != 1 or not isinstance(results[0], dict):
            return self._resubmit_or_fail(key, store, row, data, context,
                                          {"kind": "transient", "code": "malformed_annotation_results"}, returned)
        result = results[0]
        explicit = result.get("explicitAnnotation") if isinstance(result.get("explicitAnnotation"), dict) else {}
        frames = explicit.get("frames")
        if result.get("error"):
            # A per-video error means the frames, if any, are partial. Never a pass on them alone.
            rpc = result["error"].get("code") if isinstance(result["error"], dict) else None
            rpc = rpc if isinstance(rpc, int) and not isinstance(rpc, bool) else None
            setup = _rpc_setup_failure(rpc, "video_error")
            if setup is not None:
                # PS-SAFE-WORKER-774: RPC 7 / 16 on the video is a setup failure, except that a certain refusal
                # Video Intelligence returned beside it still wins (the refusal-first branch of _resubmit_or_fail).
                status, error = setup
                if returned is not None and returned.get("verdict") == "refuse" \
                        and mp.unchecked_passes(context["mapping"], "video"):
                    return self._resubmit_or_fail(key, store, row, data, context, error, returned)
                store.fail(key, error, self.clock())
                return capability_result(status, operation_ref=name, error=error, completed_at=self.clock(),
                                         **({"returned": returned} if returned else {}), **common)
            return self._resubmit_or_fail(key, store, row, data, context,
                                          {"kind": "coverage", "code": "video_error", "rpcCode": rpc}, returned)
        if not isinstance(frames, list) or not frames:
            error = {"kind": "permanent", "code": "empty_frames"}
            store.fail(key, error, self.clock())
            return capability_result("failed", operation_ref=name, error=error, completed_at=self.clock(), **common)
        signals = {"segment": result.get("segment"),
                   "frames": [{"timeOffsetMs": parse_offset_ms((f or {}).get("timeOffset")) if isinstance(f, dict) else None,
                               "adult": (f or {}).get("pornographyLikelihood") if isinstance(f, dict) else None}
                              for f in frames]}
        coverage = video_coverage(signals["segment"], [f["timeOffsetMs"] for f in signals["frames"]],
                                  context["probe"].get("durationMs"))
        coverage["durationSource"] = context["probe"].get("method")
        if not coverage["complete"]:
            return self._resubmit_or_fail(key, store, row, data, context,
                                          {"kind": "coverage", "code": "coverage_incomplete",
                                           "shortfall": coverage["shortfall"]}, returned)
        known = all(isinstance(f["adult"], str) and f["adult"] in LIKELIHOOD_SCORE and f["adult"] != "UNKNOWN"
                    for f in signals["frames"])
        if known:
            store.complete(key, signals, coverage, self.clock())
        else:
            # An UNKNOWN or unrecognised bucket is not a complete answer: nothing
            # is stored for reuse, and the evaluation below routes it to review.
            store.fail(key, {"kind": "permanent", "code": "unknown_likelihood"}, self.clock())
        wait_ms = int((self.clock() - submitted) * 1000)
        return self._evaluate_frames(key, store, signals, context, reused=False, row=row,
                                     coverage=coverage, wait_ms=wait_ms)

    def _evaluate_frames(self, key, store, signals, context, *, reused, row, coverage=None, wait_ms=0):
        common = context["common"]
        frames = (signals or {}).get("frames") or []
        if coverage is None:
            coverage = (row or {}).get("coverage") or video_coverage(
                (signals or {}).get("segment"), [f.get("timeOffsetMs") for f in frames],
                context["probe"].get("durationMs"))
        decisions = [mp.decide_suitability({"modality": "video", "adult": f.get("adult")}, context["mapping"])
                     for f in frames]
        if not decisions:
            return capability_result("failed", error={"kind": "permanent", "code": "empty_frames"}, **common)
        verdict = mp.combine_suitability(decisions)
        unchecked = sum(1 for decision in decisions if decision.get("unchecked"))
        extra = {"unchecked": {"reason": "videointelligence_incomplete", "frames": unchecked}} \
            if unchecked and verdict["verdict"] == "pass" else {}
        return capability_result("completed", outcome=verdict["verdict"], reason_codes=verdict["reasonCodes"],
                                 coverage=coverage, operation_ref=(row or {}).get("operationName"),
                                 completed_at=self.clock(), reused=reused, mappingVersion=context["mapping"],
                                 timings={"normalizeMs": context["normalizeMs"], "providerWaitMs": wait_ms},
                                 **extra, **common)


# ── suitability.video_frames_supplementary : optional, never complete ────────

class FfmpegFrameExtractor:
    """Bounded single-frame extraction. Used only when ffmpeg is on PATH."""

    def __init__(self, binary: Optional[str] = None, timeout: float = 20.0):
        self.binary = binary or shutil.which("ffmpeg")

    def available(self) -> bool:
        return bool(self.binary)

    def extract(self, data: bytes, timestamps_ms: Sequence[int]) -> List[Tuple[int, bytes]]:
        directory = tempfile.mkdtemp(prefix="rora-frames-")
        path = os.path.join(directory, "clip")
        out: List[Tuple[int, bytes]] = []
        try:
            descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, "wb") as handle:
                handle.write(data)
            for stamp in timestamps_ms:
                completed = subprocess.run(
                    [self.binary, "-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe", "-threads", "1",
                     "-ss", f"{stamp / 1000:.3f}", "-i", path, "-frames:v", "1", "-vf", "scale=640:-2",
                     "-f", "image2pipe", "-vcodec", "mjpeg", "-"],
                    stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                    timeout=20, env={"PATH": "/usr/bin:/bin"},
                    preexec_fn=video_probe._limit_child if os.name == "posix" else None, check=False)
                if completed.returncode == 0 and completed.stdout:
                    out.append((stamp, completed.stdout))
        except (OSError, subprocess.SubprocessError):
            pass
        finally:
            try:
                os.unlink(path)
            except OSError:
                pass
            try:
                os.rmdir(directory)
            except OSError:
                pass
        return out


class SupplementaryVideoFrames:
    """Vision on sampled video frames. Supplementary ONLY.

    It never substitutes for `suitability.video`, its coverage is always
    `complete: false`, and its result can only make an outcome stricter. The
    record states the exact sample timestamps and interval; `framesTotal` is not
    invented from the number of samples.
    """

    capability = mp.CAP_VIDEO_FRAMES
    provider = "google.vision"
    model = "builtin/stable"

    def __init__(self, vision: VisionSafeSearchAdapter, *, enabled: Optional[bool] = None,
                 extractor: Any = None, max_samples: int = 32, min_interval_ms: int = 1000):
        self.vision = vision
        self.enabled = (_env("RORA_VIDEO_FRAME_SAMPLING").lower() == "on") if enabled is None else enabled
        self.extractor = extractor if extractor is not None else FfmpegFrameExtractor()
        self.max_samples = max_samples
        self.min_interval_ms = min_interval_ms

    def describe(self) -> Dict[str, Any]:
        return {"enabled": self.enabled, "extractor": "available" if self.extractor.available() else "unavailable",
                "maxSamples": self.max_samples, "minIntervalMs": self.min_interval_ms, "neverComplete": True}

    def plan(self, duration_ms: Optional[int]) -> Tuple[List[int], int]:
        if not duration_ms:
            interval = self.min_interval_ms
            return [i * interval for i in range(self.max_samples)], interval
        interval = max(self.min_interval_ms, int(math.ceil(duration_ms / self.max_samples)))
        stamps = [interval // 2 + i * interval for i in range(self.max_samples) if interval // 2 + i * interval < duration_ms]
        return stamps or [0], interval

    def screen(self, data: bytes, *, duration_ms: Optional[int], attempt: int = 1,
               mapping_version: str = mp.MAPPING_VERSION) -> Dict[str, Any]:
        common = dict(provider=self.provider, model=self.model, started_at=time.time(), attempt=attempt)
        if not self.enabled:
            return capability_result("unavailable_not_required", error=None, reason="disabled", **common)
        if not self.extractor.available():
            return capability_result("unavailable_not_required", reason="extractor_unavailable", **common)
        if not self.vision.configured():
            return capability_result("unavailable_not_required", reason="vision_unconfigured", **common)
        stamps, interval = self.plan(duration_ms)
        extracted = self.extractor.extract(data, stamps)
        coverage = {"kind": "sampled_frames", "sampleTimestampsMs": [s for s, _ in extracted],
                    "requestedTimestampsMs": stamps, "intervalMs": interval, "durationMs": duration_ms,
                    "framesSampled": len(extracted), "complete": False}
        renditions = []
        for index, (_stamp, jpeg) in enumerate(extracted):
            try:
                _inspection, rendered = mr.render(jpeg, frame_limit=1)
                renditions.append(mr.Rendition(index, rendered[0].jpeg, rendered[0].width, rendered[0].height))
            except mr.DecodeError:
                continue
        if not renditions:
            return capability_result("failed", coverage=coverage, error={"kind": "permanent", "code": "no_samples"},
                                     **common)
        unique, by_frame = mr.unique_renditions(renditions)
        try:
            answers = self.vision.annotate(unique)
        except _ProviderFailure as failure:
            # PS-SAFE-WORKER-773: every answer Vision returned counts. A refusal among them (beside an error or in a
            # miscounted response included) refuses, as a completed sampler result does; otherwise the sampler
            # failed and, being supplementary, adds nothing.
            refusals = [d for d in (mp.decide_suitability({"modality": "image", **{k: a.get(k) for k in ("adult", "racy", "violence")}},
                                                          mapping_version) for a in failure.observed if isinstance(a, dict))
                        if d["verdict"] == "refuse"]
            if refusals:
                return capability_result("completed", outcome="refuse",
                                         reason_codes=sorted({c for d in refusals for c in d["reasonCodes"]}),
                                         coverage=coverage, completed_at=time.time(),
                                         partial={"reason": "vision_partial_answer", "kind": failure.error.get("kind"),
                                                  "code": failure.error.get("code"), "refusalsReturned": len(refusals)},
                                         **common)
            return capability_result("failed", coverage=coverage, error=failure.error, **common)
        decisions = [mp.decide_suitability({"modality": "image", **(answers.get(by_frame[r.frame_index])
                                                                     if isinstance(answers.get(by_frame[r.frame_index]), dict)
                                                                     else {})}, mapping_version) for r in renditions]
        verdict = mp.combine_suitability(decisions)
        return capability_result("completed", outcome=verdict["verdict"], reason_codes=verdict["reasonCodes"],
                                 coverage=coverage, completed_at=time.time(), **common)


# ── registry ─────────────────────────────────────────────────────────────────

class ProviderSet:
    def __init__(self, *, vision: Optional[VisionSafeSearchAdapter] = None,
                 video: Optional[VideoIntelligenceAdapter] = None,
                 video_frames: Optional[SupplementaryVideoFrames] = None,
                 specialists: Optional[Dict[str, Any]] = None):
        self.vision = vision or VisionSafeSearchAdapter()
        self.video = video or VideoIntelligenceAdapter()
        self.video_frames = video_frames or SupplementaryVideoFrames(self.vision)
        self.specialists = specialists if specialists is not None else default_specialists()


_providers: Optional[ProviderSet] = None
_providers_lock = threading.Lock()


def providers() -> ProviderSet:
    global _providers
    with _providers_lock:
        if _providers is None:
            _providers = ProviderSet()
        return _providers


def configure_providers(provider_set: Optional[ProviderSet]) -> None:
    """Install a provider set explicitly (tests, the E2E proof). None resets."""
    global _providers
    with _providers_lock:
        _providers = provider_set


# ── capability reporting ─────────────────────────────────────────────────────

def image_screening_available() -> bool:
    return providers().vision.configured()


def video_screening_available() -> bool:
    return providers().video.configured()


#: Read by the previous adapter; inert now. Reported by NAME when set, so a
#: stale setting cannot look as if it still does something.
OBSOLETE_ENV = ("GOOGLE_VIDEO_INTELLIGENCE_API_KEY", "RORA_CSAM_PROVIDER", "RORA_CSAM_ENDPOINT",
                "RORA_CSAM_API_KEY", "RORA_VIDEO_SCAN_TIMEOUT_SECONDS")


def capability_report(policy: Optional[Mapping[str, Any]] = None) -> Dict[str, Any]:
    """What is actually screened right now. Non-secret, for the operator surface."""
    policy = policy or mp.resolve_policy(None)
    current = providers()
    specialists = {cap: adapter.describe(policy) for cap, adapter in current.specialists.items()}
    return {
        "mappingVersion": mp.MAPPING_VERSION,
        "ignoredEnv": [name for name in OBSOLETE_ENV if _env(name)],
        "capabilities": {
            mp.CAP_IMAGE: current.vision.describe(),
            mp.CAP_VIDEO: current.video.describe(),
            mp.CAP_VIDEO_FRAMES: current.video_frames.describe(),
            **specialists,
        },
        "unsupportedClasses": sorted(mp.UNSUPPORTED_CLASSES - {"unknown"}),
        "note": "No general classifier produces a child-safety finding. Specialist capabilities are "
                "interfaces awaiting vendor access and are not active.",
    }


# ── legacy single-object entry point ─────────────────────────────────────────

def screen_media(url: str, kind: str) -> Dict[str, Any]:
    """Screen one object by reference; the legacy per-URL contract.

    Returns `{"action", "reasonCodes", "opensChildSafetyCase": False, "detail"}`
    with action in pass / pending / retry / manual / review / remove. A general
    classifier never opens a child-safety case.
    """
    import media_assessment  # local: media_assessment imports this module
    return media_assessment.screen_reference({"url": url, "kind": kind})
