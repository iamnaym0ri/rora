"""Shared machinery for the worker proofs. Nothing here reaches Google or production.

* `throwaway_service_account()` — a fresh RSA key at test time and a
  service-account JSON in Google's real format, whose token_uri points at a
  LOCAL fake OAuth server.
* `FakeGoogle` — one local HTTP server playing three roles, each reproducing
  the documented REST shapes:
    POST /token                      OAuth 2.0 JWT-bearer grant; the assertion is
                                     verified (RS256 signature with the throwaway
                                     public key, iss, scope, aud, exp)
    POST /v1/videos:annotate         Video Intelligence; Bearer token required,
                                     `?key=` refused, SERVICE_DISABLED on demand
    GET  /v1/projects/…/operations/… the long-running operation: progress, then done
    GET  /storage/v1/object/…        private Storage read with the service key
* `DisposablePostgres` — postgres:17 in Docker on an internal network, destroyed
  at the end, seeded from the production SCHEMA-ONLY dump (tables listed by the
  proof; no rows) plus clearly marked contract FIXTURES for objects the DB
  workstream is still writing.
"""

from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import tempfile
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Dict, List, Optional, Sequence
from urllib.parse import parse_qs, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
WORKER_DIR = os.path.dirname(HERE)
CLOUD_PLATFORM = "https://www.googleapis.com/auth/cloud-platform"
#: google-auth signs the JWT-bearer assertion with this audience whatever the
#: key's token_uri says (google/oauth2/service_account.py). A real Google key's
#: token_uri IS this URL, so aud == token_uri holds for real keys; the fake
#: receives the POST at its own token_uri and checks the audience the library sends.
GOOGLE_TOKEN_AUDIENCE = "https://oauth2.googleapis.com/token"
EXPECTED_PROJECT = "project-4a46ffd6-fff3-469e-8c0"
DEFAULT_SCHEMA_DUMP = ("/tmp/claude-1000/-home-iamnaym0ri-projects-rora/98934c78-463e-4c85-a559-76a12b1614ec/"
                       "scratchpad/private-diagnostics/schema-public-storage.sql")


# ── a throwaway service account ──────────────────────────────────────────────

def throwaway_service_account(token_uri: str, *, project_id: str = EXPECTED_PROJECT,
                              email: Optional[str] = None):
    """(info dict in Google's format, public key object). Generated per run."""
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                            serialization.NoEncryption()).decode("ascii")
    email = email or f"rora-media-screening@{project_id}.iam.gserviceaccount.com"
    info = {
        "type": "service_account",
        "project_id": project_id,
        "private_key_id": uuid.uuid4().hex,
        "private_key": pem,
        "client_email": email,
        "client_id": str(100000000000000000000 + int(time.time())),
        "auth_uri": "https://accounts.google.com/o/oauth2/auth",
        "token_uri": token_uri,
        "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
        "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/" + email.replace("@", "%40"),
        "universe_domain": "googleapis.com",
    }
    return info, key.public_key()


def _b64url_decode(part: str) -> bytes:
    return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))


# ── the fake Google ──────────────────────────────────────────────────────────

