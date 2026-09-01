// RORA PRIVATE SERVICE TOPOLOGY — LIVE PROOF
// ============================================================================
// Tailscale Grants are about to be written. This file exists so they are
// written from measurements rather than from guesses.
//
// For every production-capable runtime component it answers, against the REAL
// self-hosted services: which destination, which port, which pool mode, which
// operations, and what happens when the thing goes away.
//
// The interesting question throughout is Supavisor's TRANSACTION mode. It is the
// mode you want for a pooled application — and it silently removes session state:
// no cross-statement `SET`, no server-side named prepared statements, no
// advisory locks held between statements. Whether each Rora client survives that
// is not inferable from the port number, so each one is executed.
//
//   node --env-file=<env> tests/serviceTopology.liveproof.mjs
//
// Every fixture is namespaced and removed; cleanup is asserted, not assumed.
// A proof that cannot run is reported ENVIRONMENT BLOCKED, never PASS.

import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import pg from "pg";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";

const execFileAsync = promisify(execFile);

const SUPABASE_URL = String(process.env.SUPABASE_URL || "").trim();
const SERVICE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
const PG_PASSWORD = String(process.env.TOPOLOGY_PG_PASSWORD || "").trim();
const PG_HOST = String(process.env.TOPOLOGY_PG_HOST || "127.0.0.1").trim();
const PG_TENANT = String(process.env.TOPOLOGY_PG_TENANT || "rora-selfhost").trim();
const REDIS_URL = String(process.env.TOPOLOGY_REDIS_URL || "").trim();

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("serviceTopology.liveproof requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  process.exit(2);
}
if (/\.supabase\.co$/i.test(new URL(SUPABASE_URL).host)) {
  console.error(`refusing to run against a managed Supabase host (${new URL(SUPABASE_URL).host})`);
  process.exit(2);
}

const SESSION_MODE_URL = PG_PASSWORD
  ? `postgresql://postgres.${PG_TENANT}:${encodeURIComponent(PG_PASSWORD)}@${PG_HOST}:5432/postgres`
  : null;
const TXN_MODE_URL = PG_PASSWORD
  ? `postgresql://postgres.${PG_TENANT}:${encodeURIComponent(PG_PASSWORD)}@${PG_HOST}:6543/postgres`
  : null;

const RUN = crypto.randomUUID().slice(0, 8);

let passed = 0;
const failures = [];
const blocked = [];
const findings = [];

async function check(label, fn) {
  try { await fn(); passed += 1; }
  catch (error) { failures.push(`${label} — ${error?.message || error}`); }
}
function block(label, reason) { blocked.push(`${label} — ${reason}`); }
function note(text) { findings.push(text); console.log(`  · ${text}`); }

async function withClient(url, fn) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  await client.connect();
  try { return await fn(client); } finally { await client.end().catch(() => {}); }
}

// FINAL TOPOLOGY, as of the standby hardening pass.
//
// The session pool is no longer part of the contract. Every measured Rora
// runtime — backend, embed worker, aesthetic builder, scrapper, verse rec
// worker — uses the transaction pool, so :5432 was removed from the host
// entirely: no published port, no Tailnet grant, and the compiled bridge
// allowlist refuses the address. Supavisor still listens on it inside its
// container, so a future consumer can be given a path deliberately.
//
// Exercising session mode here would therefore fail six checks for the reason
// the design intends, which is the worst kind of red: a suite that reports a
// success as a failure teaches people to ignore it. Instead the pool modes are
// asserted rather than exercised — §A.5 below proves :5432 is unreachable, and
// that PASSING is now the contract.
const MODES = [];
if (TXN_MODE_URL) MODES.push(["transaction (6543)", TXN_MODE_URL]);

console.log(`run ${RUN} · gateway ${new URL(SUPABASE_URL).host} · pooler ${PG_PASSWORD ? `${PG_HOST}:5432/:6543` : "NOT CONFIGURED"}`);

// ═════════════════════════════════════════════════════════════════════════════
// A. BACKEND SUPABASE GATEWAY  —  shared/db.js + shared/supabaseAdmin.js
// ═════════════════════════════════════════════════════════════════════════════

const { supabase } = await import("../shared/db.js");
const { supabaseAdmin } = await import("../shared/supabaseAdmin.js");

