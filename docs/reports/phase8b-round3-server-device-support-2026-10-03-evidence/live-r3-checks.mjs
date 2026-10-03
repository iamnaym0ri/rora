// Phase 8B round 3 live checks, controlled test account `testing` (78) only.
//
// S1 (deployed path): a registration's binding names its session; /logout answers
// only after the detach (the row is already detached when the answer arrives);
// the signed-out cookie is refused by registration.
// S4 (realtime): two minted sessions with open streams; requests in flight across
// one session's sign-out; that session's stream ends, the other's stays open past
// a heartbeat, the old cookie cannot open a stream or read /me, and the deleted
// session row does not come back.
//
// Footprint: two minted sessions (one signed out, one dropped), one synthetic
// Android installation for 78 with a random token, left DETACHED (the retention
// sweep removes retired rows; 78 has no conversations, so nothing is dispatched).
// Prints statuses, timings, booleans and 8-character prefixes only.
//   node --env-file=<backend .env> liveR3Checks.mjs <expectedShaPrefix>
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/scripts/intelligence/e2eSession.mjs";
import { sessionRowKey } from "/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/roraArch/services/protectedSessionStore.js";
const require = createRequire("/home/iamnaym0ri/projects/rora/backend-logic/package.json");
const pg = require("pg");

const API = "https://api.rorasocial.com", ORIGIN = "https://rorasocial.com", USER = 78;
const DB = process.env.DATABASE_URL, SECRET = process.env.SESSION_SECRET;
const expected = process.argv[2];
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = new pg.Client({ connectionString: DB, application_name: "rora_r3_live_checks" });
await db.connect();
const ro = async (sql, params) => {
  await db.query("begin transaction read only");
  try { return (await db.query(sql, params)).rows; } finally { await db.query("rollback"); }
};