class FakeGoogle:
    """Token server + Video Intelligence + Storage on 127.0.0.1, scenario-driven."""

    def __init__(self):
        self.lock = threading.Lock()
        self.public_keys: Dict[str, Any] = {}       # client_email -> public key
        self.key_ids: Dict[str, str] = {}
        self.token_mode = "ok"                       # ok | fail
        self.api_mode = "ok"                         # ok | disabled
        self.issued: Dict[str, Dict[str, Any]] = {}  # token -> claims
        self.assertions: List[Dict[str, Any]] = []
        self.token_requests = 0
        self.submits: List[Dict[str, Any]] = []
        self.polls = 0
        self.rejected: List[str] = []
        self.operations: Dict[str, Dict[str, Any]] = {}
        self.objects: Dict[str, bytes] = {}
        self.service_key = "storage-fixture-" + uuid.uuid4().hex
        # Per-submission scenario: each submit pops the next one (the last repeats).
        self.scenarios: List[Dict[str, Any]] = [{"likelihood": "VERY_UNLIKELY"}]
        self.project_number = "123456789012"
        # Vision (images:annotate): key in the x-goog-api-key header only.
        self.vision_key = "vision-fixture-" + uuid.uuid4().hex
        self.vision_answer: Any = {"adult": "VERY_UNLIKELY", "racy": "VERY_UNLIKELY", "violence": "VERY_UNLIKELY",
                                   "spoof": "VERY_UNLIKELY", "medical": "VERY_UNLIKELY"}
        self.vision_calls: List[Dict[str, Any]] = []
        # Called once (then cleared) when an operation is polled: lets a proof
        # act while the worker holds its claim, e.g. a person deciding mid-scan.
        self.on_poll = None
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), self._handler())
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    @property
    def base_url(self) -> str:
        return f"http://127.0.0.1:{self.server.server_address[1]}"

    @property
    def token_uri(self) -> str:
        return self.base_url + "/token"

    def start(self) -> "FakeGoogle":
        self.thread.start()
        return self

    def stop(self) -> None:
        self.server.shutdown()
        self.server.server_close()

    def trust(self, info: Dict[str, Any], public_key) -> None:
        self.public_keys[info["client_email"]] = public_key
        self.key_ids[info["client_email"]] = info["private_key_id"]

    # ── token endpoint ──────────────────────────────────────────────────────

    def _verify_assertion(self, assertion: str) -> Dict[str, Any]:
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.asymmetric import padding
        head, body, signature = assertion.split(".")
        header = json.loads(_b64url_decode(head))
        claims = json.loads(_b64url_decode(body))
        if header.get("alg") != "RS256":
            raise ValueError("alg")
        key = self.public_keys.get(claims.get("iss"))
        if key is None:
            raise ValueError("unknown issuer")
        if header.get("kid") != self.key_ids.get(claims["iss"]):
            raise ValueError("kid")
        key.verify(_b64url_decode(signature), f"{head}.{body}".encode("ascii"), padding.PKCS1v15(), hashes.SHA256())
        if claims.get("scope") != CLOUD_PLATFORM:
            raise ValueError("scope")
        if claims.get("aud") not in (GOOGLE_TOKEN_AUDIENCE, self.token_uri):
            raise ValueError("aud")
        now = time.time()
        if not (claims.get("iat", 0) <= now + 60 and claims.get("exp", 0) > now and claims["exp"] - claims["iat"] <= 3600):
            raise ValueError("time")
        return {"header": header, "claims": claims}

    def _token(self, handler) -> None:
        length = int(handler.headers.get("Content-Length") or 0)
        form = parse_qs(handler.rfile.read(length).decode("ascii"))
        with self.lock:
            self.token_requests += 1
        if self.token_mode == "fail":
            return self._json(handler, 401, {"error": "invalid_grant", "error_description": "Invalid JWT Signature."})
        if form.get("grant_type") != ["urn:ietf:params:oauth:grant-type:jwt-bearer"]:
            return self._json(handler, 400, {"error": "unsupported_grant_type"})
        try:
            verified = self._verify_assertion(form["assertion"][0])
        except Exception as exc:  # noqa: BLE001
            return self._json(handler, 400, {"error": "invalid_grant", "error_description": str(exc)})
        token = "ya29.fixture-" + uuid.uuid4().hex
        with self.lock:
            self.issued[token] = verified["claims"]
            self.assertions.append(verified)
        return self._json(handler, 200, {"access_token": token, "expires_in": 3599, "token_type": "Bearer"})

    # ── Video Intelligence ──────────────────────────────────────────────────

    def _authorized(self, handler) -> bool:
        query = parse_qs(urlsplit(handler.path).query)
        if "key" in query:
            self.rejected.append("api_key_in_query")
            self._json(handler, 401, {"error": {"code": 401, "status": "UNAUTHENTICATED",
                                                "message": "API keys are not supported by this API. Expected OAuth2 access token."}})
            return False
        header = handler.headers.get("Authorization") or ""
        if not header.startswith("Bearer ") or header[7:] not in self.issued:
            self.rejected.append("bad_bearer")
            self._json(handler, 401, {"error": {"code": 401, "status": "UNAUTHENTICATED",
                                                "message": "Request had invalid authentication credentials."}})
            return False
        if self.api_mode == "disabled":
            self._json(handler, 403, {"error": {
                "code": 403, "status": "PERMISSION_DENIED",
                "message": f"Cloud Video Intelligence API has not been used in project {self.project_number} "
                           "before or it is disabled.",
                "details": [{"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "SERVICE_DISABLED",
                             "domain": "googleapis.com",
                             "metadata": {"service": "videointelligence.googleapis.com",
                                          "consumer": f"projects/{self.project_number}"}}]}})
            return False
        return True

    def _annotate(self, handler) -> None:
        if not self._authorized(handler):
            return
        length = int(handler.headers.get("Content-Length") or 0)
        body = json.loads(handler.rfile.read(length) or b"{}")
        if body.get("features") != ["EXPLICIT_CONTENT_DETECTION"] or "inputUri" in body:
            return self._json(handler, 400, {"error": {"code": 400, "status": "INVALID_ARGUMENT",
                                                       "message": "bad request"}})
        try:
            content = base64.b64decode(body["inputContent"], validate=True)
        except Exception:  # noqa: BLE001
            return self._json(handler, 400, {"error": {"code": 400, "status": "INVALID_ARGUMENT",
                                                       "message": "inputContent is not base64"}})
        with self.lock:
            scenario = self.scenarios.pop(0) if len(self.scenarios) > 1 else self.scenarios[0]
            op_id = str(int(time.time() * 1000) * 1000 + len(self.submits))
            name = f"projects/{self.project_number}/locations/us-east1/operations/{op_id}"
            self.operations[name] = {"scenario": scenario, "polls": 0, "bytes": len(content)}
            self.submits.append({"name": name, "bytes": len(content), "videoContext": body.get("videoContext")})
        return self._json(handler, 200, {"name": name})

    def _vision(self, handler) -> None:
        if "key" in parse_qs(urlsplit(handler.path).query):
            self.rejected.append("vision_key_in_query")
            return self._json(handler, 400, {"error": {"code": 400, "status": "INVALID_ARGUMENT"}})
        if handler.headers.get("x-goog-api-key") != self.vision_key:
            return self._json(handler, 403, {"error": {"code": 403, "status": "PERMISSION_DENIED"}})
        length = int(handler.headers.get("Content-Length") or 0)
        body = json.loads(handler.rfile.read(length) or b"{}")
        requests = body.get("requests") or []
        self.vision_calls.append({"images": len(requests), "bytes": length})
        answer = self.vision_answer
        return self._json(handler, 200, {"responses": [{"safeSearchAnnotation": answer} for _ in requests]})

    def _operation(self, handler, name: str) -> None:
        if not self._authorized(handler):
            return
        hook, self.on_poll = self.on_poll, None
        if hook is not None:
            hook()
        with self.lock:
            self.polls += 1
            operation = self.operations.get(name)
            if operation is None:
                return self._json(handler, 404, {"error": {"code": 404, "status": "NOT_FOUND",
                                                           "message": "Operation not found"}})
            operation["polls"] += 1
            scenario = operation["scenario"]
            polls = operation["polls"]
        progress = {"@type": "type.googleapis.com/google.cloud.videointelligence.v1.AnnotateVideoProgress",
                    "annotationProgress": [{"progressPercent": min(99, 40 * polls), "startTime": "2026-10-06T00:00:00Z",
                                            "updateTime": "2026-10-06T00:00:05Z", "feature": "EXPLICIT_CONTENT_DETECTION"}]}
        if polls <= int(scenario.get("progress_polls", 1)):
            return self._json(handler, 200, {"name": name, "metadata": progress})
        duration = float(scenario.get("duration_s", 3.0))
        covered = duration * float(scenario.get("covered_fraction", 1.0))
        step = float(scenario.get("frame_step_s", 0.5))
        offsets = []
        t = 0.0
        while t <= covered - step / 2 + 1e-9:
            offsets.append(round(t, 3))
            t += step
        frames = [{"timeOffset": f"{o:.3f}s", "pornographyLikelihood": scenario.get("likelihood", "VERY_UNLIKELY")}
                  for o in offsets]
        result = {"segment": {"startTimeOffset": "0s", "endTimeOffset": f"{covered:.3f}s"},
                  "explicitAnnotation": {"frames": frames}}
        if scenario.get("empty_frames"):
            result["explicitAnnotation"] = {}
        if scenario.get("video_error"):
            result["error"] = {"code": 13, "message": "Internal error while processing the video."}
        done = {"name": name, "metadata": progress, "done": True,
                "response": {"@type": "type.googleapis.com/google.cloud.videointelligence.v1.AnnotateVideoResponse",
                             "annotationResults": [result]}}
        return self._json(handler, 200, done)

    # ── Storage ─────────────────────────────────────────────────────────────

    def _storage(self, handler, path: str) -> None:
        if handler.headers.get("Authorization") != f"Bearer {self.service_key}" or \
                handler.headers.get("apikey") != self.service_key:
            return self._json(handler, 403, {"error": "forbidden"})
        data = self.objects.get(path[len("/storage/v1/object/"):])
        if data is None:
            return self._json(handler, 400, {"error": "not_found"})
        handler.send_response(200)
        handler.send_header("Content-Length", str(len(data)))
        handler.send_header("Content-Type", "application/octet-stream")
        handler.end_headers()
        handler.wfile.write(data)

    # ── plumbing ────────────────────────────────────────────────────────────

    @staticmethod
    def _json(handler, status: int, payload: Any) -> None:
        raw = json.dumps(payload).encode("utf-8")
        handler.send_response(status)
        handler.send_header("Content-Type", "application/json")
        handler.send_header("Content-Length", str(len(raw)))
        handler.end_headers()
        handler.wfile.write(raw)

    def _handler(self):
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):  # silence
                pass

            def do_POST(self):
                path = urlsplit(self.path).path
                if path == "/token":
                    return fake._token(self)
                if path == "/v1/videos:annotate":
                    return fake._annotate(self)
                if path == "/v1/images:annotate":
                    return fake._vision(self)
                return fake._json(self, 404, {"error": "no route"})

            def do_GET(self):
                path = urlsplit(self.path).path
                if path.startswith("/v1/projects/") and "/operations/" in path:
                    return fake._operation(self, path[len("/v1/"):])
                if path.startswith("/storage/v1/object/"):
                    return fake._storage(self, path)
                return fake._json(self, 404, {"error": "no route"})

        return Handler


