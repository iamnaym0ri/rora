// PS-FUNC-API-117 (round 2.2.7, owner walkthrough 8 Nov): an Aesthetic image post is staged on attach and then
// created by reference. The live create answered 503 text_post_operation_unavailable (260 bytes) because the
// handler treated the composer's `meta.stagedMedia` OBJECT as "no staged media" and adopted the axios
// Idempotency-Key as a text-post receipt, whose commit refuses any post with media.
// These tests run the REAL stage (stageComposerMedia) and the REAL create handler (createAestheticPost) against
// in-memory tables, with the exact meta the AestheticPhoneComposer sends (images, caption, layout fields,
// mediaMeta, stagedMedia) and the Idempotency-Key the shared axios interceptor adds to every FormData request.
import { beforeEach, expect, test, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const w = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/aesthetic-117.env"; process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture"; process.env.RORA_VERIFIER_KEY_ACTIVE = "test1";
  process.env.RORA_VERIFIER_KEY_TEST1 = Buffer.alloc(32, 7).toString("base64"); delete process.env.EMBED_WORKER_URL;
  return { db: null, gate: "approved", calls: [], consumed: new Set(), consumerRead: null };
});
const client = () => ({ from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) });
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) }, query: () => { throw Error("unexpected SQL"); } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock("../verseArch/verseModel.js", async (load) => ({ ...await load(),
  fetchSubAccountUser: async (user, type) => ({ id: 10, user_id: user, versetype: type }),
  fetchVerseById: async () => ({ verse_id: 1, status: "active", is_predefined: true }),
  fetchActiveMembership: async () => ({ status: "active", role: "member" }),
  upsertEmbeddingJob: async () => {},
}));
vi.mock("../verseArch/shared/verseRuntimeContext.js", async (load) => ({ ...await load(), ensureManifest: async () => ({ recipe: { key: "aesthetic" } }) }));
vi.mock("../moderationArch/moderation/publicationGate.js", async (load) => ({ ...await load(),
  screenForPublication: async (args) => { w.calls.push(["gate", args.mediaUrls?.length ?? 0]); return { outcome: w.gate, reasonCodes: [], safeReason: "Fixture refusal" }; },
  gateBlockFor: (gate) => (gate.outcome === "held" ? { hold: true } : null) }));
vi.mock("../moderationArch/moderationHooks.js", async (load) => ({ ...await load(), moderateSharedContent: async () => {}, filterSinglePost: async (p) => p }));
vi.mock("../mediaArch/mediaRestrictions.js", () => ({ recordPostMediaRestriction: async () => {} }));
vi.mock("../verseArch/health/healthSignalRecorder.js", async (load) => ({ ...await load(), notePostPublication: async () => {} }));
vi.mock("../verseArch/operationalTelemetry/contentEventEmitter.js", async (load) => ({ ...await load(), observeContentChange: () => {} }));
vi.mock("../verseArch/services/versePostOutcomeLog.js", async (load) => ({ ...await load(),
  recordVersePostOutcome: async (entry) => { w.calls.push(["outcomeLog", entry.outcome, entry.operation ?? null]); return null; } }));
import { createMemoryTables } from "./helpers/memoryTables.mjs";
import { createAestheticPost } from "../verseArch/verseService.js";
import { composerStageStatus, stageComposerMedia } from "../shared/composerStagedMedia.js";
import { makeComposerStageHandlers } from "../shared/composerStageHttp.js";
import { authorizeVerseComposer } from "../verseArch/media/composerStageAuthority.js";

const USER = 30;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const PNG = Buffer.from("89504e470d0a1a0a", "hex");

