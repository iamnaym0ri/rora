#!/usr/bin/env python3
"""Check the Video Intelligence setup once the real service-account key exists.

    python3 tools/verify_video_setup.py            credentials + token only (no annotate call)
    python3 tools/verify_video_setup.py --probe    also submits ONE tiny benign synthetic clip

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
after the free tier). Without --probe no annotate call is made.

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

    token = loader.verify_token()
    say("token_minted", "yes" if token.get("ok") else f"no ({token.get('errorType', 'unknown')})")
    if not token.get("ok"):
        say("result", "FAIL token")
        return 2
    if not project_ok:
        say("result", "FAIL project")
        return 3
    if not args.probe:
        say("annotate_call", "not made (pass --probe to submit one synthetic clip)")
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


if __name__ == "__main__":
    sys.exit(main())