# ── a disposable Postgres seeded from the schema-only dump ───────────────────

_HEADER = re.compile(r"^-- Name: (?P<name>[^;]+); Type: (?P<type>[^;]+); Schema: (?P<schema>[^;]+);", re.M)


def schema_dump_path() -> Optional[str]:
    """The production schema-only dump (no rows). Set PROOF_SCHEMA_DUMP; never commit the dump."""
    path = os.environ.get("PROOF_SCHEMA_DUMP") or DEFAULT_SCHEMA_DUMP
    return path if os.path.isfile(path) else None


def extract_schema(tables: Sequence[str], dump_path: Optional[str] = None) -> str:
    """CREATE TABLE + sequences/defaults + PK/unique/CHECK constraints + indexes, for the named tables only.

    Foreign keys, triggers, policies, grants and ownership are left out: the
    proof seeds exactly the shapes it exercises, nothing that would drag in the
    rest of the production schema.
    """
    path = dump_path or os.environ.get("PROOF_SCHEMA_DUMP") or DEFAULT_SCHEMA_DUMP
    text = open(path, encoding="utf-8").read()
    headers = list(_HEADER.finditer(text))
    wanted = set(tables)
    out = []
    for index, match in enumerate(headers):
        if match.group("schema") != "public":
            continue
        end = headers[index + 1].start() if index + 1 < len(headers) else len(text)
        body = text[text.index("\n", match.end()):end]  # skip the rest of the header line
        name, kind = match.group("name"), match.group("type")
        owner_table = name.split(" ")[0]
        keep = (kind == "TABLE" and name in wanted) \
            or (kind in ("SEQUENCE", "SEQUENCE OWNED BY") and any(name == f"{t}_id_seq" for t in wanted)) \
            or (kind == "DEFAULT" and owner_table in wanted) \
            or (kind == "CONSTRAINT" and owner_table in wanted)
        if kind == "INDEX":
            on = re.search(r'ON "public"\."([^"]+)"', body)
            keep = bool(on and on.group(1) in wanted)
        if keep:
            lines = [line for line in body.splitlines() if "OWNER TO" not in line and not line.startswith("--")
                     and not line.startswith("\\")]
            out.append("\n".join(lines))
    return "SET search_path = public;\n" + "\n".join(out)