/** Stage one picked file through the real stage function, as POST /verses/aesthetic/posts/uploads/:op/:slot does. */
async function stage(operationId, slot, name) {
  const bytes = Buffer.concat([PNG, Buffer.from(`sweep-test-generated-${slot}`)]);
  const source = { name, type: "image/png", size: bytes.length, sha256: sha(bytes) };
  const upload = async ({ folder, ownerId, requestKey, intendedUse }) => {
    const { composerStageBinding } = await import("../shared/composerStagedMedia.js");
    const target = composerStageBinding({ kind: "verse_post", userId: ownerId, scope: { verseType: "aesthetics" }, operationId, slot });
    w.db.tables.media_upload_stages.push({ id: randomUUID(), request_key: target.key, object_id: randomUUID(), bucket: process.env.SUPABASE_MEDIA_BUCKET || "rora-media",
      object_key: `${folder}/${randomUUID()}.png`, owner_user_id: ownerId, authority: "owned", intended_audience: "owner",
      intended_use: intendedUse({ mediaClass: "image" }), sha256: source.sha256, size_bytes: bytes.length, mime_type: "image/png",
      status: "stored", expires_at: new Date(Date.now() + 86_400_000).toISOString() });
    expect(requestKey).toBe(target.attempt);
    return { mediaClass: "image" };
  };
  const result = await stageComposerMedia({ kind: "verse_post", userId: USER, scope: { verseType: "aesthetics" }, operationId, slot,
    source: JSON.stringify(source), file: { buffer: bytes, mimetype: "image/png" } }, { upload, prescreen: async () => {} });
  expect(result.state).toBe("stored");
  return source;
}

/** The exact meta AestheticPhoneComposer builds, after useComposerStages replaced the files with stagedMedia. */
function composerMeta(operationId, sources) {
  return {
    verseId: 1, verseType: "aesthetics", caption: "[sweep-test] two generated squares", location: "", mood: "",
    primaryAesthetic: "goth", vibeTags: ["dark", "minimal"], hashtags: ["sweeptest"], visibility: "public", contentWarning: false,
    allowComments: true, showLikes: true, allowRemix: true, style: { layout: "carousel", grain: 20 }, coverIndex: 0,
    mediaMeta: sources.map((s, i) => ({ id: `m${i}`, kind: "image", name: s.name, size: s.size, alt: "", isCover: i === 0, existing: false, removed: false, url: null })),
    stagedMedia: { operationId, items: sources.map((source, slot) => ({ slot, source, alt: "", isCover: slot === 0 })) },
  };
}
const request = (meta, key = randomUUID()) => ({ headers: key ? { "idempotency-key": key, "content-type": "multipart/form-data" } : {},
  get(name) { return this.headers[String(name).toLowerCase()]; }, user: { id: USER }, body: { meta: JSON.stringify(meta) },
  params: {}, query: {}, files: [], verseCtx: { userId: USER, verseType: "", verseId: null } });
async function invoke(r) {
  const res = { statusCode: 200, headers: {}, status(n) { this.statusCode = n; return this; }, set(k, v) { this.headers[k] = v; return this; }, json(body) { this.body = body; return this; } };
  await createAestheticPost(r, res); return res;
}

beforeEach(() => {
  w.gate = "approved"; w.calls = []; w.consumed = new Set(); w.consumerRead = null;
  w.db = createMemoryTables({ rora_posts: [], verse_text_post_operations: [], media_upload_stages: [], verses: [{ verse_id: 1, is_predefined: true }],
    composer_stage_consumers: [], moderation_subject_state: [] }, { rpc: {
    account_is_hidden: () => false,
    // Migration 47 (PS-FUNC-WEB-492): the consuming parent of the caller's own stages; 1-6 keys; owner-scoped.
    composer_stage_consumer_v1: ({ p_owner, p_request_keys }, t) => {
      if (w.consumerRead) throw w.consumerRead;
      if (!(Number(p_owner) > 0) || !Array.isArray(p_request_keys) || p_request_keys.length < 1 || p_request_keys.length > 6) return [];
      return t.media_upload_stages.filter((st) => Number(st.owner_user_id) === Number(p_owner) && p_request_keys.includes(st.request_key))
        .flatMap((st) => t.composer_stage_consumers.filter((c) => c.stage_id === st.id)
          .map((c) => ({ request_key: st.request_key, parent_table: c.parent_table, parent_id: c.parent_id })));
    },
    create_verse_post: (a, t) => { w.calls.push(["create_verse_post", (a.p_media || []).length]);
      // Migration 26: each composer stage has exactly one consuming parent, atomically with the parent insert.
      const paths = (a.p_media || []).map((m) => m.storagePath).filter(Boolean);
      if (paths.some((path) => w.consumed.has(path))) throw Object.assign(new Error("media_upload_already_used"), { code: "P0001" });
      for (const path of paths) w.consumed.add(path);
      const post = { id: t.rora_posts.length + 1, user_id: a.p_user_id, verse_subaccount_id: a.p_verse_subaccount_id, verse_id: String(a.p_verse_id),
        verse_type: a.p_verse_type, metadata: a.p_metadata, media: a.p_media, text_content: a.p_caption, visibility: a.p_visibility };
      t.rora_posts.push(post);
      // ...and migration 26's trigger records this post as each staged file's one consumer.
      for (const st of t.media_upload_stages.filter((row) => paths.includes(row.object_key))) {
        t.composer_stage_consumers.push({ stage_id: st.id, parent_table: "rora_posts", parent_id: String(post.id) });
      }
      return post; },
    // The live commit_verse_text_post_v1 (migration 40) refuses a payload whose media is not '[]'.
    commit_verse_text_post_v1: (a) => { w.calls.push(["commit_verse_text_post_v1"]);
      if (JSON.stringify(a.p_post?.media ?? []) !== "[]") throw Object.assign(new Error("invalid_text_post_payload"), { code: "P0001" });
      throw new Error("unexpected text commit in a staged test"); },
  } });
});

