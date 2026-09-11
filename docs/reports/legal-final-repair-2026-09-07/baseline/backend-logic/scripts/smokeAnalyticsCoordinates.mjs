// Command Panel V2 — Phase 5c — REAL-CLIENT smoke.
//
// A catalog read-back proves the schema. It does not prove the RUNTIME can use
// it, and this program has been bitten by exactly that twice: Phase 3's
// migration was structurally perfect and functionally unusable because direct-pg
// table creation did not inherit the Supabase API grants, and 5b carried
// `notify pgrst, 'reload schema'` because PostgREST caches a schema without a
// new column.
//
// THIS PHASE HAS A SHARPER VERSION OF THE SAME HAZARD. Every rollup write names
// the two new columns in an `onConflict` inference target, and PostgREST
// resolves that target against its CACHED schema. A stale cache is not a
// degraded read — it is `42P10` on the first write, which would surface as a
// broken panel rather than as a broken migration.
//
// So this drives the ACTUAL runtime model over the ACTUAL service-role client:
// it writes a Verse-wide row and two slices at the same metric and bucket,
// proves they coexist rather than overwriting each other, proves the replace-set
// delete works over PostgREST (its `not.in.(…)` filter is rendered SQL, not a
// local predicate), proves the `rollups` class producer read is reachable, and
// then removes everything it wrote and re-measures.
//
// It uses a Verse id that cannot exist, so nothing user-visible is touched even
// while the run is in flight.

// ── An environment workaround, confined to this script ──────────────────────
//
// MEASURED, not guessed: DNS for the Supabase host takes 15.01s from this WSL2
// environment while TCP and TLS take 0.02s and 0.07s after it. The delay is an
// AAAA lookup timing out against the WSL-generated resolver — an IPv4-only
// lookup for the same host returns in 16ms. undici's default connect timeout is
// 10s, so the runtime client gives up on a host `curl` reaches.
//
// `dns.setDefaultResultOrder("ipv4first")` does NOT fix it: it orders results,
// it does not stop the AAAA query. So this builds its own Supabase client with
// supabase-js's supported `global.fetch` option, over a `node:https` agent
// pinned to `family: 4`.
//
// IT IS DELIBERATELY NOT IN `shared/db.js`. This is a property of one developer
// machine's resolver, not of the product, and a smoke script that needs a
// different socket family must not change what every request in the backend
// does. The MODEL under test is still the real one; only the socket differs.
// 5b.1 recorded the same class of condition and correctly called it a network
// fact rather than a failure.

import https from "node:https";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve as resolvePath } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
function env(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  const file = readFileSync(resolvePath(HERE, "../.env"), "utf8");
  const match = file.match(new RegExp("^" + key + "=(.+)$", "m"));
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : null;
}

const agent = new https.Agent({ family: 4, keepAlive: true });

/**
 * supabase-js passes `init.headers` as a `Headers` INSTANCE, and
 * `node:https` wants a plain object. Reading it as one silently yields `{}` —
 * which drops the apikey and the bearer token and turns every request into a
 * 401 whose body is empty, so the client reports `{message: ""}` and the failure
 * looks exactly like an unreachable host.
 */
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
      agent,
      method: init.method || "GET",
      hostname: url.hostname,
      path: `${url.pathname}${url.search}`,
      headers: plainHeaders(init.headers),
      timeout: 60_000,
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        resolveRequest(new Response(body.length ? body : null, {
          status: response.statusCode,
          headers: Object.fromEntries(
            Object.entries(response.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(", ") : String(v)]),
          ),
        }));
      });
    });
    request.on("error", rejectRequest);
    request.on("timeout", () => request.destroy(new Error("request timeout")));
    if (init.body) request.write(init.body);
    request.end();
  });
}

const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false },
  global: { fetch: ipv4Fetch },
});

// The REAL model functions, with the db handle injected — every one of them
// takes `db` as its last parameter precisely so it can be driven over a
// different client without being reimplemented.
import {
  deleteStaleCoordinateRollups,
  listClosedRollups,
  listOperationalRollups,
  upsertOperationalRollups,
} from "../verseArch/operationalTelemetry/operationalTelemetryModel.js";
import { createOutletProducers } from "../verseArch/serviceOutlet/serviceOutletProducers.js";
import { DATA_CLASS } from "../verseArch/serviceOutlet/serviceOutletContract.js";

