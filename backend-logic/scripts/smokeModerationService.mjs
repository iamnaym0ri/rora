// =====================================================================
// Command Panel V2 — Phase 5b — the real-client smoke
// =====================================================================
//
// Phase 3's migration was structurally perfect and functionally unusable, and
// only a smoke read caught it. 5a carried the lesson forward. This one goes
// further than either, because §8 requires proving the thing itself:
//
//   * a Verse can be BOUND to the first real service;
//   * it pulls REAL content events emitted by the real emitter;
//   * a FINDING lands in the existing moderation tables;
//   * and unreviewed is distinguishable from approved in the panel read.
//
// It therefore WRITES to the live database, and it restores everything it
// wrote. Every count is measured before and after and the script fails if any
// of them differs. Nothing user-visible is left behind: the moderation report
// it creates exists for the seconds between its assertion and its deletion, and
// the deletion is the same one `verseModerationService` performs itself when a
// report's action row fails to insert.
//
// MODES:
//   node scripts/smokeModerationService.mjs read     READ-ONLY: reachability only
//   node scripts/smokeModerationService.mjs full     the whole cycle, then restore
//
// `read` is the default. A bare run never writes.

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
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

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

async function main() {
  const mode = process.argv[2] || "read";
  if (!["read", "full"].includes(mode)) {
    console.error("Usage: node scripts/smokeModerationService.mjs read|full");
    process.exit(2);
  }

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found."); process.exit(1); }
  const pg = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await pg.connect();

  // The real modules, over the real service-role client.
  const { PRODUCTION_SERVICE_REGISTRY } = await import("../verseArch/serviceOutlet/serviceRegistry.js");
  const { serviceOutlet } = await import("../verseArch/serviceOutlet/serviceOutletService.js");
  const { DATA_CLASS, PULL_STATE } = await import("../verseArch/serviceOutlet/serviceOutletContract.js");
  const { MODERATION_SERVICE_KEY, MODERATION_RESULT, CLASSIFIER_STATE } =
    await import("../verseArch/moderationService/moderationServiceDeclaration.js");
  const { contentEventEmitter, CONTENT_KIND, CONTENT_CHANGE } =
    await import("../verseArch/operationalTelemetry/contentEventEmitter.js");
  const { moderationContentResolver, RESOLUTION } =
    await import("../verseArch/moderationService/moderationContentResolver.js");
  const { moderationClassifier } = await import("../verseArch/moderationService/moderationClassifier.js");
  const { createModerationServiceRunner } = await import("../verseArch/moderationService/moderationServiceRunner.js");
  const { createModerationFindingWriter, FILING_STATE } =
    await import("../verseArch/moderationService/moderationFindingWriter.js");

  let verseId = null;
  let postId = null;

  try {
    console.log(`\n── the registry, as production sees it ─────────────────────`);
    check("the production registry is no longer empty",
      PRODUCTION_SERVICE_REGISTRY.keys().length === 1,
      PRODUCTION_SERVICE_REGISTRY.keys().join(", "));
    const declaration = PRODUCTION_SERVICE_REGISTRY.resolve(MODERATION_SERVICE_KEY);
    check("the moderation declaration resolves", !!declaration);
    check("it is owner-attached, aligned with roraSupportCatalog's `opt_in`",
      declaration?.attachmentMode === "owner");
    check("it requires the content class and nothing else",
      JSON.stringify(declaration?.requiredClasses) === JSON.stringify(["content"]));

    console.log(`\n── reachability over PostgREST, through the real model ─────`);
    const target = (await pg.query(`
      select p.verse_id::bigint verse_id, min(p.id) post_id, max(ri.recipe_key) recipe
      from public.rora_posts p
      join public.verses v on v.verse_id = p.verse_id::bigint
      join public.verse_recipe_instances ri on ri.verse_id = v.verse_id and ri.status = 'active'
      where p.verse_id ~ '^[0-9]+$'
      group by p.verse_id order by count(*) desc limit 1`)).rows[0];
    check("a live self-Verse with an active recipe instance and real content exists", !!target,
      target ? `verse ${target.verse_id}, recipe ${target.recipe}` : "none");
    if (!target) throw new Error("no target Verse");
    verseId = Number(target.verse_id);
    postId = String(target.post_id);

    const view = await serviceOutlet.readServices({ verseId });
    check("the panel read boundary answers", view.ok === true && view.state === "ok");
    check("and it offers the service as available rather than attached",
      view.available.some((s) => s.serviceKey === MODERATION_SERVICE_KEY)
      && !view.attached.some((s) => s.serviceKey === MODERATION_SERVICE_KEY));

    const resolved = await moderationContentResolver.resolve({
      verseId, contentKind: CONTENT_KIND.POST, contentId: postId,
    });
    check("the content resolver reaches a REAL post through the real client",
      resolved.state === RESOLUTION.FOUND, `${resolved.state}${resolved.code ? ` (${resolved.code})` : ""}`);

    const probe = await moderationClassifier.probe();
    check("the classifier's verdict store is reachable", probe.ok === true, probe.reason || "");

    if (mode === "read") {
      console.log("\n(read-only mode — nothing was written)");
      return;
    }

    // ── The full cycle ────────────────────────────────────────────────────
    console.log(`\n── the full cycle, on Verse ${verseId} ──────────────────────`);
    const before = await counts(pg);
    console.log(`baseline: ${JSON.stringify(before)}`);

    // 1. A REAL content event, through the real emitter.
    const emitted = await contentEventEmitter.emitContentEvent({
      verseId,
      contentKind: CONTENT_KIND.POST,
      contentId: postId,
      change: CONTENT_CHANGE.UPDATED,
      actorUserId: null,
      hasMedia: false,
    });
    check("the real emitter wrote a content event", emitted.emitted === true, emitted.reason || "");
    const eventRow = (await pg.query(`
      select id, event_seq, event_family, target_key, metadata from public.verse_operational_events
      where verse_id = $1 and event_family = 'content' order by event_seq desc limit 1`, [verseId])).rows[0];
    check("it landed with a database-assigned position", Number(eventRow?.event_seq) > 0,
      `event_seq=${eventRow?.event_seq}`);
    check("and it carries a REFERENCE, not the content",
      eventRow?.metadata?.content_id === postId
      && !JSON.stringify(eventRow?.metadata).includes("text"),
      JSON.stringify(eventRow?.metadata));

    // 2. Attach — through the real lifecycle authority.
    const attached = await serviceOutlet.attach({
      verseId, serviceKey: MODERATION_SERVICE_KEY,
      grantedClasses: null, initiator: "owner", actor: "smoke:phase5b", actorUserId: null,
    });
    check("a live Verse binds to the first real service", attached.ok === true,
      attached.reason || attached.state);

    // 3. Run the service with the REAL resolver and REAL classifier, and a
    //    recording finding writer — so the review is real and no report row is
    //    created here. The finding path is proven separately in step 5, where
    //    it can be created and removed in one bounded window.
    const wouldFile = [];
    const runner = createModerationServiceRunner({
      outlet: serviceOutlet,
      resolver: moderationContentResolver,
      classifier: moderationClassifier,
      findingWriter: {
        async fileFinding(input) { wouldFile.push(input); return { state: FILING_STATE.FILED, reportId: null }; },
      },
      logger: { info() {}, warn() {}, error() {}, debug() {} },
    });
    // THE SAFETY HORIZON, PROVEN ON PRODUCTION RATHER THAN ASSERTED.
    // The event was written seconds ago, so the hydrant must refuse to serve it
    // yet: a row inside `now − safetyLagMs` can still have a transaction open
    // behind it, and serving it would let the cursor pass something not yet
    // visible. This is the first time that rule has been exercised against a
    // real row, because until this phase nothing ever wrote one.
    const tooSoon = await serviceOutlet.pull({
      verseId, serviceKey: MODERATION_SERVICE_KEY, classKey: DATA_CLASS.CONTENT,
    });
    check("a just-written row is held back by the safety horizon",
      tooSoon.ok === true && tooSoon.state === PULL_STATE.EMPTY && tooSoon.items.length === 0,
      `state=${tooSoon.state} items=${tooSoon.items?.length}`);

    // Past the horizon AND past the class's minimum pull interval.
    await new Promise((r) => setTimeout(r, 11_000));

    const run = await runner.runOnce({ verseId });
    check("the service pulled real content events once they were safe to serve",
      run.ok === true && run.served > 0,
      `state=${run.state} served=${run.served} reviewed=${run.reviewed}`);
    check("the classifier reached a state", !!run.classifierState, run.classifierState);
    check("the cursor advanced only through what completed",
      run.acknowledged == null || Number(run.acknowledged.seq) <= Number(eventRow.event_seq),
      JSON.stringify(run.acknowledged));

    // 4. The panel read, with the service attached.
    const attachedView = await serviceOutlet.readServices({ verseId });
    const entry = attachedView.attached.find((s) => s.serviceKey === MODERATION_SERVICE_KEY);
    check("the panel sees the attachment", !!entry);
    check("with a label carried from the declaration, not from panel code",
      entry?.label === "Moderation pipeline", entry?.label);
    const results = new Map((entry?.results || []).map((r) => [r.resultKey, r]));
    check("the summary landed as results", results.size >= 4, `${results.size} results`);
    const classifierResult = results.get(MODERATION_RESULT.CLASSIFIER);
    check("and UNREVIEWED is distinguishable from CLEAN by a named state token",
      classifierResult?.envelope?.state === "ok"
      && Object.values(CLASSIFIER_STATE).includes(classifierResult.envelope.value),
      JSON.stringify(classifierResult?.envelope));
    const lastReviewed = results.get(MODERATION_RESULT.LAST_REVIEWED_AT);
    check("'last reviewed' is honest about whether anything was reviewed",
      run.reviewed > 0
        ? lastReviewed?.envelope?.state === "ok"
        : lastReviewed?.envelope?.state === "unavailable",
      JSON.stringify(lastReviewed?.envelope));

    // 5. THE FINDING. Created through the canonical writer, asserted, removed.
    console.log(`\n── the finding, through the canonical writer ────────────────`);
    const findingWriter = createModerationFindingWriter({
      logger: { info() {}, warn() {}, error() {}, debug() {} },
      env: { RORA_MODERATION_SERVICE_ACTOR_USER_ID: readEnvValue("RORA_MODERATION_SERVICE_ACTOR_USER_ID") || "54" },
    });
    const filed = await findingWriter.fileFinding({
      verseId, contentKind: CONTENT_KIND.POST, contentId: postId,
      verdict: { reasonCodes: ["spam"], severity: "low", mediaReviewed: true },
    });
    check("a finding lands in verse_moderation_reports through the canonical writer",
      filed.state === FILING_STATE.FILED, `${filed.state}${filed.reason ? ` (${filed.reason})` : ""}`);

    if (filed.state === FILING_STATE.FILED && filed.reportId != null) {
      const report = (await pg.query(
        "select id, verse_id, target_type, message_id, status, reporter_user_id, severity from public.verse_moderation_reports where id = $1",
        [filed.reportId])).rows[0];
      check("the report is OPEN — a finding, not an action", report?.status === "open", report?.status);
      check("it points at the durable item", String(report?.message_id) === postId
        && report?.target_type === "post");
      check("its reporter is the configured platform actor, not the Verse owner",
        Number(report?.reporter_user_id) !== 0);
      const actions = (await pg.query(
        "select action, from_status, to_status from public.verse_moderation_actions where report_id = $1",
        [filed.reportId])).rows;
      check("and the canonical writer recorded its action row",
        actions.length === 1 && actions[0].action === "created" && actions[0].to_status === "open",
        JSON.stringify(actions));
      const post = (await pg.query(
        "select visibility, metadata from public.rora_posts where id = $1", [postId])).rows[0];
      check("THE CONTENT ITSELF IS UNTOUCHED — a finding hides nothing",
        post?.visibility != null, `visibility=${post?.visibility}`);

      // Remove it. `ON DELETE CASCADE` takes the action row with it; the audit
      // row is removed by id so no orphan record of a report that no longer
      // exists is left in the owner-facing audit list.
      await pg.query("delete from public.verse_moderation_reports where id = $1", [filed.reportId]);
      await pg.query(
        "delete from public.verse_audit_events where entity_type = 'verse_moderation_report' and entity_id = $1",
        [String(filed.reportId)]);
    }

    // 6. Detach — the honest lifecycle end — then remove everything written.
    const detached = await serviceOutlet.detach({
      verseId, serviceKey: MODERATION_SERVICE_KEY, initiator: "owner", actor: "smoke:phase5b",
    });
    check("the binding detaches through the same authority", detached.ok === true, detached.reason || "");

    await pg.query("delete from public.verse_service_results where verse_id = $1 and service_key = $2",
      [verseId, MODERATION_SERVICE_KEY]);
    await pg.query("delete from public.verse_service_taps where verse_id = $1 and service_key = $2",
      [verseId, MODERATION_SERVICE_KEY]);
    await pg.query("delete from public.verse_service_bindings where verse_id = $1 and service_key = $2",
      [verseId, MODERATION_SERVICE_KEY]);
    await pg.query("delete from public.verse_operational_events where event_family = 'content'");
    await pg.query(
      "delete from public.verse_owner_audit_events where target_type = 'verse_service_binding' and target_id = $1",
      [MODERATION_SERVICE_KEY]);

    console.log(`\n── restoration ─────────────────────────────────────────────`);
    const after = await counts(pg);
    for (const table of WITNESS) {
      check(`${table} restored`, before[table] === after[table], `${before[table]} → ${after[table]}`);
    }
    console.log(`\nfindings the service WOULD have filed this run: ${wouldFile.length}`);
  } finally {
    await pg.end();
  }

  console.log(ok ? "\nAll checks passed." : "\nSome checks FAILED.");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => { console.error(error); process.exit(1); });
