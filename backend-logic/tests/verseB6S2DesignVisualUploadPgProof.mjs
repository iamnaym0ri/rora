// VERSE-B6S2 CP-09 (turn 14) — LG-ALL-design-02, the Verse search image: the
// UPLOAD / ADMISSION half on ONE disposable embedded PostgreSQL
// (tests/support/configCoreEphemeralPg.mjs: the repository's Config Core
// migration plus the Phase 3 chain). Never reads or writes production; no .env
// exists in this worktree, so shared/db.js's dotenv load reads nothing.
//
// The real handler POST /verses/:id/design/visuals (verseService
// .updateVerseDesignVisual) runs end to end on the lane production takes
// (authorityAwareWriters on, per live /health; the Verse made canonical by the
// production cutover, canonicalizeVerse):
//
//   upload    shared/mediaUpload.uploadToBucket → stagedMediaUpload: the REAL
//             reserve_media_upload_v1 / finish_media_upload_v1 (2026-09-10
//             staging) and register_media_upload_alias_v1 on this database.
//             STORAGE DOUBLE: supabaseAdmin.storage is an in-memory byte store
//             that records each object in storage.objects (bucket_id, name,
//             metadata.size), the row finish_media_upload_v1 checks, and a
//             private storage.buckets row (the private-origin check).
//   admit     verseSlotMediaAdmission.admitVerseVisual → the REAL MEDIA_SAFETY 01
//             media_admissions table with the 04 write guard, job and supersede
//             triggers (slot target check included).
//   screen    the worker's REAL database path (MEDIA_SAFETY 08):
//             media_safety_claim_jobs_v1 → media_safety_apply_automated_decision_v1,
//             which calls the REAL 07 media_safety_release_v1 /
//             media_safety_install_slot_v1 and writes the 06 outbox row. The
//             screening RESULT itself is supplied here (no classifier runs).
//   deliver   the REAL drainer (roraArch/services/mediaReleaseDrainer
//             .drainReleaseOutbox) over the REAL 06 claim / record-effect /
//             complete functions, with the REAL Verse handler
//             (mediaReleaseEffects) → applyReleasedVerseDesignVisual →
//             updateVerseAdminConfig → a Config Core revision. Only the realtime
//             emit and the CDN invalidation dispatch are recorders.
//
// Stubs (named): account_is_hidden and media_account_unavailable_v1 answer
// false; moderation_policy_versions / moderation_subject_state /
// moderation_media_jobs / moderation_events / child_safety_cases are minimal
// tables with the columns these functions use.
//
// The file reaches the handler through the route's REAL multer fileFilter
// (uploadVerseGeneration: the verseGeneration MIME set, and the upload attempt
// key from Idempotency-Key); only multipart parsing itself is skipped.
//
//   U1  owner upload of a search image: 202 pending; the stage reads back
//       stored with the stored bytes' digest, the owned object and its alias;
//       storage holds exactly those bytes; ONE admission (verse_visual,
//       '<verse>:browseAnimationUrl', checking) whose object and pending_target
//       name that upload; ONE screening job; the live config is unchanged
//   U1b the same request again with its Idempotency-Key (a lost answer): the
//       same stage, object and admission; no second storage write
//   U2  the owner's GET shows the live slot empty and the search slot pending
//   U3  refusals write nothing (no storage object, stage or admission): a
//       non-owner, an unknown slot, no file, a text file (the route's filter),
//       bytes that are not the PNG they claim, refuse_new mode
//   U4  the worker claims the job and releases it: released, delivery slot, the
//       canonical Verse not installed by the database (canonicalWriter), the
//       stage published, ONE outbox row, still no new config revision
//   U5  the drainer delivers it: a new Config Core revision whose config and
//       projection carry the search image; the GET shows it live and nothing
//       pending; the outbox row is done with its effects recorded
//   U6  a second drain claims nothing; the revision is unchanged
//   U7  a second image refused by screening: the live image stays, the GET
//       shows the refusal, no outbox row, its stage never published
//   U8  two uploads before screening: the first is superseded (its job
//       skipped), only the second is released and applied
//   U9  (the fix this proof exposed) the position plan accepts the GET's
//       projected URL as expectedUrl, refuses another image, and answers the
//       live image projected, never the storage origin
//
// Run: LD_LIBRARY_PATH=/tmp/b6-pglib node tests/verseB6S2DesignVisualUploadPgProof.mjs

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED = "1";
for (const key of ["VARIANT_REALTIME_INVALIDATION_ENABLED", "VARIANT_PHASE3_MAINTENANCE_ENABLED", "RORA_MEDIA_ADMISSION_MODE",
  "EMBED_WORKER_URL", "RORA_EMBED_WORKER_URL", "EMBED_WORKER_TOKEN", "EMBED_TOKEN", "AUTH_TOKEN", "SUPABASE_MEDIA_BUCKET",
  "RORA_PUBLIC_MEDIA_ORIGIN", "BASE_URL", "RORA_MEDIA_REFERENCE_SECRET_PREVIOUS", "SESSION_SECRET"]) delete process.env[key];
// The signed media-reference lane (/media/v1/o/<token>, alias registered).
process.env.PUBLIC_API_URL = "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET = "pgproof-media-reference-secret";

import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";
import pg from "pg";

