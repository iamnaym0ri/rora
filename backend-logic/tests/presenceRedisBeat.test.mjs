// REFINEMENT list 04: Main's presence beat held in Redis, Postgres written at most once per 10 minutes per account,
// reads applying the held beat so the derived status is exactly what an every-beat write would give; without Redis
// (not configured, not ready, erroring) every beat writes Postgres and reads use Postgres only, as before.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = { rows: new Map(), upserts: [], failUpsert: false, cache: null };
  class Query {
    constructor(table) { this.table = table; this.filters = {}; this.ids = null; }
    select() { return this; }
    eq(col, value) { this.filters[col] = value; return this; }
    in(_col, values) { this.ids = values; return this; }
    upsert(row) {
      if (this.table !== "user_presence") return Promise.resolve({ error: null });
      if (state.failUpsert) return Promise.resolve({ error: { code: "08006", message: "connection failure" } });
      state.upserts.push({ ...row });
      state.rows.set(Number(row.user_id), { custom_status: null, ...(state.rows.get(Number(row.user_id)) || {}), ...row });
      return Promise.resolve({ error: null });
    }
    maybeSingle() {
      const row = this.table === "user_presence" ? state.rows.get(Number(this.filters.user_id)) : null;
      return Promise.resolve({ data: row ? { ...row } : null, error: null });
    }
    then(resolve, reject) {
      const data = this.table === "user_presence" ? (this.ids || []).map((id) => state.rows.get(Number(id))).filter(Boolean).map((r) => ({ ...r })) : [];
      return Promise.resolve({ data, error: null }).then(resolve, reject);
    }
  }
  return { state, supabase: { from: (table) => new Query(table) } };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../roraArch/services/presenceCache.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getPresenceCache: () => mocks.state.cache,
}));

const { PresenceCache, PRESENCE_WRITE_INTERVAL_MS } = await import("../roraArch/services/presenceCache.js");
const presence = await import("../roraArch/contracts/presenceContract.js");

/** An ioredis-shaped fake: SET [PX ms] [NX], MGET, DEL, expiry on the (fake) clock; `down` makes every command fail. */
function fakeRedis() {
  const store = new Map();
  const client = {
    status: "ready", down: false, commands: 0,
    live(key) { const v = store.get(key); if (v && v.until <= Date.now()) { store.delete(key); return undefined; } return v; },
    async set(key, value, px, ms, nx) {
      client.commands += 1;
      if (client.down) throw Object.assign(new Error("redis down"), { code: "ECONNRESET" });
      if (nx === "NX" && client.live(key)) return null;
      store.set(key, { value: String(value), until: px === "PX" ? Date.now() + Number(ms) : Infinity });
      return "OK";
    },
    async mget(...list) {
      client.commands += 1;
      if (client.down) throw new Error("redis down");
      return list.map((key) => client.live(key)?.value ?? null);
    },
    async del(key) { client.commands += 1; if (client.down) throw new Error("redis down"); return store.delete(key) ? 1 : 0; },
  };
  return client;
}

const T0 = Date.parse("2026-11-23T10:00:00Z");
const at = (minutes) => vi.setSystemTime(T0 + minutes * 60_000);
const beatEveryMinute = async (userId, from, to) => { for (let m = from; m <= to; m += 1) { at(m); await presence.heartbeat(userId); } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  at(0);
  mocks.state.rows.clear();
  mocks.state.upserts.length = 0;
  mocks.state.failUpsert = false;
  mocks.state.cache = new PresenceCache({ client: fakeRedis(), log: () => {} });
});
afterEach(() => { vi.useRealTimers(); });