class DisposablePostgres:
    IMAGE = "postgres:17"

    def __init__(self, label: str):
        self.name = f"rora-wk-{label}-{os.getpid()}-{int(time.time() * 1000) % 100000000}"
        self.dsn = None

    def _docker(self, *args) -> str:
        return subprocess.run(["docker", *args], check=True, capture_output=True, text=True).stdout.strip()

    def start(self) -> "DisposablePostgres":
        import psycopg
        self._docker("network", "create", "--internal", self.name)
        try:
            self._docker("run", "-d", "--name", self.name, "--network", self.name, "--memory=768m",
                         "--tmpfs", "/var/lib/postgresql/data:rw", "-e", "POSTGRES_HOST_AUTH_METHOD=trust",
                         "--label", "rora.proof=embed-worker", self.IMAGE)
        except Exception:
            self._docker("network", "rm", self.name)
            raise
        ip = self._docker("inspect", "-f", "{{(index .NetworkSettings.Networks \"%s\").IPAddress}}" % self.name, self.name)
        self.dsn = f"postgres://postgres@{ip}:5432/postgres"
        for _ in range(120):
            try:
                with psycopg.connect(self.dsn, connect_timeout=2) as conn:
                    conn.execute("select 1")
                return self
            except Exception:  # noqa: BLE001
                time.sleep(0.5)
        self.stop()
        raise RuntimeError("disposable postgres did not start")

    def execute(self, sql: str, args=None):
        import psycopg
        with psycopg.connect(self.dsn, autocommit=True) as conn, conn.cursor() as cur:
            cur.execute(sql, args)
            return cur.fetchall() if cur.description else cur.rowcount

    def stop(self) -> None:
        subprocess.run(["docker", "rm", "-f", self.name], capture_output=True)
        subprocess.run(["docker", "network", "rm", self.name], capture_output=True)


