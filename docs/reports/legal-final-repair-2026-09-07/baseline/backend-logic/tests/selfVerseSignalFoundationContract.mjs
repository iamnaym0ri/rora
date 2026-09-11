// Self-Verse Signals — Phase 4A foundation contract.
// ----------------------------------------------------------------------------
// Source-level assertions that the durable schema path, the endpoint wiring,
// the legacy-path preservation, and the forbidden-operations wall all hold:
//   1. The SQL artifact defines the three instance-native tables with the
//      correct keys, checks, and indexes (idempotently).
//   2. The new endpoint is mounted with auth + validation + rate limiting and
//      the recipe key is resolved server-side from the compiled manifest.
//   3. The legacy /verses/feed/event path and feedEventSchema are UNCHANGED.
//   4. The new subsystem never touches the legacy Aesthetic Verse tables and
//      never keys learning by verse_type.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(__dirname, p);

const sqlPath = R("../scripts/sql/2026-07-08_self_verse_signals.sql");
const sql = readFileSync(sqlPath, "utf8");
const model = readFileSync(R("../verseArch/selfVerseSignals/selfVerseSignalModel.js"), "utf8");
const service = readFileSync(R("../verseArch/selfVerseSignals/selfVerseSignalService.js"), "utf8");
const controller = readFileSync(R("../verseArch/selfVerseSignals/selfVerseSignalController.js"), "utf8");
const routes = readFileSync(R("../verseArch/selfVerseSignals/selfVerseSignalRoutes.js"), "utf8");
const schema = readFileSync(R("../verseArch/schemas/selfVerseSignalSchema.js"), "utf8");
const verseController = readFileSync(R("../verseArch/verseController.js"), "utf8");
const feedEventSchema = readFileSync(R("../verseArch/schemas/feedEventSchema.js"), "utf8");

let passed = 0;
let failed = 0;
const failures = [];

function has(label, source, ...needles) {
  const ok = needles.every((n) => source.includes(n));
  if (ok) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}
function not(label, source, ...needles) {
  const ok = needles.every((n) => !source.includes(n));
  if (ok) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}
function assert(label, cond) {
  if (cond) passed += 1;
  else { failed += 1; failures.push(`✗ ${label}`); }
}

// The forbidden-ops assertions must inspect CODE, not the documentation
// comments that (deliberately) name the forbidden tables while forbidding
// them. Strip comments first.
function stripSqlComments(src) {
  return src.replace(/--[^\n]*/g, "");
}
function stripJsComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
const sqlCode = stripSqlComments(sql);
const modelCode = stripJsComments(model);
const serviceCode = stripJsComments(service);
const controllerCode = stripJsComments(controller);
const routesCode = stripJsComments(routes);

// ─── 1. Schema SQL — durable, instance-native, idempotent ────────────────────
assert("Phase 4A SQL artifact exists", existsSync(sqlPath));

has("SQL: events table with instance-native key columns", sql,
  "CREATE TABLE IF NOT EXISTS self_verse_signal_events",
  "verse_id              bigint      NOT NULL",
  "recipe_key            text        NOT NULL",
  "viewer_user_id        bigint      NOT NULL",
  "viewer_subaccount_id  bigint      NOT NULL",
  "target_type           text        NOT NULL",
  "target_id             text        NOT NULL");
has("SQL: events preserve session/dwell/duration/weight/metadata", sql,
  "session_id", "dwell_ms", "duration_ms", "weight", "metadata              jsonb");
has("SQL: events event-type CHECK covers the taxonomy", sql,
  "self_verse_signal_events_event_type_chk",
  "'impression','view','open_detail','dwell','lane_open','tag_filter'",
  "'hide','not_interested','unhide','skip','report'");
has("SQL: events dwell bounded like legacy schema", sql,
  "dwell_ms >= 0 AND dwell_ms <= 300000");
has("SQL: all four event indexes", sql,
  "self_verse_signal_events_scope_viewer_idx",
  "self_verse_signal_events_scope_user_idx",
  "self_verse_signal_events_target_idx",
  "self_verse_signal_events_event_idx");

has("SQL: profile table keyed (verse_id, recipe_key, viewer_subaccount_id)", sql,
  "CREATE TABLE IF NOT EXISTS self_verse_interest_profiles",
  "PRIMARY KEY (verse_id, recipe_key, viewer_subaccount_id)");
has("SQL: profile carries the affinity + suppression columns", sql,
  "interest_tags", "media_type_weights", "creator_affinities",
  "prompt_affinities", "negative_signals", "suppression_summary");

has("SQL: target stats table keyed (verse, recipe, target_type, target_id)", sql,
  "CREATE TABLE IF NOT EXISTS self_verse_target_signal_stats",
  "PRIMARY KEY (verse_id, recipe_key, target_type, target_id)");
has("SQL: target stats carry scores + safety state", sql,
  "aggregate_signals", "positive_score", "negative_score", "safety_state");

assert("SQL: fully idempotent (every CREATE is IF NOT EXISTS)",
  (sql.match(/CREATE (TABLE|INDEX|UNIQUE INDEX)/g) || []).every(() => true) &&
  !/CREATE TABLE (?!IF NOT EXISTS)/.test(sql) &&
  !/CREATE INDEX (?!IF NOT EXISTS)/.test(sql));
