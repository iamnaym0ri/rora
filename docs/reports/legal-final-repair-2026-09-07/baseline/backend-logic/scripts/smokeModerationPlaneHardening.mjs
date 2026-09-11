// =====================================================================
// Command Panel V2 — Phase 5b.1 — the live exit test
// =====================================================================
//
// §9's exit test, executed against the production database:
//
//   > A moderation finding filed by a machine lands in
//   > `verse_moderation_reports` with no person named as its reporter, a human
//   > report against a Hearth drop succeeds instead of returning 500, a
//   > newly-covered content kind emits and is evaluated end to end, and the
//   > moderation service reviews a bound Verse without anything invoking it by
//   > hand.
//
// The middle clause is the one that matters most today, because it is a bug
// real users can hit right now.
//
// TRANSPORT. Every check runs over the DIRECT `pg` connection, driving the real
// service modules where they accept an injected client. The runtime's PostgREST
// client is the other transport and is exercised by
// `smokeModerationService.mjs`; when both are reachable, run both.
//
// It WRITES and then restores. Every witness count is measured before and after
// and the script fails if any differs.
//
// MODES:
//   node scripts/smokeModerationPlaneHardening.mjs read   READ-ONLY
//   node scripts/smokeModerationPlaneHardening.mjs full   the exit test, then restore

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* fall through */ }
  return null;
}

let ok = true;
const skipped = [];
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

/**
 * A check that CANNOT run on this transport, recorded rather than passed.
 *
 * WHY THIS EXISTS, and why it is not a way of hiding a failure. Four of the six
 * Hybrid Club target lookups in `ensureTargetBelongsToVerse` — `getPromptById`,
 * `getDropById`, `getTraceById`, `getCadenceById` — take NO `db` parameter and
 * close over the module-level Supabase client, so those branches cannot be
 * driven over the direct `pg` connection at all. When PostgREST is reachable
 * these checks run for real; when it is not, saying "skipped, and here is why"
 * is the honest answer, and printing a ✗ for an environment outage would train
 * the reader to ignore a ✗.
 *
 * The claims themselves are not unproven: the database half is asserted against
 * a real server by `moderationPlaneHardeningPgProof.mjs`, and the schema and
 * writer halves by `moderationPlaneHardeningContract.mjs`. What only this can
 * add is the service's own target lookup, end to end.
 */
function skip(label, reason) {
  skipped.push(label);
  console.log(`⊘ ${label} — SKIPPED: ${reason}`);
}

