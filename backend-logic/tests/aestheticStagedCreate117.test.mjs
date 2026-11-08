// PS-FUNC-API-117 (round 2.2.7, owner walkthrough 8 Nov): an Aesthetic image post is staged on attach and then
// created by reference. The live create answered 503 text_post_operation_unavailable (260 bytes) because the
// handler treated the composer's `meta.stagedMedia` OBJECT as "no staged media" and adopted the axios
// Idempotency-Key as a text-post receipt, whose commit refuses any post with media.
// These tests run the REAL stage (stageComposerMedia) and the REAL create handler (createAestheticPost) against
// in-memory tables, with the exact meta the AestheticPhoneComposer sends (images, caption, layout fields,
// mediaMeta, stagedMedia) and the Idempotency-Key the shared axios interceptor adds to every FormData request.
import { beforeEach, expect, test, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
const w = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/aesthetic-117.env"; process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture"; process.env.RORA_VERIFIER_KEY_ACTIVE = "test1";
  process.env.RORA_VERIFIER_KEY_TEST1 = Buffer.alloc(32, 7).toString("base64"); delete process.env.EMBED_WORKER_URL;
  return { db: null, gate: "approved", calls: [] };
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
  recordVersePostOutcome: async (entry) => { w.calls.push(["outcomeLog", entry.outcome]); return null; } }));
import { createMemoryTables } from "./helpers/memoryTables.mjs";
import { createAestheticPost } from "../verseArch/verseService.js";
import { stageComposerMedia } from "../shared/composerStagedMedia.js";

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
  w.gate = "approved"; w.calls = [];
  w.db = createMemoryTables({ rora_posts: [], verse_text_post_operations: [], media_upload_stages: [], verses: [{ verse_id: 1, is_predefined: true }] }, { rpc: {
    account_is_hidden: () => false,
    create_verse_post: (a, t) => { w.calls.push(["create_verse_post", (a.p_media || []).length]);
      const post = { id: t.rora_posts.length + 1, user_id: a.p_user_id, verse_subaccount_id: a.p_verse_subaccount_id, verse_id: String(a.p_verse_id),
        verse_type: a.p_verse_type, metadata: a.p_metadata, media: a.p_media, text_content: a.p_caption, visibility: a.p_visibility };
      t.rora_posts.push(post); return post; },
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
