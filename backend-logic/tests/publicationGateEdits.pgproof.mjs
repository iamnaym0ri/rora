/**
 * Phase 8B follow-up: post edits through the publication gate, on the real stack.
 *
 *   sg docker -c "node --experimental-test-module-mocks tests/publicationGateEdits.pgproof.mjs \
 *       --state=/abs/state.json --python=/abs/venv/bin/python [--out=/abs/receipt.json] [--keep]"
 *
 * A FRESH clone of the current-schema proof environment
 * (tests/helpers/currentSchemaProofDatabase.mjs), brought to production's state
 * with today's migrations and checked md5-identical to production on every
 * function this touches; PostgREST v14 in front of it; the backend's own
 * handlers (Verse post create/update, Reader work edit, legacy Main upload),
 * model, gate, post-write hook, media queue and read filter over that
 * PostgREST; and the embed worker's own assessment code (Python) for every
 * scan. Doubled, deterministically: upload byte storage (an owned-object row is
 * written instead), the CDN purge dispatcher, inbox fan-out, and the two
 * provider boundaries inside the worker (embed-worker/proofs/
 * publication_edit_gate_pg.py). No provider is called, no request leaves the
 * Docker network or this process, and nothing touches production.
 *
 * Every cell records what it observed and passes or fails on its own, so the
 * same file run from a checkout of the old code shows which cells the old code
 * fails. With TRACK_B_2026-10-03_publication_gate_edits.sql present it is
 * applied twice (idempotent), and at the end rolled back (production's md5s
 * return) and re-applied.
 *
 * Add --current-schema for a current production template that already has the
 * edit migration: only current behavior is tested; historical rollback is not run.
 * The receipt (cells, md5s, timings; no secrets) is written to --out.
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { mock } from "node:test";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { clone, hs256 } from "./helpers/currentSchemaProofDatabase.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
if (!String(opts.state || "").startsWith("/")) throw new Error("--state=/abs/state.json is required");
if (!String(opts.python || "").startsWith("/")) throw new Error("--python=/abs/python (with psycopg) is required");
const state = JSON.parse(readFileSync(opts.state, "utf8"));
const DATABASE = opts.database || "gate_edit_proof";
if (!/^gate_[a-z0-9_]+$/.test(DATABASE)) throw new Error("the proof database must be a gate_ clone");
const MARKER = "edit-gate-disposable";
const OUT = opts.out || fileURLToPath(new URL("../../docs/reports/phase8b-followup-edit-gate-2026-10-03-evidence/edit-gate-pgproof.json", import.meta.url));
const sqlPath = (name) => fileURLToPath(new URL(`../scripts/sql/${name}`, import.meta.url));
const sqlText = (name) => readFileSync(sqlPath(name), "utf8");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const MIGRATION = "TRACK_B_2026-10-03_publication_gate_edits.sql";
const ROLLBACK = "TRACK_B_2026-10-03_publication_gate_edits.rollback.sql";
const HAS_MIGRATION = existsSync(sqlPath(MIGRATION));
// Current production already includes the 2026-10-03 migration. Rehearse its
// behavior without overwriting newer definitions or rolling the live baseline
// back to September. Historical apply/rollback mode remains explicit/default.
const CURRENT_SCHEMA = opts["current-schema"] === "1";
const REVIEW_MIGRATION = "TRACK_B_2026-10-05_reviewed_post_decisions.sql";
const HAS_REVIEW = existsSync(sqlPath(REVIEW_MIGRATION));
const PRODUCTION_STATE = [
  "TRACK_B_2026-10-03_media_invalidation_closure.sql",
  "TRACK_B_2026-10-03_push_session_ref.sql",
  "TRACK_B_2026-10-03_media_byte_authority_closure.sql",
  "TRACK_B_2026-10-03_ban_hides_content.sql",
];
// Production, md5(pg_get_functiondef(...)), catalog-only read on 2026-10-03.
const PRODUCTION_MD5 = {
  "public.mutate_reader_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)": "afca3c9dfa3bb0990f7489833596edeb",
  "public.update_verse_post(integer,bigint,text,jsonb,text[],text,jsonb,text,text,text,text,text)": "9e2846dbade68b3194e2bc461a6c3be4",
  "public.create_verse_post(integer,integer,text,text,text,jsonb,text[],text,jsonb,text,text,text,text,text)": "9cbade6fb705ece473441bb6d109753a",
  "public.get_verse_post(integer,bigint)": "2943e622feeb8ab5b09f9c8831a8f6ca",
  "public.rora_post_publication_hold_v1()": "5a723672a9463798747dc3ea1b19248a",
  "public.mutate_showcase_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)": "529654637be8ab0b17f5c94a48d2138f",
  "public.media_authority_change_v2()": "f53600c68fe32a0cd9070a7630e4ef91",
};
const READER_SIG = "public.mutate_reader_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)";

const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const psqlFile = (name) => docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", DATABASE, "-v", "ON_ERROR_STOP=1", "-q"], sqlText(name));
const restName = `${state.network}-gate-edit-proof-rest`;

const receipt = {
  at: new Date().toISOString(), database: DATABASE, template: state.templates?.current, codeUnderTest: opts.label || (HAS_MIGRATION ? "fix" : "baseline"),
  migration: HAS_MIGRATION ? { file: MIGRATION, sha256: sha256(sqlText(MIGRATION)), rollback: { file: ROLLBACK, sha256: sha256(sqlText(ROLLBACK)) } } : "absent (old code)",
  productionState: PRODUCTION_STATE.map((file) => ({ file, sha256: sha256(sqlText(file)) })),
  productionMd5: PRODUCTION_MD5, md5: {}, cells: [], steps: [],
};
let db;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const md5Of = async (sig) => (await one("SELECT md5(pg_get_functiondef($1::regprocedure)) m", [sig])).m;
const md5s = async () => Object.fromEntries(await Promise.all(Object.keys(PRODUCTION_MD5).map(async (sig) => [sig, await md5Of(sig)])));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function step(name, fn) {
  const started = Date.now();
  try {
    const data = (await fn()) || {};
    receipt.steps.push({ name, pass: true, ms: Date.now() - started, ...data });
    console.log(JSON.stringify({ step: name, pass: true, ms: Date.now() - started }));
  } catch (error) {
    receipt.steps.push({ name, pass: false, ms: Date.now() - started, error: String(error?.stack || error).slice(0, 900) });
    console.log(JSON.stringify({ step: name, pass: false, error: String(error?.message || error).slice(0, 300) }));
    throw error;
  }
}
/** A scenario cell: never throws; records expected vs observed. */
async function cell(scenario, name, fn) {
  let entry;
  try {
    const { pass, ...observed } = await fn();
    entry = { scenario, name, pass: Boolean(pass), observed };
  } catch (error) {
    entry = { scenario, name, pass: false, error: String(error?.message || error).slice(0, 400) };
  }
  receipt.cells.push(entry);
  console.log(JSON.stringify({ cell: `${scenario} :: ${name}`, pass: entry.pass, ...(entry.error ? { error: entry.error } : {}) }));
  return entry.pass;
}

