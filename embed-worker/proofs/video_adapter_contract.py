"""suitability.video: Video Intelligence lifecycle with a fake transport and a fake clock. Offline.

    python3 proofs/video_adapter_contract.py

Covers: operation persisted before polling; resume after a simulated restart
with no second submit; one bounded resubmission after a partial/error result,
then review; coverage judged against the probed duration; empty frames and an
operation that never finishes go to review; auth and API-disabled failures stay
held; nothing is ever a pass on partial output. Also the container duration
parser on synthetic MP4 / WebM / AVI.
"""

import base64
import hashlib
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tools"))

import google_credentials as gc  # noqa: E402
import media_assessment as ma  # noqa: E402
import media_policy as mp  # noqa: E402
import safety_providers as sp  # noqa: E402
import synthetic_media as sm  # noqa: E402
import video_probe  # noqa: E402
from screening_store import InMemoryScreeningStore, ScreeningKey  # noqa: E402

DUMMY_SA = json.dumps({"type": "service_account", "project_id": "p", "client_email": "x@p.iam.gserviceaccount.com",
                       "private_key": "unused-in-this-proof", "token_uri": "https://token.invalid/"})


class Clock:
    def __init__(self, now=1_800_000_000.0):
        self.now = now

    def __call__(self):
        return self.now


class Response:
    def __init__(self, status, payload):
        self.status_code, self._payload = status, payload

    def json(self):
        return self._payload


class FakeVideoService:
    """In-process Video Intelligence: same shapes as the REST API."""

    def __init__(self, store=None):
        self.ops, self.submits, self.gets = {}, [], 0
        self.scenarios = [{"likelihood": "VERY_UNLIKELY"}]
        self.mode = "ok"
        self.store = store
        self.persisted_before_poll = []

    def request(self, method, url, timeout=None, json=None, **kw):
        assert "key=" not in url
        if self.mode == "raise_refresh":
            from google.auth.exceptions import RefreshError
            raise RefreshError("invalid_grant")
        if self.mode in ("401", "403", "503") and (method == "POST" or self.mode != "403"):
            if self.mode == "401":
                return Response(401, {"error": {"code": 401, "status": "UNAUTHENTICATED"}})
            if self.mode == "403":
                return Response(403, {"error": {"code": 403, "status": "PERMISSION_DENIED",
                                                "details": [{"@type": "type.googleapis.com/google.rpc.ErrorInfo",
                                                             "reason": "SERVICE_DISABLED"}]}})
            return Response(503, {"error": {"code": 503, "status": "UNAVAILABLE"}})
        if method == "POST":
            assert url.endswith("/v1/videos:annotate")
            assert json["features"] == ["EXPLICIT_CONTENT_DETECTION"]
            assert json["videoContext"]["explicitContentDetectionConfig"]["model"] == "builtin/stable"
            content = base64.b64decode(json["inputContent"])
            scenario = self.scenarios.pop(0) if len(self.scenarios) > 1 else self.scenarios[0]
            name = f"projects/123/locations/us-east1/operations/{len(self.submits) + 1}"
            self.ops[name] = {"scenario": scenario, "polls": 0}
            self.submits.append({"name": name, "bytes": len(content)})
            return Response(200, {"name": name})
        self.gets += 1
        name = url.split("/v1/", 1)[1]
        if self.store is not None:
            self.persisted_before_poll.append(any(row.get("operationName") == name
                                                  for row in self.store.rows.values()))
        op = self.ops.get(name)
        if op is None:
            return Response(404, {"error": {"code": 404, "status": "NOT_FOUND"}})
        op["polls"] += 1
        s = op["scenario"]
        if s.get("never_done") or op["polls"] <= s.get("progress_polls", 1):
            return Response(200, {"name": name, "metadata": {"annotationProgress": [{"progressPercent": 30}]}})
        if s.get("operation_error"):
            return Response(200, {"name": name, "done": True, "error": {"code": s["operation_error"], "message": "x"}})
        duration = s.get("duration_s", 3.0) * s.get("covered_fraction", 1.0)
        frames, t = [], 0.0
        while t <= duration - 0.25 + 1e-9:
            frames.append({"timeOffset": f"{t:.3f}s", "pornographyLikelihood": s.get("likelihood", "VERY_UNLIKELY")})
            t += 0.5
        if s.get("frame_override"):
            frames = s["frame_override"]
        result = {"segment": {"startTimeOffset": "0s", "endTimeOffset": f"{duration:.3f}s"},
                  "explicitAnnotation": {} if s.get("empty") else {"frames": frames}}
        if s.get("video_error"):
            result["error"] = {"code": 13, "message": "internal"}
        return Response(200, {"name": name, "done": True, "response": {"annotationResults": [result]}})