class MediaSafetyDatabase:
    """The DB workstream's rehearsal database (production schema + all 14 migrations).

    Started by media_safety_db_launcher.mjs, which uses
    backend-logic/tests/helpers/mediaSafetySchema.mjs unchanged. The cluster
    lives as long as the launcher's stdin is open.
    """

    def __init__(self):
        self.process = None
        self.info: Dict[str, Any] = {}

    def start(self, timeout: float = 900.0) -> "MediaSafetyDatabase":
        import select
        env = dict(os.environ, RORA_MEDIA_SAFETY_SCHEMA_DUMP=schema_dump_path() or "")
        self.process = subprocess.Popen(["node", os.path.join(HERE, "media_safety_db_launcher.mjs")], env=env,
                                        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        ready, _, _ = select.select([self.process.stdout], [], [], timeout)
        line = self.process.stdout.readline() if ready else ""
        if not line:
            self.stop()
            raise RuntimeError("media-safety rehearsal database did not start: "
                               + (self.process.stderr.read()[-1500:] if self.process.stderr else ""))
        self.info = json.loads(line)
        return self

    def dsn(self, user: str = "postgres") -> str:
        return f"postgres://{user}@{self.info['host']}:5432/{self.info['database']}"

    def execute(self, sql: str, args=None, *, user: str = "postgres"):
        import psycopg
        with psycopg.connect(self.dsn(user), autocommit=True) as conn, conn.cursor() as cur:
            cur.execute(sql, args)
            return cur.fetchall() if cur.description else cur.rowcount

    def stop(self) -> None:
        if self.process is None:
            return
        try:
            if self.process.stdin:
                self.process.stdin.close()
            self.process.wait(timeout=120)
        except Exception:  # noqa: BLE001
            self.process.kill()
        self.process = None


def api_envelope(uploads: List[Dict[str, Any]]) -> Dict[str, Any]:
    """`meta.mediaAdmission` exactly as the API builds it (backend-logic/shared/mediaAdmission.js)."""
    out = os.path.join(tempfile.mkdtemp(prefix="rora-envelope-"), "envelope.json")
    try:
        subprocess.run(["node", os.path.join(HERE, "api_envelope.mjs"), out], input=json.dumps(uploads), text=True,
                       capture_output=True, check=True, timeout=60)
        with open(out) as handle:
            return json.load(handle)
    finally:
        try:
            os.unlink(out)
            os.rmdir(os.path.dirname(out))
        except OSError:
            pass


# ── contract FIXTURES (test-local; the real objects come from the DB workstream) ──

CONTRACT_FIXTURES_SQL = r"""
-- ======================================================================
-- TEST FIXTURE ONLY. Minimal stand-ins with the shapes in
-- docs/media-safety/IMPLEMENTATION-CONTRACTS.md §3.1, §3.6 and §3.8, so the
-- worker's calls can be exercised before the DB workstream's migrations are
-- integrated. NOT the production definitions; integration is pending.
-- ======================================================================
CREATE TABLE IF NOT EXISTS public.media_admissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL, subject_id text NOT NULL, revision text NOT NULL,
  owner_user_id bigint, state text NOT NULL CHECK (state IN
    ('checking','awaiting_review','refused','released','cancelled','superseded')),
  required_capabilities text[] NOT NULL DEFAULT '{}', objects jsonb NOT NULL DEFAULT '[]',
  policy_version_id uuid, mapping_version text, assessment jsonb, hold_reason text,
  human_decision jsonb, pending_target jsonb,
  admitted_at timestamptz NOT NULL DEFAULT clock_timestamp(), decided_at timestamptz, released_at timestamptz,
  UNIQUE (subject_type, subject_id, revision));

CREATE TABLE IF NOT EXISTS public.media_screening_results (
  sha256 text NOT NULL, capability text NOT NULL, provider text NOT NULL, model text NOT NULL,
  rendition_version text NOT NULL, owner_user_id bigint NOT NULL, status text NOT NULL,
  operation_name text, signals jsonb, coverage jsonb, submitted_at timestamptz, completed_at timestamptz,
  error jsonb,
  PRIMARY KEY (sha256, capability, provider, model, rendition_version, owner_user_id));

CREATE TABLE IF NOT EXISTS public.fixture_apply_calls (
  id bigserial PRIMARY KEY, job_id bigint, worker_id text, attempt int, admission_id uuid, revision text,
  policy_version_id uuid, result jsonb, outcome text, called_at timestamptz DEFAULT clock_timestamp());

CREATE OR REPLACE FUNCTION public.media_safety_apply_automated_decision_v1(
  p_job_id bigint, p_worker_id text, p_attempt int, p_admission_id uuid, p_revision text,
  p_policy_version_id uuid, p_result jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE j record; a record; v_action text := p_result->'decision'->>'action'; v_out text; cap text;
BEGIN
  SELECT * INTO j FROM moderation_media_jobs WHERE id = p_job_id FOR UPDATE;
  IF j.status IS DISTINCT FROM 'claimed' OR j.claimed_by IS DISTINCT FROM p_worker_id OR j.attempts IS DISTINCT FROM p_attempt THEN
    v_out := 'claim_lost';
  ELSE
    SELECT * INTO a FROM media_admissions WHERE id = p_admission_id FOR UPDATE;
    IF a.revision IS DISTINCT FROM p_revision THEN v_out := 'revision_mismatch';
    ELSIF a.human_decision IS NOT NULL THEN v_out := 'human_decision_preserved';
    ELSIF NOT EXISTS (SELECT 1 FROM moderation_policy_versions WHERE id = p_policy_version_id AND is_active) THEN
      v_out := 'policy_inactive';
    ELSIF a.state <> 'checking' THEN v_out := 'already_' || a.state;
    ELSIF v_action = 'release' THEN
      FOREACH cap IN ARRAY ARRAY(SELECT jsonb_array_elements_text(p_result->'policy'->'required')) LOOP
        IF p_result->'capabilities'->cap->>'status' IS DISTINCT FROM 'completed' THEN
          v_out := 'required_capability_incomplete';
        END IF;
      END LOOP;
      IF v_out IS NULL THEN
        UPDATE media_admissions SET state='released', assessment=p_result, decided_at=now(), released_at=now() WHERE id=a.id;
        v_out := 'released';
      END IF;
    ELSIF v_action = 'hold_review' THEN
      UPDATE media_admissions SET state='awaiting_review', assessment=p_result, decided_at=now(),
             hold_reason=p_result->'decision'->'reasonCodes'->>0 WHERE id=a.id;
      v_out := 'held';
    ELSIF v_action = 'refuse' THEN
      UPDATE media_admissions SET state='refused', assessment=p_result, decided_at=now() WHERE id=a.id;
      v_out := 'refused';
    ELSE v_out := 'unsupported_action';
    END IF;
  END IF;
  INSERT INTO fixture_apply_calls(job_id, worker_id, attempt, admission_id, revision, policy_version_id, result, outcome)
  VALUES (p_job_id, p_worker_id, p_attempt, p_admission_id, p_revision, p_policy_version_id, p_result, v_out);
  RETURN jsonb_build_object('outcome', v_out);
END $$;

CREATE OR REPLACE FUNCTION public.account_is_hidden(p_user_id bigint) RETURNS boolean
  LANGUAGE sql STABLE AS 'SELECT false';  -- FIXTURE: production checks account state
"""

BASE_TABLES = ("moderation_media_jobs", "moderation_subject_state", "moderation_events",
               "moderation_policy_versions", "owned_media_objects", "media_upload_stages", "rora_posts")


def seed_database(db: DisposablePostgres, *, mapping_required: Optional[List[str]] = None) -> str:
    """Schema + fixtures + one active policy; returns the policy id."""
    db.execute(extract_schema(BASE_TABLES))
    db.execute(CONTRACT_FIXTURES_SQL)
    config = {"classifiers": {"mediaScanning": True}}
    if mapping_required is not None:
        config["mediaSafety"] = {"required": mapping_required}
    return db.execute("INSERT INTO moderation_policy_versions(version, policy_config, is_active, activated_at) "
                      "VALUES ('1.1.0-fixture', %s::jsonb, true, now()) RETURNING id::text",
                      (json.dumps(config),))[0][0]


class LogCapture:
    """Collect every record emitted under the embed_worker logger tree."""

    def __init__(self):
        import logging
        self.records = []
        outer = self

        class Handler(logging.Handler):
            def emit(self, record):
                outer.records.append(record)

        self.handler = Handler(level=logging.DEBUG)
        # Every worker logger propagates to the root; one handler sees each record once.
        self.loggers = [logging.getLogger()]

    def __enter__(self):
        import logging
        for logger in self.loggers:
            logger.addHandler(self.handler)
        logging.getLogger("embed_worker").setLevel(logging.DEBUG)
        return self

    def __exit__(self, *exc):
        for logger in self.loggers:
            logger.removeHandler(self.handler)
        return False

    def text(self) -> str:
        parts = []
        for record in self.records:
            parts.append(record.getMessage())
            parts.append(json.dumps(getattr(record, "extra", None), default=str))
            if record.exc_info and record.exc_info[1] is not None:
                parts.append(repr(record.exc_info[1]))
        return "\n".join(parts)
