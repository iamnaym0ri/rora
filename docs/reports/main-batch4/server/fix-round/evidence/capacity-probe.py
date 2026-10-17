# MAIN-B4 capacity probe: the REAL embed-worker fetch and Video Intelligence submit
# code at the proposed values, against loopback fakes. No provider, storage or
# production contact. Usage: python3 -I probe.py <workerDir> <port> <mode> [jobs]
import os, resource, sys, threading, time, json
worker, port, mode = sys.argv[1], int(sys.argv[2]), sys.argv[3]
jobs = int(sys.argv[4]) if len(sys.argv) > 4 else 1
base = f"http://127.0.0.1:{port}"
os.environ.update({"SUPABASE_URL": base, "SUPABASE_SERVICE_ROLE_KEY": "fixture"})
if mode != "default":
    os.environ.update({"RORA_SCAN_MAX_INLINE_BYTES": "50000000", "RORA_VIDEO_INLINE_MAX_BYTES": "50000000"})
sys.path.insert(0, worker)
import requests, safety_providers as sp
rss = lambda: resource.getrusage(resource.RUSAGE_SELF).ru_maxrss // 1024  # MiB (ru_maxrss is KiB on Linux)
class Loader:
    def session(self): return requests.Session()
out = {"mode": mode, "scanCap": sp.MAX_INLINE_BYTES, "baselinePeakMiB": rss()}
adapter = sp.VideoIntelligenceAdapter(loader=Loader(), base_url=base)
out["videoInlineMax"] = adapter.inline_max_bytes
out["requestTimeoutSeconds"] = adapter.timeout
url = lambda name: f"{base}/storage/v1/object/public/media/{name}"
if mode == "boundary":
    out["exactFetched"] = len(sp._fetch_bytes(url("exact.mp4")) or b"")
    out["overFetched"] = sp._fetch_bytes(url("over.mp4"))  # None => held, never screened as complete
elif mode == "default":
    out["exactFetchedAtDefaultCap"] = sp._fetch_bytes(url("exact.mp4"))
elif mode == "reject":
    requests.post(base + "/__mode", data="413")
    data = sp._fetch_bytes(url("exact.mp4"))
    try: adapter.submit(data); out["submit"] = "accepted"
    except sp._ProviderFailure as exc: out["submit"] = {"status": exc.status, "error": exc.error}
    requests.post(base + "/__mode", data="ok")
elif mode in ("aligned", "image-fetch", "mixed"):
    # Worst-case alignment: every job holds its data at once (Barrier), and the
    # fake provider delays its answer so every inline request body is alive together.
    video = jobs if mode in ("aligned", "mixed") else 0
    image = jobs if mode in ("image-fetch", "mixed") else 0
    gate = threading.Barrier(video + image)
    held, errors = [], []
    if video: requests.post(base + "/__mode", data="slow")
    def video_job():
        try:
            data = sp._fetch_bytes(url("exact.mp4")); gate.wait(); adapter.submit(data)
        except Exception as exc: errors.append(repr(exc))
    def image_job():
        # The image lane's byte-cap-dependent part: the fetched original held while it decodes.
        try:
            data = sp._fetch_bytes(url("exact.mp4")); held.append(len(data)); gate.wait(); time.sleep(3.5)
        except Exception as exc: errors.append(repr(exc))
    threads = [threading.Thread(target=video_job) for _ in range(video)] + [threading.Thread(target=image_job) for _ in range(image)]
    [t.start() for t in threads]; [t.join() for t in threads]
    requests.post(base + "/__mode", data="ok")
    out.update({"videoJobs": video, "imageFetchJobs": image, "errors": errors, "peakMiB": rss(),
                "providerSaw": len(requests.post(base + "/__seen").json())})
else:
    errors, timings = [], []
    def job():
        try:
            t0 = time.monotonic(); data = sp._fetch_bytes(url("exact.mp4")); t1 = time.monotonic()
            name = adapter.submit(data); t2 = time.monotonic()
            timings.append({"bytes": len(data), "fetchS": round(t1 - t0, 2), "submitS": round(t2 - t1, 2), "operation": name})
        except Exception as exc: errors.append(repr(exc))
    threads = [threading.Thread(target=job) for _ in range(jobs)]
    [t.start() for t in threads]; [t.join() for t in threads]
    out.update({"jobs": jobs, "timings": timings, "errors": errors, "peakMiB": rss(),
                "providerSaw": requests.post(base + "/__seen").json()[-jobs:]})
print(json.dumps(out))