def adapter(service, clock, **kw):
    loader = gc.GoogleCredentialLoader({gc.ENV_JSON: DUMMY_SA}, from_info=lambda info, scopes: object(),
                                       session_factory=lambda creds: service)
    # These cases are the queue path (one step per pass); in-pass polling has its own cases below.
    kw.setdefault("inline_poll_seconds", 0)
    return sp.VideoIntelligenceAdapter(loader=loader, base_url="https://vi.invalid", clock=clock, **kw)


CLIP = sm.mjpeg_avi(fps=2, seconds=3)
SHA = hashlib.sha256(CLIP).hexdigest()


def screen(a, store, data=CLIP, owner=42, attempt=1, mapping=mp.MAPPING_VERSION):
    return a.screen(data, sha256=hashlib.sha256(data).hexdigest(), owner=owner, store=store,
                    mime="video/x-msvideo", attempt=attempt, mapping_version=mapping)


def decide(result, attempt=1):
    return ma.decide_subject([{"class": "video", "required": [mp.CAP_VIDEO], "capabilities": {mp.CAP_VIDEO: result}}],
                             attempt=attempt)


def run_to_end(a, store, clock, limit=10, mapping=mp.MAPPING_VERSION):
    result = None
    for _ in range(limit):
        result = screen(a, store, mapping=mapping)
        if result["status"] != "pending":
            return result
        clock.now += result["retryAfterSeconds"]
    return result


class FakeTime:
    """sleep/monotonic for in-pass polling, driving the same fake clock."""

    def __init__(self, clock):
        self.clock, self.slept = clock, []

    def sleep(self, seconds):
        self.slept.append(seconds)
        self.clock.now += seconds

    def monotonic(self):
        return self.clock.now


def inline_adapter(service, clock, budget=20, **kw):
    t = FakeTime(clock)
    return adapter(service, clock, inline_poll_seconds=budget, sleep=t.sleep, monotonic=t.monotonic, **kw), t