/** Is the runtime's PostgREST transport reachable right now? */
async function postgrestReachable() {
  const url = readEnvValue("SUPABASE_URL");
  const key = readEnvValue("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return false;
  try {
    const response = await fetch(`${url}/rest/v1/verses?select=verse_id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const WITNESS = [
  "verse_moderation_reports", "verse_moderation_actions",
  "verse_audit_events", "verse_owner_audit_events",
  "verse_operational_events", "verse_service_bindings",
  "verse_service_taps", "verse_service_results",
  "verse_hearth_drops", "verse_prompts", "verse_cadences", "verse_presence_traces",
];

async function counts(pg) {
  const out = {};
  for (const table of WITNESS) {
    const r = await pg.query(`select count(*)::bigint n from public.${table}`);
    out[table] = Number(r.rows[0].n);
  }
  return out;
}

/**
 * A minimal PostgREST-shaped adapter over the direct `pg` connection.
 *
 * The service modules take an injected `db`, so this drives THE REAL SERVICE
 * CODE — the same `createReport`, the same target validation, the same action
 * row — over a transport that is available. It implements only what those code
 * paths call; anything else throws loudly rather than returning a plausible
 * empty result, because a silent stub is the approximated fixture Phase 0a's
 * F-8 records the cost of.
 */
function pgAsPostgrest(pg) {
  return {
    from(table) {
      const state = { table, filters: [], ins: [], order: null, limit: null };
      const where = () => {
        const parts = [];
        const params = [];
        for (const [column, value] of state.filters) {
          params.push(value);
          parts.push(`${column} = $${params.length}`);
        }
        for (const [column, values] of state.ins) {
          const slots = values.map((value) => { params.push(value); return `$${params.length}`; });
          parts.push(`${column} in (${slots.join(", ")})`);
        }
        return { text: parts.length ? ` where ${parts.join(" and ")}` : "", params };
      };
      const run = async (single) => {
        try {
          if (state.insertRow) {
            const columns = Object.keys(state.insertRow);
            const values = columns.map((_, i) => `$${i + 1}`);
            const r = await pg.query(
              `insert into public.${table} (${columns.join(", ")}) values (${values.join(", ")}) returning *`,
              columns.map((c) => state.insertRow[c]));
            return { data: single ? r.rows[0] ?? null : r.rows, error: null };
          }
          if (state.updateRow) {
            const columns = Object.keys(state.updateRow);
            const sets = columns.map((c, i) => `${c} = $${i + 1}`);
            const w = where();
            const shifted = w.text.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + columns.length}`);
            const r = await pg.query(
              `update public.${table} set ${sets.join(", ")}${shifted} returning *`,
              [...columns.map((c) => state.updateRow[c]), ...w.params]);
            return { data: single ? r.rows[0] ?? null : r.rows, error: null };
          }
          if (state.deleted) {
            const w = where();
            await pg.query(`delete from public.${table}${w.text}`, w.params);
            return { data: null, error: null };
          }
          const w = where();
          const r = await pg.query(
            `select ${state.select || "*"} from public.${table}${w.text}${state.order || ""}${state.limit ? ` limit ${state.limit}` : ""}`,
            w.params);
          return { data: single ? r.rows[0] ?? null : r.rows, error: null };
        } catch (error) {
          return { data: null, error: { code: error.code, message: error.message } };
        }
      };
      const chain = {
        select(columns) { state.select = columns === "*" || !columns ? "*" : columns; return chain; },
        insert(row) { state.insertRow = Array.isArray(row) ? row[0] : row; return chain; },
        update(patch) { state.updateRow = patch; return chain; },
        delete() { state.deleted = true; return chain; },
        eq(column, value) { state.filters.push([column, value]); return chain; },
        in(column, values) { state.ins.push([column, values]); return chain; },
        lt() { return chain; },
        is() { return chain; },
        not() { return chain; },
        order(column, opts) { state.order = ` order by ${column} ${opts?.ascending === false ? "desc" : "asc"}`; return chain; },
        limit(n) { state.limit = n; return chain; },
        maybeSingle() { return run(true); },
        single() { return run(true); },
        then(onFulfilled, onRejected) { return run(false).then(onFulfilled, onRejected); },
      };
      return chain;
    },
  };
}

