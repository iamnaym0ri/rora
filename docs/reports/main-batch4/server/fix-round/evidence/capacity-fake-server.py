# Loopback-only fake Supabase Storage + Video Intelligence for the MAIN-B4 capacity probe.
import base64, json, sys, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
SIZES = {"/storage/v1/object/media/exact.mp4": 50_000_000, "/storage/v1/object/media/over.mp4": 50_000_001}
CHUNK = bytes(range(256)) * 256  # 64 KiB pattern
mode = {"annotate": "ok"}
seen = []
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        n = SIZES.get(self.path)
        if n is None: self.send_response(404); self.end_headers(); return
        self.send_response(200); self.send_header("Content-Length", str(n)); self.end_headers()
        left = n
        while left > 0:
            part = CHUNK[:min(len(CHUNK), left)]; self.wfile.write(part); left -= len(part)
    def do_POST(self):
        if self.path == "/__mode":
            mode["annotate"] = self.rfile.read(int(self.headers["Content-Length"])).decode(); self.send_response(204); self.end_headers(); return
        if self.path == "/__seen":
            body = json.dumps(seen).encode(); self.send_response(200); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        length = int(self.headers.get("Content-Length", "0")); raw = self.rfile.read(length)
        if mode["annotate"] == "slow":
            import time; time.sleep(3)  # hold every in-flight request body at once (aligned worst case)
        if mode["annotate"] == "413":
            body = json.dumps({"error": {"code": 413, "status": "FAILED_PRECONDITION", "message": "Request payload size exceeds the limit"}}).encode()
            self.send_response(413)
        else:
            doc = json.loads(raw); content = doc["inputContent"]
            seen.append({"requestBytes": length, "base64Chars": len(content), "decodedBytes": len(base64.b64decode(content, validate=True)),
                         "features": doc["features"]})
            body = json.dumps({"name": "projects/p/locations/l/operations/1"}).encode(); self.send_response(200)
        self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
srv = ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H)
srv.serve_forever()