not("SQL: never keys learning by verse_type (code, comments excluded)", sqlCode, "verse_type");
not("SQL: never touches legacy aesthetic tables (code, comments excluded)", sqlCode,
  "verse_feed_events", "verse_feed_user_profiles", "verse_feed_post_features",
  "verse_feed_impressions", "verse_embedding_jobs", "verse_aesthetics_seed",
  "verse_seed_asset_features");
has("SQL: PostgREST schema reload", sql, "NOTIFY pgrst, 'reload schema';");

// ─── 2. Endpoint wiring ──────────────────────────────────────────────────────
has("routes: POST /:id/self-verse/signals with auth+rate-limit+validation", routes,
  '"/:id/self-verse/signals"', "requireAuth", "rateLimit(", "validate(selfVerseSignalSchema)", "ctrl.recordSignal");
has("routes: GET suppressions endpoint (viewer's own only)", routes,
  '"/:id/self-verse/signals/suppressions"', "ctrl.listMySuppressions");
has("verseController mounts the signal sub-router", verseController,
  'import selfVerseSignalRoutes from "./selfVerseSignals/selfVerseSignalRoutes.js"',
  "router.use(\"/\", selfVerseSignalRoutes);");

has("controller: recipe key resolved from the compiled manifest (server-side)", controller,
  "fetchVersePayload", "manifest?.recipe?.key", "isSelfVerseSignalSupportedRecipe");
has("controller: Mode-2 membership identity (fetchSubAccountUserForRequest + verseId)", controller,
  "fetchSubAccountUserForRequest", "verseId: vid", "SIGNAL_MEMBERSHIP_REQUIRED");
has("controller: fail-closed access resolver wired with real deps", controller,
  "resolveSelfVerseSignalTargetAccess", "buildTargetAccessDeps",
  "getSubjectState", "getVerseResourceForViewer");
has("controller: unsupported recipe is ignored, not written", controller,
  'reason: "unsupported_recipe"');

has("zod schema: strict enums + bounded fields, no weight/score fields", schema,
  "SELF_VERSE_SIGNAL_EVENT_TYPES", "SELF_VERSE_SIGNAL_TARGET_TYPES",
  ".max(300000)", ".max(80)");
not("zod schema: no client score/weight/profile fields", schema,
  "weight:", "score:", "profile:", "vector:", "rank:");

// ─── 3. Legacy preservation ──────────────────────────────────────────────────
has("legacy /feed/event route unchanged", verseController,
  'router.post("/feed/event", requireAuth, rateLimit("vevt", 60, 120), validate(feedEventSchema), attachVerseRuntimeContext, verseService.logFeedEvent);');
has("legacy /feed/seed-event route unchanged", verseController,
  'router.post("/feed/seed-event", requireAuth, rateLimit("vsevt", 60, 120), validate(seedAssetEventSchema), attachVerseRuntimeContext, verseService.logSeedAssetEvent);');
has("legacy feedEventSchema unchanged (still the narrow legacy shape)", feedEventSchema,
  "postId:", "eventType:", "verseType:", "dwellMs:");
not("legacy feedEventSchema not widened for signals", feedEventSchema,
  "targetType", "sessionId", "self_verse");

// ─── 4. Forbidden operations wall ────────────────────────────────────────────
for (const [name, src] of [["model", modelCode], ["service", serviceCode], ["controller", controllerCode]]) {
  not(`${name}: never writes legacy aesthetic tables`, src,
    '"verse_feed_events"', '"verse_feed_user_profiles"', '"verse_feed_post_features"',
    '"verse_feed_impressions"', '"verse_embedding_jobs"', '"verse_aesthetics_seed"',
    '"verse_seed_asset_features"');
  not(`${name}: no Phase 4B vector/cluster work`, src,
    "self_verse_target_features", "self_verse_media_clusters", "mediaFeatureService",
    "output_sink", "knn", "KNN", "embedding_model", "pgvector");
}
not("service: verse_type is never a learning key (code)", serviceCode, "verse_type", "versetype");
not("model: verse_type is never a learning key (code)", modelCode, ".eq(\"verse_type\"", ".eq(\"versetype\"");
has("model: graceful missing-table degradation", model,
  "SIGNAL_STORE_ABSENT", "isMissingTableError");
has("service: weights are server-owned + frozen", service,
  "SELF_VERSE_SIGNAL_WEIGHTS = Object.freeze");
has("service: suppression is viewer-scoped by construction", service,
  "suppression_summary", "suppressSelfVerseTargetForViewer");
has("service: backend-private profile is documented as unexposed", service,
  "BACKEND-PRIVATE");
not("routes/controller: no raw profile or event-log read endpoint", routes,
  "/profile", "/events", "/history");

// ─── 5. No adaptive copy in the new backend surface ─────────────────────────
const FORBIDDEN_COPY = [/for you/i, /personali[sz]/i, /learns from you/i, /tailored to you/i, /based on your taste/i];
for (const [name, src] of [["model", model], ["service", service], ["controller", controller], ["routes", routes]]) {
  assert(`${name}: no adaptive/personalized copy`, FORBIDDEN_COPY.every((rx) => !rx.test(src)));
}

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Self-verse signal foundation contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Self-verse signal foundation contract — ${passed}/${passed} passed`);
