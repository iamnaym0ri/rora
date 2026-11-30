/**
 * VERSE-B6 SR6-06 (iMac #624): a keyed Reader create keeps the PERMANENT upload
 * refusals the REAL upload path produces.
 *
 * Nothing in the upload path is mocked: the handler calls the real
 * `uploadToBucket` → `stageMediaUpload` → `uploadBytes` → the Channel Hub byte
 * inspector and the real image-decode worker (a child process). Only the
 * account-lifecycle RPC (`account_is_hidden`, answered false) and the private
 * bucket lookup are doubled, as in the iMac's probe; no storage is reached. The
 * rest of the harness (handler, writer, B5 operation, gate, in-memory receipt
 * trigger) is tests/verseB6ReaderCreateReplay.test.mjs's.
 *
 * Run: npx vitest run tests/verseB6ReaderUploadRefusals.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import sharp from "sharp";
// CHILD-SAFETY-L1 (PS-SAFE-API-709): the known-content check now runs on the
// original bytes BEFORE the decoder, so this file, which tests the decoder's
// refusals, clears that stage (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-reader-upload-refusals.env";
  process.env.SUPABASE_URL = "https://storage.b6-replay.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-replay-tests-not-a-real-key";
  process.env.GOOGLE_VISION_API_KEY = "b6-replay-fixture-only";
  process.env.EMBED_WORKER_URL = "https://worker.b6-replay.invalid";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.b6-replay.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6-replay-reference-secret";
  process.env.RORA_VERIFIER_KEY_ACTIVE = "test1";
  process.env.RORA_VERIFIER_KEY_TEST1 = Buffer.alloc(32, 7).toString("base64");
  delete process.env.RORA_PUBLICATION_GATE;
  return {
    policy: { active: true, autoRemove: ["b6-refused-fixture"], blocklist: ["zqxv-canary-hold"], media: false, text: true },
    memory: null, uploads: [], subjectState: null, subjectStateFails: false,
    removedIds: new Set(), resources: [], pause: null, failures: {},
    // SR6-06: the staged upload layer, modelled: one byte slot per request key.
    staged: new Map(), expiredKeys: new Set(), uploadGate: null, transientUpload: false,
    // Real upload path: only the account-lifecycle RPC and the bucket lookup are doubled.
    adminRpc: [], onAccountCheck: null, bucketCalls: 0,
  };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicy: async () => ({ id: "fixture-policy", is_active: mocks.policy.active, policy_config: {} }),
  getActivePolicyId: async () => "fixture-policy",
  getAutoRemovePatterns: async () => mocks.policy.autoRemove,
  getTextBlocklist: async () => mocks.policy.blocklist,
  isClassifierEnabled: async (name) => (name === "mediaScanning" ? mocks.policy.media : name === "textPatternMatching" ? mocks.policy.text : false),
  getAutoQuarantineThresholds: async () => ({ reportCount: 5, confidenceScore: 0.9 }),
  getAutoFlagThresholds: async () => ({ reportCount: 2, confidenceScore: 0.6 }),
  getRateLimits: async () => ({}),
  getPolicyConfig: async () => ({}),
  invalidatePolicyCache: () => {},
}));
// The CANONICAL moderation state a replay must report (SR6-02).
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectState: vi.fn(async () => {
    if (mocks.subjectStateFails) throw new Error("isolated moderation read failure");
    return mocks.subjectState;
  }),
}));
// Storage: an isolated in-memory store. A paused insert models a request that
// has passed its recovery read and is still running when the retry arrives.
vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (table) => {
      const q = mocks.memory.client.from(table);
      if (table === "rora_posts" && mocks.pause) {
        const gate = mocks.pause; mocks.pause = null;
        const single = q.single.bind(q);
        q.single = async () => { gate.reached(); await gate.release; return single(); };
      }
      return q;
    },
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  upsertEmbeddingJob: vi.fn(async () => {}),
  fetchVerseById: vi.fn(async () => ({ verse_id: 41, owner_user_id: 7, is_predefined: false,
    compiled_payload: { name: "Fixture Archive", manifest: { verseType: "editorial_journal", recipe: { key: "reader" } } } })),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => ({ verse_id: 41, user_id: Number(userId), subaccount_id: Number(userId) === 7 ? 9101 : 9102, status: "active", role: Number(userId) === 7 ? "owner" : "member" })),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => ({ id: "fixture-instance", status: "active", recipe_key: "reader", archetype_key: "editorial_journal" })),
}));
vi.mock("../verseArch/resources/verseResourceModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  listResourcesForVerse: vi.fn(async () => mocks.resources),
}));
vi.mock("../verseArch/health/healthSignalRecorder.js", async (importOriginal) => ({ ...(await importOriginal()), notePostPublication: () => {} }));
vi.mock("../verseArch/operationalTelemetry/contentEventEmitter.js", async (importOriginal) => ({ ...(await importOriginal()), observeContentChange: () => {} }));
vi.mock("../mediaArch/mediaRestrictions.js", async (importOriginal) => ({ ...(await importOriginal()), recordPostMediaRestriction: vi.fn(async () => ({ ok: true, restricted: 0 })) }));
vi.mock("../mediaArch/mediaInvalidation.js", async (importOriginal) => ({ ...(await importOriginal()), dispatchMediaInvalidation: vi.fn(async () => {}) }));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterPosts: vi.fn(async (rows) => rows.map((row) => (mocks.removedIds.has(String(row.id))
    ? { ...row, _moderation: { moderationState: "removed" } } : row))),
  moderateSharedContent: vi.fn(async () => ({ blocked: false })),
}));
vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, text: async () => "{}", json: async () => ({}) })));

vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: {
  rpc: async (name, args) => {
    mocks.adminRpc.push(name);
    if (name === "account_is_hidden") {
      if (mocks.onAccountCheck) { const hook = mocks.onAccountCheck; mocks.onAccountCheck = null; await hook(args); }
      return { data: false, error: null };
    }
    return { data: null, error: { message: `unexpected rpc ${name}` } };
  },
  storage: { getBucket: async () => { mocks.bucketCalls += 1; return { data: { public: false }, error: null }; } },
} }));

const verseService = await import("../verseArch/verseService.js");

const OWNER = 7;
const KEY = "0b6c0f3e-1d2a-4c5b-9e8f-7a6b5c4d3e2f";
const RESOURCE = "11111111-2222-4333-8444-555555555555";

function res() {
  return {
    statusCode: 200, body: null, headers: {}, locals: {},
    setHeader(name, value) { this.headers[name] = value; },
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}
async function create(meta, { userId = OWNER, files = [], header = null } = {}) {
  const response = res();
  await verseService.createAestheticPost({
    headers: header ? { "idempotency-key": header } : {}, user: { id: userId }, params: {}, query: {}, files,
    body: { meta: JSON.stringify({ caption: "The body of a harmless essay.", visibility: "public", ...meta }) },
    verseCtx: { userId, verseId: 41, verseType: "editorial_journal", subaccount: { id: userId === OWNER ? 9101 : 9102, user_id: userId },
      manifest: { recipe: { key: "reader" } } },
  }, response);
  return response;
}
const work = (extra = {}) => ({ reader: { kind: "work", title: "On harbours", excerpt: "A short essay.", discussionEnabled: true, ...extra } });
const rows = () => mocks.memory.tables.rora_posts;
const receipts = () => mocks.memory.tables.client_operation_receipts || [];
function pauseNextInsert() {
  let reached, release;
  const gate = { reached: null, release: new Promise((r) => { release = r; }) };
  const arrived = new Promise((r) => { gate.reached = r; });
  mocks.pause = gate;
  return { arrived, release };
}

beforeEach(() => {
  mocks.uploads.length = 0;
  mocks.subjectState = null;
  mocks.subjectStateFails = false;
  mocks.removedIds = new Set();
  mocks.resources = [{ id: RESOURCE, verse_id: 41, status: "active", moderation_status: "clean", resource_type: "link" }];
  mocks.pause = null;
  mocks.staged = new Map(); mocks.expiredKeys = new Set(); mocks.uploadGate = null; mocks.transientUpload = false;
  for (const key of Object.keys(mocks.failures)) delete mocks.failures[key];
  mocks.memory = createMemoryTables({
    rora_posts: [],
    client_operation_receipts: [],
    verse_sub_accounts: [
      { id: 9101, user_id: 7, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null },
      { id: 9102, user_id: 8, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null },
    ],
  }, { failures: mocks.failures, rpc: {
    // The unkeyed path keeps the RPC: a plain INSERT with the same mapping.
    create_verse_post: (args, tables) => {
      if (mocks.failures.rpcCreate) throw mocks.failures.rpcCreate;
      const row = { id: 5000 + tables.rora_posts.length, user_id: args.p_user_id, verse_subaccount_id: args.p_verse_subaccount_id,
        scope: "verse", verse_type: args.p_verse_type, verse_id: String(args.p_verse_id), post_type: "post",
        text_content: args.p_caption, media: args.p_media || [], visibility: args.p_visibility || "public",
        metadata: args.p_metadata || {}, created_at: new Date().toISOString() };
      tables.rora_posts.push(row);
      return row;
    },
  }, triggers: {
    // The live `record_client_operation_v1('main_post','user_id')`, modelled:
    // receipt in the same "transaction"; a duplicate key undoes the insert.
    rora_posts: (row, tables) => {
      if (!row.client_operation_id) return undefined;
      const list = (tables.client_operation_receipts ||= []);
      if (list.some((r) => r.user_id === Number(row.user_id) && r.kind === "main_post" && r.operation_id === row.client_operation_id)) {
        return { code: "23505", message: 'duplicate key value violates unique constraint "client_operation_receipts_pkey"' };
      }
      list.push({ user_id: Number(row.user_id), kind: "main_post", operation_id: row.client_operation_id,
        request_hash: row.client_request_hash, result_id: row.id, created_at: new Date().toISOString() });
      return undefined;
    },
  } });
});


const { prepareUploadBytes } = await import("../shared/uploadBytes.js");
const { typedUploadRefusal } = await import("../shared/mediaErrors.js");
const { AttachmentInspectionError } = await import("../verseArch/channelHub/attachments/attachmentInspection.js");

const png = (name, buffer) => ({ originalname: name, mimetype: "image/png", buffer, size: buffer.length });
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const keyed = (extra = {}) => ({ ...work(extra), idempotencyKey: KEY, mediaMeta: [{ kind: "image", name: "cover.png" }] });

describe("SR6-06 through the real upload path", () => {
  test("the iMac's probe: bad.png with bytes 'isolated' → 400 invalid_media_bytes, definite, nothing written, no storage reached", async () => {
    const response = await create(keyed(), { files: [png("bad.png", Buffer.from("isolated"))] });
    expect(response.statusCode).toBe(400);
    expect(response.body).toMatchObject({ ok: false, code: "invalid_media_bytes", definite: true, retryable: false,
      operation: { state: "not_committed" }, reason: "content_inspection" });
    expect(rows()).toHaveLength(0);
    expect(receipts()).toHaveLength(0);
    expect(mocks.bucketCalls).toBe(0);
  });
  test("a PNG signature with an undecodable body fails in the real decoder → 400 invalid_media_bytes", async () => {
    const corrupt = Buffer.concat([PNG_SIGNATURE, Buffer.from("this is not an image body, just bytes after the magic number")]);
    const response = await create(keyed(), { files: [png("cover.png", corrupt)] });
    expect(response.statusCode).toBe(400);
    expect(response.body).toMatchObject({ code: "invalid_media_bytes", definite: true, operation: { state: "not_committed" } });
    expect(rows()).toHaveLength(0);
  }, 20000);
  test("positive control: the same real path accepts a real PNG at byte preparation (the decoder works here)", async () => {
    const real = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#204060" } }).png().toBuffer();
    const file = png("ok.png", real);
    await expect(prepareUploadBytes(file)).resolves.toBe(file);
    expect(file.mimetype).toBe("image/png");
  }, 20000);
  test("status first: a racing original that committed under the key decides, even when this request's bytes are refused", async () => {
    // While this request is inside the upload (the account check), another
    // submission of the key commits its work and receipt.
    mocks.onAccountCheck = async () => {
      mocks.memory.tables.rora_posts.push({ id: 7001, user_id: OWNER, verse_id: "41", scope: "verse", post_type: "post",
        metadata: { reader: { kind: "work", title: "Winner" } }, visibility: "public", client_operation_id: KEY,
        client_request_hash: "v1:test1:" + "b".repeat(64), created_at: new Date().toISOString() });
      mocks.memory.tables.client_operation_receipts.push({ user_id: OWNER, kind: "main_post", operation_id: KEY,
        request_hash: "v1:test1:" + "b".repeat(64), result_id: 7001, created_at: new Date().toISOString() });
    };
    const response = await create(keyed(), { files: [png("bad.png", Buffer.from("isolated"))] });
    expect(response.statusCode).toBe(409);
    expect(response.body.code).toBe("READER_IDEMPOTENCY_MISMATCH");
    expect(rows()).toHaveLength(1);
  });
  test("if the receipt can't be re-read after the refusal, the answer is unknown (503), never a guess", async () => {
    mocks.onAccountCheck = async () => { mocks.failures["client_operation_receipts:select"] = { code: "57014", message: "statement timeout" }; };
    const response = await create(keyed(), { files: [png("bad.png", Buffer.from("isolated"))] });
    expect(response.statusCode).toBe(503);
    expect(response.body.code).toBe("READER_CREATE_STATE_UNKNOWN");
    expect(rows()).toHaveLength(0);
  });
  test("an unkeyed create keeps its existing answer for the same bytes", async () => {
    const response = await create({ ...work(), mediaMeta: [{ kind: "image", name: "cover.png" }] }, { files: [png("bad.png", Buffer.from("isolated"))] });
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBeUndefined();
  });
});

describe("SR6-06: every byte-inspector refusal maps onto the permanent vocabulary; nothing else does", () => {
  test.each([
    ["CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH", "invalid_media_bytes", 400],
    ["CHANNEL_HUB_ATTACHMENT_EMPTY", "invalid_media_bytes", 400],
    ["CHANNEL_HUB_ATTACHMENT_NAME_INVALID", "invalid_media_bytes", 400],
    ["CHANNEL_HUB_ATTACHMENT_TYPE_UNSUPPORTED", "unsupported_media_type", 400],
    ["CHANNEL_HUB_ATTACHMENT_TOO_LARGE", "file_too_large", 400],
  ])("%s → %s", (code, typed, status) => {
    expect(typedUploadRefusal(new AttachmentInspectionError(code, "x"))).toMatchObject({ code: typed, status });
  });
  test("an unknown inspector code, a look-alike error or a dependency failure stays untyped (never a definite 400)", () => {
    expect(typedUploadRefusal(new AttachmentInspectionError("CHANNEL_HUB_ATTACHMENT_SOMETHING_NEW", "x"))).toBeNull();
    expect(typedUploadRefusal(Object.assign(new Error("x"), { code: "CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH", httpStatus: 400 }))).toBeNull();
    expect(typedUploadRefusal(Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }))).toBeNull();
  });
});
