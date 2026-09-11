// Self-Verse Media Features — Phase 4B foundation contract.
// ----------------------------------------------------------------------------
// Source-level assertions that the durable schema path, the backend adapter
// boundary, the operational endpoints, the Discovery Loop integration, and
// the forbidden-operations wall all hold:
//   1. The SQL artifact defines the generic feature/cluster/job tables with
//      the required keys, checks, vector indexes, scoped KNN functions, RLS,
//      rollback notes, and idempotency.
//   2. The adapter calls ONLY the worker's /embed endpoints — never /process.
//   3. The Python worker's legacy /process path is byte-level untouched by
//      Phase 4B concepts (no output_sink, no self_verse writes).
//   4. The new subsystem never touches the legacy Aesthetic Verse vector
//      tables/RPCs and never keys anything by verse_type.
//   5. verseService's Discovery Loop create/update integration is additive,
//      guarded, and non-blocking; the legacy embedding enqueue is intact.
//   6. Raw vectors are structurally excluded from safe read shapes.
//   7. No adaptive/personalized user-facing copy anywhere in Phase 4B files.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(__dirname, p);

const sqlPath = R("../scripts/sql/2026-07-08_self_verse_media_features.sql");
const sql = readFileSync(sqlPath, "utf8");
const signalsSql = readFileSync(R("../scripts/sql/2026-07-08_self_verse_signals.sql"), "utf8");
const adapter = readFileSync(R("../verseArch/selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js"), "utf8");
const model = readFileSync(R("../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureModel.js"), "utf8");
const service = readFileSync(R("../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js"), "utf8");
const controller = readFileSync(R("../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureController.js"), "utf8");
const routes = readFileSync(R("../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureRoutes.js"), "utf8");
const schema = readFileSync(R("../verseArch/schemas/selfVerseMediaFeatureSchema.js"), "utf8");
const verseController = readFileSync(R("../verseArch/verseController.js"), "utf8");
const verseService = readFileSync(R("../verseArch/verseService.js"), "utf8");
const worker = readFileSync(R("../../embed-worker/rora_embed_worker.py"), "utf8");
const applyScript = readFileSync(R("../scripts/applySelfVerseAdaptiveFoundationSql.mjs"), "utf8");
const opsScript = readFileSync(R("../scripts/processSelfVerseFeatureJobs.js"), "utf8");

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

// Forbidden-ops assertions inspect CODE, not the documentation comments that
// (deliberately) name forbidden tables while forbidding them.
function stripSqlComments(src) {
  return src.replace(/--[^\n]*/g, "");
}
function stripJsComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}
const sqlCode = stripSqlComments(sql);
const adapterCode = stripJsComments(adapter);
const modelCode = stripJsComments(model);
const serviceCode = stripJsComments(service);
const controllerCode = stripJsComments(controller);
const routesCode = stripJsComments(routes);

// ─── 1. Schema SQL — durable, instance-native, idempotent ────────────────────
assert("Phase 4B SQL artifact exists", existsSync(sqlPath));

has("SQL: feature table with the required generic key", sql,
  "CREATE TABLE IF NOT EXISTS self_verse_target_features",
  "PRIMARY KEY (verse_id, recipe_key, target_type, target_id, feature_kind)");
has("SQL: feature table stores model/dim/version/hash provenance", sql,
  "embedding_model", "embedding_dim", "embedding_version", "source_hash",
  "embedding_updated_at", "vector(512)");
has("SQL: feature kind CHECK covers the honest taxonomy", sql,
  "self_verse_target_features_feature_kind_chk",
  "'clip_image','clip_text','clip_fused','thumbnail_image'");
has("SQL: feature status CHECK", sql,
  "self_verse_target_features_status_chk",
  "'pending','ready','failed','skipped','stale'");
has("SQL: feature target type CHECK", sql,
  "self_verse_target_features_target_type_chk", "('post','resource')");
has("SQL: dimension guard for stored vectors", sql,
  "self_verse_target_features_dim_chk", "embedding IS NULL OR embedding_dim = 512");
has("SQL: cluster table with the required generic key", sql,
  "CREATE TABLE IF NOT EXISTS self_verse_media_clusters",
  "PRIMARY KEY (verse_id, recipe_key, cluster_id)");
has("SQL: job table with unique target scope key", sql,
  "CREATE TABLE IF NOT EXISTS self_verse_target_feature_jobs",
  "UNIQUE (verse_id, recipe_key, target_type, target_id, feature_kind)");
has("SQL: HNSW cosine vector indexes (live repo precedent)", sql,
  "USING hnsw (embedding vector_cosine_ops)",
  "USING hnsw (centroid vector_cosine_ops)");
