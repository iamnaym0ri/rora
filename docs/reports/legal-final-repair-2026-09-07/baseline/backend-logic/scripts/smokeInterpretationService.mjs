#!/usr/bin/env node
// =====================================================================
// Command Panel V2 — Phase 5d — the real-client smoke
// =====================================================================
// Every phase of this program has been bitten by the gap between "the schema
// is right" and "the runtime can use it". This drives the REAL interpretation
// runner over the REAL outlet model and the REAL rollup producer read, through
// the real PostgREST API, against a live Verse:
//
//   * thirty-five days of real-shaped hourly rollups are written through the
//     real model (their aggregates built by the real `foldOperationalEvents`);
//   * the Verse is BOUND to `analytics_insights` through the real lifecycle
//     authority;
//   * the runner pulls, folds, persists its series, acknowledges, and
//     interprets — and ONE statement results, traceable to the rows written;
//   * the panel read carries the statement's prose from the declaration;
//   * a second run says the same thing (idempotent);
//   * then the binding is detached and EVERYTHING written is removed, with
//     every witness count measured before and after.
//
// MODES:
//   node scripts/smokeInterpretationService.mjs read     READ-ONLY: reachability only
//   node scripts/smokeInterpretationService.mjs full     the whole cycle, then restore
// `read` is the default. A bare run never writes.
//
// ── An environment workaround, confined to this script ──────────────────────
// DNS for the Supabase host takes ~15s from this WSL2 environment (an AAAA
// lookup timing out) while an IPv4-only lookup takes ~17ms, and undici's
// connect timeout is 10s. 5c measured it and built its own client over a
// `node:https` agent pinned to `family: 4`. This does the same, for the same
// reason, and keeps it out of `shared/db.js` for the same reason: it is a
// property of one machine's resolver, not of the product. The MODEL under test
// is still the real one; only the socket differs.

import https from "node:https";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const WITNESS = [
  "verse_owner_audit_events",
  "verse_operational_events", "verse_operational_rollups",
  "verse_service_bindings", "verse_service_taps", "verse_service_results",
  "verse_moderation_reports", "verse_moderation_actions", "verse_audit_events",
  "self_verse_signal_events", "self_verse_target_signal_stats", "self_verse_interest_profiles",
];

