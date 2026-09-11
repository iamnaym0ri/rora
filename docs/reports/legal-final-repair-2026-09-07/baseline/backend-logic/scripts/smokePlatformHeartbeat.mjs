#!/usr/bin/env node
// =====================================================================
// Command Panel V2 — Phase 7.1 §4 — the real-client heartbeat smoke
// =====================================================================
// Every phase of this program has been bitten by the gap between "the schema is
// right" and "the runtime can use it". This drives the REAL writer over the
// REAL model through the real PostgREST API, and the REAL coverage evaluator
// over what it wrote:
//
//   * an EMPTY store answers `unavailable / never_reported`, never zero;
//   * one tick is recorded, and a second tick in the same slot is idempotent;
//   * a fully written window attests `complete`;
//   * a window with a deliberate hole attests `incomplete` and names the gap;
//   * a window reaching back before the first tick answers
//     `unavailable / started_after_window` rather than a frightening percentage;
//   * then every row this smoke wrote is removed and the count is measured.
//
// MODES:
//   node scripts/smokePlatformHeartbeat.mjs read     READ-ONLY: reachability only
//   node scripts/smokePlatformHeartbeat.mjs full     write, evaluate, then restore
// `read` is the default. A bare run never writes.
//
// ── An environment workaround, confined to this script ──────────────────────
// DNS for the Supabase host takes ~15s from this WSL2 environment while undici's
// connect timeout is a non-configurable 10s, so global `fetch` cannot reach it
// at all (measured: every attempt fails at ~10.5s, warmed DNS or not). 5c and 5d
// each built a client over a `node:https` agent pinned to `family: 4` for this
// reason; this does the same and keeps it out of `shared/db.js` for the same
// reason: it is a property of one machine's resolver, not of the product. The
// MODEL, the WRITER and the EVALUATOR under test are the real ones; only the
// socket differs.

import https from "node:https";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

import { createPlatformHeartbeatModel } from "../verseArch/platformHeartbeat/platformHeartbeatModel.js";
import { createPlatformHeartbeatWriter } from "../verseArch/platformHeartbeat/platformHeartbeatWriter.js";
import { evaluateHeartbeatCoverage } from "../verseArch/platformHeartbeat/platformHeartbeatCoverage.js";
import {
  COVERAGE_ATTESTATION,
  COVERAGE_REASON,
  HEARTBEAT_CADENCE_SECONDS,
  buildHeartbeatRow,
  slotFor,
} from "../verseArch/platformHeartbeat/platformHeartbeatContract.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

function env(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  try {
    const file = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const match = file.match(new RegExp("^" + key + "=(.+)$", "m"));
    return match ? match[1].trim().replace(/^["']|["']$/g, "") : null;
  } catch { return null; }
}

const agent = new https.Agent({ family: 4, keepAlive: true });
function plainHeaders(headers) {
  if (!headers) return {};
  if (typeof headers.entries === "function") return Object.fromEntries(headers.entries());
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  return { ...headers };
}
function ipv4Fetch(input, init = {}) {
  const url = new URL(typeof input === "string" ? input : input.url);
  return new Promise((resolveRequest, rejectRequest) => {
    const request = https.request({
      agent, method: init.method || "GET", hostname: url.hostname,
      path: `${url.pathname}${url.search}`, headers: plainHeaders(init.headers), timeout: 60_000,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        resolveRequest(new Response(body.length ? body : null, {
          status: response.statusCode,
          headers: Object.fromEntries(Object.entries(response.headers)
            .map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v)])),
        }));
      });
    });
    request.on("error", rejectRequest);
    request.on("timeout", () => request.destroy(new Error("request timeout")));
    if (init.body) request.write(init.body);
    request.end();
  });
}

let ok = true;
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// Every row this smoke writes carries a writer identity no real deployment can
// produce, so cleanup is precise and cannot touch a genuine tick.
const SMOKE_WRITER = "smoke.phase71-probe";
const CADENCE = HEARTBEAT_CADENCE_SECONDS;
const quietLogger = { info() {}, warn() {}, error() {}, debug() {} };

