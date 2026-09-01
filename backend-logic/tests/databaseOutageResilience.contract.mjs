import assert from "node:assert/strict";
import fs from "node:fs";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { classifyInfrastructureError } from "../shared/infrastructureError.js";

const server = fs.readFileSync(new URL("../server.js", import.meta.url), "utf8");
const emergency = fs.readFileSync(
  new URL("../moderationArch/emergencyMiddleware.js", import.meta.url),
  "utf8",
);
const privilegeRouter = fs.readFileSync(
  new URL("../moderationArch/privilege/privilegeRouter.js", import.meta.url),
  "utf8",
);
const frontendAxios = fs.readFileSync(
  new URL("../../rora-frontend/src/axios.jsx", import.meta.url),
  "utf8",
);

assert.ok(
  server.indexOf("const sessionMiddleware = session(sessionConfig)")
    < server.indexOf("app.use(emergencyMiddleware)"),
  "session/auth middleware ordering must remain unchanged",
);
assert.match(server, /connectionTimeoutMillis:\s*sessionConnectionTimeoutMs/);
assert.match(server, /query_timeout:\s*sessionQueryTimeoutMs/);
assert.match(server, /sessionError\.roraDependency = "postgres_session_store"/);
assert.ok(
  server.indexOf("if (res.headersSent)")
    < server.indexOf("const infrastructureError = classifyInfrastructureError(err)"),
  "post-header dependency failures must bypass the structured 503 writer",
);
assert.match(server, /code:\s*infrastructureError\.code/);
assert.match(server, /res\.status\(503\)\.json/);

assert.match(emergency, /if \(refreshPromise\) return refreshPromise/);
assert.match(emergency, /EMERGENCY_STATE_LOOKUP_TIMEOUT_MS/);
assert.match(emergency, /EMERGENCY_STATE_FAILURE_BACKOFF_MS/);
assert.match(emergency, /code:\s*"database_unavailable"/);
assert.match(emergency, /code:\s*"platform_lockdown"/);
assert.match(emergency, /code:\s*"writes_disabled"/);

assert.equal(
  (privilegeRouter.match(/invalidateEmergencyCache\((?:result|outcome\.result\?\.state)\)/g) || []).length,
  3,
  "all three emergency-state mutations must prime the cache immediately",
);

assert.match(frontendAxios, /axios\.defaults\.timeout = API_REQUEST_TIMEOUT_MS/);
assert.match(frontendAxios, /config\.headers\["X-Request-ID"\] = requestId\(\)/);
assert.match(frontendAxios, /reportServiceFailure\(err\)/);
assert.match(frontendAxios, /reportServiceRecovery\(res\)/);

{
  const PgStore = connectPgSimple(session);
  const store = new PgStore({
    conObject: {
      connectionString: "postgresql://postgres:test@127.0.0.1:1/postgres",
      connectionTimeoutMillis: 250,
      query_timeout: 500,
    },
    createTableIfMissing: false,
    pruneSessionInterval: false,
    errorLog: () => {},
  });
  const startedAt = Date.now();
  const error = await new Promise((resolve) => {
    store.get("outage-contract-session", (storeError) => resolve(storeError));
  });
  await store.close();
  assert.ok(error instanceof Error, "unreachable session database returns an error");
  assert.ok(Date.now() - startedAt < 2_000, "session database failure is bounded");
  error.roraDependency = "postgres_session_store";
  assert.equal(
    classifyInfrastructureError(error)?.dependency,
    "postgres_session_store",
    "bounded session failure maps to the structured database outage contract",
  );
}

console.log("database outage resilience dependency contract: ok");