test("117: the composer's exact keyed staged payload (2 images, caption, layout fields) posts once, with both images, never through the text receipt", async () => {
  const operationId = randomUUID();
  const sources = [await stage(operationId, 0, "square-a.png"), await stage(operationId, 1, "square-b.png")];
  const res = await invoke(request(composerMeta(operationId, sources)));
  expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
  expect(res.body.ok).toBe(true);
  expect(w.db.tables.rora_posts).toHaveLength(1);
  const post = w.db.tables.rora_posts[0];
  expect(post.media.map((m) => m.storagePath)).toEqual(w.db.tables.media_upload_stages.map((s) => s.object_key));
  expect(post.media.map((m) => [m.kind, m.isCover])).toEqual([["image", true], ["image", false]]);
  expect(post.text_content).toBe("[sweep-test] two generated squares");
  expect(post.metadata).toMatchObject({ primaryAesthetic: "goth", vibeTags: ["dark", "minimal"], style: { layout: "carousel", grain: 20 }, allowComments: true, allowRemix: true });
  expect(w.db.tables.verse_text_post_operations).toHaveLength(0);
  expect(w.calls.filter(([n]) => n === "commit_verse_text_post_v1")).toHaveLength(0);
  expect(w.calls).toContainEqual(["create_verse_post", 2]);
});

test("117: one staged image, keyed, also posts; the unkeyed form (older client) posts the same way", async () => {
  for (const key of [randomUUID(), null]) {
    const operationId = randomUUID();
    const sources = [await stage(operationId, 0, `single-${key ? "keyed" : "unkeyed"}.png`)];
    const res = await invoke(request(composerMeta(operationId, sources), key));
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
  }
  expect(w.db.tables.rora_posts).toHaveLength(2);
  expect(w.db.tables.rora_posts.every((p) => p.media.length === 1)).toBe(true);
  expect(w.db.tables.verse_text_post_operations).toHaveLength(0);
});

test("117: a keyed TEXT-only create still uses the text-post receipt (absent, null and '' stagedMedia all mean text-only)", async () => {
  for (const stagedMedia of [undefined, null, ""]) {
    w.calls = [];
    const meta = { ...composerMeta(randomUUID(), []), mediaMeta: [], stagedMedia };
    if (stagedMedia === undefined) delete meta.stagedMedia;
    await invoke(request(meta));
    expect(w.calls.some(([n]) => n === "commit_verse_text_post_v1"), String(stagedMedia)).toBe(true);
  }
});

test("117: a stage that is not this operation's answers the typed stage refusal, not a 503 from the text receipt", async () => {
  const operationId = randomUUID();
  const sources = [await stage(operationId, 0, "square-a.png")];
  const meta = composerMeta(randomUUID(), sources); // another operation id: no such stage
  const res = await invoke(request(meta));
  expect(res.statusCode).toBe(410);
  expect(res.body.code).toBe("media_upload_expired");
  expect(w.calls.filter(([n]) => n === "commit_verse_text_post_v1")).toHaveLength(0);
});

