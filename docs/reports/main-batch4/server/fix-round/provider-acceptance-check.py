"""MAIN-B4 C-8.3 prerequisite P2: does Google Video Intelligence accept a ~50 MB
INLINE request from Rora's worker code? OWNER/OPERATOR ONLY, under an explicit
interactive grant. Agents never run it through the relay.

What it does, and nothing else:
  - reads ONE synthetic, non-user clip from a local path (refuses > 50,000,000 bytes)
  - calls the worker's own VideoIntelligenceAdapter.submit() once (inline base64,
    EXPLICIT_CONTENT_DETECTION) with the worker's existing service-account credentials
  - polls that one operation for at most 10 minutes, then prints a JSON receipt
No storage, database, user content, moderation record or worker state is touched.

Make a synthetic clip (about 48.8 MB, no people or user material):
  ffmpeg -f lavfi -i testsrc2=size=1920x1080:rate=30 -t 60 -c:v libx264 -b:v 6.5M -pix_fmt yuv420p synthetic-50mb.mp4
Run (credentials exactly as the worker reads them, e.g. RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON):
  python3 provider-acceptance-check.py <embed-worker dir> synthetic-50mb.mp4
PASS = submitted (HTTP 200), completed, one result, no video error, explicit frames present
(the same bar the worker uses before it treats a clip as screened).
"""
import hashlib
import json
import os
import sys
import time

worker_dir, clip = sys.argv[1], sys.argv[2]
sys.path.insert(0, worker_dir)
import safety_providers as sp  # noqa: E402

data = open(clip, "rb").read()
if len(data) > 50_000_000:
    sys.exit(f"clip is {len(data)} bytes; must be <= 50,000,000")
adapter = sp.VideoIntelligenceAdapter(inline_max_bytes=50_000_000)
receipt = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(),
           "inlineRequestBase64Chars": 4 * ((len(data) + 2) // 3), "startedAt": time.time()}
try:
    name = adapter.submit(data)
    receipt["submitted"] = True
    deadline = time.monotonic() + 600
    while time.monotonic() < deadline:
        status, body = adapter.fetch_operation(name)
        if status != 200:
            receipt.update({"pollHttpStatus": status, "error": body}); break
        if isinstance(body, dict) and body.get("done"):
            results = (body.get("response") or {}).get("annotationResults")
            first = results[0] if isinstance(results, list) and len(results) == 1 and isinstance(results[0], dict) else {}
            frames = (first.get("explicitAnnotation") or {}).get("frames")
            # Same bar the worker sets: one result, no per-video error, non-empty frames.
            receipt.update({"done": True, "operationError": body.get("error"), "resultCount": len(results or []),
                            "videoError": first.get("error"), "explicitFrames": len(frames) if isinstance(frames, list) else 0})
            break
        time.sleep(10)
    else:
        receipt["done"] = False
except sp._ProviderFailure as exc:  # noqa: SLF001
    receipt.update({"submitted": False, "status": exc.status, "error": exc.error})
receipt["pass"] = bool(receipt.get("submitted") and receipt.get("done") and not receipt.get("operationError")
                       and receipt.get("resultCount") == 1 and not receipt.get("videoError") and receipt.get("explicitFrames", 0) > 0)
receipt["finishedAt"] = time.time()
print(json.dumps(receipt, indent=2))
