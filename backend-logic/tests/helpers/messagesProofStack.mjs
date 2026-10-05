// MESSAGES PROOF STACK -- a fresh clone of the current-schema proof template
// brought to production's state, its own PostgREST v14, and a holdable gateway
// in front of it, for proofs that drive the real messaging routes end to end.
//
// The clone holds the production schema (every trigger and function the live
// database has) and configuration rows only; the proof seeds synthetic people.
// Nothing here talks to production: the PostgREST container lives on the proof
// environment's internal network and the gateway listens on 127.0.0.1.
//
//   const stack = await startMessagesProofStack({ state, database: "msg_x", migrations: [...] });
//   ... process.env.SUPABASE_URL = stack.supabaseUrl ...
//   stack.hold({ method: "POST", path: "/main_messages", body: "late one", phase: "request" })
//   await stack.stop();
//
// Barriers: a hold parks ONE matching PostgREST request before it is forwarded
// ("request") or its answer before it is returned ("response"). `entered`
// resolves when it parks; `release()` lets it continue.

import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import pg from "pg";
import { clone, hs256 } from "./currentSchemaProofDatabase.mjs";

const POSTGREST_IMAGE = "postgrest/postgrest:v14.12";
const SQL_DIR = new URL("../../scripts/sql/", import.meta.url);

// Production's migrations after the template's recovery point, in the order
// production applied them (round 3 server report, 2026-10-03).
export const PRODUCTION_STATE = [
  "TRACK_B_2026-10-03_media_invalidation_closure.sql",
  "TRACK_B_2026-10-03_push_session_ref.sql",
  "TRACK_B_2026-10-03_media_byte_authority_closure.sql",
  "TRACK_B_2026-10-03_ban_hides_content.sql",
  "TRACK_B_2026-10-05_inbox_conversations.sql",
];

const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 << 20 });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const sqlText = (name) => readFileSync(new URL(name, SQL_DIR), "utf8");

export function gate() {
  const g = {};
  g.entered = new Promise((done) => { g.signal = done; });
  g.released = new Promise((done) => { g.release = done; });
  return g;
}

async function cloneWithRetry(opts) {
  let last;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    try { return await clone(opts); } catch (error) {
      last = error;
      // Another proof is copying the template right now ("source database is
      // being accessed by other users"): wait for it rather than touch it.
      if (!/being accessed by other users/i.test(String(error?.message || error?.stderr || ""))) throw error;
      await sleep(5000);
    }
  }
  throw last;
}

export async function startMessagesProofStack({ state: statePath, database, migrations = [], productionState = true, label = database }) {
  if (!/^msg_[a-z0-9_]{2,40}$/.test(database)) throw new Error("proof databases here are named msg_<name>");
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  const container = state.containers[0];
  const restName = `${state.network}-${label.replace(/_/g, "-")}-rest`;
  const psql = (sql) => docker(["exec", "-i", container, "psql", "-X", "-U", "postgres", "-d", database, "-v", "ON_ERROR_STOP=1", "-q"], sql);
  const applied = [];
  let proxy = null; let db = null; let restStarted = false;

  const stop = async ({ keep = false } = {}) => {
    proxy?.close();
    await db?.end().catch(() => {});
    if (restStarted) { try { docker(["rm", "-f", restName]); } catch { /* gone */ } }
    if (!keep) {
      try { docker(["exec", "-i", container, "psql", "-X", "-U", "postgres", "-d", "postgres", "-q", "-c", `DROP DATABASE IF EXISTS ${database} WITH (FORCE);`]); } catch { /* best effort */ }
    }
  };

  try {
    await cloneWithRetry({ state: statePath, template: "current", database });
    if (productionState) for (const file of PRODUCTION_STATE) { psql(sqlText(file)); applied.push(file); }
    for (const file of migrations) { psql(sqlText(file)); applied.push(file); }

    db = new pg.Client({ host: state.host, user: "postgres", database, application_name: `rora_${label}` });
    await db.connect();

    const secret = randomBytes(48).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const serviceKey = hs256({ role: "service_role", iat: now, exp: now + 6 * 3600 }, secret);
    const anonKey = hs256({ role: "anon", iat: now, exp: now + 6 * 3600 }, secret);
    try { docker(["rm", "-f", restName]); } catch { /* none left over */ }
    docker(["run", "-d", "--name", restName, "--network", state.network, "--label", "rora.restore=quarantine", "--memory=256m", "--cpus=1",
      "-e", `PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${database}`, "-e", "PGRST_DB_SCHEMAS=public,graphql_public",
      "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000",
      "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", POSTGREST_IMAGE]);
    restStarted = true;
    const restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[state.network].IPAddress}:3000`;
    const until = Date.now() + 90_000;
    for (;;) {
      try { if ((await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok) break; } catch { /* starting */ }
      if (Date.now() > until) throw new Error("PostgREST did not become ready");
      await sleep(300);
    }

    // supabase-js speaks /rest/v1/...; PostgREST serves /... . Holds sit here.
    const holds = [];
    const requests = [];
    const takeHold = (method, url, body, phase) => {
      const at = holds.findIndex((h) => h.phase === phase && h.method === method && url.includes(h.path)
        && (!h.query || url.includes(h.query)) && (!h.body || body.includes(h.body)));
      return at < 0 ? null : holds.splice(at, 1)[0];
    };
    proxy = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      const text = body.toString("utf8");
      const path = req.url.replace(/^\/rest\/v1/, "") || "/";
      requests.push({ at: Date.now(), method: req.method, path: path.split("?")[0] });
      const before = takeHold(req.method, path, text, "request");
      if (before) { before.signal(); await before.released; }
      const after = takeHold(req.method, path, text, "response");
      const target = new URL(path, restUrl);
      const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => {
        const parts = [];
        answer.on("data", (part) => parts.push(part));
        answer.on("end", async () => {
          if (after) { after.signal(); await after.released; }
          res.writeHead(answer.statusCode, answer.headers);
          res.end(Buffer.concat(parts));
        });
      });
      upstream.on("error", (error) => { res.writeHead(502); res.end(String(error)); });
      upstream.end(body);
    });
    await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));

    return {
      database, applied, restUrl, serviceKey, anonKey, db, psql, requests,
      supabaseUrl: `http://127.0.0.1:${proxy.address().port}`,
      async query(text, params = []) { return (await db.query(text, params)).rows; },
      /** Park one matching PostgREST request ("request") or its answer ("response"). */
      hold({ method, path, query = "", body = "", phase = "request" }) {
        const g = gate();
        holds.push({ ...g, method, path, query, body, phase });
        return g;
      },
      pendingHolds: () => holds.length,
      stop,
    };
  } catch (error) {
    await stop();
    throw error;
  }
}