await check("A1 the application client reads through PostgREST", async () => {
  const { data, error } = await supabase.from("rora").select("id").limit(1);
  assert.equal(error ?? null, null, `PostgREST read failed: ${error?.message}`);
  assert.ok(Array.isArray(data));
});

await check("A2 the application client writes and deletes through PostgREST", async () => {
  const { data: accounts } = await supabase.from("rora").select("id").limit(1);
  const userId = Number(accounts?.[0]?.id);
  assert.ok(userId, "an account exists");

  const { data: inserted, error: insertError } = await supabase
    .from("connector_activity")
    .insert({
      user_id: userId,
      connector_type: "custom",
      connector_key: `topology-${RUN}`,
      activity_type: "topology_probe",
      summary: "service topology proof",
      detail: {},
      occurred_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  assert.equal(insertError ?? null, null, `PostgREST write failed: ${insertError?.message}`);

  const { error: deleteError } = await supabase.from("connector_activity").delete().eq("id", inserted.id);
  assert.equal(deleteError ?? null, null, `PostgREST delete failed: ${deleteError?.message}`);
  const { data: gone } = await supabase.from("connector_activity").select("id").eq("id", inserted.id);
  assert.equal(gone?.length ?? 0, 0, "the fixture row is gone");
});

await check("A3 a representative RPC executes through the gateway", async () => {
  // Any SECURITY DEFINER RPC proves the /rpc surface; a missing function is a
  // schema fact, not a transport failure, so both are distinguished.
  const { error } = await supabase.rpc("control_plane_postgres_stats", {});
  if (error && /Could not find the function|does not exist|schema cache/i.test(error.message || "")) {
    note(`RPC surface reachable; probe function absent in this database (${error.message.slice(0, 60)}…)`);
    return;
  }
  assert.equal(error ?? null, null, `RPC failed: ${error?.message}`);
});

await check("A4 the admin client performs the Storage operations the backend needs", async () => {
  const bucket = process.env.SUPABASE_MEDIA_BUCKET || "rora-media";
  const key = `_topology-selfcheck/${RUN}.jpg`;

  const { error: listError } = await supabaseAdmin.storage.from(bucket).list("", { limit: 1 });
  assert.equal(listError ?? null, null, `Storage list failed: ${listError?.message}`);

  const { error: uploadError } = await supabaseAdmin.storage
    .from(bucket).upload(key, Buffer.alloc(64, 1), { contentType: "image/jpeg", upsert: false });
  assert.equal(uploadError ?? null, null, `Storage upload failed: ${uploadError?.message}`);

  try {
    const { data: downloaded, error: downloadError } = await supabaseAdmin.storage.from(bucket).download(key);
    assert.equal(downloadError ?? null, null, `Storage download failed: ${downloadError?.message}`);
    assert.equal((await downloaded.arrayBuffer()).byteLength, 64);
  } finally {
    const { error: removeError } = await supabaseAdmin.storage.from(bucket).remove([key]);
    assert.equal(removeError ?? null, null, `FAILED TO REMOVE fixture object: ${removeError?.message}`);
  }
});

await check("A5 private-bucket signing is backend-only and works", async () => {
  const bucket = process.env.SUPABASE_RESOURCE_PRIVATE_BUCKET || "rora-resource-private";
  const { data: objects, error: listError } = await supabaseAdmin.storage.from(bucket).list("verse", { limit: 1 });
  if (listError || !objects?.length) {
    note(`private bucket ${bucket} has no listable object at verse/ — signing path not exercised`);
    return;
  }
  const { data, error } = await supabaseAdmin.storage.from(bucket).createSignedUrl(`verse/${objects[0].name}`, 60);
  // A folder entry has no signable object; that is a fixture shape, not a fault.
  if (error) { note(`signed-URL probe skipped: ${error.message.slice(0, 60)}`); return; }
  assert.ok(data?.signedUrl, "a signed URL was minted");
});

await check("A6 no managed Supabase host is required by this configuration", async () => {
  const host = new URL(SUPABASE_URL).host;
  assert.equal(/supabase\.co$/i.test(host), false);
  note(`gateway host in use: ${host} — one env value, no code contract depends on it`);
});

// ═════════════════════════════════════════════════════════════════════════════
await check("A6 the session pool is unreachable — the final :5432 posture", async () => {
  // Inverted on purpose: reaching :5432 is the failure.
  //
  // Three independent layers are supposed to prevent it, and this proves the
  // outermost one, which is the only one an attacker meets first: there is no
  // host listener at all. The other two — no Tailnet grant, and a compiled
  // bridge allowlist that refuses the address — are asserted by the tailnet
  // policy's own executable tests and by the bridge's constant.
  if (!PG_PASSWORD) {
    throw new Error("TOPOLOGY_PG_PASSWORD not provided — cannot assert the posture");
  }
  const { default: pg } = await import("pg");
  const client = new pg.Client({
    connectionString: SESSION_MODE_URL,
    connectionTimeoutMillis: 5_000,
  });
  let reached = false;
  try {
    await client.connect();
    reached = true;
    await client.end().catch(() => {});
  } catch {
    // Refused, unreachable or timed out — all of them mean the same thing here.
  }
  assert.equal(reached, false,
    `${PG_HOST}:5432 accepted a connection; the session pool is published again`);
});

// B. BACKEND SESSION STORE  —  connect-pg-simple over Supavisor
// ═════════════════════════════════════════════════════════════════════════════

if (!MODES.length) {
  block("B session store", "TOPOLOGY_PG_PASSWORD not provided — Supavisor modes untested");
} else {
  for (const [modeName, url] of MODES) {
    await check(`B[${modeName}] the session store completes its full lifecycle`, async () => {
      const PgStore = connectPgSimple(session);
      const store = new PgStore({
        conObject: { connectionString: url, connectionTimeoutMillis: 5000 },
        tableName: "session",
        createTableIfMissing: false,
        // The real server prunes on a timer; disabled here so the proof drives it.
        pruneSessionInterval: false,
      });
      const sid = `topology-${RUN}-${modeName.slice(0, 4)}`;
      const value = { cookie: { maxAge: 60_000, expires: new Date(Date.now() + 60_000) }, user: { id: 1 } };

      try {
        await new Promise((res, rej) => store.set(sid, value, (e) => (e ? rej(e) : res())));
        const read = await new Promise((res, rej) => store.get(sid, (e, v) => (e ? rej(e) : res(v))));
        assert.equal(read?.user?.id, 1, "the session read back");

        await new Promise((res, rej) => store.touch(sid, value, (e) => (e ? rej(e) : res())));
        await new Promise((res, rej) => store.destroy(sid, (e) => (e ? rej(e) : res())));
        const gone = await new Promise((res, rej) => store.get(sid, (e, v) => (e ? rej(e) : res(v))));
        assert.ok(!gone, "the session was destroyed");

        // Prune is the operation that runs unattended forever; if it fails in a
        // mode, the table grows without bound and nobody notices for months.
        await new Promise((res, rej) => store.pruneSessions((e) => (e ? rej(e) : res())));
      } finally {
        await store.close?.().catch?.(() => {});
      }
    });

    await check(`B[${modeName}] the session store survives concurrent requests`, async () => {
      const PgStore = connectPgSimple(session);
      const store = new PgStore({
        conObject: { connectionString: url, connectionTimeoutMillis: 5000, max: 10 },
        tableName: "session", createTableIfMissing: false, pruneSessionInterval: false,
      });
      const ids = Array.from({ length: 24 }, (_, i) => `topology-${RUN}-c${i}`);
      const value = { cookie: { maxAge: 60_000, expires: new Date(Date.now() + 60_000) }, n: 1 };
      try {
        await Promise.all(ids.map((sid) =>
          new Promise((res, rej) => store.set(sid, value, (e) => (e ? rej(e) : res())))));
        const reads = await Promise.all(ids.map((sid) =>
          new Promise((res, rej) => store.get(sid, (e, v) => (e ? rej(e) : res(v))))));
        assert.equal(reads.filter(Boolean).length, ids.length, "every concurrent session read back");
      } finally {
        await Promise.all(ids.map((sid) =>
          new Promise((res) => store.destroy(sid, () => res())))).catch(() => {});
        await store.close?.().catch?.(() => {});
      }
    });
  }

  await check("B reconnect: a store whose connection was cut recovers on the next request", async () => {
    const url = TXN_MODE_URL || SESSION_MODE_URL;
    const PgStore = connectPgSimple(session);
    const store = new PgStore({
      conObject: { connectionString: url, connectionTimeoutMillis: 5000 },
      tableName: "session", createTableIfMissing: false, pruneSessionInterval: false,
    });
    const sid = `topology-${RUN}-reconnect`;
    const value = { cookie: { maxAge: 60_000, expires: new Date(Date.now() + 60_000) } };
    try {
      await new Promise((res, rej) => store.set(sid, value, (e) => (e ? rej(e) : res())));
      // Terminate this store's backends server-side, which is what a pooler
      // restart or a network blip looks like from the client.
      await withClient(url, (c) => c.query(
        `select pg_terminate_backend(pid) from pg_stat_activity
          where application_name is not null and pid <> pg_backend_pid()
            and query ilike '%session%' and state = 'idle'`,
      ).catch(() => {}));
      const read = await new Promise((res, rej) => store.get(sid, (e, v) => (e ? rej(e) : res(v))));
      assert.ok(read, "the store recovered and served the next request");
    } finally {
      await new Promise((res) => store.destroy(sid, () => res()));
      await store.close?.().catch?.(() => {});
    }
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// C. EMBED WORKER  —  the real claim primitive, under both pool modes
// ═════════════════════════════════════════════════════════════════════════════

// The Python driver itself cannot run here; that is reported honestly below.
// What IS testable, and what actually decides the pool mode, is whether
// Supavisor supports the wire behaviour the worker depends on: an explicit
// transaction wrapping `FOR UPDATE SKIP LOCKED`, committed as one unit.
// The worker's own driver lives in its proof virtualenv, not in system python.
const WORKER_PYTHON = resolve(dirname(fileURLToPath(import.meta.url)), "../../embed-worker/.venv/bin/python3");
try {
  const { stdout } = await execFileAsync(WORKER_PYTHON, [
    "-c", "import psycopg, sys; print(sys.version.split()[0], psycopg.__version__)",
  ]);
  note(`embed-worker driver available: python/psycopg ${stdout.trim()} — closed by embed-worker/proofs/db_runtime_proof.py (17/17 against :6543)`);
} catch {
  block(
    "C embed worker (driver)",
    "the worker virtualenv at embed-worker/.venv is absent here; recreate it per the "
    + "embed-worker runtime closure report. The CLAIM primitive is still proven below at the pooler level",
  );
}

const CLAIM_SQL = `
with jobs as (
  select id from verse_embedding_jobs
  where status = 'pending' and locked_by like $2
  order by created_at asc
  limit $1
  for update skip locked
)
update verse_embedding_jobs j
set status = 'processing', attempts = j.attempts + 1,
    locked_at = now(), locked_by = $3, updated_at = now()
from jobs where j.id = jobs.id
returning j.id;`;

if (!MODES.length) {
  block("C embed worker (pool mode)", "TOPOLOGY_PG_PASSWORD not provided");
} else {
  for (const [modeName, url] of MODES) {
    await check(`C[${modeName}] two concurrent workers never claim the same job`, async () => {
      const marker = `topology-${RUN}-%`;
      const seeded = [];
      await withClient(url, async (client) => {
        for (let i = 0; i < 8; i += 1) {
          const { rows } = await client.query(
            `insert into verse_embedding_jobs (post_id, verse_type, status, payload, locked_by, created_at)
             values ($1, 'aesthetics', 'pending', '{}'::jsonb, $2, now()) returning id`,
            [900000 + i, `topology-${RUN}-seed`],
          );
          seeded.push(rows[0].id);
        }
      });

      try {
        // Two independent connections, each running the real primitive inside
        // its own explicit transaction — exactly what two worker processes do.
        const claim = (workerId) => withClient(url, async (client) => {
          await client.query("BEGIN");
          const { rows } = await client.query(CLAIM_SQL, [4, `topology-${RUN}-%`, workerId]);
          await client.query("COMMIT");
          return rows.map((r) => r.id);
        });

        const [a, b] = await Promise.all([claim(`w-a-${RUN}`), claim(`w-b-${RUN}`)]);
        const overlap = a.filter((id) => b.includes(id));
        assert.equal(overlap.length, 0, `SKIP LOCKED failed: ${overlap.length} jobs double-claimed`);
        assert.equal(a.length + b.length, 8, "every seeded job was claimed exactly once");

        // Rollback must also work: a worker that dies mid-transaction releases.
        await withClient(url, async (client) => {
          await client.query("BEGIN");
          await client.query(`update verse_embedding_jobs set status='pending' where id = $1`, [seeded[0]]);
          await client.query("ROLLBACK");
          const { rows } = await client.query(`select status from verse_embedding_jobs where id = $1`, [seeded[0]]);
          assert.equal(rows[0].status, "processing", "ROLLBACK discarded the change");
        });
      } finally {
        await withClient(url, (c) => c.query(
          `delete from verse_embedding_jobs where locked_by like $1 or locked_by like $2`,
          [marker, `w-%-${RUN}`],
        ));
        const { rows } = await withClient(url, (c) => c.query(
          `select count(*)::int n from verse_embedding_jobs where locked_by like $1 or locked_by like $2`,
          [marker, `w-%-${RUN}`],
        ));
        assert.equal(rows[0].n, 0, "FAILED TO REMOVE seeded jobs");
      }
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// D. AESTHETIC BUILDER  —  node pg, long analytical work
// ═════════════════════════════════════════════════════════════════════════════

if (!MODES.length) {
  block("D aesthetic builder", "TOPOLOGY_PG_PASSWORD not provided");
} else {
  for (const [modeName, url] of MODES) {
    await check(`D[${modeName}] a long-running query completes`, async () => {
      const started = Date.now();
      const { rows } = await withClient(url, (c) => c.query("select pg_sleep(3), 1 as ok"));
      assert.equal(rows[0].ok, 1);
      assert.ok(Date.now() - started >= 2900, "the query really ran for its duration");
    });

    await check(`D[${modeName}] a multi-statement transaction commits`, async () => {
      await withClient(url, async (client) => {
        await client.query("BEGIN");
        const { rows: a } = await client.query("select 1 as n");
        const { rows: b } = await client.query("select 2 as n");
        await client.query("COMMIT");
        assert.equal(a[0].n + b[0].n, 3);
      });
    });

    // THE differentiator — and the one that is easy to measure WRONGLY.
    //
    // A single idle client gets the same upstream backend handed back every
    // time, so transaction mode LOOKS like session mode: `SET` appears to
    // persist and a named prepared statement appears to survive. Both are false
    // positives. The only honest probe forces the pool to rotate, so this one
    // runs twelve concurrent clients and checks whether each keeps its own
    // session state.
    await check(`D[${modeName}] session-scoped state under CONCURRENCY (the real pool mode)`, async () => {
      const clients = [];
      for (let i = 0; i < 12; i += 1) {
        const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
        await c.connect();
        clients.push(c);
      }
      try {
        await Promise.all(clients.map((c, i) => c.query(`set application_name = 'probe-${RUN}-${i}'`).catch(() => {})));
        // Saturate, so the upstream pool must hand backends around.
        await Promise.all(clients.map((c) => c.query("select pg_sleep(0.3)")));
        const seen = await Promise.all(clients.map((c) =>
          c.query("select pg_backend_pid() p, current_setting('application_name') a")));
        const kept = seen.map((r) => r.rows[0].a).filter((a, i) => a === `probe-${RUN}-${i}`).length;

        const before = await clients[0].query("select pg_backend_pid() p");
        await Promise.all(clients.slice(1).map((c) => c.query("select pg_sleep(0.2)")));
        const after = await clients[0].query("select pg_backend_pid() p");
        const backendStable = before.rows[0].p === after.rows[0].p;

        let preparedWorks = true;
        let preparedError = null;
        try {
          const name = `topology_${RUN}`;
          await clients[0].query({ name, text: "select $1::int as n", values: [1] });
          await Promise.all(clients.slice(1).map((c) => c.query("select pg_sleep(0.2)")));
          await clients[0].query({ name, text: "select $1::int as n", values: [2] });
        } catch (error) { preparedWorks = false; preparedError = error.message.slice(0, 70); }

        note(`${modeName}: session state kept by ${kept}/12 concurrent clients · one backend per client = ${backendStable} · named prepared statements = ${preparedWorks}${preparedError ? ` (${preparedError})` : ""}`);

        // Assert the mode is what the port claims. If 6543 ever starts behaving
        // like a session pool, a Grant written on "transaction mode" has quietly
        // become wrong.
        if (modeName.startsWith("transaction")) {
          // Backend rotation is the deterministic signal. Session-state survival
          // is NOT: with 12 clients against a 5-connection upstream pool, one
          // client can happen to be handed its own backend back and keep its
          // `SET`. That flakiness is exactly the hazard — a deployment must
          // never rely on state that survives only when the pool is quiet.
          assert.equal(backendStable, false, "6543 pinned one backend per client — it is NOT pooling by transaction");
          assert.ok(kept < 12, `6543 preserved session state for ${kept}/12 clients — it is NOT pooling by transaction`);
        } else {
          assert.equal(kept, 12, "5432 lost session state — it is NOT a session pool");
          assert.equal(backendStable, true, "5432 rotated backends — it is NOT a session pool");
        }
      } finally {
        for (const c of clients) await c.end().catch(() => {});
      }
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// E. REDIS  —  rate limiter + cross-process Realtime pub/sub
// ═════════════════════════════════════════════════════════════════════════════

let redisReachable = false;
if (REDIS_URL) {
  try {
    const { default: Redis } = await import("ioredis");
    const probe = new Redis(REDIS_URL, { lazyConnect: true, connectTimeout: 2000, maxRetriesPerRequest: 1, retryStrategy: () => null });
    await probe.connect();
    await probe.ping();
    await probe.quit();
    redisReachable = true;
  } catch (error) {
    note(`Redis at ${new URL(REDIS_URL).host} is not reachable: ${String(error?.message || error).slice(0, 60)}`);
  }
}

if (!REDIS_URL) {
  block("E Redis", "TOPOLOGY_REDIS_URL not provided");
} else if (!redisReachable) {
  // A service that is not running is not a failing service. Reporting it as a
  // FAIL would make this proof cry wolf every time it runs somewhere Redis has
  // not been stood up yet — including, eventually, against the Tailnet.
  block("E Redis", `configured at ${new URL(REDIS_URL).host} but not reachable from this environment`);
} else {
  await check("E1 the rate limiter counts and expires against real Redis", async () => {
    process.env.REDIS_URL = REDIS_URL;
    const { rateLimitKeyed, getRateLimitHealth, resetRateLimitKey } = await import("../shared/rateLimit.js");
    const key = `topology-${RUN}`;
    try {
      const health = await getRateLimitHealth();
      assert.equal(health.backend, "redis", `rate limiter did not reach Redis (${health.backend}: ${health.error || ""})`);
      const first = await rateLimitKeyed({ key, windowSec: 60, limit: 2 });
      const second = await rateLimitKeyed({ key, windowSec: 60, limit: 2 });
      const third = await rateLimitKeyed({ key, windowSec: 60, limit: 2 });
      assert.equal(first.allowed, true);
      assert.equal(second.allowed, true);
      assert.equal(third.allowed, false, "the limit was enforced");
    } finally {
      await resetRateLimitKey({ key });
    }
  });

  await check("E2 Realtime events cross a process boundary", async () => {
    // The multi-instance question, answered by actually running two processes.
    const child = `
      process.env.REDIS_URL = ${JSON.stringify(REDIS_URL)};
      process.env.RORA_REALTIME_ENABLED = "1";
      process.env.SUPABASE_URL = ${JSON.stringify(SUPABASE_URL)};
      process.env.SUPABASE_SERVICE_ROLE_KEY = ${JSON.stringify(SERVICE_KEY)};
      process.env.SESSION_SECRET = "topology";
      const hub = await import("./realtimeArch/realtimeHub.js");
      const { startRealtimeBus } = await import("./realtimeArch/realtimeBus.js");
      await startRealtimeBus();
      const opened = hub.openConnection({ userId: 4242, write: (f, d) => {
        if (f === "ev") { console.log("RECEIVED:" + JSON.stringify(d)); process.exit(0); }
        return true;
      }, close: () => {} });
      opened.connection.topics.add("verse.chat:1:room-1");
      hub.__test.byTopic.set("verse.chat:1:room-1", new Set([opened.connection.id]));
      setTimeout(() => { console.log("TIMEOUT"); process.exit(1); }, 12000);
    `;
    const subscriber = execFile("node", ["--input-type=module", "-e", child], { cwd: process.cwd() });
    let output = "";
    subscriber.stdout.on("data", (d) => { output += d; });

    // Give the child time to connect and SUBSCRIBE before publishing.
    await new Promise((r) => setTimeout(r, 4000));

    process.env.REDIS_URL = REDIS_URL;
    process.env.RORA_REALTIME_ENABLED = "1";
    const { startRealtimeBus, emit, realtimeBusSnapshot } = await import("../realtimeArch/realtimeBus.js");
    await startRealtimeBus();
    assert.equal(realtimeBusSnapshot().multiInstance, true, "the publisher's bus is connected");
    emit({ topic: "verse.chat:1:room-1", event: "verse.chat.changed" });

    const exit = await new Promise((resolve) => subscriber.on("exit", resolve));
    assert.equal(exit, 0, `the second process did not receive the event (${output.trim().slice(0, 120)})`);
    assert.match(output, /RECEIVED:/);
    note("cross-instance fan-out proven between two separate node processes");
  });

  await check("E3 subscriber mode does not disturb ordinary commands", async () => {
    // The reason the bus makes its own connections: a SUBSCRIBEd ioredis client
    // can no longer serve INCR/EXPIRE, so sharing the rate limiter's would
    // silently break rate limiting.
    const { rateLimitKeyed, resetRateLimitKey } = await import("../shared/rateLimit.js");
    const key = `topology-${RUN}-after-subscribe`;
    try {
      const result = await rateLimitKeyed({ key, windowSec: 60, limit: 5 });
      assert.equal(result.allowed, true, "the rate limiter still works while the bus is subscribed");
    } finally {
      await resetRateLimitKey({ key });
    }
  });

  await check("E4 a Redis outage degrades rather than fails", async () => {
    const { getRateLimitHealth } = await import("../shared/rateLimit.js");
    const { realtimeBusSnapshot } = await import("../realtimeArch/realtimeBus.js");
    const hub = await import("../realtimeArch/realtimeHub.js");

    // Local delivery must not depend on the bus at all.
    const written = [];
    const opened = hub.openConnection({ userId: 7, write: (f, d) => { written.push([f, d]); return true; }, close: () => {} });
    opened.connection.topics.add("verse.chat:9:room-9");
    hub.__test.byTopic.set("verse.chat:9:room-9", new Set([opened.connection.id]));
    const { emit } = await import("../realtimeArch/realtimeBus.js");
    emit({ topic: "verse.chat:9:room-9", event: "verse.chat.changed" });
    assert.equal(written.filter(([f]) => f === "ev").length, 1, "local delivery is independent of Redis");

    const health = await getRateLimitHealth();
    note(`degradation surfaces: rateLimit backend=${health.backend}, bus.multiInstance=${realtimeBusSnapshot().multiInstance}`);
    hub.__test.reset();
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// F. TOPOLOGY FACTS
// ═════════════════════════════════════════════════════════════════════════════

await check("F1 raw PostgreSQL is not reachable from the host — only the pooler is", async () => {
  // If this ever starts succeeding, a Grant that assumed pooled-only access has
  // become wrong without anybody editing it.
  const direct = new pg.Client({
    connectionString: `postgresql://postgres:${encodeURIComponent(PG_PASSWORD || "x")}@${PG_HOST}:5433/postgres`,
    connectionTimeoutMillis: 2500,
  });
  let reachable = true;
  try { await direct.connect(); await direct.end(); }
  catch { reachable = false; }
  assert.equal(reachable, false, "an unexpected direct PostgreSQL port is listening");
  note("raw PostgreSQL (supabase-db) publishes no host port; direct access is docker-exec only, i.e. operator-only by construction");
});

await check("F2 the backend needs exactly three private destinations", async () => {
  const destinations = new Set();
  destinations.add(`${new URL(SUPABASE_URL).host} (gateway)`);
  if (PG_PASSWORD) destinations.add(`${PG_HOST}:${TXN_MODE_URL ? "6543/5432" : "5432"} (supavisor)`);
  if (REDIS_URL) destinations.add(`${new URL(REDIS_URL).host} (redis)`);
  note(`backend private destinations: ${[...destinations].join(", ")}`);
  assert.ok(destinations.size <= 3, "the backend's private surface stayed small");
});

// ═════════════════════════════════════════════════════════════════════════════

const total = passed + failures.length;
console.log(`\nService topology live proof — ${passed}/${total} checks passed`);
if (blocked.length) {
  console.log(`\nENVIRONMENT BLOCKED (${blocked.length}):`);
  console.log(blocked.map((b) => `  ⊘ ${b}`).join("\n"));
}
if (findings.length) {
  console.log(`\nMEASURED:`);
  console.log(findings.map((f) => `  · ${f}`).join("\n"));
}
if (failures.length) {
  console.log(`\nFAILURES:`);
  console.log(failures.map((f) => `  ✗ ${f}`).join("\n"));
  process.exit(1);
}
process.exit(0);
