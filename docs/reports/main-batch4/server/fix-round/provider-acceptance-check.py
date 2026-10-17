"""MAIN-B4 C-8.3 prerequisite P2: does Google Video Intelligence accept and fully
screen a 50,000,000-byte INLINE request made by Rora's worker code?
OWNER/OPERATOR ONLY, under an explicit interactive grant. Agents never run
`check` against Google through the relay.

  make  <out.mp4>               synthetic clip (ffmpeg testsrc2, no people or user
                                material), padded to EXACTLY 50,000,000 bytes with a
                                trailing MP4 `free` box (players and probes skip it)
  pad   <in.mp4> <out.mp4>      pad an existing smaller valid synthetic MP4 the same way
  check <embed-worker dir> <clip.mp4>
        Refuses unless the clip is exactly 50,000,000 bytes and the worker's own
        probe reads its duration. Then runs the worker's REAL screening path once:
        VideoIntelligenceAdapter.screen() with max_submissions=1 (one inline request,
        66,666,813 JSON bytes), an in-memory store (no database, storage, user
        content or worker state), polling at most 15 minutes. Credentials are read
        exactly as the worker reads them (RORA_VIDEO_INTELLIGENCE_SERVICE_ACCOUNT_JSON ...).

PASS only if ALL hold, which is exactly when the worker itself would treat the
clip as screened: exactly 50,000,000 bytes; one submission; final status
`completed`; coverage complete against the probed duration (segment, first/last
frame, gaps: `video_coverage`); every frame likelihood known (the worker stores
the result as completed, not failed). Anything else prints a truthful FAIL receipt.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

N = 50_000_000
FREE_HEADER = 8  # 32-bit size + b"free"


def pad_exact(src: str, dst: str) -> None:
    data = open(src, "rb").read()
    missing = N - len(data)
    if missing < FREE_HEADER:
        sys.exit(f"source is {len(data)} bytes; it must be at most {N - FREE_HEADER} to pad to exactly {N}")
    with open(dst, "wb") as out:
        out.write(data)
        out.write(missing.to_bytes(4, "big") + b"free")
        out.write(b"\0" * (missing - FREE_HEADER))


def make(dst: str, ffmpeg: str = "ffmpeg") -> None:
    with tempfile.TemporaryDirectory() as tmp:
        base = os.path.join(tmp, "base.mp4")
        # 60 s of synthetic 1080p test pattern at ~6.4 Mbit/s lands near 48 MB, below N.
        subprocess.run([ffmpeg, "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30",
                        "-t", "60", "-c:v", "libx264", "-b:v", "6400k", "-maxrate", "6400k", "-bufsize", "12800k",
                        "-pix_fmt", "yuv420p", "-movflags", "+faststart", base], check=True)
        pad_exact(base, dst)


def run_check(data: bytes, adapter, store, sp, *, deadline_s: float = 900, sleep=time.sleep):
    """The worker's own screening loop for one clip; returns the receipt."""
    receipt = {"bytes": len(data), "exactN": len(data) == N, "sha256": hashlib.sha256(data).hexdigest(),
               "inlineRequestBase64Chars": 4 * ((len(data) + 2) // 3)}
    probe = adapter.probe(data, "video/mp4")
    receipt["probe"] = probe
    if not receipt["exactN"] or not probe.get("durationMs"):
        receipt.update({"pass": False, "refused": "clip must be exactly 50,000,000 bytes with a probed duration"})
        return receipt
    key_owner = 0  # synthetic owner id in the in-memory store only
    started = time.monotonic()
    result = None
    while time.monotonic() - started < deadline_s:
        result = adapter.screen(data, sha256=receipt["sha256"], owner=key_owner, store=store, mime="video/mp4")
        if result.get("status") != "pending":
            break
        sleep(min(30.0, max(5.0, float(result.get("retryAfterSeconds") or 10.0))))
    rows = list(store.rows.values())
    receipt.update({
        "submissions": adapter.submits, "polls": adapter.polls,
        "final": {k: (result or {}).get(k) for k in ("status", "outcome", "reasonCodes", "coverage", "error", "operationRef")},
        "storeStatus": rows[0]["status"] if rows else None,
        "storeError": rows[0].get("error") if rows else None,
    })
    coverage = (result or {}).get("coverage") or {}
    receipt["pass"] = bool(receipt["exactN"] and adapter.submits == 1 and (result or {}).get("status") == "completed"
                           and coverage.get("complete") is True and not coverage.get("durationUnknown")
                           and receipt["storeStatus"] == "completed")
    return receipt


def main(argv):
    if len(argv) >= 2 and argv[0] == "make":
        make(argv[1], shutil.which("ffmpeg") or "ffmpeg")
        print(json.dumps({"made": argv[1], "bytes": os.path.getsize(argv[1])}))
        return 0
    if len(argv) >= 3 and argv[0] == "pad":
        pad_exact(argv[1], argv[2])
        print(json.dumps({"padded": argv[2], "bytes": os.path.getsize(argv[2])}))
        return 0
    if len(argv) >= 3 and argv[0] == "check":
        sys.path.insert(0, argv[1])
        import safety_providers as sp  # noqa: E402
        from screening_store import InMemoryScreeningStore  # noqa: E402
        adapter = sp.VideoIntelligenceAdapter(inline_max_bytes=N, max_submissions=1)
        receipt = run_check(open(argv[2], "rb").read(), adapter, InMemoryScreeningStore(), sp)
        receipt["finishedAt"] = time.time()
        print(json.dumps(receipt, indent=2, default=str))
        return 0 if receipt["pass"] else 1
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
