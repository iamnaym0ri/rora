/**
 * VERSE-B6 C6-OP.1 (a) — a Reader work create is replayed, never published twice.
 *
 * Isolated ambiguous-response fixtures. The real handler (`createAestheticPost`),
 * the real Reader authority, metadata validation and publication gate run;
 * `rora_posts` is an in-memory table (tests/helpers/memoryTables.mjs) and the
 * `create_verse_post` RPC is doubled as an INSERT into it — which is exactly
 * what the live function is (read-only catalog read, B6 unit A). No request
 * leaves the process; nothing real is written.
 *
 * "Lost response" is modelled the only way it can be from the server's side:
 * the first request commits and its response is thrown away; the client then
 * sends the same operation again.
 *
 * Run: npx vitest run tests/verseB6ReaderCreateReplay.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-reader-replay.env";
  process.env.SUPABASE_URL = "https://storage.b6-replay.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-replay-tests-not-a-real-key";
  process.env.GOOGLE_VISION_API_KEY = "b6-replay-fixture-only";
  process.env.EMBED_WORKER_URL = "https://worker.b6-replay.invalid";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.b6-replay.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6-replay-reference-secret";
  delete process.env.RORA_PUBLICATION_GATE;
  return {
    policy: { active: true, autoRemove: ["b6-refused-fixture"], blocklist: ["b6-held-fixture"], media: false, text: true },
    memory: null,
    creates: [],
    uploads: [],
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
vi.mock("../moderationArch/moderation/repository.js", () => ({ getSubjectState: vi.fn(async () => null) }));

// The only database a handler reaches: an isolated in-memory store.
// Some modules capture the client at import, so it delegates at call time.
vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (...args) => mocks.memory.client.from(...args),
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));

vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  // The live create_verse_post is a plain INSERT … RETURNING (no dedup); so is this.
  createVersePost: vi.fn(async (args) => {
    const row = {
      id: 5000 + mocks.creates.length + 1, user_id: args.userId, verse_id: String(args.verseId),
      verse_subaccount_id: args.verseSubaccountId, text_content: args.caption || null, visibility: args.visibility,
      metadata: args.metadata, media: args.media, created_at: "2026-10-21T00:00:00.000001+00:00",
      updated_at: "2026-10-21T00:00:00.000001+00:00",
    };
    mocks.creates.push(args);
    mocks.memory.tables.rora_posts.push(row);
    return row;
  }),
  upsertEmbeddingJob: vi.fn(async () => {}),
  fetchVerseById: vi.fn(async () => ({ verse_id: 41, owner_user_id: 7, is_predefined: false,
    compiled_payload: { name: "Fixture Archive", manifest: { verseType: "editorial_journal", recipe: { key: "reader" } } } })),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => ({ verse_id: 41, user_id: Number(userId), subaccount_id: Number(userId) === 7 ? 9101 : 9102, status: "active", role: Number(userId) === 7 ? "owner" : "member" })),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => ({ id: "fixture-instance", status: "active", recipe_key: "reader", archetype_key: "editorial_journal" })),
}));
vi.mock("../verseArch/health/healthSignalRecorder.js", async (importOriginal) => ({ ...(await importOriginal()), notePostPublication: () => {} }));
vi.mock("../shared/mediaUpload.js", () => ({
  uploadToBucket: vi.fn(async ({ file, folder }) => {
    const objectKey = `${folder}/${mocks.uploads.length + 1}-${file.originalname}`;
    mocks.uploads.push(objectKey);
    return { publicUrl: `https://storage.b6-replay.invalid/storage/v1/object/public/rora-media/${objectKey}`, objectKey, bucket: "rora-media", mediaId: "00000000-0000-4000-8000-000000000123" };
  }),
}));
vi.mock("../mediaArch/mediaRestrictions.js", async (importOriginal) => ({ ...(await importOriginal()), recordPostMediaRestriction: vi.fn(async () => ({ ok: true, restricted: 0 })) }));
vi.mock("../mediaArch/mediaInvalidation.js", async (importOriginal) => ({ ...(await importOriginal()), dispatchMediaInvalidation: vi.fn(async () => {}) }));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterPosts: vi.fn(async (rows) => rows),
  moderateSharedContent: vi.fn(async () => ({ blocked: false })),
}));
vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, text: async () => "{}", json: async () => ({}) })));

const verseService = await import("../verseArch/verseService.js");

const OWNER = 7;
const KEY = "0b6c0f3e-1d2a-4c5b-9e8f-7a6b5c4d3e2f";

function res() {
  return {
    statusCode: 200, body: null, headers: {}, locals: {},
    setHeader(name, value) { this.headers[name] = value; },
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

async function create(meta, { userId = OWNER, files = [] } = {}) {
  const response = res();
  await verseService.createAestheticPost({
    headers: {}, user: { id: userId }, params: {}, query: {}, files,
    body: { meta: JSON.stringify({ caption: "The body of a harmless essay.", visibility: "public", ...meta }) },
    verseCtx: { userId, verseId: 41, verseType: "editorial_journal", subaccount: { id: userId === OWNER ? 9101 : 9102, user_id: userId },
      manifest: { recipe: { key: "reader" } } },
  }, response);
  return response;
}

const work = (extra = {}) => ({ reader: { kind: "work", title: "On harbours", excerpt: "A short essay.", discussionEnabled: true, ...extra } });
const rows = () => mocks.memory.tables.rora_posts;

beforeEach(() => {
  mocks.creates.length = 0;
  mocks.uploads.length = 0;
  mocks.memory = createMemoryTables({
    rora_posts: [],
    verse_sub_accounts: [
      { id: 9101, user_id: 7, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null },
      { id: 9102, user_id: 8, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null },
    ],
  });
});

describe("Reader work create: keyed replay", () => {
  test("without a key, behaviour is unchanged: two submissions publish two works", async () => {
    expect((await create(work())).statusCode).toBe(200);
    expect((await create(work())).statusCode).toBe(200);
    expect(rows()).toHaveLength(2);
  });

  test("a lost response retried with the same key and payload returns the first work and writes nothing", async () => {
    const first = await create({ ...work(), idempotencyKey: KEY });
    expect(first.statusCode).toBe(200);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].metadata.readerIntake).toMatchObject({ key: KEY });
    expect(rows()[0].metadata.readerIntake.requestHash).toMatch(/^[0-9a-f]{64}$/);
    // The response above is "lost". The client retries the same operation.
    const retry = await create({ ...work(), idempotencyKey: KEY });
    expect(retry.statusCode).toBe(200);
    expect(retry.body).toMatchObject({ ok: true, replayed: true, postId: first.body.postId });
    expect(rows()).toHaveLength(1);
    expect(mocks.creates).toHaveLength(1);
  });

  test("a retry uploads nothing: the replay check runs before media upload", async () => {
    const file = { originalname: "essay.pdf", mimetype: "application/pdf", buffer: Buffer.from("%PDF-1.4 fixture"), size: 16 };
    const meta = { ...work(), idempotencyKey: KEY, mediaMeta: [{ kind: "file", name: "essay.pdf" }] };
    expect((await create(meta, { files: [file] })).statusCode).toBe(200);
    expect(mocks.uploads).toHaveLength(1);
    const retry = await create(meta, { files: [file] });
    expect(retry.body.replayed).toBe(true);
    expect(mocks.uploads).toHaveLength(1);
    expect(rows()).toHaveLength(1);
  });

  test("the same key with a different request is a conflict, never a replay", async () => {
    expect((await create({ ...work(), idempotencyKey: KEY })).statusCode).toBe(200);
    const changed = await create({ ...work({ title: "A different essay" }), idempotencyKey: KEY });
    expect(changed.statusCode).toBe(409);
    expect(changed.body.code).toBe("READER_IDEMPOTENCY_MISMATCH");
    expect(rows()).toHaveLength(1);
  });

  test("a malformed key is refused, not ignored", async () => {
    const response = await create({ ...work(), idempotencyKey: "retry-1" });
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBe("READER_IDEMPOTENCY_KEY_INVALID");
    expect(rows()).toHaveLength(0);
  });

  test("a key is scoped to its author: another account's identical key never matches", async () => {
    mocks.memory.tables.rora_posts.push({ id: 4999, user_id: 8, verse_id: "41", visibility: "public",
      metadata: { reader: { kind: "work", title: "Someone else" }, readerIntake: { key: KEY, requestHash: "f".repeat(64) } } });
    const response = await create({ ...work(), idempotencyKey: KEY });
    expect(response.statusCode).toBe(200);
    expect(response.body.replayed).toBeUndefined();
    expect(rows()).toHaveLength(2);
  });

  test("replaying a create that was held for review still says it is in review", async () => {
    const first = await create({ ...work({ excerpt: "b6-held-fixture" }), idempotencyKey: KEY });
    expect(first.statusCode).toBe(200);
    expect(first.body.review?.status).toBe("in_review");
    const retry = await create({ ...work({ excerpt: "b6-held-fixture" }), idempotencyKey: KEY });
    expect(retry.body).toMatchObject({ replayed: true, review: { status: "in_review" } });
    expect(rows()).toHaveLength(1);
  });

  test("a member cannot publish, with or without a key", async () => {
    const response = await create({ ...work(), idempotencyKey: KEY }, { userId: 8 });
    expect(response.statusCode).toBe(403);
    expect(rows()).toHaveLength(0);
  });
});