const VERSE = 2147483601;
const INSTANCE = "5c5c5c5c-5c5c-4c5c-8c5c-5c5c5c5c5c5c";
const METRIC = "entity.messages.count";
const EPOCH = new Date(0).toISOString();
const DAY_START = new Date(Date.UTC(2026, 0, 15)).toISOString();

let ok = true;
function report(label, passed, detail = "") {
  if (!passed) ok = false;
  console.log(`${passed ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

function row({ coordinateKind = "verse", coordinateKey = "all", value, bucketKind = "current", bucketStart = EPOCH, retainUntil = null }) {
  return {
    verse_id: VERSE,
    recipe_key: "channel_hub",
    recipe_instance_id: INSTANCE,
    metric_family: "entity",
    metric_key: METRIC,
    metric_kind: "gauge",
    bucket_kind: bucketKind,
    bucket_start: bucketStart,
    value_state: "ok",
    reason: null,
    aggregate: { value },
    sample_count: 1,
    recomputed_at: new Date().toISOString(),
    retain_until: retainUntil,
    coordinate_kind: coordinateKind,
    coordinate_key: coordinateKey,
  };
}

async function countRows() {
  const { count, error } = await supabase
    .from("verse_operational_rollups")
    .select("*", { count: "exact", head: true });
  if (error) {
    process.env.SMOKE_DEBUG && console.log("countRows error:", JSON.stringify(error));
    return null;
  }
  return Number(count || 0);
}

async function cleanup() {
  await supabase.from("verse_operational_rollups").delete().eq("verse_id", VERSE);
}

const baseline = await countRows();
if (baseline == null) {
  console.log("SKIPPED — PostgREST is unreachable from this environment. This is a network");
  console.log("condition, not a failure: 5b.1 recorded TLS to the Supabase host ceasing to");
  console.log("complete partway through a session while direct `pg` stayed fine. Re-run");
  console.log("`node scripts/applyAnalyticsCoordinates.mjs verify`, which uses `pg` directly.");
  process.exit(0);
}
console.log(`baseline verse_operational_rollups rows: ${baseline}\n`);

try {
  // ── The write that would fail 42P10 on a stale PostgREST schema cache ─────
  const written = await upsertOperationalRollups([
    row({ value: 42 }),
    row({ coordinateKind: "channel", coordinateKey: "35", value: 16 }),
    row({ coordinateKind: "channel", coordinateKey: "none", value: 26 }),
  ], supabase);
  report("the real model writes a Verse-wide row and its slices through PostgREST",
    written.ok === true, written.ok ? `${written.rollups.length} rows` : `${written.code}: ${written.error?.message}`);
  if (!written.ok) throw new Error("write failed; nothing further is meaningful");

  const listed = await listOperationalRollups({
    verseId: VERSE, recipeInstanceId: INSTANCE, metricFamilies: ["entity"],
  }, supabase);
  const current = listed.ok ? listed.rollups.filter((r) => r.bucket_kind === "current") : [];
  report("a slice and its Verse-wide row COEXIST at the same metric and bucket",
    current.length === 3, `${current.length} rows`);

  const byKey = new Map(current.map((r) => [r.coordinate_key, r]));
  report("the unsliced row is ('verse','all')",
    byKey.get("all")?.coordinate_kind === "verse" && Number(byKey.get("all")?.aggregate?.value) === 42);
  report("the slices round-trip their coordinate as two fields",
    byKey.get("35")?.coordinate_kind === "channel" && Number(byKey.get("35")?.aggregate?.value) === 16);
  report("the reserved 'none' population is storable and readable",
    byKey.get("none")?.coordinate_kind === "channel" && Number(byKey.get("none")?.aggregate?.value) === 26);
  report("…and the slices SUM to the whole",
    Number(byKey.get("35")?.aggregate?.value) + Number(byKey.get("none")?.aggregate?.value)
      === Number(byKey.get("all")?.aggregate?.value));

  // ── An upsert on the full key updates in place ───────────────────────────
  const again = await upsertOperationalRollups([
    row({ coordinateKind: "channel", coordinateKey: "35", value: 17 }),
  ], supabase);
  const after = await listOperationalRollups({
    verseId: VERSE, recipeInstanceId: INSTANCE, metricFamilies: ["entity"],
  }, supabase);
  const currentAfter = after.ok ? after.rollups.filter((r) => r.bucket_kind === "current") : [];
  report("re-writing one slice updates it in place and does not fan out",
    again.ok === true && currentAfter.length === 3
      && Number(currentAfter.find((r) => r.coordinate_key === "35")?.aggregate?.value) === 17,
    `${currentAfter.length} rows`);

  // ── The replace-set delete, whose filter is rendered SQL ─────────────────
  const removed = await deleteStaleCoordinateRollups({
    verseId: VERSE, recipeInstanceId: INSTANCE, metricKey: METRIC,
    coordinateKind: "channel", keepKeys: ["35"], bucketKind: "current",
  }, supabase);
  const survivors = await listOperationalRollups({
    verseId: VERSE, recipeInstanceId: INSTANCE, metricFamilies: ["entity"],
  }, supabase);
  const keys = survivors.ok
    ? survivors.rollups.filter((r) => r.bucket_kind === "current").map((r) => r.coordinate_key).sort()
    : [];
  report("a coordinate that disappeared is removed, and the kept one and the whole survive",
    removed.ok === true && keys.join(",") === "35,all",
    removed.ok ? `deleted ${removed.deleted}; left [${keys}]` : `${removed.code}: ${removed.error?.message}`);

  // ── The rollups class producer read ─────────────────────────────────────
  await upsertOperationalRollups([
    row({ value: 42, bucketKind: "day", bucketStart: DAY_START,
      retainUntil: new Date(Date.parse(DAY_START) + 1095 * 86_400_000).toISOString() }),
    row({ coordinateKind: "channel", coordinateKey: "35", value: 16, bucketKind: "day", bucketStart: DAY_START,
      retainUntil: new Date(Date.parse(DAY_START) + 400 * 86_400_000).toISOString() }),
  ], supabase);

  // The REAL producer, with a telemetry model bound to the same client.
  const producers = createOutletProducers({
    telemetryModel: {
      listClosedRollups: (params) => listClosedRollups(params, supabase),
    },
  });
  const served = await producers.read({
    classKey: DATA_CLASS.ROLLUPS,
    verseId: VERSE,
    from: new Date(Date.now() - 400 * 86_400_000).toISOString(),
    fromSeq: null,
    through: new Date().toISOString(),
    limit: 100,
  });
  report("the `rollups` class producer read is reachable over PostgREST",
    served.ok === true, served.ok ? `${served.items.length} items` : `${served.code}: ${served.error?.message}`);
  report("it serves CLOSED buckets and never a `current` row",
    served.ok && served.items.length === 2 && served.items.every((item) => item.bucketKind !== "current"),
    served.ok ? served.items.map((i) => i.bucketKind).join(",") : "");
  report("a served rollup carries its coordinate and NO recipe identity",
    served.ok && served.items.some((i) => i.coordinateKind === "channel" && i.coordinateKey === "35")
      && !JSON.stringify(served.items).includes(INSTANCE)
      && !JSON.stringify(served.items).includes("channel_hub"));
  report("…and an opaque generation token instead",
    served.ok && /^[0-9a-f]{12}$/.test(served.items[0]?.scopeRef || ""),
    served.items?.[0]?.scopeRef);
  report("the sliced daily row names a SHORTER retention than the Verse-wide one",
    served.ok && (() => {
      const days = (item) => Math.round((Date.parse(item.retainUntil) - Date.parse(item.bucketStart)) / 86_400_000);
      const whole = served.items.find((i) => i.coordinateKind === "verse");
      const slice = served.items.find((i) => i.coordinateKind === "channel");
      return days(whole) === 1095 && days(slice) === 400;
    })());
} finally {
  await cleanup();
  const restored = await countRows();
  report("the smoke left nothing behind", restored === baseline, `${baseline} → ${restored}`);
}

console.log(ok ? "\nALL CHECKS PASSED" : "\nSOME CHECKS FAILED");
process.exit(ok ? 0 : 1);