// CP-05 readiness (turn 23): answers captured as fixtures; volatile values scrubbed.
const DESIGN_FIXTURES = [];
const designFixture = (name, route, note, resultState, res) => DESIGN_FIXTURES.push({ name, route, note, resultState, res });
const scrubVolatile = (value) => JSON.parse(JSON.stringify(value)
  .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g, "<time>")
  .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
  // A media reference embeds the object key (a random id) and its signature.
  .replace(/\/media\/v1\/o\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+((?:\.[a-z0-9]+)?)/g, "/media/v1/o/<media reference>$1")
  .replace(/"tr_[^"]*"/g, '"<trace id>"'));
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import sharp from "sharp";

const { supabase } = await import("../shared/db.js");
const { supabaseAdmin } = await import("../shared/supabaseAdmin.js");
const verseService = await import("../verseArch/verseService.js");
const { configCoreModel } = await import("../verseArch/configCore/configCoreModel.js");
const { configCoreService } = await import("../verseArch/configCore/configCoreService.js");
const { canonicalizeVerse } = await import("../verseArch/configCore/canonicalizeVerse.js");
const { compileVersePayload, validateCompiledPayload, resolveRecipeSelection } = await import("../verseArch/templateCompiler/index.cjs");
const { drainReleaseOutbox } = await import("../roraArch/services/mediaReleaseDrainer.js");
const { createVerseReleaseEffects, drainerHandlerFor } = await import("../verseArch/services/mediaReleaseEffects.js");
const { uploadVerseGeneration } = await import("../middlewares/multer.js");

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const MS01 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_01_media_admissions.sql");
const MS04 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_04_admission_holds.sql");
const MS06 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_06_release_outbox.sql");
const MS07 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_07_release.sql");
const MS08 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_08_automated_decision.sql");
const STAGING = read("../scripts/sql/2026-09-10_user_media_staging.sql");
const ALIASES = read("../scripts/sql/2026-09-10_media_upload_aliases.sql");
const LEGAL_MEDIA = read("../scripts/sql/2026-09-06_legal_media_authority.sql");
const LEGAL_REPAIRS = read("../scripts/sql/2026-09-07_legal_compatibility_repairs.sql");

function fnOf(src, name, { create = "CREATE OR REPLACE FUNCTION" } = {}) {
  const start = src.indexOf(`${create} public.${name}(`);
  if (start < 0) throw new Error(`no function ${name}`);
  const open = src.indexOf("$$", start);
  const end = src.indexOf("$$;", open + 2);
  return src.slice(start, end + 3);
}
const sliceStatement = (src, head) => {
  const at = src.indexOf(head);
  if (at < 0) throw new Error(`no statement ${head}`);
  return src.slice(at, src.indexOf(");", at) + 2);
};
const MEDIA_TRIGGERS = [...MS04.matchAll(/DROP TRIGGER IF EXISTS \w+ ON public\.(\w+);\nCREATE TRIGGER [^;]+;/g)]
  .filter((m) => m[1] === "media_admissions" || m[1] === "moderation_subject_state").map((m) => m[0]);

const MEDIA_SQL = [
  // Storage double's catalogue (Supabase storage schema: the two columns the functions read).
  `CREATE SCHEMA IF NOT EXISTS storage;
   CREATE TABLE storage.buckets (id text PRIMARY KEY, public boolean NOT NULL DEFAULT false);
   CREATE TABLE storage.objects (bucket_id text NOT NULL, name text NOT NULL, metadata jsonb, created_at timestamptz DEFAULT now(),
     PRIMARY KEY (bucket_id, name));
   INSERT INTO storage.buckets VALUES ('rora-media', false);
   CREATE TABLE public.rora (id bigint PRIMARY KEY);
   CREATE FUNCTION public.media_account_unavailable_v1(p_user bigint) RETURNS boolean LANGUAGE sql AS 'SELECT false';
   CREATE FUNCTION public.account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE sql AS 'SELECT false';`,
  sliceStatement(LEGAL_MEDIA, "CREATE TABLE IF NOT EXISTS public.owned_media_objects ("),
  LEGAL_REPAIRS.split("\n").find((line) => line.startsWith("ALTER TABLE public.owned_media_objects ADD COLUMN IF NOT EXISTS legacy_urls")),
  sliceStatement(STAGING, "CREATE TABLE public.media_upload_stages ("),
  fnOf(STAGING, "reserve_media_upload_v1", { create: "CREATE FUNCTION" }),
  fnOf(STAGING, "finish_media_upload_v1", { create: "CREATE FUNCTION" }),
  fnOf(ALIASES, "register_media_upload_alias_v1", { create: "CREATE FUNCTION" }),
  MS01,
  `CREATE TABLE public.moderation_policy_versions (id uuid PRIMARY KEY, version int, is_active boolean NOT NULL DEFAULT false,
     activated_at timestamptz, created_at timestamptz DEFAULT now(), policy_config jsonb DEFAULT '{}');
   CREATE TABLE public.moderation_subject_state (id bigserial PRIMARY KEY, subject_type text NOT NULL, subject_id text NOT NULL,
     origin_architecture text, verse_type text, owner_user_id bigint, owner_subaccount_id bigint, visibility_state text NOT NULL,
     decision_state text NOT NULL, reason_codes jsonb DEFAULT '[]', metadata jsonb DEFAULT '{}', actioned_by uuid, policy_version uuid,
     updated_at timestamptz DEFAULT now(), UNIQUE (subject_type, subject_id));
   CREATE TABLE public.moderation_media_jobs (id bigserial PRIMARY KEY, subject_type text, subject_id text, media_url text, media_type text,
     verse_type text, channel_key text, user_id bigint, subaccount_id bigint, status text, available_at timestamptz, attempts int DEFAULT 0,
     claimed_by text, claimed_at timestamptz, last_error text, updated_at timestamptz DEFAULT now(), result jsonb, admission_id uuid,
     UNIQUE (subject_type, subject_id, media_url));
   CREATE TABLE public.moderation_events (id bigserial PRIMARY KEY, subject_type text, subject_id text, event_type text, actor_type text,
     actor_id text, previous_state jsonb, new_state jsonb, reason_codes jsonb, session_id text, policy_version uuid);
   CREATE TABLE public.child_safety_cases (subject_type text, subject_id text, state text);`,
  MS06,
  ...["media_safety_slot_target_check_v1", "media_safety_admission_job_v1", "media_safety_admission_supersede_v1",
    "media_safety_admission_write_guard_v1", "media_safety_release_guard_v1"].map((name) => fnOf(MS04, name)),
  ...["media_safety_restricted_subject_v1", "media_safety_admission_restricted_v1", "media_safety_assessment_releasable_v1",
    "media_safety_jsonb_set_path_v1", "media_safety_install_slot_v1", "media_safety_release_v1"].map((name) => fnOf(MS07, name)),
  ...["media_safety_active_policy_v1", "media_safety_sync_envelope_v1", "media_safety_claim_jobs_v1", "media_safety_fail_job_v1",
    "media_safety_apply_automated_decision_v1"].map((name) => fnOf(MS08, name)),
  ...MEDIA_TRIGGERS,
];

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const OWNER = 7, OTHER = 8;
const HUB = 91;
const SEARCH_FIELD = "browseAnimationUrl";
const SUBJECT = `${HUB}:${SEARCH_FIELD}`;
const POLICY = "5e1f0c2a-7b3d-4e8f-9a01-23456789abcd";
const WORKER = "pgproof-media-worker";
const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const png = (r, g, b) => sharp({ create: { width: 4, height: 4, channels: 3, background: { r, g, b } } }).png().toBuffer();

