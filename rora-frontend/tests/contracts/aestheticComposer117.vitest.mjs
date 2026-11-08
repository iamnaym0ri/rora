// Client-owned integration proof. Mock seams mirror server117; product handlers are imported unchanged.
import { readFileSync } from "node:fs";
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
vi.mock("../../../backend-logic/shared/db.js", () => ({ supabase: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) }, query: () => { throw Error("unexpected SQL"); } }));
vi.mock("../../../backend-logic/shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) } }));
vi.mock("../../../backend-logic/shared/logger.js", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock("../../../backend-logic/verseArch/verseModel.js", async (load) => ({ ...await load(),
  fetchSubAccountUser: async (user, type) => ({ id: 10, user_id: user, versetype: type }),
  fetchVerseById: async () => ({ verse_id: 1, status: "active", is_predefined: true }),
  fetchActiveMembership: async () => ({ status: "active", role: "member" }),
  upsertEmbeddingJob: async () => {},
}));
vi.mock("../../../backend-logic/verseArch/shared/verseRuntimeContext.js", async (load) => ({ ...await load(), ensureManifest: async () => ({ recipe: { key: "aesthetic" } }) }));
vi.mock("../../../backend-logic/moderationArch/moderation/publicationGate.js", async (load) => ({ ...await load(),
  screenForPublication: async (args) => { w.calls.push(["gate", args.mediaUrls?.length ?? 0]); return { outcome: w.gate, reasonCodes: [], safeReason: "Fixture refusal" }; },
  gateBlockFor: (gate) => (gate.outcome === "held" ? { hold: true } : null) }));
vi.mock("../../../backend-logic/moderationArch/moderationHooks.js", async (load) => ({ ...await load(), moderateSharedContent: async () => {}, filterSinglePost: async (p) => p }));
vi.mock("../../../backend-logic/mediaArch/mediaRestrictions.js", () => ({ recordPostMediaRestriction: async () => {} }));
vi.mock("../../../backend-logic/verseArch/health/healthSignalRecorder.js", async (load) => ({ ...await load(), notePostPublication: async () => {} }));
vi.mock("../../../backend-logic/verseArch/operationalTelemetry/contentEventEmitter.js", async (load) => ({ ...await load(), observeContentChange: () => {} }));
vi.mock("../../../backend-logic/verseArch/services/versePostOutcomeLog.js", async (load) => ({ ...await load(),
  recordVersePostOutcome: async (entry) => { w.calls.push(["outcomeLog", entry.outcome]); return null; } }));
import { createMemoryTables } from "../../../backend-logic/tests/helpers/memoryTables.mjs";
import { createAestheticPost } from "../../../backend-logic/verseArch/verseService.js";
import { stageComposerMedia } from "../../../backend-logic/shared/composerStagedMedia.js";

const USER = 30;
const sha = (b) => createHash("sha256").update(b).digest("hex");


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


test("actual Chromium Aesthetic composer payload → real stage → real create → one post, exact caption/layout/image", async () => {
  const capture = JSON.parse(readFileSync(new URL("../../../docs/reports/platform-sweep-2026-10/android/evidence/release227-client/posting-browser.json", import.meta.url))).payloads[0];
  expect(capture).toBeTruthy();
  const {create, upload: picked} = capture;
  const meta = JSON.parse(create.fields.find(([key]) => key === "meta")[1]);
  const operationId = meta.stagedMedia.operationId, slot = meta.stagedMedia.items[0].slot;
  expect(create.key).toBe(operationId);
  const bytes = Buffer.from(picked.bytes);
  expect(sha(bytes)).toBe(picked.source.sha256);
  const upload = async ({folder, ownerId, requestKey, intendedUse}) => {
    const {composerStageBinding} = await import("../../../backend-logic/shared/composerStagedMedia.js");
    const target = composerStageBinding({kind:"verse_post", userId:ownerId, scope:{verseType:"aesthetics"}, operationId, slot});
    w.db.tables.media_upload_stages.push({id:randomUUID(), request_key:target.key, object_id:randomUUID(), bucket:process.env.SUPABASE_MEDIA_BUCKET || "rora-media", object_key:folder+"/generated.png", owner_user_id:ownerId, authority:"owned", intended_audience:"owner", intended_use:intendedUse({mediaClass:"image"}), sha256:sha(bytes), size_bytes:bytes.length, mime_type:"image/png", status:"stored", expires_at:new Date(Date.now()+86400000).toISOString()});
    expect(requestKey).toBe(target.attempt); return {mediaClass:"image"};
  };
  const staged = await stageComposerMedia({kind:"verse_post", userId:USER, scope:{verseType:"aesthetics"}, operationId, slot, source:JSON.stringify(picked.source), file:{buffer:bytes,mimetype:"image/png"}}, {upload, prescreen:async()=>{}});
  expect(staged.state).toBe("stored");
  const res = await invoke(request(meta, create.key));
  expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
  expect(w.db.tables.rora_posts).toHaveLength(1);
  const post = w.db.tables.rora_posts[0];
  expect(post.text_content).toBe("Shapes #fixture");
  expect(post.metadata.style).toEqual({layout:"carousel",grain:20});
  expect(post.media).toHaveLength(1);
  expect(post.media[0].storagePath).toBe(w.db.tables.media_upload_stages[0].object_key);
  expect(post.media[0].isCover).toBe(true);
  expect(w.calls.filter(([name])=>name==="commit_verse_text_post_v1")).toHaveLength(0);
});
