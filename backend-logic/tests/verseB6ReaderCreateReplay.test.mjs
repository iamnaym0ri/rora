/**
 * VERSE-B6 C6-OP.1 / SR6-01..03 — a keyed Reader work create is ONE durable
 * operation.
 *
 * The real handler (`createAestheticPost`), the real Verse post writer
 * (`sharedModels.createVersePost` → B5 `insertOperationRow`), the real B5
 * operation identity and the real publication gate run. Storage is an isolated
 * in-memory store whose `rora_posts` insert trigger models the live
 * `record_client_operation` trigger: a keyed row writes its receipt under the
 * receipts primary key (user_id, kind, operation_id) and a second row with the
 * same key fails with 23505 and is undone. The live trigger's own atomicity is
 * proven on PostgreSQL in tests/verseB6Sr6Boundaries.pgproof.mjs.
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
  process.env.RORA_VERIFIER_KEY_ACTIVE = "test1";
  process.env.RORA_VERIFIER_KEY_TEST1 = Buffer.alloc(32, 7).toString("base64");
  delete process.env.RORA_PUBLICATION_GATE;
  return {
    policy: { active: true, autoRemove: ["b6-refused-fixture"], blocklist: ["zqxv-canary-hold"], media: false, text: true },
    memory: null, uploads: [], subjectState: null, subjectStateFails: false,
    removedIds: new Set(), resources: [], pause: null, failures: {},
    // SR6-06: the staged upload layer, modelled: one byte slot per request key.
    staged: new Map(), expiredKeys: new Set(), uploadGate: null, transientUpload: false,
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
vi.mock("../shared/mediaUpload.js", () => ({
  uploadToBucket: vi.fn(async ({ file, folder, requestKey }) => {
    // The real staged upload's typed answers (shared/mediaErrors.js): invalid
    // bytes 400, an expired stage 410, the key's slot holding other bytes 409.
    const { mediaError } = await import("../shared/mediaErrors.js");
    if (mocks.uploadGate) { const gate = mocks.uploadGate; mocks.uploadGate = null; gate.reached(); await gate.release; }
    if (String(file.buffer).startsWith("INVALID")) throw mediaError("invalid_media_bytes");
    if (requestKey && mocks.expiredKeys.has(requestKey)) throw mediaError("media_upload_expired");
    if (mocks.transientUpload) throw mediaError("media_upload_transient");
    if (requestKey) {
      const bytes = String(file.buffer);
      if (mocks.staged.has(requestKey) && mocks.staged.get(requestKey) !== bytes) throw mediaError("media_upload_key_conflict");
      mocks.staged.set(requestKey, bytes);
    }
    const objectKey = `${folder}/${requestKey || `${mocks.uploads.length + 1}`}-${file.originalname}`;
    mocks.uploads.push(objectKey);
    return { publicUrl: `https://storage.b6-replay.invalid/storage/v1/object/public/rora-media/${objectKey}`, objectKey, bucket: "rora-media", mediaId: "00000000-0000-4000-8000-000000000123" };
  }),
}));
vi.mock("../mediaArch/mediaRestrictions.js", async (importOriginal) => ({ ...(await importOriginal()), recordPostMediaRestriction: vi.fn(async () => ({ ok: true, restricted: 0 })) }));
vi.mock("../mediaArch/mediaInvalidation.js", async (importOriginal) => ({ ...(await importOriginal()), dispatchMediaInvalidation: vi.fn(async () => {}) }));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterPosts: vi.fn(async (rows) => rows.map((row) => (mocks.removedIds.has(String(row.id))
    ? { ...row, _moderation: { moderationState: "removed" } } : row))),
  moderateSharedContent: vi.fn(async () => ({ blocked: false })),
}));
vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, text: async () => "{}", json: async () => ({}) })));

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

describe("SR6-01: one durable operation per key", () => {
  test("without a key, behaviour is unchanged: two submissions publish two works", async () => {
    expect((await create(work())).statusCode).toBe(200);
    expect((await create(work())).statusCode).toBe(200);
    expect(rows()).toHaveLength(2);
    expect(receipts()).toHaveLength(0);
  });

  test("a keyed create writes its receipt with the row (B5 boundary, kind main_post)", async () => {
    const first = await create({ ...work(), idempotencyKey: KEY });
    expect(first.statusCode).toBe(200);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ client_operation_id: KEY, scope: "verse", post_type: "post" });
    expect(rows()[0].metadata.readerIntake).toBeUndefined();
    expect(receipts()).toEqual([expect.objectContaining({ user_id: OWNER, kind: "main_post", operation_id: KEY, result_id: rows()[0].id })]);
  });

  test("a sequential retry after a lost response returns the first work and writes nothing", async () => {
    const first = await create({ ...work(), idempotencyKey: KEY });
    const retry = await create({ ...work(), idempotencyKey: KEY });
    expect(retry.body).toMatchObject({ ok: true, replayed: true, postId: first.body.postId });
    expect(rows()).toHaveLength(1);
  });

  test("PAUSE / RETRY / RESUME: a retry that overtakes a still-running original yields one work, both answers name it", async () => {
    const meta = { ...work(), idempotencyKey: KEY };
    const paused = pauseNextInsert();
    const original = create(meta);        // passes its recovery read, then waits at the insert
    await paused.arrived;
    const retry = await create(meta);     // the client gave up and resent the same operation
    expect(retry.statusCode).toBe(200);
    expect(rows()).toHaveLength(1);
    paused.release();                     // the original resumes and reaches the database
    const resumed = await original;
    expect(resumed.statusCode).toBe(200);
    expect(resumed.body).toMatchObject({ ok: true, replayed: true, postId: retry.body.postId });
    expect(rows()).toHaveLength(1);
    expect(receipts()).toHaveLength(1);
  });

  test("the standard Idempotency-Key header works, and a header/alias disagreement is refused", async () => {
    const first = await create(work(), { header: KEY });
    expect(first.statusCode).toBe(200);
    expect((await create(work(), { header: KEY })).body).toMatchObject({ replayed: true, postId: first.body.postId });
    const clash = await create({ ...work(), idempotencyKey: "2b6c0f3e-1d2a-4c5b-9e8f-7a6b5c4d3e2f" }, { header: KEY });
    expect(clash.statusCode).toBe(400);
    expect(clash.body.code).toBe("READER_IDEMPOTENCY_KEY_INVALID");
  });

  test("a racing retry with files stages under the SAME request keys (no orphan) and no second row", async () => {
    const file = { originalname: "essay.pdf", mimetype: "application/pdf", buffer: Buffer.from("%PDF-1.4 fixture"), size: 16 };
    const meta = { ...work(), idempotencyKey: KEY, mediaMeta: [{ kind: "file", name: "essay.pdf" }] };
    const paused = pauseNextInsert();
    const original = create(meta, { files: [file] });   // uploads, then waits at the insert
    await paused.arrived;
    const retry = await create(meta, { files: [file] }); // uploads again (nothing committed yet), commits
    paused.release();
    const resumed = await original;                     // loses on the receipt key, replays
    expect(retry.statusCode).toBe(200);
    expect(resumed.body).toMatchObject({ replayed: true, postId: retry.body.postId });
    expect(mocks.uploads).toHaveLength(2);
    expect(mocks.uploads[0]).toBe(mocks.uploads[1]);    // B5 staged upload: same key reuses the object
    expect(mocks.uploads[0]).toContain(`${KEY}:0`);
    expect(rows()).toHaveLength(1);
    // A later sequential retry replays before any upload.
    expect((await create(meta, { files: [file] })).body.replayed).toBe(true);
    expect(mocks.uploads).toHaveLength(2);
  });

  test("the same key with a different request is a conflict, never a replay", async () => {
    expect((await create({ ...work(), idempotencyKey: KEY })).statusCode).toBe(200);
    const changed = await create({ ...work({ title: "A different essay" }), idempotencyKey: KEY });
    expect(changed.statusCode).toBe(409);
    expect(changed.body.code).toBe("READER_IDEMPOTENCY_MISMATCH");
    expect(rows()).toHaveLength(1);
  });

  test("the fingerprint is the request's content: a re-serialized meta with another key order still replays", async () => {
    const first = await create({ ...work(), idempotencyKey: KEY });
    const response = res();
    const meta = { ...work(), idempotencyKey: KEY, caption: "The body of a harmless essay.", visibility: "public" };
    const reordered = Object.fromEntries(Object.entries(meta).reverse());
    await verseService.createAestheticPost({ headers: {}, user: { id: OWNER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify(reordered, null, 2) },
      verseCtx: { userId: OWNER, verseId: 41, verseType: "editorial_journal", subaccount: { id: 9101, user_id: OWNER }, manifest: { recipe: { key: "reader" } } },
    }, response);
    expect(response.body).toMatchObject({ replayed: true, postId: first.body.postId });
    expect(rows()).toHaveLength(1);
  });
  test("a malformed key is refused, not ignored", async () => {
    const response = await create({ ...work(), idempotencyKey: "retry-1" });
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBe("READER_IDEMPOTENCY_KEY_INVALID");
    expect(rows()).toHaveLength(0);
  });

  test("a member cannot publish, keyed or not", async () => {
    expect((await create({ ...work(), idempotencyKey: KEY }, { userId: 8 })).statusCode).toBe(403);
    expect(rows()).toHaveLength(0);
  });
});

describe("SR6-01: a keyed create never answers an ambiguous failure as definitive", () => {
  test("a racing retry with a DIFFERENT request under the same key: one work, and the loser is a conflict", async () => {
    const paused = pauseNextInsert();
    const original = create({ ...work(), idempotencyKey: KEY });
    await paused.arrived;
    const changed = await create({ ...work({ title: "Changed before the first answered" }), idempotencyKey: KEY });
    expect(changed.statusCode).toBe(200);
    paused.release();
    const resumed = await original;
    expect(resumed.statusCode).toBe(409);
    expect(resumed.body.code).toBe("READER_IDEMPOTENCY_MISMATCH");
    expect(rows()).toHaveLength(1);
  });
  test("the receipt can't be read: unknown (503, retryable), and nothing is written", async () => {
    mocks.failures["client_operation_receipts:select"] = { code: "57014", message: "statement timeout" };
    const response = await create({ ...work(), idempotencyKey: KEY });
    expect(response.statusCode).toBe(503);
    expect(response.body).toMatchObject({ code: "READER_CREATE_STATE_UNKNOWN", retryable: true });
    expect(rows()).toHaveLength(0);
  });
  test("the insert fails without an answer: unknown (503); the same-key retry then publishes exactly once", async () => {
    mocks.failures["rora_posts:insert"] = { code: "08006", message: "connection failure" };
    const first = await create({ ...work(), idempotencyKey: KEY });
    expect(first.statusCode).toBe(503);
    expect(first.body.code).toBe("READER_CREATE_STATE_UNKNOWN");
    delete mocks.failures["rora_posts:insert"];
    const retry = await create({ ...work(), idempotencyKey: KEY });
    expect(retry.statusCode).toBe(200);
    expect(retry.body.replayed).toBeUndefined();
    expect((await create({ ...work(), idempotencyKey: KEY })).body).toMatchObject({ replayed: true, postId: retry.body.postId });
    expect(rows()).toHaveLength(1);
  });
  test("an unkeyed create keeps its existing failure answer (400)", async () => {
    mocks.failures.rpcCreate = { code: "08006", message: "connection failure" };
    const response = await create(work());
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBeUndefined();
    expect(rows()).toHaveLength(0);
  });
});

describe("SR6-06: permanent upload outcomes stay typed; a racing committed winner is reconciled", () => {
  const pdf = (text) => ({ originalname: "essay.pdf", mimetype: "application/pdf", buffer: Buffer.from(text), size: text.length });
  const withFile = (extra = {}) => ({ ...work(extra), idempotencyKey: KEY, mediaMeta: [{ kind: "file", name: "essay.pdf" }] });
  function holdNextUpload() {
    let release;
    const gate = { reached: null, release: new Promise((r) => { release = r; }) };
    const arrived = new Promise((r) => { gate.reached = r; });
    mocks.uploadGate = gate;
    return { arrived, release };
  }
  test("invalid bytes: 400 invalid_media_bytes, definite, not committed; never 'resend'", async () => {
    const response = await create(withFile(), { files: [pdf("INVALID-not-a-pdf")] });
    expect(response.statusCode).toBe(400);
    expect(response.body).toMatchObject({ ok: false, code: "invalid_media_bytes", definite: true, retryable: false, operation: { state: "not_committed" } });
    expect(rows()).toHaveLength(0);
    expect(receipts()).toHaveLength(0);
  });
  test("an expired upload stage: 410 media_upload_expired, nothing committed under the key, not retryable", async () => {
    mocks.expiredKeys.add(`${KEY}:0`);
    const response = await create(withFile(), { files: [pdf("%PDF-1.4 essay")] });
    expect(response.statusCode).toBe(410);
    expect(response.body).toMatchObject({ code: "media_upload_expired", retryable: false, operation: { state: "not_found" } });
    expect(response.body.definite).toBeUndefined();
    expect(rows()).toHaveLength(0);
  });
  test("changed bytes race the still-running original under the same key: 409 media_upload_key_conflict; the original still commits once", async () => {
    const paused = pauseNextInsert();
    const original = create(withFile(), { files: [pdf("%PDF-1.4 original")] });   // staged A, waits at the insert
    await paused.arrived;
    const racing = await create(withFile(), { files: [pdf("%PDF-1.4 changed")] }); // same key, other bytes
    expect(racing.statusCode).toBe(409);
    expect(racing.body).toMatchObject({ code: "media_upload_key_conflict", retryable: false, operation: { state: "not_found" } });
    paused.release();
    const committed = await original;
    expect(committed.statusCode).toBe(200);
    expect(rows()).toHaveLength(1);
    // Status first afterwards: the original content under the key replays it.
    expect((await create(withFile(), { files: [pdf("%PDF-1.4 original")] })).body).toMatchObject({ replayed: true, postId: committed.body.postId });
  });
  test("…and when the original commits before the conflict is answered, the committed winner decides (409 mismatch), no new key", async () => {
    const paused = pauseNextInsert();
    const original = create(withFile(), { files: [pdf("%PDF-1.4 original")] });
    await paused.arrived;
    const held = holdNextUpload();
    const racing = create(withFile(), { files: [pdf("%PDF-1.4 changed")] });       // passed its recovery read; upload held
    await held.arrived;
    paused.release();
    expect((await original).statusCode).toBe(200);                                 // the winner commits
    held.release();
    const answer = await racing;                                                    // its upload now conflicts
    expect(answer.statusCode).toBe(409);
    expect(answer.body.code).toBe("READER_IDEMPOTENCY_MISMATCH");
    expect(rows()).toHaveLength(1);
    expect(receipts()).toHaveLength(1);
  });
  test("a transient upload failure stays retryable under the same key (typed 503, Retry-After), then publishes once", async () => {
    mocks.transientUpload = true;
    const first = await create(withFile(), { files: [pdf("%PDF-1.4 essay")] });
    expect(first.statusCode).toBe(503);
    expect(first.body).toMatchObject({ code: "media_upload_transient", retryable: true });
    expect(first.headers["Retry-After"]).toBe("3");
    mocks.transientUpload = false;
    expect((await create(withFile(), { files: [pdf("%PDF-1.4 essay")] })).statusCode).toBe(200);
    expect(rows()).toHaveLength(1);
  });
});

describe("SR6-02: a replay reports the CURRENT publication truth", () => {
  test("still held: in review", async () => {
    const first = await create({ ...work({ excerpt: "zqxv-canary-hold" }), idempotencyKey: KEY });
    expect(first.body.review?.status).toBe("in_review");
    expect(first.body.post.metadata).not.toHaveProperty("moderationGate");
    mocks.subjectState = { decision_state: "pending_review", visibility_state: "soft_hidden", metadata: {} };
    const retry = await create({ ...work({ excerpt: "zqxv-canary-hold" }), idempotencyKey: KEY });
    expect(retry.body).toMatchObject({ replayed: true, review: { status: "in_review" } });
    expect(retry.body.post.metadata).not.toHaveProperty("moderationGate");
    expect(rows()[0].metadata.moderationGate.hold).toBe(true);
  });
  test("approved since: no stale review is resurrected from the stored hold", async () => {
    await create({ ...work({ excerpt: "zqxv-canary-hold" }), idempotencyKey: KEY });
    expect(rows()[0].metadata.moderationGate?.hold).toBe(true);
    mocks.subjectState = { decision_state: "approved", visibility_state: "visible", metadata: {} };
    const retry = await create({ ...work({ excerpt: "zqxv-canary-hold" }), idempotencyKey: KEY });
    expect(retry.statusCode).toBe(200);
    expect(retry.body.replayed).toBe(true);
    expect(retry.body.review).toBeUndefined();
    expect(retry.body.post.metadata).not.toHaveProperty("moderationGate");
  });
  test("moderation state unreadable: the replay says unknown, never plain success", async () => {
    await create({ ...work(), idempotencyKey: KEY });
    mocks.subjectStateFails = true;
    const retry = await create({ ...work(), idempotencyKey: KEY });
    expect(retry.statusCode).toBe(200);
    expect(retry.body).toMatchObject({ replayed: true, review: { status: "unknown", reason: "publication_state_unavailable" } });
    expect(rows()).toHaveLength(1);
  });
  test("removed since: a typed committed-but-unavailable answer, no content, no new row", async () => {
    const first = await create({ ...work(), idempotencyKey: KEY });
    mocks.removedIds.add(String(first.body.postId));
    const retry = await create({ ...work(), idempotencyKey: KEY });
    expect(retry.statusCode).toBe(410);
    expect(retry.body).toMatchObject({ committed: true, code: "READER_CREATE_COMMITTED_UNAVAILABLE" });
    expect(retry.body.post).toBeUndefined();
    expect(rows()).toHaveLength(1);
  });
});

describe("SR6-03: recovery runs before new-create admission", () => {
  test("a reference that became unavailable does not hide the committed create", async () => {
    const meta = { ...work({ resourceIds: [RESOURCE] }), idempotencyKey: KEY };
    const first = await create(meta);
    expect(first.statusCode).toBe(200);
    mocks.resources = [];
    const retry = await create(meta);
    expect(retry.statusCode).toBe(200);
    expect(retry.body).toMatchObject({ replayed: true, postId: first.body.postId });
    expect(rows()).toHaveLength(1);
  });
  test("an unkeyed create with an unavailable reference is still refused as before", async () => {
    mocks.resources = [];
    const response = await create(work({ resourceIds: [RESOURCE] }));
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBe("READER_RESOURCE_INVALID");
  });
});