// ── PS-FUNC-WEB-487 / PS-FUNC-API-123 (android #2216): what the author's create answers, and when the Verse's owner
// log gets an entry. fixtures.author in contracts/verse-post-outcome-log-2026-11-08.3.json is checked against this
// real output; RORA_WRITE_VERSE_LOG_FIXTURES=1 rewrites only that key (run this file after verseLogs487).
const CONTRACT = new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/verse-post-outcome-log-2026-11-08.3.json", import.meta.url);
const author = {};
const keepAnswer = (name, req, res, outcomeLog) => { author[name] = { request: req, status: res.statusCode, body: res.body, ownerLogEntry: outcomeLog }; };
const outcomeCalls = () => w.calls.filter(([n]) => n === "outcomeLog");
const FIXED_OP = "3c1e5f0a-7b2d-4c9e-8f6a-1d2b3c4e5f60";

test("123: a lost response after a committed create, then the same retry, is never logged as failed (stage published: 503 attachment_status_required; stage consumed: 409 already used)", async () => {
  const operationId = FIXED_OP;
  const sources = [await stage(operationId, 0, "square-a.png"), await stage(operationId, 1, "square-b.png")];
  const key = randomUUID();
  const first = await invoke(request(composerMeta(operationId, sources), key));
  expect(first.statusCode).toBe(200);
  // (a) The stages are still `stored` but consumed (migration 26): the retry's insert is refused, nothing is written.
  const consumed = await invoke(request(composerMeta(operationId, sources), key));
  expect([consumed.statusCode, consumed.body.code, consumed.body.reason]).toEqual([409, "media_upload_key_conflict", "media_upload_already_used"]);
  keepAnswer("lostResponseRetryStageConsumed", "POST /verses/aesthetic/posts/create (same key and stagedMedia, after the first create committed; stages still stored)", consumed, null);
  // (b) The admission released the post, so its stages are `published`: the stage check answers status-first.
  for (const row of w.db.tables.media_upload_stages) row.status = "published";
  const published = await invoke(request(composerMeta(operationId, sources), key));
  expect([published.statusCode, published.body.code, published.body.reason]).toEqual([503, "media_upload_transient", "attachment_status_required"]);
  keepAnswer("lostResponseRetryStagePublished", "POST /verses/aesthetic/posts/create (same key and stagedMedia, after the first create committed; stages published)", published, null);
  const status = await composerStageStatus({ kind: "verse_post", userId: USER, scope: { verseType: "aesthetics" }, operationId, slot: 0, source: JSON.stringify(sources[0]) });
  // composer-stage .3 (PS-FUNC-WEB-492): the receipt also names the post that consumed the stage.
  expect(status).toEqual({ state: "published", reconciliationRequired: true, consumer: { state: "post", post: { id: "1", state: "posted" } } });
  author.stageStatusAfterCommit = { request: "POST /verses/aesthetic/posts/uploads/:operationId/0/status (same source)", body: status };
  expect(w.db.tables.rora_posts).toHaveLength(1);
  expect(outcomeCalls()).toEqual([]);
});

test("487: a create refused by the gate is one refused entry for the composer's operation; a stage read failure is one failed entry; neither posts", async () => {
  const operationId = FIXED_OP;
  const sources = [await stage(operationId, 0, "square-a.png")];
  w.gate = "rejected";
  const refused = await invoke(request(composerMeta(operationId, sources)));
  expect([refused.statusCode, refused.body.code]).toEqual([422, "content_refused"]);
  expect(outcomeCalls()).toEqual([["outcomeLog", "refused", operationId]]);
  keepAnswer("createRefused", "POST /verses/aesthetic/posts/create (stagedMedia; the publication gate refuses)", refused, "verse.post.refused (operation = the composer's operationId, as an opaque reference)");
  w.gate = "approved"; w.calls = [];
  const reads = w.db.client.from;
  w.db.client.from = (name) => (name === "media_upload_stages" ? { select: () => ({ eq: () => ({ in: async () => ({ data: null, error: { message: "fixture read failure" } }) }) }) } : reads(name));
  const failed = await invoke(request(composerMeta(operationId, sources)));
  w.db.client.from = reads;
  expect([failed.statusCode, failed.body.code, failed.body.reason]).toEqual([503, "media_upload_transient", undefined]);
  expect(outcomeCalls()).toEqual([["outcomeLog", "failed", operationId]]);
  keepAnswer("createFailed", "POST /verses/aesthetic/posts/create (stagedMedia; the stage read fails on Rora's side)", failed, "verse.post.failed (operation = the composer's operationId, as an opaque reference)");
  expect(w.db.tables.rora_posts).toHaveLength(0);
});