// ─── Fixture vocabulary (synthetic ids 998xx) ───────────────────────────────
const U = { AUTHOR: 99801, VIEWER: 99802 };
const SUB = 99811;
const READER = { VERSE: 99821, SUB: 99822, WORK: 99831 };
const STORAGE = "https://storage.edit-gate.invalid";
const HELD_TERM = "edit-gate-held-fixture";
const REFUSED_TERM = "edit-gate-refused-fixture";
let MOD; // privileged_accounts id (a person)
const MOD_SESSION = randomUUID();
const OBJECTS = new Map(); // url -> owned object id

async function ownedObject(label) {
  const key = `verse/aesthetics/posts/${U.AUTHOR}/${label}.jpg`;
  const url = `${STORAGE}/storage/v1/object/public/rora-media/${key}`;
  if (!OBJECTS.has(url)) {
    const id = randomUUID();
    await db.query("INSERT INTO owned_media_objects(id, bucket, object_key, owner_user_id, provenance, legacy_urls) VALUES ($1,'rora-media',$2,$3,'upload',ARRAY[$4])",
      [id, key, U.AUTHOR, url]);
    OBJECTS.set(url, id);
  }
  return { url, key, id: OBJECTS.get(url) };
}

async function seed() {
  for (const [name, id] of Object.entries(U)) {
    await db.query("INSERT INTO rora(id, username, name, email, password, birth_date) VALUES ($1,$2,'Edit gate proof',$3,'synthetic','1990-01-01')",
      [id, `edit-gate-${name.toLowerCase()}`, `edit-gate-${name.toLowerCase()}@example.invalid`]);
  }
  // The predefined Aesthetics Verse, as production has it: the byte authority
  // resolves a predefined post's Verse through it (media_resolve_verse_v1).
  await db.query(`INSERT INTO verses(verse_id, owner_user_id, is_predefined, status, visibility, slug, compiled_payload, template_key)
    VALUES (99800, NULL, true, 'active', 'public', 'edit-gate-aesthetics', '{}', 'aesthetics')`);
  await db.query("INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES ($1,$2,NULL,'aesthetics','{}')", [SUB, U.AUTHOR]);
  await db.query("INSERT INTO media_trusted_origins(origin, storage_origin, api_origin) VALUES ($1, true, false)", [STORAGE]);
  MOD = (await one("INSERT INTO privileged_accounts(username, password_hash, totp_secret, tier) VALUES ('edit-gate-proof','synthetic','synthetic','root') RETURNING id")).id;
  await db.query("INSERT INTO privileged_sessions(id,account_id,session_token_hash,tier_at_creation,expires_at) VALUES($1,$2,$3,'root',now()+interval '1 hour')", [MOD_SESSION,MOD,sha256(randomBytes(32))]);
  const policies = (await one("SELECT count(*)::int n FROM moderation_policy_versions")).n;
  // The clone carries no policy rows (configuration data only); a synthetic
  // active policy with one harmless held term and one refused term.
  await db.query(`INSERT INTO moderation_policy_versions(version, policy_config, is_active, activated_at) VALUES ('edit-gate-proof', $1, true, now())`, [JSON.stringify({
    textBlocklist: [HELD_TERM], autoRemovePatterns: [REFUSED_TERM],
    autoQuarantineThresholds: { reportCount: 5, confidenceScore: 0.9 }, autoFlagThresholds: { reportCount: 2, confidenceScore: 0.6 },
    rateLimits: { postsPerHour: 1000, commentsPerHour: 1000, messagesPerMinute: 1000 },
    classifiers: { textPatternMatching: true, mediaScanning: true, rateLimitChecks: false },
  })]);
  // A Reader Verse owned by the author, with one published work.
  await db.query(`INSERT INTO verses(verse_id, owner_user_id, is_predefined, status, visibility, slug, compiled_payload, template_key)
    VALUES ($1,$2,false,'active','public','edit-gate-reader',$3,'aesthetic_club')`,
    [READER.VERSE, U.AUTHOR, JSON.stringify({ name: "Edit gate reader", manifest: { recipe: { key: "reader" } } })]);
  await db.query("INSERT INTO verse_sub_accounts(id, user_id, verse_id, versetype, acc_settings) VALUES ($1,$2,$3,'aesthetic_club','{}')", [READER.SUB, U.AUTHOR, READER.VERSE]);
  await db.query("INSERT INTO verse_memberships(verse_id, user_id, subaccount_id, role, status) VALUES ($1,$2,$3,'owner','active')", [READER.VERSE, U.AUTHOR, READER.SUB]);
  await db.query("INSERT INTO verse_recipe_instances(id, verse_id, archetype_key, recipe_key, status) VALUES ($1,$2,'editorial_journal','reader','active')", [randomUUID(), READER.VERSE]);
  await db.query(`INSERT INTO rora_posts(id, user_id, verse_subaccount_id, post_type, visibility, verse_type, verse_id, scope, text_content, media, metadata)
    VALUES ($1,$2,$3,'post','public','aesthetic_club',$4,'verse','A harmless reader body','[]',$5)`,
    [READER.WORK, U.AUTHOR, READER.SUB, String(READER.VERSE), JSON.stringify({ reader: { kind: "work", title: "Edit gate work", publishedAt: "2026-10-01T00:00:00.000Z" } })]);
  // What the post-write hook records for an allowed work: a clean baseline.
  await db.query(`INSERT INTO moderation_subject_state(subject_type, subject_id, origin_architecture, verse_type, owner_user_id, visibility_state, decision_state)
    VALUES ('post',$1,'verse','aesthetic_club',$2,'visible','clean')`, [String(READER.WORK), U.AUTHOR]);
  await db.query(`COMMENT ON DATABASE ${DATABASE} IS '${MARKER}'`);
  return { users: 2, moderators: 1, policiesBefore: policies, readerWork: READER.WORK };
}

