#!/usr/bin/env python3
"""Check the Video Intelligence setup once the real service-account key exists.

    python3 tools/verify_video_setup.py            credentials + token only (no annotate call)
    python3 tools/verify_video_setup.py --probe    also submits ONE tiny benign synthetic clip
    python3 tools/verify_video_setup.py --adapter  screens ONE such clip through the worker's own path

Run it where the worker runs (same variables). It reads the credential the
same way the worker does — RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON, then
RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_FILE, then GOOGLE_APPLICATION_CREDENTIALS
(a path) — mints an OAuth token, and prints only non-secret facts: where the
credential came from, its type, the service account's DOMAIN (not its name),
whether its project matches the expected one, and whether a token was minted.
The key, the token and the full account name are never printed.

--probe sends a 3-second, 160×120 Motion-JPEG clip of drawn gradients (made
here, nothing real in it) to videos:annotate with EXPLICIT_CONTENT_DETECTION,
polls the operation for up to --timeout seconds, and reports the HTTP status,
whether it finished, the frame count and segment, and the elapsed time. One
probe is one billable request (Video Intelligence bills per started minute
after the free tier). Without --probe or --adapter no annotate call is made.

--adapter screens the same kind of clip through the worker's own path instead:
media_assessment.assess_object → VideoIntelligenceAdapter.screen (submit, the
operation persisted before polling, poll) → the versioned mapping →
decide_subject, and reports the capability status, outcome, coverage and the
decision the worker would hand the database. A benign clip should end in
`decision: release` with a complete video check. The operation is kept in
memory only; nothing is written to a database.

Exit codes: 0 ok · 1 credentials missing/invalid · 2 token not minted ·
3 project mismatch · 4 probe failed.
"""

from __future__ import annotations

import argparse
import base64
import os
import sys
import time
from typing import Mapping, Optional, TextIO

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import google_credentials as gc  # noqa: E402
import safety_providers as sp  # noqa: E402
import synthetic_media  # noqa: E402

EXPECTED_PROJECT = "project-4a46ffd6-fff3-469e-8c0"


def _domain(principal: Optional[str]) -> Optional[str]:
    if not principal or "@" not in principal:
        return None
    return principal.split("@", 1)[1]


