"""MAIN-B4 B4-S21-R2a: isolated proof of provider-acceptance-check.py. Runs its
REAL run_check() with the worker's REAL VideoIntelligenceAdapter.screen() and
InMemoryScreeningStore against a loopback fake Video Intelligence endpoint. No
Google request, credential, storage or database.
Usage: python3 -I provider-check-proof.py <embed-worker dir> <base.mp4 (< N, valid)>"""
import importlib.util, json, os, sys, tempfile, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

worker, base_clip = sys.argv[1], sys.argv[2]
sys.path.insert(0, worker)
import requests, safety_providers as sp  # noqa: E402
from screening_store import InMemoryScreeningStore  # noqa: E402
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("pac", os.path.join(here, "..", "provider-acceptance-check.py"))
pac = importlib.util.module_from_spec(spec); spec.loader.exec_module(pac)

state = {"mode": "complete", "durationMs": None, "posts": 0, "requestBytes": None}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body):
        raw = json.dumps(body).encode(); self.send_response(code)
        self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
    def do_POST(self):
        n = int(self.headers["Content-Length"]); self.rfile.read(n); state["posts"] += 1; state["requestBytes"] = n
        if state["mode"] == "413": return self._send(413, {"error": {"code": 413, "status": "FAILED_PRECONDITION"}})
        self._send(200, {"name": "projects/p/locations/l/operations/1"})
    def do_GET(self):
        d = state["durationMs"]; secs = list(range(0, d // 1000 + 1))
        likelihood = lambda i: "UNKNOWN" if state["mode"] == "unknown" and i == 3 else "VERY_UNLIKELY"
        if state["mode"] == "first-frame-only": secs = [0]
        frames = [{"timeOffset": f"{s}s", "pornographyLikelihood": likelihood(i)} for i, s in enumerate(secs)]
        self._send(200, {"done": True, "response": {"annotationResults": [{
            "segment": {"startTimeOffset": "0s", "endTimeOffset": f"{d / 1000}s"}, "explicitAnnotation": {"frames": frames}}]}})
srv = ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
base_url = f"http://127.0.0.1:{srv.server_address[1]}"

class Loader:  # stands in for the service-account loader; loopback only
    def configured(self): return True
    def session(self): return requests.Session()

def adapter():
    return sp.VideoIntelligenceAdapter(loader=Loader(), base_url=base_url, inline_max_bytes=pac.N, max_submissions=1)

results = []
with tempfile.TemporaryDirectory() as tmp:
    exact = os.path.join(tmp, "exact.mp4"); pac.pad_exact(base_clip, exact)
    data = open(exact, "rb").read(); small = open(base_clip, "rb").read()
    probe = sp.video_probe.probe_duration(data, "video/mp4")
    state["durationMs"] = probe["durationMs"]
    results.append({"case": "pad_exact", "bytes": len(data), "baseBytes": len(small), "probe": probe,
                    "pass": len(data) == pac.N and bool(probe.get("durationMs"))})
    for mode, expect in [("complete", True), ("first-frame-only", False), ("unknown", False), ("413", False)]:
        state.update(mode=mode, posts=0, requestBytes=None)
        a = adapter(); r = pac.run_check(data, a, InMemoryScreeningStore(), sp, deadline_s=60, sleep=lambda s: None)
        results.append({"case": mode, "checkerPass": r["pass"], "expectedPass": expect, "posts": state["posts"],
                        "requestBytes": state["requestBytes"], "submissions": r.get("submissions"),
                        "final": {k: (r.get("final") or {}).get(k) for k in ("status", "error")},
                        "shortfall": ((r.get("final") or {}).get("coverage") or {}).get("shortfall"),
                        "storeStatus": r.get("storeStatus"), "pass": r["pass"] is expect})
    state.update(mode="complete", posts=0)
    r = pac.run_check(small, adapter(), InMemoryScreeningStore(), sp, deadline_s=60, sleep=lambda s: None)
    results.append({"case": "smaller clip refused before any request", "bytes": len(small), "posts": state["posts"],
                    "refused": r.get("refused"), "pass": r["pass"] is False and state["posts"] == 0})
srv.shutdown()
for row in results: print(json.dumps(row, default=str))
print(f"{sum(r['pass'] for r in results)}/{len(results)} PASS")
sys.exit(0 if all(r["pass"] for r in results) else 1)