async function counts(pg) {
  const out = {};
  for (const table of WITNESS) {
    const r = await pg.query(`select count(*)::bigint n from public.${table}`);
    out[table] = Number(r.rows[0].n);
  }
  return out;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// A sentinel `recomputed_at` that no real producer writes, so every rollup row
// this smoke creates can be removed precisely and nothing else can be.
const MARKER = "2001-01-01T00:00:00.000Z";

async function main() {
  const mode = process.argv[2] || "read";
  if (!["read", "full"].includes(mode)) {
    console.error("Usage: node scripts/smokeInterpretationService.mjs read|full");
    process.exit(2);
  }

  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
    global: { fetch: ipv4Fetch },
  });

  // The real modules, bound to the IPv4 client. Every model function takes
  // `db` as its last parameter precisely so it can be driven this way.
  const { serviceOutletModel } = await import("../verseArch/serviceOutlet/serviceOutletModel.js");
  const { listClosedRollups, upsertOperationalRollups } = await import("../verseArch/operationalTelemetry/operationalTelemetryModel.js");
  const { foldOperationalEvents } = await import("../verseArch/operationalTelemetry/operationalTelemetryService.js");
  const { createOutletProducers } = await import("../verseArch/serviceOutlet/serviceOutletProducers.js");
  const { createServiceOutlet } = await import("../verseArch/serviceOutlet/serviceOutletService.js");
  const { PRODUCTION_SERVICE_REGISTRY } = await import("../verseArch/serviceOutlet/serviceRegistry.js");
  const { DATA_CLASS, DATA_CLASS_DESCRIPTORS, declaredStatementFor } = await import("../verseArch/serviceOutlet/serviceOutletContract.js");
  const { createInterpretationServiceRunner, RUN_STATE } = await import("../verseArch/interpretationService/interpretationServiceRunner.js");
  const {
    INTERPRETATION_SERVICE_KEY: KEY, INTERPRETATION_RESULT, STATEMENT_RESULT, STATEMENT_EVIDENCE,
    STATEMENT_TOKEN, STATUS_TOKEN, SERIES_RESULT, NOT_STANDING_REASON,
  } = await import("../verseArch/interpretationService/interpretationServiceDeclaration.js");
  const { lastCompleteDay } = await import("../verseArch/interpretationService/interpretationBaselines.js");

  const quiet = { info() {}, warn() {}, error() {}, debug() {} };
  const boundModel = Object.fromEntries(
    Object.entries(serviceOutletModel).map(([name, fn]) => [name, (params) => fn(params, supabase)]),
  );
  const producers = createOutletProducers({
    model: boundModel,
    telemetryModel: { listClosedRollups: (params) => listClosedRollups(params, supabase) },
  });
  const outlet = createServiceOutlet({ model: boundModel, registry: PRODUCTION_SERVICE_REGISTRY, producers, logger: quiet });
  const runner = createInterpretationServiceRunner({ outlet, logger: quiet });

  const dbUrl = env("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found."); process.exit(1); }
  const pg = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await pg.connect();

  let verseId = null;
  let instanceId = null;
  let attached = false;
  let wroteRollups = false;
  let before = null;

  try {
    console.log(`\n── reachability over PostgREST, through the real model ─────`);
    const probe = await supabase.from("verse_service_results").select("*", { count: "exact", head: true });
    if (probe.error) {
      console.log("SKIPPED — PostgREST is unreachable from this environment. This is a network");
      console.log("condition, not a failure (5b.1 and 5c both recorded it). The contract suite");
      console.log("proves the service over the real producer in memory; re-run this when the");
      console.log(`host answers. Error: ${probe.error.message || probe.error.code || "unknown"}`);
      process.exit(0);
    }
    check("verse_service_results reachable over PostgREST", true, `${probe.count} rows`);

    console.log(`\n── the registry, as production sees it ─────────────────────`);
    check("the production registry holds two services",
      JSON.stringify(PRODUCTION_SERVICE_REGISTRY.keys()) === JSON.stringify(["analytics_insights", "moderation_pipeline"]),
      PRODUCTION_SERVICE_REGISTRY.keys().join(", "));
    const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(KEY);
    check("the interpretation declaration resolves under the catalog's name", !!declaration);
    check("it is owner-attached, aligned with roraSupportCatalog's `opt_in`", declaration?.attachmentMode === "owner");
    check("it requires the rollups class and nothing else",
      JSON.stringify(declaration?.requiredClasses) === JSON.stringify([DATA_CLASS.ROLLUPS]));
    check("every sentence it can say is declared", declaration?.statements?.length === 8);

    // A live self-Verse with an active recipe instance and no analytics binding.
    const target = (await pg.query(`
      select ri.verse_id::bigint verse_id, ri.id::text instance_id, ri.recipe_key
        from public.verse_recipe_instances ri
        join public.verses v on v.verse_id = ri.verse_id
       where ri.status = 'active'
         and not exists (select 1 from public.verse_service_bindings b
                          where b.verse_id = ri.verse_id and b.service_key = $1)
       order by ri.verse_id asc limit 1`, [KEY])).rows[0];
    check("a live self-Verse with an active recipe instance and no binding exists", !!target,
      target ? `verse ${target.verse_id}, ${target.recipe_key}` : "none");
    if (!target) throw new Error("no target Verse");
    verseId = Number(target.verse_id);
    instanceId = String(target.instance_id);

    const view = await outlet.readServices({ verseId });
    check("the panel read boundary answers", view.ok === true && view.state === "ok", view.reason || "");
    check("and it offers the service as available rather than attached",
      view.available.some((s) => s.serviceKey === KEY) && !view.attached.some((s) => s.serviceKey === KEY));
    const served = await producers.read({
      classKey: DATA_CLASS.ROLLUPS, verseId,
      from: new Date(Date.now() - 400 * DAY).toISOString(), fromSeq: null,
      through: new Date(Date.now() - 5_000).toISOString(), limit: 10,
    });
    check("the rollups producer read is reachable through the real model", served.ok === true,
      served.ok ? `${served.items.length} items` : `${served.code}`);

    if (mode === "read") {
      console.log("\nread-only mode: nothing written.");
      console.log(ok ? "\nAll checks passed." : "\nSome checks FAILED.");
      process.exit(ok ? 0 : 1);
    }

    // ── full mode ──────────────────────────────────────────────────────────
    console.log(`\n── writing thirty-five days of real-shaped history ─────────`);
    before = await counts(pg);
    console.log(`baseline: ${JSON.stringify(before)}`);

    const settleMs = DATA_CLASS_DESCRIPTORS[DATA_CLASS.ROLLUPS].settleMs;
    const through = lastCompleteDay({ servedThrough: new Date(Date.now() - 5_000).toISOString(), settleMs });
    const dayAt = (n) => new Date(Date.parse(through) - n * DAY).toISOString();
    const rows = [];
    const eventsFor = (hourIso, n) => Array.from({ length: n }, (_, i) => ({
      created_at: new Date(Date.parse(hourIso) + i * 60_000).toISOString(),
      outcome: "succeeded", outcome_class: "success", actor_user_id: null, actor_subaccount_id: null,
    }));
    for (let back = 34; back >= 0; back -= 1) {
      const day = dayAt(back);
      const quietWeek = back < 7;
      const hours = quietWeek ? [9, 10, 11, 12] : [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
      const perHour = quietWeek ? 1 : 3;
      for (const hour of hours) {
        const start = new Date(Date.parse(day) + hour * HOUR).toISOString();
        const events = eventsFor(start, perHour);
        rows.push({
          verse_id: verseId, recipe_key: target.recipe_key, recipe_instance_id: instanceId,
          metric_family: "activity", metric_key: "activity.requests", metric_kind: "counter",
          bucket_kind: "hour", bucket_start: start, value_state: "ok", reason: null,
          aggregate: foldOperationalEvents(events), sample_count: events.length,
          first_event_at: events[0].created_at, last_event_at: events.at(-1).created_at,
          recomputed_at: MARKER, retain_until: new Date(Date.parse(start) + 400 * DAY).toISOString(),
          coordinate_kind: "verse", coordinate_key: "all",
        });
      }
    }
    for (let i = 0; i < rows.length; i += 100) {
      const written = await upsertOperationalRollups(rows.slice(i, i + 100), supabase);
      if (!written.ok) throw new Error(`rollup write failed: ${written.code} ${written.error?.message || ""}`);
    }
    wroteRollups = true;
    const writtenCount = Number((await pg.query(
      "select count(*)::bigint n from public.verse_operational_rollups where verse_id = $1 and recomputed_at = $2",
      [verseId, MARKER])).rows[0].n);
    check("the real model wrote the history through PostgREST", writtenCount === rows.length, `${writtenCount} hourly rows`);
    console.log(`history: 28 steady days (252 requests a week) then a quiet week (28), complete through ${through}`);

    console.log(`\n── bind, pull, interpret ───────────────────────────────────`);
    const bound = await outlet.attach({
      verseId, serviceKey: KEY, grantedClasses: null, initiator: "owner", actor: "smoke:phase5d", actorUserId: null,
    });
    check("a live Verse binds to the interpretation layer", bound.ok === true && bound.state === "active", bound.reason || "");
    attached = bound.ok === true;

    let run = null;
    for (let pulls = 0; pulls < 30; pulls += 1) {
      run = await runner.runOnce({ verseId });
      if (!run.ok) break;
      if (run.state === RUN_STATE.THROTTLED) { await sleep((run.retryAfterMs || 10_000) + 250); continue; }
      if (run.state === RUN_STATE.CATCHING_UP) continue;
      break;
    }
    check("the runner drained the tap and interpreted", run?.ok === true && run.state === RUN_STATE.INTERPRETED,
      `${run?.state}${run?.reason ? ` (${run.reason})` : ""}${run?.step ? ` at ${run.step}` : ""}`);
    check("the last complete day was derived from the pull's horizon", run?.computedThrough === through, String(run?.computedThrough));
    check("thirty-five observed days", run?.historyDays === 35, String(run?.historyDays));
    check("ONE statement stands, and it is the quiet week",
      JSON.stringify(run?.statements) === JSON.stringify([{ resultKey: STATEMENT_RESULT.ACTIVITY_LEVEL, token: STATEMENT_TOKEN.MUCH_QUIETER }]),
      JSON.stringify(run?.statements));
    check("the status says so", run?.status === STATUS_TOKEN.STATEMENTS, String(run?.status));

    console.log(`\n── the rows, read back through PostgREST and pg ───────────`);
    const stored = (await pg.query(
      "select result_key, bucket_kind, value_state, value_numeric, value_state_token, reason from public.verse_service_results where verse_id = $1 and service_key = $2",
      [verseId, KEY])).rows;
    const current = new Map(stored.filter((r) => r.bucket_kind === "current").map((r) => [r.result_key, r]));
    const series = stored.filter((r) => r.result_key === SERIES_RESULT.ACTIVITY_EVENTS && r.bucket_kind === "hour");
    check("the persisted series is the history, row for row", series.length === rows.length, `${series.length} hour rows`);
    const E = STATEMENT_EVIDENCE[STATEMENT_RESULT.ACTIVITY_LEVEL];
    check("the statement row carries the token", current.get(STATEMENT_RESULT.ACTIVITY_LEVEL)?.value_state_token === STATEMENT_TOKEN.MUCH_QUIETER);
    check("…its evidence: this week's requests", Number(current.get(E.CURRENT)?.value_numeric) === 28, String(current.get(E.CURRENT)?.value_numeric));
    check("…its evidence: the median of the four weeks before", Number(current.get(E.BASELINE)?.value_numeric) === 252, String(current.get(E.BASELINE)?.value_numeric));
    check("…its evidence: four weeks in the baseline", Number(current.get(E.BASELINE_WEEKS)?.value_numeric) === 4);
    check("…its evidence: confidence is a token", current.get(E.CONFIDENCE)?.value_state_token === "high", String(current.get(E.CONFIDENCE)?.value_state_token));
    check("the other kinds are withdrawn with a reason, never absent",
      current.get(STATEMENT_RESULT.ACTIVITY_SILENCE)?.value_state === "not_applicable"
      && current.get(STATEMENT_RESULT.ACTIVITY_SILENCE)?.reason === NOT_STANDING_REASON.NOTHING_UNUSUAL
      && current.get(STATEMENT_RESULT.WRITES_TREND)?.value_state === "not_applicable",
      `${current.get(STATEMENT_RESULT.ACTIVITY_SILENCE)?.reason}, ${current.get(STATEMENT_RESULT.WRITES_TREND)?.reason}`);
    check("the database accepted every row the service publishes — no CHECK refused a key, a token or a grain",
      current.size === declaration.results.filter((r) => !r.resultKey.startsWith("series.")).length,
      `${current.size} current rows`);

    const panel = await outlet.readServices({ verseId });
    const mine = panel.attached.find((s) => s.serviceKey === KEY);
    check("the panel sees the attachment", !!mine && mine.state === "active");
    check("with a label carried from the declaration, not from panel code", mine?.label === "Analytics insights");
    check("the panel read lists current rows only", mine?.results.every((r) => r.bucketKind === "current") === true, `${mine?.results.length} results`);
    const statement = mine?.results.find((r) => r.resultKey === STATEMENT_RESULT.ACTIVITY_LEVEL);
    const declared = declaredStatementFor(declaration, STATEMENT_RESULT.ACTIVITY_LEVEL, STATEMENT_TOKEN.MUCH_QUIETER);
    check("and the statement's PROSE travels from the declaration", statement?.statement?.text === declared?.text,
      statement?.statement?.text ? `"${statement.statement.text.slice(0, 60)}…"` : "no text");
    check("a withdrawn kind carries no prose", mine?.results.find((r) => r.resultKey === STATEMENT_RESULT.ACTIVITY_SILENCE)?.statement == null);

    console.log(`\n── a second run says the same thing ────────────────────────`);
    await sleep(10_500);
    const again = await runner.runOnce({ verseId });
    check("an empty pull still interprets", again.ok === true && again.state === RUN_STATE.INTERPRETED && again.served === 0, `${again.state}, served ${again.served}`);
    check("and reaches the same conclusion", JSON.stringify(again.statements) === JSON.stringify(run.statements));
  } finally {
    // Restoration runs ONLY in full mode: read mode wrote nothing and deletes nothing.
    if (mode === "full" && verseId != null) {
      console.log(`\n── restoration ─────────────────────────────────────────────`);
      if (attached) {
        const detached = await outlet.detach({ verseId, serviceKey: KEY, initiator: "owner", actor: "smoke:phase5d" });
        check("the binding detaches through the same authority", detached.ok === true, detached.reason || "");
      }
      await pg.query("delete from public.verse_service_results where verse_id = $1 and service_key = $2", [verseId, KEY]);
      await pg.query("delete from public.verse_service_taps where verse_id = $1 and service_key = $2", [verseId, KEY]);
      await pg.query("delete from public.verse_service_bindings where verse_id = $1 and service_key = $2", [verseId, KEY]);
      if (wroteRollups) {
        await pg.query("delete from public.verse_operational_rollups where verse_id = $1 and recomputed_at = $2", [verseId, MARKER]);
      }
      await pg.query(
        "delete from public.verse_owner_audit_events where verse_id = $1 and target_type = 'verse_service_binding' and target_id = $2",
        [verseId, KEY]);
      const after = await counts(pg);
      if (before) {
        for (const table of WITNESS) {
          check(`${table} restored`, before[table] === after[table], `${before[table]} → ${after[table]}`);
        }
      } else {
        console.log(`after: ${JSON.stringify(after)}`);
      }
    }
    await pg.end();
  }
  console.log(ok ? "\nAll checks passed." : "\nSome checks FAILED.");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => { console.error(error); process.exit(1); });