async function call(handler, { user, params = {}, body = {}, file, method = "POST" }) {
  const req = { user: user ? { id: user } : undefined, params, body, query: {}, file, headers: {}, get: () => undefined, session: null, method };
  return await new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, locals: {}, headers: {},
      status(code) { this.statusCode = code; return this; },
      set(k, v) { this.headers[k] = v; return this; },
      setHeader(k, v) { this.headers[k] = v; },
      json(b) { resolve({ status: this.statusCode, body: b }); return this; },
      send(b) { resolve({ status: this.statusCode, body: b }); return this; },
      end() { resolve({ status: this.statusCode, body: null }); return this; },
    };
    Promise.resolve(handler(req, res, (err) => (err ? reject(err) : resolve({ status: "next" })))).catch(reject);
  });
}

function builderConfigFor(archetype, recipe, name, slug) {
  const r = resolveRecipeSelection({ archetype, recipe });
  return {
    tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name, slug,
    archetype: r.resolved.archetype, recipe: r.resolved.recipe, variant: r.resolved.variant, mode: r.resolved.mode, recipeStarter: r.resolved.starter,
  };
}

const harness = await startConfigCorePg({ applyPhase3: true });
const client = harness.admin;
const log = [];
let rest;
const bytesStore = new Map();
const storageOps = [];
const emitted = [];
try {
  await client.query(`
    ALTER TABLE verses ADD COLUMN IF NOT EXISTS governance jsonb, ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
      ADD COLUMN IF NOT EXISTS updated_at timestamptz;
    CREATE TABLE IF NOT EXISTS verse_owner_audit_events (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, actor_user_id bigint, actor_subaccount_id bigint,
      action_type text NOT NULL, target_type text, target_id text, summary text, before_state jsonb, after_state jsonb, impact jsonb,
      metadata jsonb NOT NULL DEFAULT '{}', trace_id text, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS verse_chat_rooms (id bigserial PRIMARY KEY, verse_id bigint, name text, status text DEFAULT 'active', recipe_origin_key text, recipe_origin_kind text);
    CREATE TABLE IF NOT EXISTS verse_chat_channels (id bigserial PRIMARY KEY, verse_id bigint, room_id bigint, slug text, status text DEFAULT 'active', recipe_origin_key text, recipe_origin_kind text);
  `);
  for (const sql of MEDIA_SQL) await client.query(sql);
  await client.query("INSERT INTO rora VALUES ($1), ($2)", [OWNER, OTHER]);
  await client.query(`INSERT INTO moderation_policy_versions (id, version, is_active, activated_at, policy_config)
    VALUES ($1, 1, true, now(), '{"mediaSafety":{"mappingVersion":"pgproof-map-1"}}')`, [POLICY]);

  rest = new pg.Client({ ...harness.connConfig,
    types: { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) } });
  await rest.connect();
  const db = createPgRestSubset(rest, { log });
  supabase.from = (table) => db.from(table);
  supabase.rpc = (name, args) => db.rpc(name, args);
  supabaseAdmin.from = (table) => db.from(table);
  supabaseAdmin.rpc = (name, args) => db.rpc(name, args);
  // The storage double: bytes in memory, each object recorded in storage.objects.
  Object.defineProperty(supabaseAdmin, "storage", { configurable: true, value: {
    async getBucket(id) {
      const row = (await rest.query("SELECT id, public FROM storage.buckets WHERE id = $1", [id])).rows[0];
      return row ? { data: row, error: null } : { data: null, error: { message: "Bucket not found", statusCode: "404" } };
    },
    from(bucket) {
      return {
        async upload(name, buffer, { contentType } = {}) {
          storageOps.push({ op: "upload", bucket, name });
          if (bytesStore.has(`${bucket}/${name}`)) return { data: null, error: { message: "The resource already exists", statusCode: "409" } };
          bytesStore.set(`${bucket}/${name}`, Buffer.from(buffer));
          await rest.query("INSERT INTO storage.objects (bucket_id, name, metadata) VALUES ($1, $2, $3::jsonb)",
            [bucket, name, JSON.stringify({ size: buffer.length, mimetype: contentType || null })]);
          return { data: { path: name }, error: null };
        },
        async download(name) {
          const bytes = bytesStore.get(`${bucket}/${name}`);
          return bytes ? { data: new Blob([bytes]), error: null } : { data: null, error: { message: "Object not found", statusCode: "404" } };
        },
      };
    },
  } });

  const builder = builderConfigFor("chat_community", "channel_hub", "Night Market", "night-market");
  const compiled = compileVersePayload("aesthetic_club", builder, { verseId: HUB });
  const validated = validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!compiled.valid || !validated.valid) throw new Error("seed compile failed");
  await client.query(`INSERT INTO verses (verse_id, owner_user_id, slug, template_key, status, visibility, builder_config, compiled_payload, payload_version)
    VALUES ($1, $2, 'night-market', 'aesthetic_club', 'active', 'public', $3::jsonb, $4::jsonb, 1)`, [HUB, OWNER, JSON.stringify(builder), JSON.stringify(validated.payload)]);
  const r = resolveRecipeSelection({ archetype: "chat_community", recipe: "channel_hub" }).resolved;
  await client.query(`INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, status)
    VALUES ($1, $2, $3, $4, $5, $6, 'active')`, [HUB, r.archetype, r.recipe, r.variant, r.mode, r.starter]);
  const seeded = await canonicalizeVerse({ service: configCoreService, model: configCoreModel, verseId: HUB, actorId: OWNER });

  const q = async (sql, params = []) => (await client.query(sql, params)).rows;
  const state = async () => (await q(`SELECT c.config_authority, c.config_revision, c.config, v.builder_config, v.compiled_payload, v.payload_version
      FROM verses v LEFT JOIN verse_configs c ON c.verse_id = v.verse_id WHERE v.verse_id = $1`, [HUB]))[0];
  const counts = async () => (await q(`SELECT (SELECT count(*) FROM storage.objects)::int AS objects, (SELECT count(*) FROM media_upload_stages)::int AS stages,
      (SELECT count(*) FROM media_admissions)::int AS admissions, (SELECT count(*) FROM moderation_media_jobs)::int AS jobs,
      (SELECT count(*) FROM media_safety_release_outbox)::int AS outbox`))[0];
  const findPaths = (obj, needle, prefix = "") => Object.entries(obj || {}).flatMap(([k, v]) => v && typeof v === "object" ? findPaths(v, needle, `${prefix}${k}.`) : (v === needle ? [`${prefix}${k}`] : []));
  const settle = () => new Promise((resolve) => setTimeout(resolve, 300)); // owner audit is fire-and-forget
  const upload = (user, file, slot = "search") => call(verseService.updateVerseDesignVisual, { user, params: { id: String(HUB) }, body: { slot }, file });
  // The route's own fileFilter decides the type and stamps the attempt key, as multer does before the handler.
  const viaFilter = (mimetype, originalname, key) => new Promise((resolve) => {
    const req = { get: (name) => (/^idempotency-key$/i.test(name) ? key : undefined) };
    const file = { fieldname: "image", mimetype, originalname };
    uploadVerseGeneration.fileFilter(req, file, (err, ok) => resolve({ err, ok, file }));
  });
  const fileOf = async (buffer, mimetype = "image/png", originalname = "search.png", key = undefined) => {
    const { err, ok, file } = await viaFilter(mimetype, originalname, key);
    if (err || !ok) throw Object.assign(new Error("refused by the route's file filter"), { cause: err });
    return { ...file, buffer, size: buffer.length };
  };
  const visuals = () => call(verseService.getVerseDesignVisuals, { user: OWNER, params: { id: String(HUB) }, method: "GET" });
  const releaseEffects = new Map([["verse_visual", drainerHandlerFor(createVerseReleaseEffects({
    db: supabase,
    emitVerseConfigInvalidated: async (args) => { emitted.push({ kind: "verse_config", ...args }); },
    dispatchMediaInvalidation: async () => { emitted.push({ kind: "media_invalidation" }); },
  }))]]);
  const drain = () => drainReleaseOutbox({ db: supabase, owner: "pgproof-drainer", effects: releaseEffects });

  // The worker's database path: claim, then a screening result for the claimed job.
  async function screen(admissionId, action) {
    const claimed = (await q("SELECT media_safety_claim_jobs_v1($1, 10) AS job", [WORKER])).map((row) => row.job);
    const job = claimed.find((entry) => entry.admissionId === admissionId);
    if (!job) return { claimed, outcome: null };
    const caps = job.requiredCapabilities || [];
    const result = {
      schema: "rora.media-safety.v1",
      subject: { type: job.subjectType, id: job.subjectId, revision: job.revision },
      objects: (job.objects || []).map((object) => ({ sha256: object.sha256 })),
      policy: { versionId: POLICY, mappingVersion: "pgproof-map-1" },
      capabilities: Object.fromEntries(caps.map((cap) => [cap, { status: "completed", outcome: action === "release" ? "pass" : "fail" }])),
      suitability: action === "release" ? { verdict: "pass", reasonCodes: [] } : { verdict: "fail", reasonCodes: ["graphic_violence"] },
      decision: { action, complete: true },
    };
    const outcome = (await q("SELECT media_safety_apply_automated_decision_v1($1, $2, $3, $4, $5, $6, $7::jsonb) AS r",
      [job.jobId, WORKER, job.attempt, job.admissionId, job.revision, POLICY, JSON.stringify(result)]))[0].r;
    return { claimed, job, outcome };
  }

  const s0 = await state();
  check("seed: the Hub Verse is canonical by the production cutover (revision 1), with no search image",
    s0?.config_authority === "canonical" && Number(s0?.config_revision) === 1 && !s0?.config?.builderSurface?.showcase?.[SEARCH_FIELD],
    JSON.stringify({ result: seeded.result, reason: seeded.reason, authority: s0?.config_authority }));

  // U1 — the owner uploads a search image.
  const imageA = await png(240, 90, 30);
  const fileA = await fileOf(imageA, "image/png", "search.png", "pgproof-search-a-0001");
  const up = await upload(OWNER, fileA);
  const storedA = [...bytesStore.entries()];
  const stagesA = await q("SELECT * FROM media_upload_stages");
  const objectsA = await q("SELECT * FROM owned_media_objects");
  const admissionsA = await q("SELECT * FROM media_admissions ORDER BY admitted_at");
  const jobsA = await q("SELECT * FROM moderation_media_jobs");
  const sA = await state();
  const stage = stagesA[0];
  const object = objectsA[0];
  const admission = admissionsA[0];
  const target = admission?.pending_target || {};
  check("U1 the real handler answers 202 pending for the search slot, with the owner's checking view",
    up.status === 202 && up.body?.pending === true && up.body?.slot === "search" && up.body?._moderation?.admission?.state === "checking",
    JSON.stringify({ status: up.status, body: up.body }));
  check("U1 storage holds exactly one object: the stored bytes, under verse/<id>/design/search/, recorded in storage.objects with their size",
    storedA.length === 1 && storedA[0][0].startsWith(`rora-media/verse/${HUB}/design/search/`)
      && Number((await q("SELECT (metadata->>'size')::int AS size FROM storage.objects"))[0]?.size) === storedA[0][1].length,
    JSON.stringify(storedA.map(([key, bytes]) => ({ key, size: bytes.length }))));
  check("U1 the stage reads back stored (finish_media_upload_v1 ran) with the stored bytes' digest, the owner and the owned object",
    stagesA.length === 1 && stage.status === "stored" && stage.sha256 === sha(storedA[0][1]) && Number(stage.owner_user_id) === OWNER
      && stage.object_id === object?.id && `rora-media/${stage.object_key}` === storedA[0][0],
    JSON.stringify({ status: stage?.status, owner: stage?.owner_user_id, objects: objectsA.length }));
  check("U1 the owned object reads back with the owner and the projected URL registered as its alias (register_media_upload_alias_v1)",
    objectsA.length === 1 && Number(object.owner_user_id) === OWNER && object.audience === "owner"
      && Array.isArray(object.legacy_urls) && object.legacy_urls.length === 1 && /^https:\/\/api\.rora\.test\/media\/v1\/o\//.test(object.legacy_urls[0]),
    JSON.stringify({ audience: object?.audience, aliases: object?.legacy_urls }));
  check("U1 ONE admission: verse_visual '<verse>:browseAnimationUrl', checking, origin api, its object = the stage (id, key, digest), capabilities named",
    admissionsA.length === 1 && admission.subject_type === "verse_visual" && admission.subject_id === SUBJECT && admission.state === "checking"
      && admission.origin === "api" && Number(admission.owner_user_id) === OWNER && admission.required_capabilities.length > 0
      && admission.objects?.[0]?.objectId === stage.object_id && admission.objects?.[0]?.objectKey === stage.object_key
      && admission.objects?.[0]?.sha256 === stage.sha256,
    JSON.stringify({ state: admission?.state, capabilities: admission?.required_capabilities, objects: admission?.objects }));
  // Release 2.2.19g (brief B7, Verse 318): the service stores the upload's REGISTERED alias (its legacy_urls
  // entry), as Main's profile admission does. The canonical storage form, stored before, is never in legacy_urls
  // and in production names the private http gateway, so the byte authority bound nothing and every other
  // viewer got 404. `canonicalA` stays for the Move checks below, which compare canonically.
  const canonicalA = `${process.env.SUPABASE_URL}/storage/v1/object/public/rora-media/${stage.object_key}`;
  check("U1 its pending_target names the Verse's showcase.browseAnimationUrl: the upload's registered alias, no previous value",
    target.table === "verses" && Number(target.key?.verse_id) === HUB && JSON.stringify(target.path) === JSON.stringify(["showcase", SEARCH_FIELD])
      && target.value === object.legacy_urls[0] && target.previousValue === null,
    JSON.stringify(target));
  check("U1 ONE screening job (admission_job trigger), pending; the live config is unchanged (revision 1, no search image)",
    jobsA.length === 1 && jobsA[0].status === "pending" && jobsA[0].admission_id === admission.id
      && Number(sA?.config_revision) === 1 && !sA?.config?.builderSurface?.showcase?.[SEARCH_FIELD],
    JSON.stringify({ jobs: jobsA.map((j) => j.status), revision: sA?.config_revision }));
  const urlA = target.value;

  // U1b — the same request again with its Idempotency-Key (the answer was lost).
  const opsBeforeResend = storageOps.length;
  const resend = await upload(OWNER, await fileOf(imageA, "image/png", "search.png", "pgproof-search-a-0001"));
  const afterResend = await counts();
  const aliasesAfter = (await q("SELECT legacy_urls FROM owned_media_objects WHERE id = $1", [object.id]))[0]?.legacy_urls;
  check("U1b the resend answers 202 with the same admission; no second storage write; one stage, object, admission and job; the alias once",
    resend.status === 202 && storageOps.length === opsBeforeResend && afterResend.objects === 1 && afterResend.stages === 1
      && afterResend.admissions === 1 && afterResend.jobs === 1 && (await q("SELECT count(*)::int n FROM owned_media_objects"))[0].n === 1
      && aliasesAfter?.length === 1,
    JSON.stringify({ status: resend.status, counts: afterResend, storageCalls: storageOps.length - opsBeforeResend, aliases: aliasesAfter?.length }));

  // U2 — the owner's view while it is checked.
  const viewChecking = await visuals();
  designFixture("design.visuals.upload.pending", "POST /verses/:id/design/visuals", "The owner uploads a search image: 202, stored and being checked; nothing is live yet.", "pending_review", up);
  designFixture("design.visuals.read.checking", "GET /verses/:id/design/visuals", "The owner's view while the upload is checked: the live slot is unchanged, the slot shows pending.", "confirmed", viewChecking);
  check("U2 the owner's GET: the live search slot is still empty and the search slot shows pending (checking)",
    viewChecking.status === 200 && viewChecking.body?.showcase?.browseAnimationUrl === null
      && viewChecking.body?.pending?.search?.admission?.state === "checking",
    JSON.stringify(viewChecking.body?.pending));

  // U3 — refusals write nothing.
  const before = await counts();
  const opsBefore = storageOps.length;
  const stranger = await upload(OTHER, await fileOf(await png(10, 10, 10)));
  const badSlot = await upload(OWNER, await fileOf(await png(10, 10, 11)), "banner");
  const noFile = await upload(OWNER, undefined);
  const textFilter = await viaFilter("text/plain", "notes.txt");
  const mislabelled = await upload(OWNER, await fileOf(Buffer.from("these bytes are not a PNG image at all"), "image/png", "fake.png"));
  process.env.RORA_MEDIA_ADMISSION_MODE = "refuse_new";
  const paused = await upload(OWNER, await fileOf(await png(10, 10, 12)));
  delete process.env.RORA_MEDIA_ADMISSION_MODE;
  const after = await counts();
  designFixture("design.visuals.refused.permission", "POST /verses/:id/design/visuals", "A non-owner uploads: owner only; nothing written.", "refused_permission", stranger);
  designFixture("design.visuals.refused.paused", "POST /verses/:id/design/visuals", "Uploads paused by the operator (refuse_new): nothing written; try later.", "unavailable", paused);
  check("U3 a non-owner: 403 NOT_VERSE_OWNER", stranger.status === 403 && stranger.body?.code === "NOT_VERSE_OWNER", JSON.stringify(stranger.body));
  check("U3 an unknown slot: 400 INVALID_VISUAL_SLOT; no file: 400 IMAGE_REQUIRED",
    badSlot.status === 400 && badSlot.body?.code === "INVALID_VISUAL_SLOT" && noFile.status === 400 && noFile.body?.code === "IMAGE_REQUIRED",
    JSON.stringify({ badSlot: badSlot.body?.code, noFile: noFile.body?.code }));
  check("U3 a text file is refused by the route's file filter before the handler (no file accepted)",
    Boolean(textFilter.err) && !textFilter.ok, JSON.stringify({ code: textFilter.err?.code, status: textFilter.err?.status, message: textFilter.err?.message }));
  check("U3 bytes that are not the PNG they claim: 400 invalid_media_bytes; refuse_new mode: 503 media_uploads_paused",
    mislabelled.status === 400 && mislabelled.body?.code === "invalid_media_bytes" && paused.status === 503 && paused.body?.code === "media_uploads_paused",
    JSON.stringify({ mislabelled: [mislabelled.status, mislabelled.body?.code], paused: [paused.status, paused.body?.code] }));
  check("U3 none of the refusals wrote anything: no storage call, no storage object, stage, admission or job",
    storageOps.length === opsBefore && JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ before, after, storageCalls: storageOps.length - opsBefore }));

  // U4 — the worker screens it and the database releases it.
  const screened = await screen(admission.id, "release");
  const relA = (await q("SELECT * FROM media_admissions WHERE id = $1", [admission.id]))[0];
  const outboxA = await q("SELECT * FROM media_safety_release_outbox WHERE admission_id = $1", [admission.id]);
  const sB = await state();
  check("U4 the worker claims the one job and its result releases the admission: outcome released, delivery slot, applied by the release function",
    screened.claimed.length === 1 && screened.outcome?.outcome === "released" && screened.outcome?.delivery === "slot" && screened.outcome?.action === "release"
      && relA?.state === "released" && relA?.released_at && relA?.assessment?.decision?.action === "release",
    JSON.stringify(screened.outcome));
  check("U4 the canonical Verse is not installed by the database (installed false, canonicalWriter true); the stage is published",
    screened.outcome?.slot?.installed === false && screened.outcome?.slot?.canonicalWriter === true && screened.outcome?.slot?.stagesPublished === 1
      && (await q("SELECT status FROM media_upload_stages WHERE id = $1", [stage.id]))[0]?.status === "published",
    JSON.stringify(screened.outcome?.slot));
  check("U4 ONE outbox row (verse_visual, slot), undelivered; one 'cleared' event; the config is still revision 1",
    outboxA.length === 1 && outboxA[0].subject_type === "verse_visual" && outboxA[0].delivery === "slot" && outboxA[0].done_at === null
      && (await q("SELECT count(*)::int n FROM moderation_events WHERE subject_id = $1 AND event_type = 'cleared'", [SUBJECT]))[0].n === 1
      && Number(sB?.config_revision) === 1,
    JSON.stringify({ outbox: outboxA.map((o) => [o.subject_type, o.delivery, o.done_at]), revision: sB?.config_revision }));

  // U5 — the drainer delivers it through the canonical writer.
  const drained = await drain();
  await settle();
  const sC = await state();
  const doneA = (await q("SELECT * FROM media_safety_release_outbox WHERE admission_id = $1", [admission.id]))[0];
  const viewLive = await visuals();
  check("U5 the real drainer claims and completes the row: a new Config Core revision whose config carries the search image",
    drained.claimed === 1 && drained.done === 1 && drained.failed === 0 && Number(sC?.config_revision) === 2
      && sC?.config?.builderSurface?.showcase?.[SEARCH_FIELD] === urlA,
    JSON.stringify({ drained, revision: sC?.config_revision, live: sC?.config?.builderSurface?.showcase?.[SEARCH_FIELD] }));
  check("U5 the projection carries it; the frozen builder_config column is not written",
    findPaths(sC?.compiled_payload, urlA).length > 0 && !JSON.stringify(sC?.builder_config || {}).includes(urlA),
    JSON.stringify(findPaths(sC?.compiled_payload, urlA)));
  check("U5 the outbox row is done with its effects recorded (apply, config invalidation, media invalidation)",
    doneA?.done_at !== null && Boolean(doneA?.effects?.verse_visual_apply) && Boolean(doneA?.effects?.verse_config_invalidated)
      && Boolean(doneA?.effects?.media_invalidation) && emitted.some((e) => e.kind === "verse_config" && Number(e.verseId) === HUB),
    JSON.stringify({ effects: doneA?.effects, emitted }));
  const aliasA = object.legacy_urls[0];
  check("U5 the owner's GET shows the image live (as the approved media path: the upload's own /media/v1/o/ URL, never the storage origin) and nothing pending",
    viewLive.status === 200 && viewLive.body?.showcase?.browseAnimationUrl === aliasA && !String(viewLive.body?.showcase?.browseAnimationUrl).includes("/storage/v1/")
      && viewLive.body?.pending?.search === null,
    JSON.stringify({ live: viewLive.body?.showcase?.browseAnimationUrl, pending: viewLive.body?.pending?.search }));

  designFixture("design.visuals.read.live", "GET /verses/:id/design/visuals", "After release: the image is live on the approved media path; nothing pending.", "confirmed", viewLive);
  // U6 — a second drain (a later tick or another instance) has nothing to do.
  const again = await drain();
  check("U6 a second drain claims nothing; the revision is unchanged", again.claimed === 0 && Number((await state())?.config_revision) === 2,
    JSON.stringify(again));

  // U7 — a second image refused by screening.
  const upB = await upload(OWNER, await fileOf(await png(20, 200, 120), "image/png", "search-b.png"));
  const admB = (await q("SELECT * FROM media_admissions WHERE subject_id = $1 AND state = 'checking'", [SUBJECT]))[0];
  check("U7 a second upload is admitted with the live image as its previous value", upB.status === 202 && admB?.pending_target?.previousValue === urlA
    && admB?.pending_target?.value !== urlA, JSON.stringify({ status: upB.status, previous: admB?.pending_target?.previousValue }));
  const refusedB = await screen(admB.id, "refuse");
  const drainedB = await drain();
  const sD = await state();
  const viewRefused = await visuals();
  const stageB = (await q("SELECT status FROM media_upload_stages WHERE object_key = $1", [admB.objects[0].objectKey]))[0];
  check("U7 screening refuses it: refused, no outbox row, nothing drained, the stage never published",
    refusedB.outcome?.outcome === "refused" && (await q("SELECT state FROM media_admissions WHERE id = $1", [admB.id]))[0].state === "refused"
      && (await q("SELECT count(*)::int n FROM media_safety_release_outbox WHERE admission_id = $1", [admB.id]))[0].n === 0
      && drainedB.claimed === 0 && stageB?.status === "stored",
    JSON.stringify({ outcome: refusedB.outcome, stage: stageB?.status, drained: drainedB }));
  designFixture("design.visuals.read.refused", "GET /verses/:id/design/visuals", "A later upload refused by screening: the live image stays; the slot shows the refusal and its reason.", "confirmed", viewRefused);
  check("U7 the live image stays (revision 2); the owner's GET shows the refusal with its reason",
    Number(sD?.config_revision) === 2 && sD?.config?.builderSurface?.showcase?.[SEARCH_FIELD] === urlA
      && viewRefused.body?.showcase?.browseAnimationUrl === aliasA && viewRefused.body?.pending?.search?.admission?.state === "refused"
      && viewRefused.body?.pending?.search?.admission?.reasonCode === "graphic_violence",
    JSON.stringify(viewRefused.body?.pending?.search));

  // U8 — two uploads before screening: only the newer one is released.
  const upC = await upload(OWNER, await fileOf(await png(90, 30, 200), "image/png", "search-c.png"));
  const admC = (await q("SELECT * FROM media_admissions WHERE subject_id = $1 AND state = 'checking'", [SUBJECT]))[0];
  const upD = await upload(OWNER, await fileOf(await png(200, 30, 90), "image/png", "search-d.png"));
  const open = await q("SELECT id, state FROM media_admissions WHERE subject_id = $1 AND id <> ALL($2::uuid[]) ORDER BY admitted_at", [SUBJECT, [admission.id, admB.id]]);
  const admD = open.find((row) => row.id !== admC.id);
  check("U8 the newer upload supersedes the older open one (supersede trigger)", upC.status === 202 && upD.status === 202
    && open.length === 2 && open.find((row) => row.id === admC.id)?.state === "superseded" && admD?.state === "checking",
    JSON.stringify(open));
  const screenedD = await screen(admD.id, "release");
  const jobC = (await q("SELECT status FROM moderation_media_jobs WHERE admission_id = $1", [admC.id]))[0];
  const drainedD = await drain();
  await settle();
  const sE = await state();
  const urlD = (await q("SELECT pending_target->>'value' AS v FROM media_admissions WHERE id = $1", [admD.id]))[0].v;
  check("U8 the worker releases only the newer one; the superseded one's job is skipped",
    screenedD.outcome?.outcome === "released" && screenedD.claimed.length === 1 && jobC?.status === "skipped",
    JSON.stringify({ claimed: screenedD.claimed.map((j) => j.admissionId === admD.id ? "D" : "other"), jobC: jobC?.status }));
  check("U8 the drainer applies it: revision 3 carries the newer image; the refused and superseded images never went live",
    drainedD.done === 1 && Number(sE?.config_revision) === 3 && sE?.config?.builderSurface?.showcase?.[SEARCH_FIELD] === urlD
      && urlD !== urlA && !JSON.stringify(sE?.config || {}).includes(admB.pending_target.value)
      && !JSON.stringify(sE?.config || {}).includes(admC.pending_target.value),
    JSON.stringify({ revision: sE?.config_revision, drainedD }));

  // U9 — the Move control's guard against the GET's (projected) form.
  const heroCanonical = canonicalA.replace("/design/search/", "/design/hero/");
  const heroProjected = (await import("../mediaArch/mediaProjection.js")).projectMediaUrl(heroCanonical);
  const live = { heroImageUrl: heroCanonical, heroImagePosition: "50% 50%" };
  const sameImage = verseService.planVerseDesignVisualPosition({ slotKey: "hero", imagePosition: "20% 80%", expectedUrl: heroProjected, currentShowcase: live });
  const otherImage = verseService.planVerseDesignVisualPosition({ slotKey: "hero", imagePosition: "20% 80%", expectedUrl: aliasA, currentShowcase: live });
  // Release 2.2.19g: a live value stored as an alias (every upload from now on, and every Resource) is the same
  // image as its projected or canonical form.
  const aliasLive = { heroImageUrl: aliasA, heroImagePosition: "50% 50%" };
  const aliasSame = verseService.planVerseDesignVisualPosition({ slotKey: "hero", imagePosition: "30% 30%", expectedUrl: aliasA, currentShowcase: aliasLive });
  const aliasCanonical = verseService.planVerseDesignVisualPosition({ slotKey: "hero", imagePosition: "30% 30%", expectedUrl: canonicalA, currentShowcase: aliasLive });
  check("U9b an alias-stored live image is positioned when the panel names it in alias or canonical form",
    aliasSame.ok === true && aliasCanonical.ok === true, JSON.stringify({ aliasSame: aliasSame.code || aliasSame.ok, aliasCanonical: aliasCanonical.code || aliasCanonical.ok }));
  check("U9 the position plan accepts the projected live URL, refuses another image (409 VISUAL_SLOT_CHANGED) and answers the live image projected",
    heroProjected !== heroCanonical && sameImage.ok === true && sameImage.position === "20.0% 80.0%"
      && otherImage.ok === false && otherImage.code === "VISUAL_SLOT_CHANGED" && otherImage.currentUrl === heroProjected,
    JSON.stringify({ sameImage: sameImage.ok, other: [otherImage.code, otherImage.currentUrl === heroProjected] }));
  // CP-05 readiness (turn 23): the captured answers as contract fixtures (C6-S2-DESIGN-VISUALS).
  const fixtureDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../shared/contracts/verseCommandPanel/v1/fixtures");
  const drift = [];
  for (const { name, route, note, resultState, res } of DESIGN_FIXTURES) {
    const text = `${JSON.stringify(scrubVolatile({ contract: "C6-S2-DESIGN-VISUALS", route, case: note, resultState, status: res.status, body: res.body }), null, 2)}\n`;
    const file = path.join(fixtureDir, `${name}.json`);
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text) drift.push(name);
  }
  check(`UF the ${DESIGN_FIXTURES.length} design-visual fixtures equal the real handler's answers on this database`, DESIGN_FIXTURES.length === 6 && drift.length === 0, drift.join(", "));
} catch (error) {
  check("proof ran to the end", false, error?.stack || String(error));
} finally {
  await harness.admin.end().catch(() => {});
  if (typeof rest !== "undefined") await rest.end().catch(() => {});
  await harness.stop?.();
}

for (const r of results) process.stdout.write(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `\n     ${r.detail}` : ""}\n`);
const failed = results.filter((r) => !r.ok).length;
process.stdout.write(`Design visual upload/admission PostgreSQL proof: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
