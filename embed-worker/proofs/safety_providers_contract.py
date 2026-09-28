"""Contract proof for safety_providers: the decision table, offline.

No network. Provider responses are injected, so this asserts the thing that has
to be right — which action a given signal produces — rather than whether Google
was reachable on the day it ran.

    python3 proofs/safety_providers_contract.py
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import safety_providers as sp  # noqa: E402

checks = []


def check(name, actual, expected):
    ok = actual == expected
    checks.append(ok)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}")
    if not ok:
        print(f"        expected {expected!r}\n        actual   {actual!r}")


def with_env(**kw):
    for k, v in kw.items():
        if v is None:
            os.environ.pop(k, None)
        else:
            os.environ[k] = v


CLEARED = dict(
    GOOGLE_VISION_API_KEY=None,
    GOOGLE_VIDEO_INTELLIGENCE_API_KEY=None,
    RORA_CSAM_PROVIDER=None,
    RORA_CSAM_ENDPOINT=None,
    RORA_CSAM_API_KEY=None,
)

# ── 1. Unconfigured is "manual", never "pass" ────────────────────────────────
with_env(**CLEARED)
check("no Vision key -> image is manual, not pass", sp.screen_image("u")[0], "manual")
check("no Video key -> video is manual, not pass", sp.screen_video("u")[0], "manual")
check("capability report names manual review for video",
      sp.capability_report()["video"], "manual_review")
check("capability report does not claim csam detection",
      sp.capability_report()["csam"], "derived")

# ── 2. A provider that errors yields review, never pass ──────────────────────
with_env(GOOGLE_VISION_API_KEY="k")
sp._vision_safesearch = lambda url, key: None  # simulate an outage
check("Vision outage -> review", sp.screen_image("u")[0], "review")
check("Vision outage carries a reason code", sp.screen_image("u")[1], ["screening_unavailable"])

# ── 2b. The inline read, and its cap ────────────────────────────────────────
class _Resp:
    def __init__(self, chunks, length=None):
        self.status_code = 200
        self._chunks, self.headers = chunks, ({"Content-Length": str(length)} if length else {})
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def raise_for_status(self): pass
    def iter_content(self, chunk_size=0): return iter(self._chunks)

class _Req:
    def __init__(self, resp): self._resp = resp
    def get(self, *a, **kw): return self._resp

sp._requests = lambda: _Req(_Resp([b"x" * 10]))
check("a small object reads inline", sp._fetch_bytes("https://fixture.invalid/image.jpg", max_bytes=100), b"x" * 10)

sp._requests = lambda: _Req(_Resp([b"x" * 10], length=999))
check("a declared oversize body is refused before reading", sp._fetch_bytes("https://fixture.invalid/image.jpg", max_bytes=100), None)

sp._requests = lambda: _Req(_Resp([b"x" * 60, b"x" * 60]))
check("a body that grows past the cap mid-stream is abandoned",
      sp._fetch_bytes("https://fixture.invalid/image.jpg", max_bytes=100), None)

class _Boom:
    def get(self, *a, **kw): raise RuntimeError("unreachable")
sp._requests = lambda: _Boom()
check("an unreadable object is None, which the caller turns into review",
      sp._fetch_bytes("https://fixture.invalid/image.jpg"), None)

# ── 3. The image decision table ──────────────────────────────────────────────
sp._vision_safesearch = lambda url, key: {"adult": "VERY_LIKELY", "violence": "UNLIKELY", "racy": "LIKELY"}
check("adult VERY_LIKELY -> remove", sp.screen_image("u")[0], "remove")
sp._vision_safesearch = lambda url, key: {"adult": "UNLIKELY", "violence": "LIKELY", "racy": "UNLIKELY"}
check("violence LIKELY -> remove", sp.screen_image("u")[0], "remove")
sp._vision_safesearch = lambda url, key: {"adult": "POSSIBLE", "violence": "UNLIKELY", "racy": "UNLIKELY"}
check("adult POSSIBLE -> review", sp.screen_image("u")[0], "review")
sp._vision_safesearch = lambda url, key: {"adult": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY", "racy": "UNLIKELY"}
check("clean -> pass", sp.screen_image("u")[0], "pass")

# ── 4. The video decision table ──────────────────────────────────────────────
with_env(GOOGLE_VIDEO_INTELLIGENCE_API_KEY="k")
sp._video_explicit_content = lambda url, key: [
    {"pornographyLikelihood": "VERY_UNLIKELY"}, {"pornographyLikelihood": "VERY_LIKELY"}]
check("one extreme frame condemns the video", sp.screen_video("u")[0], "remove")
sp._video_explicit_content = lambda url, key: [{"pornographyLikelihood": "POSSIBLE"}]
check("a possible frame -> review", sp.screen_video("u")[0], "review")
sp._video_explicit_content = lambda url, key: [{"pornographyLikelihood": "VERY_UNLIKELY"}]
check("clean video -> pass", sp.screen_video("u")[0], "pass")
sp._video_explicit_content = lambda url, key: None
check("video provider failure -> review", sp.screen_video("u")[0], "review")

# ── 5. The CSAM axis, derived ────────────────────────────────────────────────
with_env(**CLEARED)
with_env(GOOGLE_VISION_API_KEY="k")
action, reasons, _ = sp.screen_csam("u", "image", {"provider": "vision_safesearch", "adult": 5})
check("derived: peak sexual signal -> remove", action, "remove")
check("derived: the reason names the derivation", reasons, ["csam_suspected_derived"])
action, _, _ = sp.screen_csam("u", "image", {"provider": "vision_safesearch", "adult": 4})
check("derived: below the bar -> pass", action, "pass")
action, _, _ = sp.screen_csam("u", "image", {"provider": "vision_safesearch", "error": True})
check("derived: nothing to derive from -> manual", action, "manual")

# ── 6. The switch ────────────────────────────────────────────────────────────
with_env(RORA_CSAM_PROVIDER="dedicated")
check("dedicated selected but unconfigured is reported, not silently honoured",
      sp.csam_provider(), "derived_misconfigured")
with_env(RORA_CSAM_ENDPOINT="https://example.invalid/scan", RORA_CSAM_API_KEY="k")
check("dedicated selected and configured", sp.csam_provider(), "dedicated")
sp._dedicated_csam = lambda url, kind: ("remove", ["csam_match"], {"provider": "dedicated"})
check("dedicated match -> remove", sp.screen_csam("u", "image")[0], "remove")

# ── 7. Combination: the strongest action wins, and a case is raised ──────────
with_env(**CLEARED)
with_env(GOOGLE_VISION_API_KEY="k")
sp._vision_safesearch = lambda url, key: {"adult": "VERY_LIKELY", "violence": "UNLIKELY", "racy": "LIKELY"}
result = sp.screen_media("u", "image")
check("combined -> remove", result["action"], "remove")
check("combined -> opens a child-safety case", result["opensChildSafetyCase"], True)
sp._vision_safesearch = lambda url, key: {"adult": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY", "racy": "UNLIKELY"}
result = sp.screen_media("u", "image")
check("clean -> pass and no case", (result["action"], result["opensChildSafetyCase"]), ("pass", False))
check("audio is manual, and says why",
      sp.screen_media("u", "audio/mpeg")["action"], "manual")

print(f"\n{sum(checks)}/{len(checks)} safety-provider contract checks passed")
sys.exit(0 if all(checks) else 1)