// ─── The backend, over this clone's PostgREST ───────────────────────────────
let restUrl = null, proxy = null, worker = null;
let verseService, reader, feedService, readFilter, repository, decisionService, gateModule;

async function startBackend() {
  const secret = randomBytes(48).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const serviceKey = hs256({ role: "service_role", iat: now, exp: now + 3600 }, secret);
  try { docker(["rm", "-f", restName]); } catch { /* none left over */ }
  docker(["run", "-d", "--name", restName, "--network", state.network, "--label", "rora.restore=quarantine", "--memory=256m", "--cpus=1",
    "-e", `PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${DATABASE}`, "-e", "PGRST_DB_SCHEMAS=public,graphql_public",
    "-e", "PGRST_DB_ANON_ROLE=anon", "-e", `PGRST_JWT_SECRET=${secret}`, "-e", "PGRST_DB_MAX_ROWS=1000",
    "-e", "PGRST_DB_EXTRA_SEARCH_PATH=public", "postgrest/postgrest:v14.12"]);
  restUrl = `http://${JSON.parse(docker(["inspect", restName]))[0].NetworkSettings.Networks[state.network].IPAddress}:3000`;
  const until = Date.now() + 60_000;
  while (Date.now() < until) {
    try { if ((await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok) break; } catch { /* starting */ }
    await sleep(300);
  }
  proxy = http.createServer((req, res) => {
    const target = new URL(req.url.replace(/^\/rest\/v1/, "") || "/", restUrl);
    const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => { res.writeHead(answer.statusCode, answer.headers); answer.pipe(res); });
    upstream.on("error", (error) => { res.writeHead(502); res.end(String(error)); });
    req.pipe(upstream);
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));

  // A clean environment: only disposable configuration, never an inherited one.
  for (const name of Object.keys(process.env)) if (/SUPABASE|DATABASE|REDIS|EMBED|VISION|RORA_|SESSION|BUNNY|FIREBASE|APNS|SENTRY/i.test(name)) delete process.env[name];
  Object.assign(process.env, {
    NODE_ENV: "test", DOTENV_CONFIG_PATH: "/nonexistent/edit-gate-proof.env",
    SUPABASE_URL: `http://127.0.0.1:${proxy.address().port}`, SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    GOOGLE_VISION_API_KEY: "edit-gate-proof-fixture-only", EMBED_WORKER_URL: "http://127.0.0.1:9",
    RORA_TRUSTED_STORAGE_ORIGINS: STORAGE, RORA_PUBLICATION_GATE: "enforce", RORA_PUSH_ENABLED: "false",
  });
  if (new URL(process.env.SUPABASE_URL).hostname !== "127.0.0.1") throw new Error("disposable PostgREST only");

  // Fixture boundaries only: upload byte storage (an owned-object row stands in
  // for the bytes) and inbox fan-out. Everything else is the code that ships;
  // the purge dispatcher runs against the clone with no CDN configured.
  mock.module("../shared/mediaUpload.js", { namedExports: {
    uploadToBucket: async ({ file }) => {
      const object = await ownedObject(String(file.originalname).replace(/\.[a-z0-9]+$/i, ""));
      return { publicUrl: object.url, objectKey: object.key, bucket: "rora-media", mediaId: object.id };
    },
  } });
  const inbox = await import("../roraArch/services/inboxService.js");
  mock.module("../roraArch/services/inboxService.js", { namedExports: Object.fromEntries(Object.keys(inbox)
    .map((name) => [name, typeof inbox[name] === "function" ? async () => null : inbox[name]])) });

  verseService = await import("../verseArch/verseService.js");
  reader = await import("../verseArch/recipes/readerRuntimeService.js");
  feedService = await import("../roraArch/services/feedService.js");
  readFilter = await import("../moderationArch/moderation/readFilter.js");
  repository = await import("../moderationArch/moderation/repository.js");
  decisionService = await import("../moderationArch/moderation/decisionService.js");
  gateModule = await import("../moderationArch/moderation/publicationGate.js");

  const python = opts.python;
  const script = fileURLToPath(new URL("../../embed-worker/proofs/publication_edit_gate_pg.py", import.meta.url));
  worker = spawn(python, [script], {
    env: { PATH: process.env.PATH, HOME: process.env.HOME, PROOF_FIXTURE_MARKER: MARKER, WORKER_ID: "edit-gate-proof-worker",
      DATABASE_URL: `postgres://postgres@${state.host}:5432/${DATABASE}`, GOOGLE_VISION_API_KEY: "edit-gate-proof-fixture-only" },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let buffer = ""; const waiting = [];
  worker.stdout.on("data", (chunk) => {
    buffer += chunk.toString();
    let index;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index); buffer = buffer.slice(index + 1);
      let parsed = null;
      try { parsed = JSON.parse(line); } catch { /* not an answer */ }
      // The worker logs JSON too; only the driver's answers carry `ok`.
      if (parsed && typeof parsed.ok === "boolean" && waiting.length) waiting.shift()(parsed);
    }
  });
  worker.stderr.on("data", () => {}); // worker logs; not evidence
  worker.call = (command) => new Promise((resolve, reject) => {
    waiting.push((answer) => (answer.ok ? resolve(answer) : reject(new Error(answer.error))));
    worker.stdin.write(JSON.stringify(command) + "\n");
  });
  return { postgrest: "v14.12", proxy: "127.0.0.1", python: "embed-worker venv (psycopg)" };
}