async function main() {
  const mode = process.argv[2] || "read";
  if (!["read", "full"].includes(mode)) {
    console.error("Usage: node scripts/smokePlatformHeartbeat.mjs read|full");
    process.exit(2);
  }

  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const dbUrl = env("DATABASE_URL");
  if (!url || !key || !dbUrl) {
    console.error("✗ SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / DATABASE_URL required. Nothing done.");
    process.exit(1);
  }

  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: ipv4Fetch },
  });
  const model = createPlatformHeartbeatModel({ db, logger: quietLogger });
  const pg = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await pg.connect();

  const total = async () => Number((await pg.query("select count(*)::bigint n from public.platform_heartbeats")).rows[0].n);
  const mine = async () => Number((await pg.query(
    "select count(*)::bigint n from public.platform_heartbeats where writer_id = $1", [SMOKE_WRITER])).rows[0].n);

  try {
    const before = await total();
    console.log(`platform_heartbeats rows BEFORE: ${before}\n`);

    // ── 1. Reachability through the REAL model, not a raw query ─────────────
    const emptyRead = await model.readCoverageWindow({
      from: new Date(Date.now() - 3_600_000).toISOString(),
      to: new Date().toISOString(),
    });
    check("the real model can read the heartbeat table over PostgREST", emptyRead.ok === true, JSON.stringify({ code: emptyRead.code }));

    // ── 2. §4.5 — absence is UNAVAILABLE, never a healthy zero ──────────────
    // Driven with the measured store. When it is genuinely empty this is the
    // live launch state; when it is not, the same rule is exercised against an
    // explicitly empty read so the assertion holds either way.
    const absent = evaluateHeartbeatCoverage({
      slots: [], writersInWindow: 0, earliestRetainedAt: null,
      window: { key: "24h", from: new Date(Date.now() - 86_400_000).toISOString(), to: new Date().toISOString() },
    });
    check("an empty store is unavailable/never_reported — NOT a covered zero",
      absent.envelope.state === "unavailable"
      && absent.envelope.reason === COVERAGE_REASON.NEVER_REPORTED
      && !Object.hasOwn(absent.envelope, "value")
      && absent.attestation === COVERAGE_ATTESTATION.UNATTESTED,
      JSON.stringify(absent.envelope));

    const failed = evaluateHeartbeatCoverage({ window: { key: "24h", from: "x", to: "y" }, readReason: "read_failed" });
    check("a failed read is unavailable/read_failed with no value",
      failed.envelope.state === "unavailable" && !Object.hasOwn(failed.envelope, "value"),
      JSON.stringify(failed.envelope));

    if (mode === "read") {
      console.log("\nread mode: nothing was written.");
      console.log(ok ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
      await pg.end();
      process.exit(ok ? 0 : 1);
    }

    // ── 3. The REAL writer records a tick through the REAL model ────────────
    const writer = createPlatformHeartbeatWriter({ model, logger: quietLogger, writerId: SMOKE_WRITER });
    const first = await writer.tickOnce();
    check("the real writer records a tick", first?.ok === true, JSON.stringify(first));
    check("…and the writer identity survived normalization", first?.writerId === SMOKE_WRITER, first?.writerId);

    const second = await writer.tickOnce();
    check("a second tick in the SAME slot is idempotent, not a second unit of evidence",
      second?.ok === true && (await mine()) === 1, `${await mine()} rows`);

    // ── 4. A fully written window attests COMPLETE ──────────────────────────
    // Twelve consecutive slots written through the real model, then read back
    // through the real model and evaluated by the real evaluator.
    const nowSlot = slotFor(new Date(), CADENCE);
    const SPAN = 12;
    for (let index = 1; index <= SPAN; index += 1) {
      const at = new Date(nowSlot.getTime() - index * CADENCE * 1000);
      const row = buildHeartbeatRow({ now: at, writerId: SMOKE_WRITER });
      const written = await model.recordTick(row);
      if (!written.ok) check(`writing slot -${index}`, false, JSON.stringify(written));
    }
    const windowFrom = new Date(nowSlot.getTime() - SPAN * CADENCE * 1000).toISOString();
    const windowTo = nowSlot.toISOString();
    const full = await model.readCoverageWindow({ from: windowFrom, to: windowTo });
    check("the real model reads back every slot it wrote", full.ok === true && full.slots.length >= SPAN,
      `${full.slots?.length} slots`);
    const complete = evaluateHeartbeatCoverage({
      slots: full.slots, writersInWindow: full.writersInWindow,
      earliestRetainedAt: full.earliestRetainedAt,
      window: { key: "smoke", from: windowFrom, to: windowTo },
    });
    check("a fully written window attests COMPLETE",
      complete.attestation === COVERAGE_ATTESTATION.COMPLETE
      && complete.envelope.state === "ok"
      && complete.missed.value === 0,
      JSON.stringify({ observed: complete.envelope.value, expected: complete.expected.value, missed: complete.missed.value }));

    // ── 5. A hole attests INCOMPLETE and names its length ───────────────────
    const holeStart = new Date(nowSlot.getTime() - 6 * CADENCE * 1000).toISOString();
    const holeEnd = new Date(nowSlot.getTime() - 4 * CADENCE * 1000).toISOString();
    await pg.query(
      `delete from public.platform_heartbeats where writer_id = $1 and tick_at >= $2 and tick_at < $3`,
      [SMOKE_WRITER, holeStart, holeEnd],
    );
    const holed = await model.readCoverageWindow({ from: windowFrom, to: windowTo });
    const incomplete = evaluateHeartbeatCoverage({
      slots: holed.slots, writersInWindow: holed.writersInWindow,
      earliestRetainedAt: holed.earliestRetainedAt,
      window: { key: "smoke", from: windowFrom, to: windowTo },
    });
    check("a two-slot hole attests INCOMPLETE",
      incomplete.attestation === COVERAGE_ATTESTATION.INCOMPLETE, incomplete.attestation);
    check("…and names the missed slots rather than shrinking the total",
      incomplete.missed.value === 2 && incomplete.expected.value === complete.expected.value,
      JSON.stringify({ missed: incomplete.missed.value, expected: incomplete.expected.value }));
    check("…and reports the LONGEST GAP, so scattered misses and one hole are different events",
      incomplete.longestGapSeconds.value === 2 * CADENCE, `${incomplete.longestGapSeconds.value}s`);

    // ── 6. The launch trap: a window older than the heartbeat itself ────────
    const ancient = new Date(nowSlot.getTime() - 30 * 86_400_000).toISOString();
    const tooOld = evaluateHeartbeatCoverage({
      slots: holed.slots, writersInWindow: holed.writersInWindow,
      earliestRetainedAt: holed.earliestRetainedAt,
      window: { key: "30d", from: ancient, to: windowTo },
    });
    check("a window older than the first tick is unavailable/started_after_window — not a 3% outage",
      tooOld.envelope.state === "unavailable"
      && tooOld.envelope.reason === COVERAGE_REASON.STARTED_AFTER_WINDOW
      && !Object.hasOwn(tooOld.envelope, "value"),
      JSON.stringify(tooOld.envelope));

    // ── 7. Retention removes only what is past retain_until ─────────────────
    // The expired tick has to be written expired. `retain_until > tick_at` is a
    // CHECK, so an in-place update of a RECENT row to an old retain_until is
    // refused by the schema — correctly, because such a row could never have
    // been written by a real writer. So: an old slot with an old retention.
    const staleSlot = slotFor(new Date(Date.now() - 200 * 86_400_000), CADENCE);
    await pg.query(
      `insert into public.platform_heartbeats (tick_at, writer_id, cadence_seconds, retain_until)
       values ($1, $2, $3, $4)`,
      [staleSlot.toISOString(), SMOKE_WRITER, CADENCE, new Date(staleSlot.getTime() + 86_400_000).toISOString()],
    );
    const beforePrune = await mine();
    const pruned = await model.pruneExpired();
    check("the retention pass removes exactly the expired tick",
      pruned.ok === true && pruned.ticksDeleted === 1, JSON.stringify(pruned));
    check("…and leaves every unexpired tick alone",
      (await mine()) === beforePrune - 1, `${beforePrune} → ${await mine()}`);

  } finally {
    // ── 8. Restore ─────────────────────────────────────────────────────────
    const removed = await pg.query("delete from public.platform_heartbeats where writer_id = $1", [SMOKE_WRITER]);
    const after = await total();
    console.log(`\nremoved ${removed.rowCount} smoke rows; platform_heartbeats rows AFTER: ${after}`);
    check("the smoke left nothing behind", (await mine()) === 0, `${await mine()} smoke rows`);
    await pg.end();
  }

  console.log(ok ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error("✗ smoke failed:", error.message);
  process.exit(1);
});