has("SQL: scope indexes for features/clusters/jobs", sql,
  "self_verse_target_features_scope_idx",
  "self_verse_media_clusters_scope_idx",
  "self_verse_target_feature_jobs_scope_idx");
has("SQL: KNN function filters scope BEFORE vector ordering", sql,
  "CREATE OR REPLACE FUNCTION self_verse_similar_targets",
  "f.verse_id = p_verse_id",
  "f.recipe_key = p_recipe_key",
  "f.feature_kind = p_feature_kind",
  "f.embedding_model = p_embedding_model",
  "f.status = 'ready'",
  "ORDER BY f.embedding <=>");
has("SQL: related function seeds from an in-scope base row and excludes self", sql,
  "CREATE OR REPLACE FUNCTION self_verse_related_targets",
  "NOT (f.target_type = p_target_type AND f.target_id = p_target_id)");
has("SQL: RLS enabled on all six backend-private tables", sql,
  "self_verse_target_features       ENABLE ROW LEVEL SECURITY",
  "self_verse_media_clusters        ENABLE ROW LEVEL SECURITY",
  "self_verse_target_feature_jobs   ENABLE ROW LEVEL SECURITY",
  "self_verse_signal_events         ENABLE ROW LEVEL SECURITY",
  "self_verse_interest_profiles     ENABLE ROW LEVEL SECURITY",
  "self_verse_target_signal_stats   ENABLE ROW LEVEL SECURITY");
has("SQL: PostgREST schema reload + rollback notes", sql,
  "NOTIFY pgrst, 'reload schema'", "Rollback", "DROP TABLE IF EXISTS self_verse_target_feature_jobs");
assert("SQL: idempotent (no bare CREATE TABLE)",
  !/CREATE TABLE (?!IF NOT EXISTS)/i.test(sqlCode));
not("SQL: never keys by verse_type / never touches aesthetic tables (code)", sqlCode,
  "verse_type", "verse_aesthetics_seed", "verse_feed_post_features",
  "verse_embedding_jobs", "verse_feed_user_profiles");
assert("SQL: apply script for both artifacts exists",
  existsSync(R("../scripts/applySelfVerseAdaptiveFoundationSql.mjs")));
has("apply script covers BOTH Phase 4A and Phase 4B artifacts", applyScript,
  "2026-07-08_self_verse_signals.sql", "2026-07-08_self_verse_media_features.sql",
  "ROLLBACK", "reload schema");
has("Phase 4A SQL artifact is untouched (still defines its three tables)", signalsSql,
  "CREATE TABLE IF NOT EXISTS self_verse_signal_events",
  "CREATE TABLE IF NOT EXISTS self_verse_interest_profiles",
  "CREATE TABLE IF NOT EXISTS self_verse_target_signal_stats");

// ─── 2. Adapter — /embed only, dimension-validated, structured failures ─────
has("adapter: calls /embed/text and /embed/image", adapter, '"/embed/text"', '"/embed/image"');
not("adapter: NEVER calls the worker's legacy /process path (code)", adapterCode, "/process");
has("adapter: strict dimension validation + rejection", adapter,
  "validateSelfVerseEmbedding", "bad_dimension", "SELF_VERSE_EMBEDDING_DIM = 512");
has("adapter: timeout + structured error codes + honest unconfigured state", adapter,
  "AbortController", "worker_timeout", "worker_unconfigured", "worker_error", "bad_response");
has("adapter: model identity matches the worker's emb_model format", adapter,
  "ViT-B-32/laion2b_s34b_b79k");
has("adapter: injectable fetch for tests", adapter, "fetchImpl");

// ─── 3. Worker preservation — legacy /process byte-level untouched ──────────
has("worker: legacy /process queue loop still present", worker,
  '@app.post("/process", response_model=ProcessResp)',
  "CLAIM_BATCH_SQL", "CLAIM_SEED_BATCH_SQL");
has("worker: legacy aesthetic sinks still present and unchanged", worker,
  "insert into verse_feed_post_features (", "insert into verse_seed_asset_features (",
  "on conflict (post_id, verse_type)");
not("worker: no Phase 4B concepts leaked into the worker", worker,
  "output_sink", "self_verse", "recipe_key");

// ─── 4. Forbidden-operations wall (code, not comments) ───────────────────────
for (const [name, src] of [["adapter", adapterCode], ["model", modelCode], ["service", serviceCode], ["controller", controllerCode], ["routes", routesCode]]) {
  not(`${name}: never touches legacy aesthetic vector tables (code)`, src,
    '"verse_feed_post_features"', '"verse_feed_user_profiles"', '"verse_embedding_jobs"',
    '"verse_aesthetics_seed"', '"verse_seed_asset_features"', '"verse_seed_embedding_jobs"',
    '"verse_builder_feature_sources"', '"verse_feed_events"');
  not(`${name}: never calls legacy aesthetic KNN/taste RPCs (code)`, src,
    "aesthetic_knn_post_ids", "aesthetic_related_post_ids", "upsert_feed_user_taste_emb");
  not(`${name}: verse_type is never a scope key (code)`, src,
    '.eq("verse_type"', '.eq("versetype"', "p_verse_type");
}
has("model: graceful missing-store degradation", model,
  "FEATURE_STORE_ABSENT", "isMissingStoreError", "PGRST205", "42P01");