test("487: an upload refused at attach writes no owner-log entry (nothing was submitted to a Verse)", async () => {
  const operationId = randomUUID();
  const bytes = Buffer.concat([PNG, Buffer.from("sweep-test-generated-refused")]);
  const source = { name: "refused.png", type: "image/png", size: bytes.length, sha256: sha(bytes) };
  const upload = async () => { throw Object.assign(new Error("Fixture refusal"), { status: 422, code: "content_refused" }); };
  await expect(stageComposerMedia({ kind: "verse_post", userId: USER, scope: { verseType: "aesthetics" }, operationId, slot: 0,
    source: JSON.stringify(source), file: { buffer: bytes, mimetype: "image/png" } }, { upload, prescreen: async () => {} })).rejects.toMatchObject({ code: "content_refused" });
  expect(outcomeCalls()).toEqual([]);
});

test("the client contract fixtures (author) are exactly what the create answered", () => {
  const contract = JSON.parse(readFileSync(CONTRACT, "utf8"));
  if (process.env.RORA_WRITE_VERSE_LOG_FIXTURES === "1") writeFileSync(CONTRACT, `${JSON.stringify({ ...contract, fixtures: { ...contract.fixtures, author } }, null, 2)}\n`);
  else expect(author).toEqual(contract.fixtures.author);
  expect(Object.keys(author).sort()).toEqual(["createFailed", "createRefused", "lostResponseRetryStageConsumed", "lostResponseRetryStagePublished", "stageStatusAfterCommit"]);
});

// ── PS-FUNC-WEB-492 (android #2235 R227-492-CANONICAL-POST): the author's exact receipt for a lost create ─────────────
// The REAL stage status route handler (makeComposerStageHandlers + the real authorizeVerseComposer), the REAL stage and
// create functions, migration 26's consumer record and migration 47's owner-scoped read modelled above (the SQL is
// proven on PostgreSQL 17 by tests/composerStageConsumers.pgproof.mjs). Every fixture in
// contracts/composer-stage-contract.json `consumerFixtures` is checked against this output;
// RORA_WRITE_COMPOSER_STAGE_FIXTURES=1 rewrites only that key.
const STAGE_CONTRACT = new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/composer-stage-contract.json", import.meta.url);
const receipts = {};
const stageRoute = makeComposerStageHandlers({ kind: "verse_post", context: "versePostStage",
  authorize: (req) => authorizeVerseComposer(req, { subaccountFor: async () => ({ id: 10 }) }) });