def main(argv=None, *, env: Optional[Mapping[str, str]] = None, base_url: str = sp.VIDEO_BASE_URL,
         out: TextIO = sys.stdout, poll_seconds: float = 5.0) -> int:
    """`env`, `base_url` and `poll_seconds` are parameters for the proof only; the CLI has no way to change them."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--probe", action="store_true", help="submit one tiny benign synthetic clip")
    parser.add_argument("--adapter", action="store_true",
                        help="screen one tiny benign synthetic clip through the worker's adapter, mapping and decision")
    parser.add_argument("--expect-project", default=EXPECTED_PROJECT)
    parser.add_argument("--timeout", type=float, default=180.0, help="seconds to wait for the probe operation")
    args = parser.parse_args(argv)

    def say(key, value):
        out.write(f"{key}: {value}\n")

    loader = gc.GoogleCredentialLoader(env if env is not None else os.environ)
    status = loader.status()
    say("credential_status", status.status)
    say("credential_source", status.source or "-")
    if status.reason:
        say("reason", status.reason)
    if status.ignored_env:
        say("ignored_variables", ",".join(status.ignored_env))
    if status.status != "configured":
        say("result", "FAIL credentials")
        return 1
    say("credential_type", status.credential_type)
    say("service_account_domain", _domain(status.principal) or "-")
    say("project_id", status.project_id or "-")
    project_ok = status.project_id == args.expect_project
    say("project_matches_expected", "yes" if project_ok else f"no (expected {args.expect_project})")

    token_started = time.monotonic()
    token = loader.verify_token()
    say("token_minted", "yes" if token.get("ok") else f"no ({token.get('errorType', 'unknown')})")
    say("token_mint_ms", int((time.monotonic() - token_started) * 1000))
    if not token.get("ok"):
        say("result", "FAIL token")
        return 2
    if not project_ok:
        say("result", "FAIL project")
        return 3
    if args.adapter:
        return _adapter_check(loader, base_url=base_url, say=say, timeout=args.timeout, poll_seconds=poll_seconds)
    if not args.probe:
        say("annotate_call", "not made (pass --probe or --adapter to submit one synthetic clip)")
        say("result", "OK")
        return 0

    clip = synthetic_media.mjpeg_avi(fps=2, seconds=3)
    say("probe_clip", f"synthetic motion-jpeg avi, {len(clip)} bytes, 3.0 s")
    session = loader.session()
    started = time.monotonic()
    response = session.request("POST", f"{base_url.rstrip('/')}/v1/videos:annotate", timeout=60, json={
        "inputContent": base64.b64encode(clip).decode("ascii"), "features": ["EXPLICIT_CONTENT_DETECTION"],
        "videoContext": {"explicitContentDetectionConfig": {"model": "builtin/stable"}}})
    say("annotate_http_status", response.status_code)
    body = sp._safe_json(response)
    if response.status_code != 200:
        status_name, error = sp.classify_http_failure(response.status_code, body)
        say("annotate_error", f"{error.get('code')} {error.get('reason') or ''}".strip())
        say("result", "FAIL probe")
        return 4
    name = (body or {}).get("name", "")
    say("operation", "…/operations/" + name.rsplit("/", 1)[-1] if "/operations/" in name else "missing")
    if "/operations/" not in name:
        say("result", "FAIL probe")
        return 4
    deadline = time.monotonic() + args.timeout
    while time.monotonic() < deadline:
        time.sleep(poll_seconds)
        polled = session.request("GET", f"{base_url.rstrip('/')}/v1/{name}", timeout=30)
        payload = sp._safe_json(polled)
        if polled.status_code != 200:
            say("poll_http_status", polled.status_code)
            say("result", "FAIL probe")
            return 4
        if isinstance(payload, dict) and payload.get("done"):
            elapsed = time.monotonic() - started
            if payload.get("error"):
                say("operation_error_code", payload["error"].get("code"))
                say("result", "FAIL probe")
                return 4
            results = (payload.get("response") or {}).get("annotationResults") or [{}]
            frames = (results[0].get("explicitAnnotation") or {}).get("frames") or []
            segment = results[0].get("segment") or {}
            peak = max((f.get("pornographyLikelihood", "UNKNOWN") for f in frames),
                       key=lambda v: sp.LIKELIHOOD_SCORE.get(v, 0), default="none")
            coverage = sp.video_coverage(segment, [sp.parse_offset_ms(f.get("timeOffset")) for f in frames], 3000)
            say("operation_done", "yes")
            say("per_video_error", "yes" if results[0].get("error") else "no")
            say("frames", len(frames))
            say("segment", f"{segment.get('startTimeOffset', '?')} – {segment.get('endTimeOffset', '?')}")
            say("coverage_complete", "yes" if coverage["complete"] else f"no ({coverage['shortfall']})")
            say("max_gap_ms", coverage["maxGapMs"])
            say("peak_pornography_likelihood", peak)
            say("elapsed_seconds", f"{elapsed:.1f}")
            ok = bool(frames) and not results[0].get("error")
            say("result", "OK" if ok else "FAIL probe")
            return 0 if ok else 4
    say("operation_done", f"no (still running after {args.timeout:.0f} s)")
    say("result", "FAIL probe")
    return 4


def _adapter_check(loader, *, base_url: str, say, timeout: float, poll_seconds: float) -> int:
    """One benign synthetic clip through the worker's own screening path."""
    import media_assessment as ma  # noqa: E402 (worker modules, imported where used)
    import media_policy as mp  # noqa: E402
    from screening_store import InMemoryScreeningStore  # noqa: E402

    clip = synthetic_media.mjpeg_avi(fps=2, seconds=3)
    say("adapter_clip", f"synthetic motion-jpeg avi, {len(clip)} bytes, 3.0 s")
    adapter = sp.VideoIntelligenceAdapter(loader=loader, base_url=base_url)
    vision = sp.VisionSafeSearchAdapter()
    # The worker's composition, with the supplementary frame sampler off: the
    # required video check alone decides, as it does in production by default.
    providers = sp.ProviderSet(vision=vision, video=adapter,
                               video_frames=sp.SupplementaryVideoFrames(vision, enabled=False))
    # The launch policy (no mediaSafety block): the defaults the worker applies.
    policy = mp.resolve_policy(("verify-tool", "verify", {}))
    store = InMemoryScreeningStore()
    obj = {"objectId": "verify-adapter", "mime": "video/x-msvideo", "data": clip}
    started = time.monotonic()
    deadline = started + timeout
    submit_ms = None
    while True:
        assessed = ma.assess_object(obj, policy=policy, owner=0, store=store, provider_set=providers, attempt=1)
        result = (assessed.get("capabilities") or {}).get(mp.CAP_VIDEO) or {}
        if submit_ms is None and (result.get("timings") or {}).get("providerSubmitMs") is not None:
            submit_ms = result["timings"]["providerSubmitMs"]
        if result.get("status") != "pending":
            break
        if time.monotonic() >= deadline:
            say("video_check", f"pending (still running after {timeout:.0f} s)")
            say("result", "FAIL adapter")
            return 4
        time.sleep(poll_seconds)
    decision = ma.decide_subject([assessed], attempt=1)
    coverage = result.get("coverage") or {}
    error = result.get("error") or {}
    say("media_class", assessed.get("class"))
    say("required", ",".join(assessed.get("required") or []) or "-")
    say("video_check", result.get("status"))
    if error:
        say("video_error", f"{error.get('kind')} {error.get('code') or ''}".strip())
    say("video_outcome", result.get("outcome") or "-")
    say("reason_codes", ",".join(result.get("reasonCodes") or []) or "-")
    say("coverage_complete", "yes" if coverage.get("complete") else f"no ({coverage.get('shortfall') or '-'})")
    say("submits", adapter.submits)
    say("polls", adapter.polls)
    timings = result.get("timings") or {}
    say("frames", coverage.get("frames", coverage.get("frameCount", "-")))
    say("video_duration_ms", coverage.get("durationMs", "-"))
    say("max_gap_ms", coverage.get("maxGapMs", "-"))
    say("normalize_ms", timings.get("normalizeMs", "-"))
    say("provider_submit_ms", submit_ms if submit_ms is not None else "-")
    # Submit to completion as the worker saw it: bounded below by its poll cadence.
    say("provider_wait_ms", timings.get("providerWaitMs", "-"))
    # Google's own processing time, from the finished operation's progress record
    # (one extra read of the operation; not billed).
    say("provider_processing_ms", _provider_processing_ms(adapter, result.get("operationRef")))
    say("mapping_version", policy.get("mappingVersion"))
    say("decision", decision.get("action"))
    say("decision_reasons", ",".join(decision.get("reasonCodes") or []) or "-")
    say("elapsed_seconds", f"{time.monotonic() - started:.1f}")
    ok = result.get("status") == "completed" and decision.get("action") == "release" and adapter.submits == 1
    say("result", "OK" if ok else "FAIL adapter")
    return 0 if ok else 4


def _provider_processing_ms(adapter, name: Optional[str]):
    if not name:
        return "-"
    try:
        status, body = adapter.fetch_operation(name)
        progress = ((body or {}).get("metadata") or {}).get("annotationProgress") or [{}]
        start, end = progress[0].get("startTime"), progress[0].get("updateTime")
        if status != 200 or not start or not end:
            return "-"
        from datetime import datetime
        parse = lambda v: datetime.fromisoformat(v.replace("Z", "+00:00"))  # noqa: E731
        return int((parse(end) - parse(start)).total_seconds() * 1000)
    except Exception:  # noqa: BLE001 - a report line, never a failure of the check
        return "-"


if __name__ == "__main__":
    sys.exit(main())
