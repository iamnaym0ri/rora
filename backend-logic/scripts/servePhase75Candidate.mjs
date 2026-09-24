#!/usr/bin/env node
// PUT A SUPABASE FRONT END ON THE PHASE 7.5 CANDIDATE.
//
//   node scripts/servePhase75Candidate.mjs --state=/abs/private/state.json
//
// `buildPhase75Candidate.mjs` gives a PostgreSQL. The backend does not speak
// PostgreSQL — `shared/db.js` is `@supabase/supabase-js`, which speaks HTTP to
// PostgREST. So a proof that exercises the real JavaScript handlers, rather
// than the database functions under them, needs PostgREST and something that
// answers on the Supabase URL shape.
//
// That is the whole reason the Phase 7 closure could not run
// `accountLifecycleWorker.pgproof.mjs`, and the reason the Phase 7.5 combined
// proof covered the database layer only. This closes it.
//
// Same containers `currentSchemaProofDatabase.mjs` uses and the same edge
// proxy, pointed at this candidate instead of at a sealed template. Internal
// network, no published ports, keys generated per run and written only to the
// state file (0600).

import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EDGE = path.join(HERE, "..", "tests", "helpers", "proofEdgeProxy.cjs");
const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...rest] = a.replace(/^--/, "").split("=");
  return [k, rest.join("=") || true];
}));
const statePath = String(args.get("state") || "");
if (!statePath) { console.error("--state is required (the file buildPhase75Candidate.mjs wrote)"); process.exit(1); }

const state = JSON.parse(readFileSync(statePath, "utf8"));
const docker = (a, o = {}) => execFileSync("docker", a, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 << 20, ...o }).trim();
const b64url = (v) => Buffer.from(v).toString("base64url");
const hs256 = (payload, secret) => {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
};
const ipOf = (name, network) => JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[network].IPAddress;
const waitHttp = async (url, ok, timeoutMs = 120_000) => {
  const until = Date.now() + timeoutMs;
  for (;;) {
    try { const r = await fetch(url, { signal: AbortSignal.timeout(3000) }); if (ok(r)) return r.status; } catch { /* not yet */ }
    if (Date.now() > until) throw new Error(`service not ready: ${url}`);
    await new Promise((r) => setTimeout(r, 750));
  }
};

const network = state.name;
const secret = randomBytes(48).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const jwt = {
  serviceKey: hs256({ iss: "rora-p75-proof", role: "service_role", iat: now, exp: now + 12 * 3600 }, secret),
  anonKey: hs256({ iss: "rora-p75-proof", role: "anon", iat: now, exp: now + 12 * 3600 }, secret),
};
const label = ["--label", "rora.restore=quarantine", "--network", network, "--memory=768m", "--cpus=2"];
const created = [];

try {
  const rest = `${network}-rest`;
  docker(["run", "-d", "--name", rest, ...label,
    "-e", `PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${state.database}`,
    "-e", "PGRST_DB_SCHEMAS=public", "-e", "PGRST_DB_ANON_ROLE=anon",
    "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000",
    "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", "postgrest/postgrest:v14.12"]);
  created.push(rest);

  const storage = `${network}-storage`;
  docker(["run", "-d", "--name", storage, ...label, "--tmpfs", "/var/lib/storage:rw,size=256m,mode=0700",
    // The search_path rides in the CONNECTION STRING as a libpq `options`
    // parameter. storage-api's own DB_SEARCH_PATH is applied with
    // `set_config(..., true)` — transaction-local — and only when it thinks it
    // is talking to an external pooler, so the queries it runs outside a
    // transaction never saw it and answered `relation "buckets" does not exist`.
    // `-c search_path=...` is set by the server at connection time and applies
    // to every statement on that connection.
    "-e", `DATABASE_URL=postgres://supabase_storage_admin@${state.host}:5432/${state.database}?options=-csearch_path%3Dstorage%2Cpublic`,
    "-e", `ANON_KEY=${jwt.anonKey}`, "-e", `SERVICE_KEY=${jwt.serviceKey}`,
    "-e", `AUTH_JWT_SECRET=${secret}`, "-e", `PGRST_JWT_SECRET=${secret}`,
    // storage-api queries `buckets` unqualified. The role's search_path did not
    // survive the ACL-less restore, and setting it on the role is not enough —
    // the service sets its own per connection.
    "-e", "DB_SEARCH_PATH=storage,public", "-e", "DATABASE_SEARCH_PATH=storage,public",
    "-e", "STORAGE_BACKEND=file", "-e", "FILE_STORAGE_BACKEND_PATH=/var/lib/storage",
    "-e", "GLOBAL_S3_BUCKET=proof", "-e", "TENANT_ID=proof", "-e", "REGION=proof",
    "-e", "FILE_SIZE_LIMIT=52428800", "-e", "ENABLE_IMAGE_TRANSFORMATION=false",
    "-e", "POSTGREST_URL=http://127.0.0.1:1", "-e", "STORAGE_PUBLIC_URL=http://storage.invalid",
    "supabase/storage-api:v1.60.4"]);
  created.push(storage);

  const edge = `${network}-edge`;
  docker(["run", "-d", "--name", edge, ...label, "-v", `${EDGE}:/edge.cjs:ro`,
    "-e", `REST_UPSTREAM=http://${ipOf(rest, network)}:3000`,
    "-e", `STORAGE_UPSTREAM=http://${ipOf(storage, network)}:5000`,
    "--entrypoint", "node", "node:22-bookworm-slim", "/edge.cjs"]);
  created.push(edge);

  const supabaseUrl = `http://${ipOf(edge, network)}:8000`;
  await waitHttp(`${supabaseUrl}/rest/v1/`, (r) => r.status < 500);

  const next = { ...state, supabaseUrl, jwt, services: created };
  writeFileSync(statePath, JSON.stringify(next, null, 2) + "\n", { mode: 0o600 });
  console.log(JSON.stringify({ ok: true, supabaseUrl, services: created }, null, 2));
} catch (error) {
  console.error("FAILED", String(error.stderr || error.message).slice(-2000));
  for (const c of created) { try { docker(["rm", "-f", c]); } catch { /* gone */ } }
  process.exitCode = 1;
}