async function statusOf(operationId, slot, source, { user = USER, verseType = "aesthetics" } = {}) {
  const res = { statusCode: 200, headers: {}, status(n) { this.statusCode = n; return this; }, set(k, v) { this.headers[k] = v; return this; },
    json(body) { this.body = body; return this; } };
  await stageRoute.status({ user: { id: user }, params: { operationId, slot: String(slot) }, query: { verseType }, body: { source: JSON.stringify(source) },
    headers: {} }, res);
  return res;
}
const shape = (res) => ({ status: res.statusCode, body: JSON.parse(JSON.stringify(res.body).replace(/"expiresAt":"[^"]+"/g, '"expiresAt":"<timestamp>"')) });
const keepReceipt = (name, request, res) => { receipts[name] = { request, ...shape(res) }; };
const STATUS = "POST /verses/aesthetic/posts/uploads/:operationId/:slot/status { source }";
const OP_A = "4a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d", OP_B = "5b1c2d3e-4f5a-4b6c-9d7e-8f9a0b1c2d3e";

test("492: a lost create response: each slot's status names the ONE consuming post (stored and published), the same post for every slot", async () => {
  const sources = [await stage(OP_A, 0, "square-a.png"), await stage(OP_A, 1, "square-b.png")];
  const created = await invoke(request(composerMeta(OP_A, sources)));       // its response is "lost"
  expect(created.statusCode).toBe(200);
  const slot0 = await statusOf(OP_A, 0, sources[0]);
  const slot1 = await statusOf(OP_A, 1, sources[1]);
  expect([slot0.body.state, slot0.body.consumer, slot1.body.consumer]).toEqual(["stored",
    { state: "post", post: { id: "1", state: "posted" } }, { state: "post", post: { id: "1", state: "posted" } }]);
  expect(slot0.body.contract).toBe("composer-stage-2026-11-01.3");
  keepReceipt("lostResponseStored", `${STATUS}, slot 0, after a committed 2-image create whose response was lost`, slot0);
  for (const row of w.db.tables.media_upload_stages) row.status = "published";
  const published = await statusOf(OP_A, 1, sources[1]);
  expect(published.body).toMatchObject({ state: "published", reconciliationRequired: true, consumer: { state: "post", post: { id: "1", state: "posted" } } });
  keepReceipt("lostResponsePublished", `${STATUS}, slot 1, the same post after its checks cleared (stage published)`, published);
});

test("492: held posts read as posted (no scan state); a moderation removal reads removed; a deleted post is committed-unavailable with its id", async () => {
  const sources = [await stage(OP_A, 0, "square-a.png")];
  await invoke(request(composerMeta(OP_A, sources)));
  for (const [visibility, expected, name] of [["soft_hidden", "posted", "heldPending"], ["quarantined", "posted", "heldRestricted"], ["removed", "removed", "removed"]]) {
    w.db.tables.moderation_subject_state = [{ subject_type: "post", subject_id: "1", visibility_state: visibility }];
    const res = await statusOf(OP_A, 0, sources[0]);
    expect(res.body.consumer).toEqual({ state: "post", post: { id: "1", state: expected } });
    expect(JSON.stringify(res.body)).not.toMatch(/soft_hidden|quarantin|review|scan|check|admission|reason/i);
    keepReceipt(name, `${STATUS}, the consuming post's moderation visibility is ${visibility}`, res);
  }
  w.db.tables.moderation_subject_state = [];
  w.db.tables.rora_posts = [];
  const deleted = await statusOf(OP_A, 0, sources[0]);
  expect(deleted.body.consumer).toEqual({ state: "post", post: { id: "1", state: "unavailable" } });
  keepReceipt("deletedParent", `${STATUS}, the consuming post was deleted (its row is gone)`, deleted);
});

test("492: same-content posts from two operations each name their own post; a reused stage stays with its first post (409 for the second)", async () => {
  const a = [await stage(OP_A, 0, "same.png")], b = [await stage(OP_B, 0, "same.png")];
  await invoke(request(composerMeta(OP_A, a)));
  await invoke(request(composerMeta(OP_B, b)));
  expect([(await statusOf(OP_A, 0, a[0])).body.consumer.post.id, (await statusOf(OP_B, 0, b[0])).body.consumer.post.id]).toEqual(["1", "2"]);
  const reuse = await invoke(request(composerMeta(OP_A, a)));
  expect([reuse.statusCode, reuse.body.reason]).toEqual([409, "media_upload_already_used"]);
  const after = await statusOf(OP_A, 0, a[0]);
  expect(after.body.consumer).toEqual({ state: "post", post: { id: "1", state: "posted" } });
  keepReceipt("sameContentOtherOperation", `${STATUS}, operation B (same bytes, name and caption as operation A)`, await statusOf(OP_B, 0, b[0]));
  expect(w.db.tables.rora_posts).toHaveLength(2);
});

test("492: another account or another Verse scope learns nothing (absent); a stage no post consumed answers consumer none", async () => {
  const sources = [await stage(OP_A, 0, "square-a.png")];
  const notYet = await statusOf(OP_A, 0, sources[0]);
  expect(notYet.body).toMatchObject({ state: "stored", consumer: { state: "none" } });
  keepReceipt("notConsumed", `${STATUS}, staged, no create committed with it`, notYet);
  await invoke(request(composerMeta(OP_A, sources)));
  const otherAccount = await statusOf(OP_A, 0, sources[0], { user: 31 });
  const otherVerse = await statusOf(OP_A, 0, sources[0], { verseType: "anime" });
  for (const res of [otherAccount, otherVerse]) {
    expect(res.body).toEqual({ contract: "composer-stage-2026-11-01.3", state: "absent" });
  }
  keepReceipt("otherAccount", `${STATUS} by account 31 for account 30's operation and file`, otherAccount);
  keepReceipt("otherVerse", `${STATUS} with verseType anime for an aesthetics stage`, otherVerse);
});

test("492: a published stage with no consumer record (consumed before migration 26) is unknown, never none; a failed read is 503; a server without migration 47 answers the .2 shape", async () => {
  const sources = [await stage(OP_A, 0, "square-a.png")];
  w.db.tables.media_upload_stages[0].status = "published";
  const legacy = await statusOf(OP_A, 0, sources[0]);
  expect(legacy.body).toMatchObject({ state: "published", reconciliationRequired: true, consumer: { state: "unknown" } });
  keepReceipt("legacyNoConsumerRecord", `${STATUS}, a stage published before migration 26 recorded consumers`, legacy);
  w.consumerRead = Object.assign(new Error("fixture read failure"), { code: "XX000" });
  const down = await statusOf(OP_A, 0, sources[0]);
  expect([down.statusCode, down.body.code]).toEqual([503, "media_upload_transient"]);
  keepReceipt("consumerReadUnavailable", `${STATUS}, the consumer read fails`, down);
  w.consumerRead = Object.assign(new Error("Could not find the function"), { code: "PGRST202" });
  const old = await statusOf(OP_A, 0, sources[0]);
  expect(old.body).toEqual({ contract: "composer-stage-2026-11-01.3", state: "published", reconciliationRequired: true });
});

test("492: a consumed stage past its window or cleaned answers consumed with its post; an unconsumed expired stage stays 410", async () => {
  const sources = [await stage(OP_A, 0, "square-a.png")];
  const idle = [await stage(OP_B, 0, "square-b.png")];
  await invoke(request(composerMeta(OP_A, sources)));
  for (const row of w.db.tables.media_upload_stages) row.expires_at = new Date(Date.now() - 1000).toISOString();
  const held = await statusOf(OP_A, 0, sources[0]);
  expect(held.body).toEqual({ contract: "composer-stage-2026-11-01.3", state: "consumed", consumer: { state: "post", post: { id: "1", state: "posted" } } });
  keepReceipt("consumedPastWindow", `${STATUS}, the post is still held and its stage is past the 24 h window`, held);
  w.db.tables.media_upload_stages[0].status = "cleaned";
  w.db.tables.rora_posts = [];
  const cleaned = await statusOf(OP_A, 0, sources[0]);
  expect(cleaned.body.consumer).toEqual({ state: "post", post: { id: "1", state: "unavailable" } });
  keepReceipt("consumedCleanedDeleted", `${STATUS}, the post was deleted and its stage cleaned`, cleaned);
  const expired = await statusOf(OP_B, 0, idle[0]);
  expect([expired.statusCode, expired.body.code]).toEqual([410, "media_upload_expired"]);
  keepReceipt("expiredNotConsumed", `${STATUS}, a stage past its window that no post consumed`, expired);
});

test("the composer-stage contract's consumer fixtures are exactly what the status route answered", () => {
  const contract = JSON.parse(readFileSync(STAGE_CONTRACT, "utf8"));
  if (process.env.RORA_WRITE_COMPOSER_STAGE_FIXTURES === "1") writeFileSync(STAGE_CONTRACT, `${JSON.stringify({ ...contract, consumerFixtures: receipts }, null, 2)}\n`);
  else expect(receipts).toEqual(contract.consumerFixtures);
  expect(Object.keys(receipts).sort()).toEqual(["consumedCleanedDeleted", "consumedPastWindow", "consumerReadUnavailable", "deletedParent",
    "expiredNotConsumed", "heldPending", "heldRestricted", "legacyNoConsumerRecord", "lostResponsePublished", "lostResponseStored", "notConsumed",
    "otherAccount", "otherVerse", "removed", "sameContentOtherOperation"]);
});
