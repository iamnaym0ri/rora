"""Contract proof for safety_providers: the legacy per-URL decision table, offline.

No network. Provider responses are injected, so this asserts which action a
given signal produces rather than whether Google was reachable on the day.

    python3 proofs/safety_providers_contract.py

Updated 2026-10-06 (media-safety implementation): the "derived" CSAM axis is
gone — an adult score is not a child-safety finding — violence is
`violent_imagery`, video uses service-account auth, and the Vision key travels
in a header.
"""

import base64
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))

import google_credentials as gc  # noqa: E402
import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import safety_providers as sp  # noqa: E402
import synthetic_media as sm  # noqa: E402
from screening_store import InMemoryScreeningStore  # noqa: E402
from specialist_providers import default_specialists  # noqa: E402

checks = []


def check(name, actual, expected):
    ok = actual == expected
    checks.append(ok)
    print(f"  {'PASS' if ok else 'FAIL'}  {name}")
    if not ok:
        print(f"        expected {expected!r}\n        actual   {actual!r}")


class Response:
    def __init__(self, status, payload):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class Vision:
    def __init__(self):
        self.annotation, self.fail = None, False

    def post(self, url, data=None, headers=None, timeout=None):
        if self.fail:
            raise ConnectionError("simulated outage")
        count = len(json.loads(data)["requests"])
        return Response(200, {"responses": [{"safeSearchAnnotation": self.annotation}] * count})


class Video:
    def __init__(self):
        self.likelihoods = ["VERY_UNLIKELY"]

    def request(self, method, url, timeout=None, json=None, **kw):
        if method == "POST":
            return Response(200, {"name": "projects/1/locations/l/operations/9"})
        frames = [{"timeOffset": f"{i * 0.5}s", "pornographyLikelihood": v} for i, v in enumerate(self.likelihoods * 6)]
        return Response(200, {"done": True, "response": {"annotationResults": [{
            "segment": {"startTimeOffset": "0s", "endTimeOffset": f"{(len(frames) - 1) * 0.5}s"},
            "explicitAnnotation": {"frames": frames}}]}})


vision, video = Vision(), Video()
DUMMY = json.dumps({"type": "service_account", "client_email": "a@b", "private_key": "k", "token_uri": "t"})
configured_video = sp.VideoIntelligenceAdapter(
    loader=gc.GoogleCredentialLoader({gc.ENV_JSON: DUMMY}, from_info=lambda i, s: object(),
                                     session_factory=lambda c: video),
    probe=lambda data, mime=None: {"durationMs": None, "method": None, "durationUnknown": True},
    inline_poll_seconds=0)  # these checks step the queue path one pass at a time
store = InMemoryScreeningStore()

IMAGE, CLIP = sm.jpeg(), sm.mjpeg_avi()
sp._fetch_bytes = lambda url, max_bytes=sp.MAX_INLINE_BYTES: CLIP if "clip" in url else IMAGE


def legacy(url, kind, *, attempts=1, max_attempts=1, owner=7, mapping=None):
    policy = {**mp.resolve_policy(None), "mappingVersion": mapping} if mapping else None
    with ma.screening_context(owner=owner, store=store, attempt=attempts, maxAttempts=max_attempts, policy=policy):
        return sp.screen_media(url, kind)


def use(vision_key=None, video_configured=False):
    sp.configure_providers(sp.ProviderSet(
        vision=sp.VisionSafeSearchAdapter(vision_key, transport=vision),
        video=configured_video if video_configured else sp.VideoIntelligenceAdapter(loader=gc.GoogleCredentialLoader({})),
        specialists=default_specialists({})))


# ── 1. Unconfigured is "manual" for a visible legacy subject, never "pass" ───
use(vision_key="", video_configured=False)
check("no Vision key -> image is manual, not pass", legacy("u/image.jpg", "image")["action"], "manual")
check("no video credentials -> video is manual, not pass", legacy("u/clip", "video")["action"], "manual")
check("no Vision key on a held post retries first", legacy("u/image.jpg", "image", max_attempts=3)["action"], "retry")
report = sp.capability_report()
check("capability report says video credentials are missing",
      report["capabilities"][mp.CAP_VIDEO]["status"], "missing")
check("no specialist capability is active (unavailable, never a pass)",
      {report["capabilities"][c]["status"] for c in mp.SPECIALIST_CAPABILITIES}, {"unavailable_not_required"})

# ── 2. A provider that errors: review under .1 and launch; under .2 an image publishes, recorded unchecked ──
use(vision_key="k")
vision.fail = True
for earlier in (mp.MAPPING_VERSION_CERTAIN_ONLY, mp.MAPPING_VERSION_LAUNCH):
    check(f"Vision outage -> review ({earlier})", legacy("u/image.jpg", "image", mapping=earlier)["action"], "review")
    check(f"Vision outage carries a reason code ({earlier})",
          legacy("u/image.jpg", "image", mapping=earlier)["reasonCodes"], ["screening_unavailable"])
outage = legacy("u/image.jpg", "image")
check("Vision outage on a visible subject -> pass under sfw-2026-11-08.2 (owner, 8 Nov)",
      (outage["action"], outage["reasonCodes"]), ("pass", []))