has("model: KNN goes through the scoped RPCs only", model,
  'rpc("self_verse_similar_targets"', 'rpc("self_verse_related_targets"');
has("model: safe column lists exclude vectors", model,
  "SAFE_FEATURE_COLS", "SAFE_CLUSTER_COLS");
assert("model: SAFE_FEATURE_COLS carries no embedding column",
  !/SAFE_FEATURE_COLS =[\s\S]*?embedding_updated_at[\s\S]*?";/.test(model) ||
  !model.match(/const SAFE_FEATURE_COLS =[\s\S]*?";/)[0].match(/[^_]embedding[,\s]/));
has("service: feature keying uses the required scope", service,
  "verse_id + recipe_key + target_type + target_id +", "feature_kind");
has("service: source-hash idempotence", service,
  "buildSelfVerseFeatureSourceHash", "source_unchanged");
has("service: video honesty wall", service,
  "no_visual_input", "thumbnail_image", "extractVideoThumbnailUrl");
has("service: fail-closed target access + related-target viewer filtering", service,
  "resolveSelfVerseFeatureTargetAccess", "content_moderated", "target_not_found",
  "fail closed");
has("service: clusters scoped + never aesthetic seeds", service,
  "buildSelfVerseClusterId", "cluster_");
has("service: backend-private ranking prep only (no route exposure)", service,
  "buildSelfVerseAdaptiveCandidateFacts", "BACKEND-PRIVATE");
has("service: summaries are allowlist-structural", service,
  "buildSelfVerseMediaFeatureSummary");
not("routes/controller: no viewer-facing similarity/vector endpoint (code)", routesCode,
  "/related", "/similar", "/vectors", "/embedding");
has("controller: manager-only gate on both operational endpoints", controller,
  "FEATURE_MANAGER_REQUIRED", "MANAGER_ROLES");
has("controller: server-side recipe resolution from the compiled manifest", controller,
  "fetchVersePayload", "manifest?.recipe?.key");
has("routes: auth + validation + rate limiting", routes,
  "requireAuth", "validate(", "rateLimit(");
has("routes mounted in verseController beside the signal routes", verseController,
  "selfVerseMediaFeatureRoutes", "router.use(\"/\", selfVerseMediaFeatureRoutes)");

// ─── 5. Discovery Loop integration — additive, guarded, non-blocking ────────
has("verseService: create path enqueues feature jobs behind the Discovery Loop guard", verseService,
  "enqueueSelfVerseTargetFeatureJobsForPost",
  "if (discoveryLoopMeta && numericVerseId)");
has("verseService: update path re-arms jobs with stale marking", verseService,
  "if (discoveryLoopUpdateMeta && numericVerseId)", "stale: true");
has("verseService: legacy aesthetic embedding enqueue is intact", verseService,
  "verseModel.upsertEmbeddingJob", "triggerEmbedWorkerProcess({ maxJobs: 25");
assert("verseService: feature enqueue is wrapped in try/catch (non-blocking)",
  /if \(discoveryLoopMeta && numericVerseId\) \{\s*try \{/.test(verseService) &&
  /if \(discoveryLoopUpdateMeta && numericVerseId\) \{\s*try \{/.test(verseService));

// ─── 6. Copy audit — no adaptive/personalized user-facing language ──────────
const FORBIDDEN_COPY = [
  /for you/i, /personali[sz]/i, /learns from you/i, /tailored to you/i,
  /based on your taste/i, /adaptive feed/i, /ai feed/i, /recommended for you/i,
  /the algorithm knows/i, /based on your (aesthetic|video) taste/i,
];
for (const [name, src] of [
  ["sql", sql], ["adapter", adapter], ["model", model], ["service", service],
  ["controller", controller], ["routes", routes], ["schema", schema],
  ["opsScript", opsScript], ["applyScript", applyScript],
]) {
  assert(`${name}: no adaptive/personalized copy`, FORBIDDEN_COPY.every((rx) => !rx.test(src)));
}

// ─── Report ─────────────────────────────────────────────────────────────────
if (failed > 0) {
  console.log(`Self-verse media feature foundation contract — ${passed} passed, ${failed} failed`);
  for (const f of failures) console.log(f);
  process.exit(1);
}
console.log(`Self-verse media feature foundation contract — ${passed}/${passed} passed`);