// ─── Handlers and readers ────────────────────────────────────────────────────
function response() {
  return { statusCode: 200, body: null, headers: {}, locals: {},
    setHeader(n, v) { this.headers[n] = v; }, set(n, v) { this.headers[n] = v; return this; },
    status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
}
const verseCtx = () => ({ userId: U.AUTHOR, verseType: "aesthetics", verseId: null, subaccount: { id: SUB, user_id: U.AUTHOR } });
async function createPost({ caption, mediaMeta = [], files = [] }) {
  const res = response();
  await verseService.createAestheticPost({ headers: { "x-request-id": "edit-gate-proof" }, user: { id: U.AUTHOR }, params: {}, query: {},
    body: { meta: JSON.stringify({ caption, mediaMeta, visibility: "public" }) }, files, verseCtx: verseCtx() }, res);
  if (res.statusCode !== 200 || !res.body?.postId) throw new Error(`create failed: ${res.statusCode} ${JSON.stringify(res.body)}`);
  await settle(res.body.postId);
  return Number(res.body.postId);
}
async function editPost(postId, { caption, mediaMeta, files = [], visibility = "public" }) {
  const res = response();
  await verseService.updateAestheticPost({ headers: { "x-request-id": "edit-gate-proof" }, user: { id: U.AUTHOR }, params: {}, query: {},
    body: { meta: JSON.stringify({ postId, caption, mediaMeta, visibility }) }, files, verseCtx: verseCtx() }, res);
  await settle(postId);
  return res;
}
const file = (name) => ({ originalname: `${name}.jpg`, mimetype: "image/jpeg", size: 32, buffer: Buffer.from(`synthetic ${name}`) });
const stored = async (postId) => one("SELECT text_content, media, metadata FROM rora_posts WHERE id=$1", [postId]);
const stateOf = async (postId) => one(`SELECT visibility_state, decision_state, actioned_by, reason_codes, metadata, updated_at
  FROM moderation_subject_state WHERE subject_type='post' AND subject_id=$1`, [String(postId)]);
const jobsOf = async (postId) => (await db.query("SELECT id, media_url, status FROM moderation_media_jobs WHERE subject_type='post' AND subject_id=$1 ORDER BY id", [String(postId)])).rows;
/** Wait until the fire-and-forget post-write hook has written what it writes. */
async function settle(postId) {
  let previous = null;
  for (let i = 0; i < 40; i += 1) {
    await sleep(120);
    const snapshot = JSON.stringify([await stateOf(postId), await jobsOf(postId)]);
    if (snapshot === previous) return;
    previous = snapshot;
  }
}
/** What a reader gets through the real read filter: the post, an under-review notice, or nothing. */
async function readAs(postId, viewerUserId) {
  const row = await stored(postId);
  const item = await readFilter.filterSingleItem({ id: postId, user_id: U.AUTHOR, text_content: row.text_content, media: row.media },
    { subjectType: "post", viewerUserId });
  if (!item) return "nothing";
  if (item._removed) return "removed";
  return item._moderation?.viewerVisibility || "full";
}
const bytesServed = async (url, viewer) => (await one("SELECT count(*)::int n FROM authorize_owned_media($1::uuid,$2::bigint)", [OBJECTS.get(url), viewer])).n === 1;
const mediaItem = (object, extra = {}) => ({ id: object.id, kind: "image", url: object.url, storagePath: object.key, isCover: false, ...extra });
const held = (s) => s?.visibility_state === "soft_hidden" && s?.decision_state === "pending_review";
const scan = (post, verdicts, extra = {}) => worker.call({ op: "drain", post, verdicts, default: "manual", ...extra });
async function publishedPicturePost(label, caption = "A harmless picture") {
  const object = await ownedObject(label);
  const postId = await createPost({ caption, files: [file(label)], mediaMeta: [{ kind: "image" }] });
  await scan(postId, { [object.url]: "pass" });
  return { postId, object };
}
async function clearByPerson(postId, action = "clear") {
  if (HAS_REVIEW) {
    const token = (await one("SELECT get_post_moderation_review_v1($1)->>'reviewVersion' token", [postId])).token;
    await db.query("SELECT decide_reviewed_post_v1($1,$2,$3,$4,$5)", [postId,action,token,MOD,MOD_SESSION]);
    return;
  }
  const prev = await repository.getSubjectState("post", String(postId));
  // The portal's clear, as privilegeRouter /actions/clear writes it.
  await repository.updateSubjectState("post", String(postId), { visibility_state: "visible", decision_state: "clean",
    metadata: { ...(prev.metadata || {}), humanClearedAt: new Date().toISOString(), humanClearedBy: MOD } });
}

// ─── Scenarios ───────────────────────────────────────────────────────────────
async function scenarios() {
  const S1 = "1 allowed post edited into review-required text";
  {
    const postId = await createPost({ caption: "A harmless caption" });
    await cell(S1, "before the edit the post is published to other members", async () => {
      const v = await readAs(postId, U.VIEWER); return { pass: v === "full", viewer: v, state: (await stateOf(postId))?.visibility_state };
    });
    const res = await editPost(postId, { caption: `A harmless caption with ${HELD_TERM}`, mediaMeta: [] });
    await cell(S1, "the edit is held: other members get nothing, the author is told it is in review", async () => {
      const s = await stateOf(postId); const viewer = await readAs(postId, U.VIEWER); const author = await readAs(postId, U.AUTHOR);
      return { pass: res.statusCode === 200 && held(s) && viewer === "nothing" && author === "under_review_notice" && res.body?.review?.status === "in_review",
        status: res.statusCode, review: res.body?.review || null, state: [s?.visibility_state, s?.decision_state], viewer, author };
    });
    await cell(S1, "the hold is bound to exactly the stored revision", async () => {
      const s = await stateOf(postId); const row = await stored(postId);
      const expected = gateModule.sourceRevisionFor ? gateModule.sourceRevisionFor({ text: row.text_content || "", mediaUrls: row.media || [], metadata: row.metadata }) : null;
      const bound = s?.metadata?.publicationGate?.checks?.sourceRevision || null;
      return { pass: Boolean(bound) && bound === expected && JSON.stringify(row.metadata?.moderationGate) === JSON.stringify(s?.metadata?.publicationGate), bound, expected };
    });
  }

  const S2 = "2 edit into refused content";
  {
    const postId = await createPost({ caption: "Another harmless caption" });
    const res = await editPost(postId, { caption: `Now ${REFUSED_TERM}`, mediaMeta: [] });
    await cell(S2, "refused before the write: the stored text never changes", async () => {
      const row = await stored(postId); const s = await stateOf(postId);
      return { pass: res.statusCode === 422 && res.body?.code === "content_refused" && row.text_content === "Another harmless caption",
        status: res.statusCode, code: res.body?.code || null, storedText: row.text_content, state: s?.visibility_state };
    });
  }

  const S3 = "3 replacement media bytes";
  {
    const { postId, object: original } = await publishedPicturePost("s3-original");
    await cell(S3, "the released picture post and its bytes are public", async () => {
      const v = await readAs(postId, U.VIEWER); const b = await bytesServed(original.url, U.VIEWER);
      return { pass: v === "full" && b, viewer: v, bytes: b };
    });
    const replacement = await ownedObject("s3-replacement");
    const res = await editPost(postId, { caption: "A harmless picture", mediaMeta: [{ kind: "image" }], files: [file("s3-replacement")] });
    await cell(S3, "replacing the picture holds the post; the new bytes are refused to other members", async () => {
      const s = await stateOf(postId); const viewer = await readAs(postId, U.VIEWER); const bytes = await bytesServed(replacement.url, U.VIEWER);
      const ownerBytes = await bytesServed(replacement.url, U.AUTHOR);
      // The byte authority refuses a held post's bytes to everyone, the author
      // included (round 3, D8); the author's answer is recorded, not required.
      return { pass: held(s) && s.metadata?.publicationGate?.holdReason === "uncertain_result" && viewer === "nothing" && !bytes,
        state: [s?.visibility_state, s?.decision_state], holdReason: s?.metadata?.publicationGate?.holdReason || null, viewer, viewerBytes: bytes, authorBytes: ownerBytes, review: res.body?.review || null };
    });
    await cell(S3, "the new bytes are queued for media review", async () => {
      const jobs = await jobsOf(postId);
      return { pass: jobs.some((j) => j.media_url === replacement.url && j.status === "pending"), jobs: jobs.map((j) => [j.media_url.split("/").pop(), j.status]) };
    });
    const scanned = await scan(postId, { [replacement.url]: "pass" });
    await cell(S3, "a clean, complete scan of the stored revision releases it (authorized release)", async () => {
      const s = await stateOf(postId); const v = await readAs(postId, U.VIEWER); const b = await bytesServed(replacement.url, U.VIEWER);
      return { pass: s?.visibility_state === "visible" && v === "full" && b, state: s?.visibility_state, viewer: v, bytes: b, worker: scanned.results };
    });
    const second = await publishedPicturePost("s3b-original");
    const bad = await ownedObject("s3b-replacement");
    await editPost(second.postId, { caption: "A harmless picture", mediaMeta: [{ kind: "image" }], files: [file("s3b-replacement")] });
    const flagged = await scan(second.postId, { [bad.url]: "review" });
    await cell(S3, "a replacement the scan flags is quarantined, never published", async () => {
      const s = await stateOf(second.postId); const b = await bytesServed(bad.url, U.VIEWER);
      return { pass: s?.visibility_state === "quarantined" && !b, state: s?.visibility_state, viewerBytes: b, worker: flagged.results };
    });
  }

  const S4 = "4 text-only edit of an approved picture post (policy: re-screened as a whole)";
  {
    const { postId, object } = await publishedPicturePost("s4-picture");
    await editPost(postId, { caption: "A harmless picture, retitled", mediaMeta: [mediaItem(object, { isCover: true })] });
    await cell(S4, "held until the whole post is re-screened; the existing job is re-armed", async () => {
      const s = await stateOf(postId); const jobs = await jobsOf(postId);
      return { pass: held(s) && jobs.some((j) => j.status === "pending"), state: [s?.visibility_state, s?.decision_state], jobs: jobs.map((j) => j.status) };
    });
    const scanned = await scan(postId, { [object.url]: "pass" });
    await cell(S4, "the rescan of the new revision releases it", async () => {
      const s = await stateOf(postId); return { pass: s?.visibility_state === "visible", state: s?.visibility_state, worker: scanned.results };
    });
  }

  const S5 = "5 a re-save of unchanged content (pin, cover, visibility)";
  {
    const { postId, object } = await publishedPicturePost("s5-picture");
    const before = await stateOf(postId);
    await editPost(postId, { caption: "A harmless picture", mediaMeta: [mediaItem(object, { isCover: true })], visibility: "followers" });
    await cell(S5, "a published post stays published and is not re-screened", async () => {
      const s = await stateOf(postId); const jobs = await jobsOf(postId);
      return { pass: s?.visibility_state === "visible" && !jobs.some((j) => j.status === "pending"), state: s?.visibility_state, before: before?.visibility_state, jobs: jobs.map((j) => j.status) };
    });
    const pending = await ownedObject("s5b-picture");
    const heldPost = await createPost({ caption: "A harmless held picture", files: [file("s5b-picture")], mediaMeta: [{ kind: "image" }] });
    await editPost(heldPost, { caption: "A harmless held picture", mediaMeta: [mediaItem(pending, { isCover: true })] });
    const scanned = await scan(heldPost, { [pending.url]: "pass" });
    await cell(S5, "a post still held for its scan stays releasable after the re-save", async () => {
      const s = await stateOf(heldPost); return { pass: s?.visibility_state === "visible", state: s?.visibility_state, worker: scanned.results };
    });
  }

  const S6 = "6 a person's approval (clear) of old content, then an edit";
  {
    const postId = await createPost({ caption: `Held words ${HELD_TERM}` });
    await clearByPerson(postId);
    await cell(S6, "after the person's approval the post is public", async () => {
      const v = await readAs(postId, U.VIEWER); return { pass: v === "full", viewer: v };
    });
    const added = await ownedObject("s6-added");
    await editPost(postId, { caption: "Harmless words now", mediaMeta: [], files: [file("s6-added")] });
    await cell(S6, "the approval does not cover the edit: held, approval kept only as superseded", async () => {
      const s = await stateOf(postId); const viewer = await readAs(postId, U.VIEWER); const bytes = await bytesServed(added.url, U.VIEWER);
      return { pass: held(s) && viewer === "nothing" && !bytes && !s.metadata?.humanClearedAt && Boolean(s.metadata?.supersededApproval?.humanClearedAt),
        state: [s?.visibility_state, s?.decision_state], viewer, viewerBytes: bytes, superseded: Boolean(s?.metadata?.supersededApproval), humanClearedAt: s?.metadata?.humanClearedAt || null };
    });
    const scanned = await scan(postId, { [added.url]: "pass" });
    await cell(S6, "the new revision is released only by its own complete scan", async () => {
      const s = await stateOf(postId); return { pass: s?.visibility_state === "visible" && scanned.results.some((r) => r.released === true), state: s?.visibility_state, worker: scanned.results };
    });
  }

  const S7 = "7 a person's restore (actioned_by) of old content, then an edit adding media";
  {
    const postId = await createPost({ caption: "Restored words" });
    await repository.updateSubjectState("post", String(postId), { visibility_state: "removed", decision_state: "actioned", actioned_by: MOD });
    await clearByPerson(postId, "restore");
    const added = await ownedObject("s7-added");
    await editPost(postId, { caption: "Restored words", mediaMeta: [], files: [file("s7-added")] });
    await cell(S7, "the restore does not cover the edit: held, the restore kept as superseded", async () => {
      const s = await stateOf(postId); const viewer = await readAs(postId, U.VIEWER);
      return { pass: held(s) && !s.actioned_by && s.metadata?.supersededApproval?.actionedBy === MOD && viewer === "nothing",
        state: [s?.visibility_state, s?.decision_state], actionedBy: s?.actioned_by || null, superseded: s?.metadata?.supersededApproval || null, viewer };
    });
    const scanned = await scan(postId, { [added.url]: "review" });
    await cell(S7, "the added media is actually screened (not skipped as already decided)", async () => {
      const s = await stateOf(postId);
      return { pass: s?.visibility_state === "quarantined" && scanned.providerCalls.includes(added.url), state: s?.visibility_state, worker: scanned.results, providerCalls: scanned.providerCalls.length };
    });
  }

  const S8 = "8 hidden content stays unavailable until its authorized release";
  {
    const removed = await createPost({ caption: "To be removed" });
    await repository.updateSubjectState("post", String(removed), { visibility_state: "removed", decision_state: "actioned", actioned_by: MOD });
    await editPost(removed, { caption: "Edited after removal", mediaMeta: [] });
    await cell(S8, "a person's removal survives an edit", async () => {
      const s = await stateOf(removed); const v = await readAs(removed, U.VIEWER);
      return { pass: s?.visibility_state === "removed" && s.actioned_by === MOD && v === "removed", state: s?.visibility_state, viewer: v };
    });
    const hidden = await createPost({ caption: "To be soft-hidden" });
    await repository.updateSubjectState("post", String(hidden), { visibility_state: "soft_hidden", decision_state: "actioned", actioned_by: MOD });
    const pic = await ownedObject("s8-hidden-added");
    await editPost(hidden, { caption: "Edited after hiding", mediaMeta: [], files: [file("s8-hidden-added")] });
    await scan(hidden, { [pic.url]: "pass" });
    await cell(S8, "a person's hide survives an edit and a clean scan", async () => {
      const s = await stateOf(hidden); const v = await readAs(hidden, U.VIEWER);
      return { pass: s?.visibility_state === "soft_hidden" && s.decision_state === "actioned" && s.actioned_by === MOD && v === "nothing", state: [s?.visibility_state, s?.decision_state], viewer: v };
    });
    const textHold = await createPost({ caption: `Words ${HELD_TERM}` });
    const later = await ownedObject("s8-text-hold-added");
    await editPost(textHold, { caption: "Clean words", mediaMeta: [], files: [file("s8-text-hold-added")] });
    const scanned = await scan(textHold, { [later.url]: "pass" });
    await cell(S8, "a hold that needs a person is not turned into an automatic one by editing", async () => {
      const s = await stateOf(textHold); const v = await readAs(textHold, U.VIEWER);
      return { pass: held(s) && s.metadata?.publicationGate?.holdReason === "awaiting_human_review" && v === "nothing",
        state: [s?.visibility_state, s?.decision_state], boundReason: s?.metadata?.publicationGate?.holdReason || null, worker: scanned.results };
    });
    const pending = await ownedObject("s8-pending");
    const scanHold = await createPost({ caption: "A harmless held picture", files: [file("s8-pending")], mediaMeta: [{ kind: "image" }] });
    await editPost(scanHold, { caption: "A harmless held picture, edited", mediaMeta: [mediaItem(pending, { isCover: true })] });
    await cell(S8, "an edit never releases a pending hold by itself", async () => {
      const s = await stateOf(scanHold); return { pass: held(s), state: [s?.visibility_state, s?.decision_state] };
    });
    const released = await scan(scanHold, { [pending.url]: "pass" });
    await cell(S8, "the edited pending hold is released by a complete scan of the stored revision", async () => {
      const s = await stateOf(scanHold); return { pass: s?.visibility_state === "visible", state: s?.visibility_state, worker: released.results };
    });
  }

  const S9 = "9 late automation versus human decisions";
  {
    // a. A scan in flight when the author edits cannot release the new revision.
    const pic = await ownedObject("s9a");
    const racing = await createPost({ caption: "A harmless held picture", files: [file("s9a")], mediaMeta: [{ kind: "image" }] });
    const editedText = `Edited during the scan ${HELD_TERM}`;
    const block = gateModule.gateBlockFor(await gateModule.screenForPublication({ text: editedText, mediaUrls: (await stored(racing)).media }));
    const raced = await scan(racing, { [pic.url]: "pass" }, { during: { edit: { post: racing, text: editedText, gate: block } } });
    await cell(S9, "a: the old scan goes stale; the edit stays held under its own (human-review) block", async () => {
      const s = await stateOf(racing);
      return { pass: raced.results[0]?.action === "stale" && held(s) && s.metadata?.publicationGate?.holdReason === "awaiting_human_review",
        first: raced.results[0], state: [s?.visibility_state, s?.decision_state], boundReason: s?.metadata?.publicationGate?.holdReason || null };
    });
    // b. A person removes the edited post while a scan is in flight: removal stands.
    const { postId: removedLate, object: obj } = await publishedPicturePost("s9b");
    await editPost(removedLate, { caption: "A harmless picture, edited", mediaMeta: [mediaItem(obj, { isCover: true })] });
    const late = await scan(removedLate, { [obj.url]: "pass" }, { during: { human: { post: removedLate, visibility: "removed", decision: "actioned", actor: MOD } } });
    await cell(S9, "b: a late clean result cannot replace a person's newer removal", async () => {
      const s = await stateOf(removedLate);
      return { pass: s?.visibility_state === "removed" && s.actioned_by === MOD, state: s?.visibility_state, worker: late.results };
    });
    // c. A person approves the edited revision; a job queued before that approval is skipped.
    const { postId: approved, object: obj2 } = await publishedPicturePost("s9c");
    await editPost(approved, { caption: "A harmless picture, edited again", mediaMeta: [mediaItem(obj2, { isCover: true })] });
    await clearByPerson(approved);
    const after = await scan(approved, { [obj2.url]: "review" });
    await cell(S9, "c: a person's approval of the edited revision survives a job queued before it", async () => {
      const s = await stateOf(approved);
      return { pass: s?.visibility_state === "visible" && after.results.some((r) => r.reason === "human_decision_preserved"), state: s?.visibility_state, worker: after.results };
    });
    // d. The backend's own automatic writers cannot release an edit hold.
    const textHeld = await createPost({ caption: "Plain words" });
    await editPost(textHeld, { caption: `Plain words ${HELD_TERM}`, mediaMeta: [] });
    const row = await one("SELECT * FROM rora_posts WHERE id=$1", [textHeld]);
    const { normalizeVersePost } = await import("../moderationArch/moderation/subjectNormalizer.js");
    await decisionService.moderateAtWriteTime(normalizeVersePost(row));
    await repository.upsertSubjectState({ subjectType: "post", subjectId: String(textHeld), originArchitecture: "verse", ownerUserId: U.AUTHOR, automatic: true });
    await cell(S9, "d: the post-write evaluation and the automatic baseline cannot release it", async () => {
      const s = await stateOf(textHeld); return { pass: held(s), state: [s?.visibility_state, s?.decision_state] };
    });
  }

  const S10 = "10 Reader work edit (typed route)";
  {
    const expectedAt = async () => (await one(`SELECT to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"+00:00"') t FROM rora_posts WHERE id=$1`, [READER.WORK])).t;
    const editWork = async (text, key = randomUUID()) => reader.mutateReaderWork({ verseId: READER.VERSE, userId: U.AUTHOR, workId: READER.WORK, operation: "edit",
      body: { expectedUpdatedAt: await expectedAt(), idempotencyKey: key, changes: { body: text, visibility: "public", reader: { title: "Edit gate work" } } } });
    let refused = null;
    try { await editWork(`Reader ${REFUSED_TERM}`); } catch (error) { refused = { code: error.code, status: error.httpStatus }; }
    await cell(S10, "a body edited into refused content is never written", async () => {
      const row = await stored(READER.WORK);
      return { pass: refused?.code === "content_refused" && row.text_content === "A harmless reader body", refused, storedBody: row.text_content };
    });
    const key = randomUUID();
    let result = null;
    try { result = await editWork(`A harmless reader body with ${HELD_TERM}`, key); } catch (error) { result = { error: error.code || error.message }; }
    await cell(S10, "a body edited into review-required text is held in the same write", async () => {
      const s = await stateOf(READER.WORK); const v = await readAs(READER.WORK, U.VIEWER);
      return { pass: held(s) && v === "nothing" && result?.review?.status === "in_review", state: [s?.visibility_state, s?.decision_state], viewer: v, review: result?.review || result?.error || null };
    });
  }

  const S11 = "11 legacy Main upload route (/rora/upload)";
  {
    const res = response();
    await feedService.post({ body: { type: "tweet", tweet: `Legacy words ${HELD_TERM}` }, files: [], user: { id: U.AUTHOR }, headers: {} }, res);
    const postId = res.body?.post?.id;
    if (postId) await settle(postId);
    await cell(S11, "a review-required legacy post is held from the instant it exists", async () => {
      const s = postId ? await stateOf(postId) : null; const v = postId ? await readAs(postId, U.VIEWER) : null;
      return { pass: res.statusCode === 200 && held(s) && v === "nothing", status: res.statusCode, state: [s?.visibility_state, s?.decision_state], viewer: v };
    });
    const refusedRes = response();
    await feedService.post({ body: { type: "tweet", tweet: `Legacy ${REFUSED_TERM}` }, files: [], user: { id: U.AUTHOR }, headers: {} }, refusedRes);
    await cell(S11, "refused legacy content is never written", async () => {
      const n = (await one("SELECT count(*)::int n FROM rora_posts WHERE text_content LIKE $1", [`%${REFUSED_TERM}%`])).n;
      return { pass: refusedRes.statusCode === 422 && n === 0, status: refusedRes.statusCode, storedRows: n };
    });
  }
}

// ─── Run ─────────────────────────────────────────────────────────────────────
try {
  await step("fresh_clone_at_production_state", async () => {
    const cloned = await clone({ state: opts.state, template: "current", database: DATABASE });
    if (!CURRENT_SCHEMA) for (const name of PRODUCTION_STATE) psqlFile(name);
    db = new pg.Client({ host: state.host, user: "postgres", database: DATABASE, application_name: "gate_edit_proof" });
    await db.connect();
    receipt.md5.previous = await md5s();
    const equal = JSON.stringify(receipt.md5.previous) === JSON.stringify(PRODUCTION_MD5);
    if (!CURRENT_SCHEMA && !equal) throw new Error(`the clone does not carry production's definitions: ${JSON.stringify(receipt.md5.previous)}`);
    if (CURRENT_SCHEMA) receipt.productionMd5 = receipt.md5.previous;
    return { template: cloned.template, applied: CURRENT_SCHEMA ? [] : PRODUCTION_STATE, baseline: CURRENT_SCHEMA ? "current restored schema" : "historical fingerprint verified" };
  });
  if (HAS_MIGRATION && !CURRENT_SCHEMA) {
    await step("apply_twice_idempotent", async () => {
      psqlFile(MIGRATION);
      receipt.md5.afterApply = { ...(await md5s()), trigger: (await one("SELECT md5(pg_get_triggerdef(oid)) m FROM pg_trigger WHERE tgname='rora_posts_publication_edit_hold'")).m,
        editHold: await md5Of("public.rora_post_publication_edit_hold_v1()"), releasable: await md5Of("public.rora_publication_gate_auto_releasable_v1(jsonb)") };
      psqlFile(MIGRATION);
      const again = { ...(await md5s()), trigger: (await one("SELECT md5(pg_get_triggerdef(oid)) m FROM pg_trigger WHERE tgname='rora_posts_publication_edit_hold'")).m,
        editHold: await md5Of("public.rora_post_publication_edit_hold_v1()"), releasable: await md5Of("public.rora_publication_gate_auto_releasable_v1(jsonb)") };
      if (JSON.stringify(again) !== JSON.stringify(receipt.md5.afterApply)) throw new Error("re-applying changed the schema");
      const changed = Object.keys(PRODUCTION_MD5).filter((sig) => receipt.md5.afterApply[sig] !== PRODUCTION_MD5[sig]);
      if (JSON.stringify(changed) !== JSON.stringify([READER_SIG])) throw new Error(`unexpected definitions changed: ${changed}`);
      const grants = await one(`SELECT has_function_privilege('anon','public.rora_publication_gate_auto_releasable_v1(jsonb)','EXECUTE') a,
        has_function_privilege('authenticated','public.rora_post_publication_edit_hold_v1()','EXECUTE') b,
        has_function_privilege('service_role','public.mutate_reader_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)','EXECUTE') c,
        has_function_privilege('anon','public.mutate_reader_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)','EXECUTE') d`);
      return { md5AfterApply: receipt.md5.afterApply, idempotent: true, changedFromProduction: changed, grants };
    });
  }
  if (HAS_REVIEW) psqlFile(REVIEW_MIGRATION);
  const seeded = await (async () => { let s; await step("seeded", async () => (s = await seed())); return s; })();
  receipt.seeded = seeded;
  await step("backend_over_postgrest", startBackend);
  await step("scenarios", async () => { await scenarios(); return { cells: receipt.cells.length }; });
  if (HAS_MIGRATION && !CURRENT_SCHEMA) {
    await step("migration_first_is_backward_compatible", async () => {
      // Old code after the migration: a Reader edit without the key is processed as before,
      // and a Verse update that writes no block changes no state.
      const at = (await one(`SELECT updated_at::text t FROM rora_posts WHERE id=$1`, [READER.WORK])).t;
      await db.query("UPDATE moderation_subject_state SET visibility_state='visible', decision_state='clean', updated_at=now() WHERE subject_type='post' AND subject_id=$1", [String(READER.WORK)]);
      const oldShape = await one(`SELECT outcome FROM mutate_reader_work_v1($1,$2,$3,$4,$5,$6,'edit',$7::jsonb)`, [READER.VERSE, READER.WORK, U.AUTHOR, at, randomUUID(), "a".repeat(64),
        JSON.stringify({ body: "An old-shape edit", visibility: "public", reader: { kind: "work", title: "Edit gate work" } })]);
      const s = await stateOf(READER.WORK);
      if (oldShape.outcome !== "accepted" || s.visibility_state !== "visible") throw new Error(`old-shape edit: ${oldShape.outcome}/${s.visibility_state}`);
      return { oldShapeReaderEdit: oldShape.outcome, stateUnchanged: s.visibility_state };
    });
    await step("rollback_restores_production", async () => {
      psqlFile(ROLLBACK);
      receipt.md5.afterRollback = await md5s();
      if (JSON.stringify(receipt.md5.afterRollback) !== JSON.stringify(PRODUCTION_MD5)) throw new Error("rollback did not restore production's definitions");
      const gone = await one(`SELECT (SELECT count(*) FROM pg_trigger WHERE tgname='rora_posts_publication_edit_hold')::int t,
        to_regprocedure('public.rora_post_publication_edit_hold_v1()') IS NULL a, to_regprocedure('public.rora_publication_gate_auto_releasable_v1(jsonb)') IS NULL b`);
      const at = (await one(`SELECT updated_at::text t FROM rora_posts WHERE id=$1`, [READER.WORK])).t;
      // New code against the rolled-back schema: the restored function refuses the
      // key. (Production's function raises instead of answering `invalid_request`
      // here, because it returns rora_posts.updated_at, a timestamp WITHOUT time
      // zone, into a timestamptz column -- a pre-existing defect, recorded.)
      let newShape;
      try {
        newShape = (await one(`SELECT outcome FROM mutate_reader_work_v1($1,$2,$3,$4,$5,$6,'edit',$7::jsonb)`, [READER.VERSE, READER.WORK, U.AUTHOR, at, randomUUID(), "b".repeat(64),
          JSON.stringify({ body: "x", visibility: "public", reader: { kind: "work", title: "Edit gate work" }, moderationGate: null })])).outcome;
      } catch (error) { newShape = `refused with error: ${String(error.message).slice(0, 120)}`; }
      const body = (await one("SELECT text_content FROM rora_posts WHERE id=$1", [READER.WORK])).text_content;
      if (body === "x") throw new Error("the rolled-back schema accepted a gated patch");
      psqlFile(ROLLBACK);
      const twice = await md5s();
      if (gone.t !== 0 || !gone.a || !gone.b || JSON.stringify(twice) !== JSON.stringify(PRODUCTION_MD5)) throw new Error("rollback incomplete or not idempotent");
      return { md5AfterRollback: receipt.md5.afterRollback, triggerAndFunctionsGone: true, rollbackIdempotent: true, newCodeAgainstRolledBackSchema: newShape };
    });
    await step("reapply_after_rollback", async () => {
      psqlFile(MIGRATION);
      receipt.md5.afterReapply = await md5s();
      if (receipt.md5.afterReapply[READER_SIG] !== receipt.md5.afterApply[READER_SIG]) throw new Error("re-apply differs");
      return { md5AfterReapply: receipt.md5.afterReapply };
    });
  }
  receipt.passed = receipt.cells.filter((c) => c.pass).length;
  receipt.failed = receipt.cells.filter((c) => !c.pass).length;
  receipt.result = receipt.failed === 0 ? "PASS" : "FAIL";
  if (receipt.failed) process.exitCode = 1;
} catch (error) {
  receipt.result = "ERROR";
  receipt.error = String(error?.message || error).slice(0, 900);
  console.error(JSON.stringify({ result: "ERROR", error: receipt.error }));
  process.exitCode = 2;
} finally {
  try { worker?.stdin.end(); worker?.kill(); } catch { /* gone */ }
  await db?.end().catch(() => {});
  proxy?.close();
  try { docker(["rm", "-f", restName]); } catch { /* gone */ }
  if (!opts.keep) {
    try { docker(["exec", "-i", state.containers[0], "psql", "-X", "-U", "postgres", "-d", "postgres", "-q", "-c", `DROP DATABASE IF EXISTS ${DATABASE} WITH (FORCE);`]); receipt.cloneDropped = true; } catch { receipt.cloneDropped = false; }
  }
  receipt.finishedAt = new Date().toISOString();
  receipt.totalMs = Date.parse(receipt.finishedAt) - Date.parse(receipt.at);
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(receipt, null, 1) + "\n");
  console.log(JSON.stringify({ result: receipt.result, passed: receipt.passed, failed: receipt.failed, receipt: OUT }));
  process.exit(process.exitCode || 0);
}