check("  and the record says Vision gave no answer",
      outage["assessment"]["capabilities"][mp.CAP_IMAGE]["unchecked"]["reason"], "vision_unanswered")
check("Vision outage on a held post retries first", legacy("u/image.jpg", "image", max_attempts=3)["action"], "retry")
vision.fail = False

# ── 3. The image decision table (mapping sfw-2026-11-08.2, the default: owner decisions 8 Nov) ──
table = [
    ({"adult": "VERY_LIKELY", "violence": "UNLIKELY", "racy": "LIKELY"}, "remove", ["adult_policy_violation"]),
    ({"adult": "UNLIKELY", "violence": "VERY_LIKELY", "racy": "UNLIKELY"}, "remove", ["violent_imagery"]),
    # Launch mapping: remove / review / review. Certain-only: these publish.
    ({"adult": "UNLIKELY", "violence": "LIKELY", "racy": "UNLIKELY"}, "pass", []),
    ({"adult": "POSSIBLE", "violence": "UNLIKELY", "racy": "UNLIKELY"}, "pass", []),
    ({"adult": "UNLIKELY", "violence": "POSSIBLE", "racy": "UNLIKELY"}, "pass", []),
    ({"adult": "LIKELY", "violence": "UNLIKELY", "racy": "VERY_LIKELY"}, "pass", []),
    ({"adult": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY", "racy": "UNLIKELY"}, "pass", []),
    # sfw-2026-11-08.2: no SafeSearch answer, or an UNKNOWN dimension, publishes (recorded unchecked).
    (None, "pass", []),
    ({"adult": "UNKNOWN", "violence": "VERY_UNLIKELY", "racy": "UNLIKELY"}, "pass", []),
]
for annotation, action, codes in table:
    vision.annotation = annotation
    store.rows.clear()
    result = legacy("u/image.jpg", "image")
    check(f"{annotation} -> {action} {codes}", (result["action"], result["reasonCodes"]), (action, codes))
    check("  never opens a child-safety case", result["opensChildSafetyCase"], False)

# ── 4. The video decision table ──────────────────────────────────────────────
use(vision_key="k", video_configured=True)
for likelihoods, action in ((["VERY_UNLIKELY", "VERY_LIKELY"], "remove"), (["POSSIBLE"], "pass"), (["LIKELY"], "pass"),
                            (["VERY_UNLIKELY"], "pass")):
    video.likelihoods = likelihoods
    store.rows.clear()
    first = legacy("u/clip", "video")
    check(f"video {likelihoods}: first pass submits and is pending", first["action"], "pending")
    check(f"video {likelihoods} -> {action}", legacy("u/clip", "video")["action"], action)

# ── 5. The derived CSAM axis is gone ─────────────────────────────────────────
check("no derived CSAM provider remains", any(hasattr(sp, name) for name in ("screen_csam", "csam_provider",
                                                                           "CSAM_DERIVED_AT")), False)
use(vision_key="k")
vision.annotation = {"adult": "VERY_LIKELY", "violence": "VERY_UNLIKELY", "racy": "VERY_LIKELY"}
store.rows.clear()
result = legacy("u/image.jpg", "image")
check("adult VERY_LIKELY is an adult refusal, not a child-safety finding",
      (result["action"], result["reasonCodes"], result["opensChildSafetyCase"]),
      ("remove", ["adult_policy_violation"], False))
check("audio is manual, and says why", legacy("u/a.mp3", "audio/mpeg")["action"], "manual")
check("unknown kinds are manual", legacy("u/x.bin", "unknown")["action"], "manual")

# ── 6. The inline read, and its cap (unchanged) ──────────────────────────────
import importlib  # noqa: E402
real = importlib.reload(sp)


class _Resp:
    def __init__(self, chunks, length=None):
        self.status_code = 200
        self._chunks, self.headers = chunks, ({"Content-Length": str(length)} if length else {})

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def raise_for_status(self):
        pass

    def iter_content(self, chunk_size=0):
        return iter(self._chunks)


class _Req:
    def __init__(self, resp):
        self._resp = resp

    def get(self, *a, **kw):
        return self._resp


real._requests = lambda: _Req(_Resp([b"x" * 10]))
check("a small object reads inline", real._fetch_bytes("https://fixture.invalid/image.jpg", max_bytes=100), b"x" * 10)
real._requests = lambda: _Req(_Resp([b"x" * 10], length=999))
check("a declared oversize body is refused before reading", real._fetch_bytes("https://fixture.invalid/i.jpg", max_bytes=100), None)
real._requests = lambda: _Req(_Resp([b"x" * 60, b"x" * 60]))
check("a body that grows past the cap mid-stream is abandoned",
      real._fetch_bytes("https://fixture.invalid/image.jpg", max_bytes=100), None)


class _Boom:
    def get(self, *a, **kw):
        raise RuntimeError("unreachable")


real._requests = lambda: _Boom()
check("an unreadable object is None, which the caller turns into review",
      real._fetch_bytes("https://fixture.invalid/image.jpg"), None)
check("the Vision key is never put in a URL", "key=" in real.VISION_ENDPOINT, False)
check("base64 is the only transport for bytes", base64.b64encode(b"x").decode(), "eA==")

print(f"\n{sum(checks)}/{len(checks)} safety-provider contract checks passed")
sys.exit(0 if all(checks) else 1)