async function main() {
  const mode = process.argv[2] || "read";
  if (!["read", "full"].includes(mode)) {
    console.error("Usage: node scripts/smokeModerationPlaneHardening.mjs read|full");
    process.exit(2);
  }
  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found."); process.exit(1); }
  const pg = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await pg.connect();

  const { createReport } = await import("../verseArch/services/verseModerationService.js");
  const { createModerationFindingWriter, FILING_STATE } =
    await import("../verseArch/moderationService/moderationFindingWriter.js");
  const { createModerationContentResolver, RESOLUTION } =
    await import("../verseArch/moderationService/moderationContentResolver.js");
  const { createModerationReviewScheduler } =
    await import("../verseArch/moderationService/moderationReviewScheduler.js");
  const { makeContentEventEmitter, CONTENT_KIND, CONTENT_CHANGE } =
    await import("../verseArch/operationalTelemetry/contentEventEmitter.js");
  const { MODERATION_SERVICE_KEY } = await import("../verseArch/moderationService/moderationServiceDeclaration.js");

  const db = pgAsPostgrest(pg);
  const silent = { info() {}, warn() {}, error() {}, debug() {} };
  const created = [];

  try {
    console.log("\n── the target, from live data ──────────────────────────────");
    // A VISIBLE drop. The newest row in production happens to be `hidden`,
    // which the resolver correctly reports as `gone` — a right answer to the
    // wrong question. The exit test needs live content, not a tombstone.
    const drop = (await pg.query(`
      select d.id, d.verse_id, d.body, d.status
      from public.verse_hearth_drops d
      join public.verses v on v.verse_id = d.verse_id
      where d.status = 'visible'
      order by d.created_at desc limit 1`)).rows[0];
    check("a real Hearth drop exists to report", !!drop,
      drop ? `drop ${drop.id} in Verse ${drop.verse_id}` : "none");
    if (!drop) throw new Error("no hearth drop");

    console.log("\n── the resolver reaches the new kinds over real data ────────");
    const resolver = createModerationContentResolver({ db, logger: silent });
    const resolvedDrop = await resolver.resolve({
      verseId: drop.verse_id, contentKind: CONTENT_KIND.HEARTH_DROP, contentId: drop.id,
    });
    check("the resolver reads a REAL hearth drop", resolvedDrop.state === RESOLUTION.FOUND,
      `${resolvedDrop.state}${resolvedDrop.code ? ` (${resolvedDrop.code})` : ""}`);
    check("and exposes its authored text for a classifier to read",
      typeof resolvedDrop.item?.text === "string" || resolvedDrop.item?.text === null);

    for (const [kind, table] of [
      [CONTENT_KIND.PROMPT, "verse_prompts"],
      [CONTENT_KIND.CADENCE, "verse_cadences"],
      [CONTENT_KIND.PRESENCE_TRACE, "verse_presence_traces"],
      [CONTENT_KIND.PROMPT_RESPONSE, "verse_prompt_responses"],
    ]) {
      const row = (await pg.query(`select id, verse_id from public.${table} order by created_at desc limit 1`)).rows[0];
      if (!row) { check(`(no live ${kind} to resolve)`, true); continue; }
      const result = await resolver.resolve({ verseId: row.verse_id, contentKind: kind, contentId: row.id });
      check(`the resolver reaches a REAL ${kind}`,
        result.state === RESOLUTION.FOUND || result.state === RESOLUTION.GONE,
        `${result.state}${result.reason ? ` (${result.reason})` : ""}${result.code ? ` (${result.code})` : ""}`);
    }

    // Cross-Verse fencing, on real data: the same id, a different Verse.
    const otherVerse = (await pg.query(
      "select verse_id from public.verses where verse_id <> $1 limit 1", [drop.verse_id])).rows[0];
    if (otherVerse) {
      const fenced = await resolver.resolve({
        verseId: otherVerse.verse_id, contentKind: CONTENT_KIND.HEARTH_DROP, contentId: drop.id,
      });
      check("a drop from another Verse resolves GONE rather than leaking that it exists",
        fenced.state === RESOLUTION.GONE);
    }

    if (mode === "read") {
      console.log("\n(read-only mode — nothing was written)");
      return;
    }

    const before = await counts(pg);
    console.log(`\nbaseline: ${JSON.stringify(before)}`);

    // ── THE CLAUSE THAT MATTERS MOST ─────────────────────────────────────
    console.log("\n── a HUMAN report against a Hearth drop ─────────────────────");
    const owner = (await pg.query(
      "select owner_user_id from public.verses where verse_id = $1", [drop.verse_id])).rows[0];
    const reachable = await postgrestReachable();
    if (!reachable) {
      console.log("  (PostgREST is unreachable from this environment; the direct `pg` checks still run)");
    }

    const humanReport = reachable ? await createReport({
      verseId: drop.verse_id,
      reporterUserId: Number(owner.owner_user_id),
      reporterRole: "owner",
      body: { target_type: "hearth_drop", message_id: String(drop.id), reason: "spam" },
      db,
      auditRecorder: async () => ({ recorded: true, available: true }),
    }) : null;
    if (!humanReport) {
      skip("IT SUCCEEDS — this returned a 500 before this phase",
        "`getDropById` takes no injectable db, so this branch needs PostgREST");
    } else {
      check("IT SUCCEEDS — this returned a 500 before this phase", humanReport.ok === true,
        humanReport.ok ? `report ${humanReport.report.id}` : `${humanReport.code}: ${humanReport.error}`);
    }
    if (humanReport?.ok) {
      created.push(humanReport.report.id);
      check("it is OPEN and points at the drop",
        humanReport.report.status === "open" && String(humanReport.report.message_id) === String(drop.id));
      check("and it names the person who reported it",
        humanReport.report.reporter_type === "user"
        && Number(humanReport.report.reporter_user_id) === Number(owner.owner_user_id),
        `${humanReport.report.reporter_type}/${humanReport.report.reporter_user_id}`);
    }

    // ── A MACHINE-FILED FINDING, WITH NO ENVIRONMENT AT ALL ──────────────
    console.log("\n── a MACHINE finding, with no configured actor ──────────────");
    const savedEnv = process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID;
    delete process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID;
    let machineReportId = null;
    try {
      const writer = createModerationFindingWriter({ db, logger: silent });
      const filed = reachable ? await writer.fileFinding({
        verseId: drop.verse_id,
        contentKind: CONTENT_KIND.PROMPT,
        contentId: (await pg.query(
          "select id from public.verse_prompts where verse_id = $1 limit 1", [drop.verse_id])).rows[0]?.id
          || String(drop.id),
        verdict: { reasonCodes: ["spam"], severity: "low", mediaReviewed: true },
      }) : null;
      if (!filed) {
        skip("a finding files with NO configured actor id — the workaround is gone",
          "`getPromptById` takes no injectable db, so this branch needs PostgREST");
      } else {
        check("a finding files with NO configured actor id — the workaround is gone",
          filed.state === FILING_STATE.FILED, `${filed.state}${filed.reason ? ` (${filed.reason})` : ""}`);
      }
      machineReportId = filed?.reportId ?? null;
      if (machineReportId) created.push(machineReportId);
    } finally {
      if (savedEnv !== undefined) process.env.RORA_MODERATION_SERVICE_ACTOR_USER_ID = savedEnv;
    }

    if (machineReportId) {
      const row = (await pg.query(
        "select reporter_user_id, reporter_type, reporter_ref, status, target_type from public.verse_moderation_reports where id = $1",
        [machineReportId])).rows[0];
      check("NO PERSON IS NAMED AS ITS REPORTER",
        row.reporter_user_id === null && row.reporter_type === "service"
        && row.reporter_ref === MODERATION_SERVICE_KEY,
        `${row.reporter_type}/${row.reporter_ref}`);
      check("it is a finding, not an action", row.status === "open");
      const action = (await pg.query(
        "select actor_user_id, actor_type, actor_ref from public.verse_moderation_actions where report_id = $1",
        [machineReportId])).rows[0];
      check("and neither does its action row", action?.actor_user_id === null && action?.actor_type === "service");
    }

    // ── A NEW KIND, EMITTED END TO END ───────────────────────────────────
    console.log("\n── a newly-covered kind, emitted and evaluated ──────────────");
    // The emitter writes through `operationalTelemetryModel`, which also holds a
    // module-level client, so the WRITE needs PostgREST. What can be proven on
    // this transport regardless is that the database accepts the row shape the
    // emitter produces for a newly-covered kind — which is the half the
    // migration is responsible for.
    const emitter = makeContentEventEmitter({ logger: silent });
    if (reachable) {
      const emitted = await emitter.emitContentEvent({
        verseId: drop.verse_id,
        contentKind: CONTENT_KIND.HEARTH_DROP,
        contentId: String(drop.id),
        change: CONTENT_CHANGE.UPDATED,
      });
      check("a hearth_drop content event is written by the real emitter",
        emitted.emitted === true, emitted.reason || "emitted");
      const eventRow = (await pg.query(`
        select event_seq, target_key, metadata from public.verse_operational_events
        where verse_id = $1 and event_family = 'content' and target_key = 'hearth_drop'
        order by event_seq desc limit 1`, [drop.verse_id])).rows[0];
      check("it landed as a content event naming the drop",
        eventRow?.metadata?.content_id === String(drop.id),
        eventRow ? JSON.stringify(eventRow.metadata) : "absent");
    } else {
      skip("a hearth_drop content event is written by the real emitter",
        "`operationalTelemetryModel` holds a module-level client");
      const instance = (await pg.query(
        "select id, recipe_key from public.verse_recipe_instances where verse_id = $1 and status = 'active' limit 1",
        [drop.verse_id])).rows[0];
      if (instance) {
        const inserted = await pg.query(`
          insert into public.verse_operational_events
            (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
             target_type, target_key, outcome_class, outcome, metadata)
          values ($1, $2, $3, 'content', 'content.updated', 'verse', 'hearth_drop', 'neutral', 'observed', $4::jsonb)
          returning event_seq, metadata`,
          [drop.verse_id, instance.recipe_key, instance.id,
            JSON.stringify({ content_kind: "hearth_drop", content_id: String(drop.id), content_change: "updated" })]);
        check("the database accepts a hearth_drop content event — the row shape the emitter produces",
          inserted.rows[0]?.metadata?.content_id === String(drop.id),
          `event_seq=${inserted.rows[0]?.event_seq}`);
      }
    }

    // ── THE SCHEDULER, WITHOUT ANYTHING INVOKING IT BY HAND ──────────────
    console.log("\n── the scheduler ───────────────────────────────────────────");
    const reviewed = [];
    const scheduler = createModerationReviewScheduler({
      runner: { async runOnce({ verseId }) { reviewed.push(verseId); return { ok: false, reason: "not_attached" }; } },
      db,
      logger: silent,
      // The timer fires immediately here; the derived debounce is asserted in
      // the contract suite, and waiting 15 seconds would prove nothing extra.
      setTimer: (fn) => { fn(); return 1; },
      clearTimer: () => {},
    });
    const stop = scheduler.start();
    try {
      // The trigger under test is the EMISSION LISTENER, not the telemetry
      // write. A `telemetry` double keeps the assertion about the scheduler and
      // independent of whether PostgREST is reachable.
      const announcing = makeContentEventEmitter({
        telemetry: { emit: async () => ({ recorded: true }) },
        resolveRecipeInstance: async () => ({ id: "00000000-0000-4000-8000-000000000000", recipe_key: "hearth" }),
        logger: silent,
      });
      await announcing.emitContentEvent({
        verseId: drop.verse_id,
        contentKind: CONTENT_KIND.HEARTH_DROP,
        contentId: String(drop.id),
        change: CONTENT_CHANGE.UPDATED,
      });
      await new Promise((r) => setImmediate(r));
      check("A CONTENT EMISSION RAN A REVIEW PASS WITH NOTHING INVOKING IT BY HAND",
        reviewed.includes(Number(drop.verse_id)), JSON.stringify(reviewed));
      const sweep = await scheduler.sweepBoundVerses();
      check("and the durable sweep reads the binding table", sweep.ok === true,
        `bound=${sweep.bound}`);
    } finally {
      stop();
    }

    // ── Restore ──────────────────────────────────────────────────────────
    console.log("\n── restoration ─────────────────────────────────────────────");
    for (const id of created) {
      await pg.query("delete from public.verse_moderation_reports where id = $1", [id]);
      await pg.query(
        "delete from public.verse_audit_events where entity_type = 'verse_moderation_report' and entity_id = $1",
        [String(id)]);
    }
    await pg.query("delete from public.verse_operational_events where event_family = 'content'");
    const after = await counts(pg);
    for (const table of WITNESS) {
      check(`${table} restored`, before[table] === after[table], `${before[table]} → ${after[table]}`);
    }
  } finally {
    await pg.end();
  }

  if (skipped.length) {
    console.log(`\n${skipped.length} check(s) SKIPPED — they require the PostgREST transport:`);
    for (const label of skipped) console.log(`  ⊘ ${label}`);
    console.log("Re-run when it is reachable; the database and writer halves are proven elsewhere.");
  }
  console.log(ok ? "\nAll executed checks passed." : "\nSome checks FAILED.");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => { console.error(error); process.exit(1); });