describe("presence beat held in Redis", () => {
  test("a beat a minute writes Postgres at most once per 10 minutes", async () => {
    await beatEveryMinute(30, 0, 25);
    expect(mocks.state.upserts.map((u) => u.last_heartbeat_at)).toEqual([
      new Date(T0).toISOString(), new Date(T0 + 10 * 60_000).toISOString(), new Date(T0 + 20 * 60_000).toISOString(),
    ]);
    expect(PRESENCE_WRITE_INTERVAL_MS).toBe(600_000);
  });

  test("the derived status and lastActiveAt are what an every-beat write gives", async () => {
    await beatEveryMinute(30, 0, 4); // Postgres holds minute 0; Redis holds minute 4
    for (const [minute, status] of [[4, "active"], [8.9, "active"], [9.1, "idle"], [33.9, "idle"], [34.1, "inactive"], [64.1, "offline"]]) {
      at(minute);
      const one = await presence.getPresence(30, 30);
      expect([minute, one.status, one.lastActiveAt]).toEqual([minute, status, new Date(T0 + 4 * 60_000).toISOString()]);
    }
  });

  test("the batch read applies each account's held beat; an account without a row stays offline", async () => {
    await beatEveryMinute(30, 0, 7);
    at(0); await presence.heartbeat(28); // 28: one beat at minute 0 only
    await mocks.state.cache.beat(31, T0 + 7 * 60_000); // 31 has no Postgres row (never written, or purged)
    at(8);
    const map = await presence.getPresenceBatch([28, 30, 31], null);
    expect(map.get(30)).toMatchObject({ status: "active", lastActiveAt: new Date(T0 + 7 * 60_000).toISOString() });
    expect(map.get(28)).toMatchObject({ status: "idle", lastActiveAt: new Date(T0).toISOString() });
    expect(map.get(31)).toEqual({ userId: 31, status: "offline" });
  });

  test("an explicit status lets the next beat write Postgres, as before (it sets the status back)", async () => {
    await beatEveryMinute(30, 0, 2);
    at(2.5); await presence.setStatus(30, "dnd");
    expect((await presence.getPresence(30, 30)).status).toBe("dnd");
    at(3); await presence.heartbeat(30);
    expect(mocks.state.upserts.map((u) => u.status)).toEqual(["active", "dnd", "active"]); // beat 0, the status, beat 3
    expect((await presence.getPresence(30, 30)).status).toBe("active");
  });

  test("a failed Postgres write lets the next beat try again", async () => {
    mocks.state.failUpsert = true;
    at(0); await presence.heartbeat(30);
    mocks.state.failUpsert = false;
    at(1); await presence.heartbeat(30);
    expect(mocks.state.upserts).toHaveLength(1);
  });
});

describe("without Redis, Postgres as before", () => {
  test("no REDIS_URL (no cache): every beat writes and reads use the row", async () => {
    mocks.state.cache = null;
    await beatEveryMinute(30, 0, 4);
    expect(mocks.state.upserts).toHaveLength(5);
    at(8.9);
    expect(await presence.getPresence(30, 30)).toMatchObject({ status: "active", lastActiveAt: new Date(T0 + 4 * 60_000).toISOString() });
  });

  test("Redis not ready: every beat writes Postgres; reads use Postgres only", async () => {
    mocks.state.cache.client.status = "reconnecting";
    await beatEveryMinute(30, 0, 3);
    expect(mocks.state.upserts).toHaveLength(4);
    expect(mocks.state.cache.client.commands).toBe(0);
    expect((await presence.getPresence(30, 30)).lastActiveAt).toBe(new Date(T0 + 3 * 60_000).toISOString());
  });

  test("a Redis error: that beat and every beat for the next interval write Postgres; at most one beat is stale", async () => {
    await beatEveryMinute(30, 0, 3); // Postgres minute 0, Redis minute 3
    mocks.state.cache.client.down = true;
    at(4); await presence.heartbeat(30); // the error: written to Postgres
    at(4.5);
    expect((await presence.getPresence(30, 30)).lastActiveAt).toBe(new Date(T0 + 4 * 60_000).toISOString());
    mocks.state.cache.client.down = false; // back, but this process stays on Postgres for one interval
    await beatEveryMinute(30, 5, 13);
    expect(mocks.state.upserts.map((u) => (Date.parse(u.last_heartbeat_at) - T0) / 60_000)).toEqual([0, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
});
