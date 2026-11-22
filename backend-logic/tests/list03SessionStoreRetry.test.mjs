// REFINEMENT List 03 part 2: the session-store stalls (the 503 burst behind the feed's "unavailable" tiles).
// Live (22 Nov): 38 lookups a day failed after 2.0 s (connect timeout) or 3.0 s (query timeout), while the session
// queries themselves never ran over 14 ms in pg_stat_statements; the stall is in front of Postgres (the pooler).
// Fix: one retry on a connect or query timeout for the statements that are safe to repeat (the lookups and the
// UPDATE-only writes), and a warm minimum of pool connections. Auth semantics unchanged: a lookup that still fails is
// an error (the request is refused), never a session; a new session's INSERT is never repeated.
// Real: ProtectedSessionStore (sealed rows, keys). Faked: the pool (a scripted node-postgres stand-in).
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const { generateKeyMaterial, resetKeyringCache } = await import("../shared/protectedData.js");
const { ProtectedSessionStore, SESSION_POOL_MIN, isPoolTimeout, sessionRowKey, encodeSessionRow } = await import("../roraArch/services/protectedSessionStore.js");

const env = { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial() };
const SID = "fixture-session-id-0001";
const SESS = { cookie: { originalMaxAge: 1000 * 60 * 60, expires: new Date(Date.now() + 3_600_000).toISOString() }, user: { id: 28 } };
const connectTimeout = () => new Error("timeout exceeded when trying to connect");
const queryTimeout = () => new Error("Query read timeout");

let script; let calls; let logs;
const pool = {
  query: async (sql, params) => {
    calls.push(sql.trim().split(/\s+/)[0]);
    const step = script.shift();
    if (step instanceof Error) throw step;
    if (/^SELECT/i.test(sql)) return { rows: step === "row" ? [{ sess: encodeSessionRow(SESS, sessionRowKey(SID), env) }] : [] };
    return { rows: [], rowCount: 1 };
  },
  on() {},
};
const store = () => new ProtectedSessionStore({ pool, env, pruneIntervalSeconds: 0, legacyReads: false, log: (level, code) => logs.push(code) });
const get = (s) => new Promise((resolve) => s.get(SID, (err, sess) => resolve({ err, sess })));
const set = (s, sess) => new Promise((resolve) => s.set(SID, sess, (err) => resolve(err || null)));
const touch = (s) => new Promise((resolve) => s.touch(SID, SESS, (err) => resolve(err || null)));

beforeEach(() => { resetKeyringCache?.(); script = []; calls = []; logs = []; });

it("a lookup that hits a connect timeout once is retried once and finds the session", async () => {
  script = [connectTimeout(), "row"];
  const { err, sess } = await get(store());
  expect(err).toBeFalsy();
  expect(sess.user).toEqual({ id: 28 });
  expect(calls).toEqual(["SELECT", "SELECT"]);
  expect(logs).toEqual(["session_query_retry"]);
});

it("a query timeout is retried the same way", async () => {
  script = [queryTimeout(), "row"];
  expect((await get(store())).sess.user.id).toBe(28);
});

it("fails closed: two timeouts in a row are an error (the request is refused), never a session, never a third try", async () => {
  script = [connectTimeout(), queryTimeout(), "row"];
  const { err, sess } = await get(store());
  expect(err?.message).toBe("Query read timeout");
  expect(sess).toBeUndefined();
  expect(calls).toEqual(["SELECT", "SELECT"]);
});

it("anything that is not a timeout is not retried (a refusal is not a stall)", async () => {
  script = [Object.assign(new Error("permission denied for table session"), { code: "42501" }), "row"];
  const { err } = await get(store());
  expect(err?.code).toBe("42501");
  expect(calls).toEqual(["SELECT"]);
});

it("a missing session after a retry is still no session (nothing is granted by the retry)", async () => {
  script = [connectTimeout(), "none"];
  const { err, sess } = await get(store());
  expect(err).toBeFalsy();
  expect(sess).toBeNull();
});

it("UPDATE-only writes are retried (they cannot bring back a deleted row); a new session's INSERT never is", async () => {
  script = [connectTimeout(), "ok"];
  expect(await touch(store())).toBeNull();
  expect(calls).toEqual(["UPDATE", "UPDATE"]);

  calls = []; script = [connectTimeout(), "ok"];
  const s = store();
  const err = await set(s, { ...SESS });               // a new session (not read from the store): INSERT ... ON CONFLICT
  expect(err?.message).toBe("timeout exceeded when trying to connect");
  expect(calls).toEqual(["INSERT"]);
});

it("the pool keeps a warm minimum, and only node-postgres timeouts count as stalls", () => {
  expect(SESSION_POOL_MIN).toBe(2);
  for (const e of [connectTimeout(), queryTimeout(), new Error("Connection terminated due to connection timeout"), Object.assign(new Error("x"), { code: "ETIMEDOUT" })]) {
    expect(isPoolTimeout(e)).toBe(true);
  }
  for (const e of [new Error("permission denied"), new Error("Connection terminated unexpectedly"), null]) expect(isPoolTimeout(e)).toBe(false);
});