class InPassPolling(unittest.TestCase):
    """The pass keeps polling a running operation itself, briefly, instead of a 5 s queue retry."""

    def test_completes_in_the_same_pass_soon_after_google_finishes(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService(store)
        service.scenarios = [{"likelihood": "VERY_UNLIKELY", "progress_polls": 5}]  # done on the 6th poll
        a, t = inline_adapter(service, clock)
        result = screen(a, store)
        self.assertEqual((result["status"], result["outcome"]), ("completed", "pass"))
        self.assertEqual((len(service.submits), service.gets), (1, 6))
        self.assertTrue(all(service.persisted_before_poll), "the operation is persisted before the first poll")
        self.assertEqual(t.slept, [1.0] * 6, "1 s steps early on: at most ~1 s after Google finishes")
        self.assertEqual(decide(result)["action"], "release")

    def test_a_long_operation_goes_back_to_the_queue_within_the_budget_and_resumes(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService(store)
        service.scenarios = [{"likelihood": "VERY_UNLIKELY", "progress_polls": 40}]
        a, t = inline_adapter(service, clock, budget=20)
        first = screen(a, store)
        self.assertEqual(first["status"], "pending")
        self.assertLessEqual(sum(t.slept), 20.0, "never holds the pass past its budget")
        self.assertEqual(decide(first)["action"], "retry", "held, never released while running")
        resumed = run_to_end(a, store, clock)
        self.assertEqual((resumed["status"], len(service.submits)), ("completed", 1), "same operation, no resubmit")

    def test_held_until_the_decision_an_explicit_clip_is_never_released(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService(store)
        service.scenarios = [{"likelihood": "VERY_LIKELY", "progress_polls": 2}]
        a, _ = inline_adapter(service, clock)
        result = screen(a, store)
        self.assertEqual(result["status"], "completed")
        self.assertNotEqual(decide(result)["action"], "release")

    def test_a_transport_failure_stops_the_pass_and_keeps_the_operation(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService(store)
        service.scenarios = [{"likelihood": "VERY_UNLIKELY", "progress_polls": 3}]
        a, t = inline_adapter(service, clock)
        original = service.request

        def flaky(method, url, **kw):
            if method == "GET" and service.gets >= 1:
                raise ConnectionError("network down")
            return original(method, url, **kw)

        service.request = flaky
        result = screen(a, store)
        self.assertEqual(result["status"], "pending")
        self.assertEqual(decide(result)["action"], "retry")
        service.request = original
        resumed = run_to_end(a, store, clock)
        self.assertEqual((resumed["status"], len(service.submits)), ("completed", 1))

    def test_zero_budget_is_the_queue_path_and_the_budget_is_reported(self):
        store, clock = InMemoryScreeningStore(), Clock()
        a, t = inline_adapter(FakeVideoService(store), clock, budget=0)
        self.assertEqual((screen(a, store)["status"], t.slept), ("pending", []))
        self.assertEqual(adapter(FakeVideoService(), clock, inline_poll_seconds=7).describe()["inlinePollSeconds"], 7.0)


class Lifecycle(unittest.TestCase):
    def test_submit_persist_restart_resume_without_resubmitting(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService(store)
        first = adapter(service, clock)
        submitted = screen(first, store)
        self.assertEqual((submitted["status"], len(service.submits), service.gets), ("pending", 1, 0))
        key = ScreeningKey(SHA, mp.CAP_VIDEO, "google.videointelligence", "builtin/stable", "inline-original-v1", 42)
        self.assertEqual(store.get(key)["operationName"], service.submits[0]["name"])
        self.assertEqual([w[0] for w in store.writes], ["reserve", "set_operation"])
        del first  # the worker process dies here
        clock.now += 5
        resumed = run_to_end(adapter(service, clock), store, clock)
        self.assertEqual((resumed["status"], resumed["outcome"]), ("completed", "pass"))
        self.assertEqual(len(service.submits), 1)
        self.assertTrue(all(service.persisted_before_poll))
        self.assertTrue(resumed["coverage"]["complete"])
        self.assertEqual(decide(resumed)["action"], "release")

    def test_pending_is_retry_without_spending_an_attempt(self):
        store, clock = InMemoryScreeningStore(), Clock()
        decision = decide(screen(adapter(FakeVideoService(), clock), store))
        self.assertEqual((decision["action"], decision["retryKind"], decision["retryAfterSeconds"]),
                         ("retry", "pending", 5.0))

    def test_a_second_worker_waits_on_the_reservation(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        key = ScreeningKey(SHA, mp.CAP_VIDEO, "google.videointelligence", "builtin/stable", "inline-original-v1", 42)
        store.reserve(key, clock.now)  # another worker reserved and is mid-submit
        waiting = screen(adapter(service, clock), store)
        self.assertEqual((waiting["status"], waiting.get("waitingFor"), len(service.submits)),
                         ("pending", "reservation", 0))
        clock.now += 300  # it died before persisting the operation: take over
        taken = screen(adapter(service, clock), store)
        self.assertEqual((taken["status"], len(service.submits)), ("pending", 1))

    def test_verdicts(self):
        # The default mapping sfw-2026-11-08.2 (owner decisions 8 Nov; on a complete video answer its rules equal .1):
        # only a certain answer refuses.
        for likelihood, verdict, codes in (("VERY_UNLIKELY", "pass", []), ("POSSIBLE", "pass", []), ("LIKELY", "pass", []),
                                           ("VERY_LIKELY", "refuse", ["adult_policy_violation"])):
            store, clock = InMemoryScreeningStore(), Clock()
            service = FakeVideoService()
            service.scenarios = [{"likelihood": likelihood}]
            result = run_to_end(adapter(service, clock), store, clock)
            self.assertEqual((result["outcome"], result["reasonCodes"]), (verdict, codes), likelihood)
            self.assertFalse(set(result["reasonCodes"]) & mp.CHILD_SAFETY_RESTRICTED_CODES)

    def test_one_peak_frame_condemns(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        frames = [{"timeOffset": f"{t / 2:.1f}s", "pornographyLikelihood": "VERY_UNLIKELY"} for t in range(6)]
        frames[3]["pornographyLikelihood"] = "VERY_LIKELY"  # certain-only (sfw-2026-11-08.1 and .2); LIKELY no longer refuses
        service.scenarios = [{"frame_override": frames}]
        self.assertEqual(run_to_end(adapter(service, clock), store, clock)["outcome"], "refuse")

    def test_partial_error_resubmits_once_then_review(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        service.scenarios = [{"video_error": True}, {"likelihood": "VERY_UNLIKELY"}]
        recovered = run_to_end(adapter(service, clock), store, clock)
        self.assertEqual((recovered["outcome"], len(service.submits)), ("pass", 2))

        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        service.scenarios = [{"video_error": True}]
        failed = run_to_end(adapter(service, clock), store, clock)
        self.assertEqual((failed["status"], failed["error"]["kind"], len(service.submits)), ("failed", "coverage", 2))
        self.assertEqual((decide(failed)["action"], decide(failed)["reasonCodes"]), ("hold_review", ["coverage_incomplete"]))

    def test_coverage_is_checked_against_the_probed_duration(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        service.scenarios = [{"covered_fraction": 0.5}]  # provider analysed 1.5 s of a 3 s clip
        short = run_to_end(adapter(service, clock), store, clock)
        self.assertEqual((short["status"], short["error"]["code"], len(service.submits)), ("failed", "coverage_incomplete", 2))
        self.assertEqual(decide(short)["reasonCodes"], ["coverage_incomplete"])

    def test_unknown_duration_relies_on_the_provider_segment_and_says_so(self):
        store, clock = InMemoryScreeningStore(), Clock()
        a = adapter(FakeVideoService(), clock, probe=lambda data, mime=None: {"durationMs": None, "method": None,
                                                                              "durationUnknown": True})
        result = run_to_end(a, store, clock)
        self.assertEqual((result["outcome"], result["coverage"]["durationUnknown"], result["coverage"]["complete"]),
                         ("pass", True, True))

    def test_empty_frames_are_review(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        service.scenarios = [{"empty": True}]
        result = run_to_end(adapter(service, clock), store, clock)
        self.assertEqual((result["status"], result["error"]["code"]), ("failed", "empty_frames"))
        self.assertEqual((decide(result)["action"], decide(result)["reasonCodes"]), ("hold_review", ["screening_unavailable"]))

    def test_an_operation_that_never_finishes_goes_to_review_after_the_window(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        service.scenarios = [{"never_done": True}]
        a = adapter(service, clock, operation_window_seconds=60)
        result = run_to_end(a, store, clock, limit=50)
        self.assertEqual((result["status"], result["error"]["code"], len(service.submits)),
                         ("failed", "operation_window_exceeded", 1))
        self.assertEqual(decide(result)["action"], "hold_review")

    def test_unknown_likelihood_is_an_unchecked_pass_under_2_review_under_1_and_never_reusable(self):
        # Owner decision V-1 (8 Nov 2026): videos follow the image rule; an UNKNOWN answer publishes, recorded.
        for mapping, outcome, codes in ((mp.MAPPING_VERSION, "pass", []),
                                        (mp.MAPPING_VERSION_CERTAIN_ONLY, "review", ["screening_unavailable"])):
            store, clock = InMemoryScreeningStore(), Clock()
            service = FakeVideoService()
            service.scenarios = [{"likelihood": "UNKNOWN"}]
            result = run_to_end(adapter(service, clock), store, clock, mapping=mapping)
            self.assertEqual((result["outcome"], result["reasonCodes"]), (outcome, codes), mapping)
            self.assertEqual("unchecked" in result, outcome == "pass", mapping)
            self.assertTrue(all(row["status"] == "failed" for row in store.rows.values()))

    def test_auth_failures_stay_held_and_retry(self):
        for mode, status, code in (("401", "failed", "http_401"), ("raise_refresh", "failed", "token_refresh_failed"),
                                   ("403", "unavailable_required", "api_disabled")):
            store, clock = InMemoryScreeningStore(), Clock()
            service = FakeVideoService()
            service.mode = mode
            result = screen(adapter(service, clock), store)
            self.assertEqual((result["status"], result["error"]["code"]), (status, code), mode)
            self.assertEqual(decide(result, attempt=1)["action"], "retry")
            held = decide(result, attempt=3)
            self.assertEqual(held["action"], "hold_review")
            self.assertEqual(len(service.submits), 0)

    def test_transient_poll_error_keeps_polling(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        a = adapter(service, clock)
        screen(a, store)
        service.mode = "503"
        clock.now += 5
        self.assertEqual(screen(a, store)["status"], "pending")
        service.mode = "ok"
        clock.now += 5
        self.assertEqual(run_to_end(a, store, clock)["outcome"], "pass")
        self.assertEqual(len(service.submits), 1)

    def test_lost_operation_is_resubmitted(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        a = adapter(service, clock)
        screen(a, store)
        service.ops.clear()  # Google no longer knows the operation
        clock.now += 5
        result = screen(a, store)
        self.assertEqual((result["status"], len(service.submits)), ("pending", 2))

    def test_over_the_inline_bound_is_held_unsent(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        result = screen(adapter(service, clock, inline_max_bytes=1024), store)
        self.assertEqual((result["status"], result["error"]["code"], len(service.submits)),
                         ("failed", "inline_size_exceeded", 0))
        self.assertEqual(decide(result)["reasonCodes"], ["coverage_incomplete"])

    def test_unconfigured_is_unavailable_required(self):
        a = sp.VideoIntelligenceAdapter(loader=gc.GoogleCredentialLoader({}), clock=Clock())
        result = screen(a, InMemoryScreeningStore())
        self.assertEqual((result["status"], result["error"]["code"]), ("unavailable_required", "credentials_missing"))

    def test_no_store_means_no_submission(self):
        service = FakeVideoService()
        result = adapter(service, Clock()).screen(CLIP, sha256=SHA, owner=42, store=None)
        self.assertEqual((result["status"], len(service.submits)), ("failed", 0))

    def test_same_owner_reuse_only(self):
        store, clock = InMemoryScreeningStore(), Clock()
        service = FakeVideoService()
        run_to_end(adapter(service, clock), store, clock)
        again = screen(adapter(service, clock), store)
        self.assertEqual((again["status"], again["reused"], len(service.submits)), ("completed", True, 1))
        screen(adapter(service, clock), store, owner=43)
        self.assertEqual(len(service.submits), 2)


class Probe(unittest.TestCase):
    def test_containers(self):
        cases = [(sm.mp4_with_duration(10010), 10010, "mp4_mvhd"),
                 (sm.mp4_with_duration(65000, version=1, timescale=90000, moov_last=True, brand=b"qt  "), 65000, "mp4_mvhd"),
                 (sm.webm(duration_ms=4321), 4321, "webm_info_duration"),
                 (sm.webm(duration_ms=None, block_times_ms=(0, 900, 2900)), 2900, "webm_last_block"),
                 (sm.webm(duration_ms=None, block_times_ms=(0, 700, 1400), unknown_size=True), 1400, "webm_last_block"),
                 (sm.mjpeg_avi(fps=2, seconds=3), 3000, "avi_avih")]
        for data, expected, method in cases:
            got = video_probe.probe_duration(data, use_ffprobe=False)
            self.assertEqual((got["durationMs"], got["method"]), (expected, method))

    def test_real_encoder_output(self):
        """Files made by ffmpeg 7 (linuxserver/ffmpeg) from `testsrc` (a generated test card):

            S="-f lavfi -i testsrc=duration=4.2:size=160x120:rate=10"
            ffmpeg $S -c:v libx264 -pix_fmt yuv420p mp4_default.mp4 | mov_default.mov
            ffmpeg $S -c:v libx264 -pix_fmt yuv420p -movflags +faststart mp4_faststart.mp4
            ffmpeg $S -c:v libx264 -pix_fmt yuv420p -movflags frag_keyframe+empty_moov frag.mp4
            ffmpeg $S -c:v libvpx -b:v 200k webm_seekable.webm | -c:v libvpx-vp9 webm_vp9.webm
            ffmpeg $S -c:v libvpx -b:v 200k -f webm pipe:1 > webm_piped.webm   (no Duration, like MediaRecorder)

        ffprobe reports 4.2 s for all but the piped WebM (N/A). The parser
        agrees exactly where a container states a duration, reads the last
        block of the piped WebM (one frame short, labelled as such), and calls
        the fragmented MP4 unknown rather than guessing.
        """
        folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fixtures", "real-encoder")
        expected = {"mp4_default.mp4": (4200, "mp4_mvhd"), "mp4_faststart.mp4": (4200, "mp4_mvhd"),
                    "mov_default.mov": (4200, "mp4_mvhd"), "webm_seekable.webm": (4200, "webm_info_duration"),
                    "webm_vp9.webm": (4200, "webm_info_duration"), "webm_piped.webm": (4100, "webm_last_block"),
                    "frag.mp4": (None, None)}
        for name, (duration, method) in expected.items():
            with open(os.path.join(folder, name), "rb") as handle:
                got = video_probe.probe_duration(handle.read(), use_ffprobe=False)
            self.assertEqual((got["durationMs"], got["method"]), (duration, method), name)

    def test_garbage_is_unknown_never_an_exception(self):
        for data in (b"", b"\x00" * 100, b"RIFF\x00\x00\x00\x00AVI ", sm.webm(duration_ms=None, block_times_ms=())[:20]):
            self.assertTrue(video_probe.probe_duration(data, use_ffprobe=False)["durationUnknown"])

    def test_offsets(self):
        self.assertEqual(sp.parse_offset_ms("9.5s"), 9500)
        self.assertEqual(sp.parse_offset_ms({"seconds": "2", "nanos": 500000000}), 2500)
        self.assertIsNone(sp.parse_offset_ms("soon"))


if __name__ == "__main__":
    unittest.main(verbosity=1)