async function signedIn() {
  const s = await mintSession({ userId: USER, connectionString: DB, secret: SECRET, ttlMs: 15 * 60 * 1000 });
  const { token } = await (await fetch(`${API}/rora/main/csrf`, { headers: { origin: ORIGIN, cookie: s.cookie } })).json();
  const cookie = `${s.cookie}; XSRF-TOKEN=${token}`;
  return {
    sid: s.sid,
    get: (path) => fetch(`${API}${path}`, { headers: { origin: ORIGIN, cookie } }),
    send: (method, path, body) => fetch(`${API}${path}`, { method, headers: { origin: ORIGIN, cookie, "x-csrf-token": token, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
    stream() {
      const controller = new AbortController();
      const state = { status: null, opened: null, frames: 0, ended: null, error: null, controller };
      state.done = (async () => {
        try {
          const res = await fetch(`${API}/rora/realtime/v1/stream`, { headers: { origin: ORIGIN, cookie, accept: "text/event-stream" }, signal: controller.signal });
          state.status = res.status;
          if (res.status !== 200) { state.ended = Date.now(); return; }
          state.opened = Date.now();
          const reader = res.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            state.frames += new TextDecoder().decode(value).split("\n\n").filter((f) => f.trim()).length;
          }
          state.ended = Date.now();
        } catch (error) {
          state.error = error?.name || "error";
          state.ended = Date.now();
        }
      })();
      return state;
    },
  };
}
const sessionRows = async (sid) => (await ro("select count(*)::int n from public.session where sid = $1 or sid = $2", [sid, sessionRowKey(sid)]))[0].n;

let a, b, streamB;
try {
  const health = await (await fetch(`${API}/health`)).json();
  out({ check: "health", status: health.status, deployedSha: health.deployedSha?.slice(0, 12), checks: health.checks });
  if (expected && !String(health.deployedSha || "").startsWith(expected)) { out({ abort: "API not on the expected SHA" }); process.exit(2); }

  a = await signedIn();
  b = await signedIn();

  // ── S1: the binding names its session ──────────────────────────────────
  const token = `r3probe:${crypto.randomBytes(120).toString("base64url")}`;
  let r = await a.send("POST", "/rora/main/push/installations", { platform: "android", token, capabilities: { notifications: 2 } });
  const reg = await r.json().catch(() => ({}));
  const installationId = reg?.registration?.installationId;
  out({ check: "s1_register", status: r.status, protocol: reg?.registration?.protocol ?? null, display: Boolean(reg?.registration?.display), installation: installationId?.slice(0, 8) });
  const [row] = await ro("select user_id, session_ref = $2 names_this_session from push_installations where installation_id = $1", [installationId, sessionRowKey(a.sid)]);
  out({ check: "s1_binding_names_session", attachedTo: row?.user_id == null ? null : Number(row.user_id), namesThisSession: row?.names_this_session === true });

  // ── S4: streams, requests in flight, sign-out ──────────────────────────
  const streamA = a.stream();
  streamB = b.stream();
  const openBy = Date.now() + 10_000;
  while ((!streamA.opened || !streamB.opened) && !streamA.ended && !streamB.ended && Date.now() < openBy) await sleep(100);
  out({ check: "s4_streams_open", a: streamA.status, b: streamB.status });

  const inFlight = [a.get("/rora/main/me"), a.get("/rora/main/push/badge"), a.send("POST", "/rora/main/presence/heartbeat", {})];
  const logoutStarted = Date.now();
  r = await a.send("POST", "/rora/main/logout");
  const logoutMs = Date.now() - logoutStarted;
  const [afterLogout] = await ro("select user_id, detached_reason from push_installations where installation_id = $1", [installationId]);
  out({ check: "s1_logout_answers_after_detach", status: r.status, ms: logoutMs, attachedWhenAnswered: afterLogout?.user_id == null ? null : Number(afterLogout.user_id), reason: afterLogout?.detached_reason ?? null });
  const flight = await Promise.allSettled(inFlight);
  out({ check: "s4_requests_in_flight_across_signout", statuses: flight.map((x) => x.status === "fulfilled" ? x.value.status : "error") });

  const endBy = Date.now() + 30_000;
  while (!streamA.ended && Date.now() < endBy) await sleep(100);
  out({ check: "s4_signed_out_stream_ends", ended: Boolean(streamA.ended), msAfterLogoutAnswer: streamA.ended ? streamA.ended - (logoutStarted + logoutMs) : null, frames: streamA.frames });

  await sleep(2_000);
  out({ check: "s4_signed_out_session_row", rowsNow: await sessionRows(a.sid) });
  r = await a.get("/rora/main/me");
  out({ check: "s4_old_cookie_me", status: r.status });
  const reopened = a.stream();
  await reopened.done.catch(() => {});
  out({ check: "s4_old_cookie_new_stream", status: reopened.status });
  r = await a.send("POST", "/rora/main/push/installations", { platform: "android", token, installationId, capabilities: { notifications: 2 } });
  out({ check: "s1_old_cookie_register", status: r.status });
  const [afterAll] = await ro("select user_id from push_installations where installation_id = $1", [installationId]);
  out({ check: "s1_installation_after_all", attachedTo: afterAll?.user_id == null ? null : Number(afterAll.user_id) });

  // The other session's stream stays open past one heartbeat (25 s) and its session still answers.
  const framesBefore = streamB.frames;
  await sleep(32_000);
  out({ check: "s4_other_stream_stays", open: !streamB.ended, framesBefore, framesAfter: streamB.frames, rows: await sessionRows(b.sid) });
  r = await b.get("/rora/main/me");
  out({ check: "s4_other_session_me", status: r.status });
  await sleep(1_000);
  out({ check: "s4_signed_out_session_row_final", rows: await sessionRows(a.sid) });
} catch (error) {
  out({ error: String(error?.message || error).slice(0, 200) });
} finally {
  streamB?.controller.abort();
  if (b) await dropSession({ sid: b.sid, connectionString: DB }).catch(() => {});
  if (a) await dropSession({ sid: a.sid, connectionString: DB }).catch(() => {});
  await db.end();
}
