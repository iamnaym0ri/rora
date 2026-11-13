/**
 * Phase 8B follow-up — post edits go through the publication gate.
 *
 * Handler-level regression tests for every edit path that changes screened
 * content (the generic Verse post update, which also carries Collection Atlas
 * and Discovery Loop entries; the typed Reader work edit) and for the legacy
 * Main upload route, which created posts without the gate.
 *
 * The handlers, the real gate and the real edit gate run; storage, the model
 * layer, the policy source and the network are doubled. No request leaves the
 * process and no moderation or vision provider is called. The database half
 * (the edit-hold trigger, the Reader RPC, the worker) is proven separately in
 * tests/publicationGateEdits.pgproof.mjs.
 *
 * Run: npx vitest run tests/publicationGateEdits.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  // Never a real backend: every URL here is .invalid and no .env is read.
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/edit-gate-tests.env";
  process.env.SUPABASE_URL = "https://storage.edit-gate.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "edit-gate-tests-not-a-real-key";
  process.env.GOOGLE_VISION_API_KEY = "edit-gate-tests-fixture-only";
  process.env.EMBED_WORKER_URL = "https://worker.edit-gate.invalid";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.edit-gate.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "edit-gate-tests-reference-secret";
  // VERSE-B6 SC-OP: a Showcase create is a B5 operation (keyed fingerprint).
  process.env.RORA_VERIFIER_KEY_ACTIVE = "test1";
  process.env.RORA_VERIFIER_KEY_TEST1 = Buffer.alloc(32, 7).toString("base64");
  delete process.env.RORA_PUBLICATION_GATE;

  const policy = { active: true, autoRemove: ["edit-gate-refused-fixture"], blocklist: ["edit-gate-held-fixture"], media: true, text: true };
  return {
    policy,
    recipeKey: "reader",
    withheld: false,
    replayed: false,
    listRows: null,
    creates: [],
    policyReads: { autoRemove: 0 },
    state: null,
    existingPost: null,
    updates: [],
    uploads: [],
    rpcCalls: [],
    legacyUploads: [],
    workRow: null,
    // PS-FUNC-API-065: a fixed gate verdict for one create (null = the real gate).
    gateOverride: null,
    // PS-FUNC-API-066: the staged media a create consumes (resolveComposerMedia doubled; its rules: composerStagedMedia.test).
    staged: null,
    stageCalls: [],
    stageError: null,
    // R222-READER-RESOURCE-STAGE: the claim resolver's answer (null = the real one), its calls, the publication
    // events, and a database refusal raised by the work write (migration 27's rule, as its message).
    claims: null,
    claimCalls: [],
    noted: [],
    createError: null,
    rpcError: null,
  };
});

vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicy: async () => ({ id: "fixture-policy", is_active: mocks.policy.active, policy_config: {} }),
  getActivePolicyId: async () => "fixture-policy",
  getAutoRemovePatterns: async () => { mocks.policyReads.autoRemove += 1; return mocks.policy.autoRemove; },
  getTextBlocklist: async () => mocks.policy.blocklist,
  isClassifierEnabled: async (name) => (name === "mediaScanning" ? mocks.policy.media : name === "textPatternMatching" ? mocks.policy.text : false),
  getAutoQuarantineThresholds: async () => ({ reportCount: 5, confidenceScore: 0.9 }),
  getAutoFlagThresholds: async () => ({ reportCount: 2, confidenceScore: 0.6 }),
  getRateLimits: async () => ({}),
  getPolicyConfig: async () => ({}),
  invalidatePolicyCache: () => {},
}));

vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectState: vi.fn(async () => mocks.state),
}));

// The only database a handler can reach: Reader reads and the Reader RPC.
vi.mock("../shared/db.js", () => {
  const read = (table) => {
    if (table === "verse_sub_accounts") return { id: 9101, user_id: 7, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null };
    if (table === "rora_posts") return mocks.workRow;
    return null;
  };
  const builder = (table) => {
    const chain = {
      not: () => chain, or: () => chain, contains: () => chain, select: () => chain, eq: () => chain, in: () => chain, order: () => chain, limit: () => chain, is: () => chain,
      maybeSingle: async () => ({ data: read(table), error: null }),
      single: async () => ({ data: read(table), error: null }),
      then: (resolve, reject) => Promise.resolve({ data: table === "rora_posts" && mocks.listRows ? mocks.listRows : read(table) ? [read(table)] : [], error: null }).then(resolve, reject),
    };
    return chain;
  };
  return {
    supabase: {
      from: builder,
      rpc: async (name, args) => {
        mocks.rpcCalls.push({ name, args });
        if (!["mutate_reader_work_v1", "mutate_showcase_work_v1"].includes(name)) throw new Error(`unexpected rpc ${name}`);
        if (mocks.rpcError) return { data: null, error: mocks.rpcError };
        return { data: [{ outcome: "accepted", replayed: mocks.replayed, current_updated_at: "2026-10-03T12:00:01.000001+00:00",
          work: { id: "41001", body: args.p_patch.body, visibility: args.p_patch.visibility, reader: args.p_patch.reader, showcase: args.p_patch.showcase, updatedAt: "2026-10-03T12:00:01.000001+00:00" } }], error: null };
      },
    },
    query: () => { throw new Error("unexpected legacy SQL"); },
  };
});

vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  createVersePost: vi.fn(async (args) => { if (mocks.createError) throw mocks.createError; mocks.creates.push(args); const row = { id: 501, user_id: args.userId, verse_subaccount_id: args.verseSubaccountId, verse_id: args.verseId, text_content: args.caption ?? null, visibility: args.visibility, metadata: args.metadata, media: args.media, updated_at: "2026-10-03T12:00:00.000001+00:00" }; if (args.metadata?.showcase) mocks.workRow = row; return row; }),
  upsertEmbeddingJob: vi.fn(async () => {}),
  getVersePost: vi.fn(async () => mocks.existingPost),
  updateVersePost: vi.fn(async (args) => { mocks.updates.push(args); return { id: args.postId, text_content: args.caption || null, media: args.media, metadata: args.metadata }; }),
  fetchVerseById: vi.fn(async () => ({ verse_id: 41, owner_user_id: 7, is_predefined: false, compiled_payload: { name: "Fixture", manifest: { verseType: "aesthetic_club", recipe: { key: mocks.recipeKey } } } })),
  fetchActiveMembership: vi.fn(async () => ({ verse_id: 41, user_id: 7, subaccount_id: 9101, status: "active", role: "owner" })),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => ({ id: "fixture-instance", status: "active", recipe_key: mocks.recipeKey, archetype_key: mocks.recipeKey === "showcase_wall" ? "gallery_showcase" : "editorial_journal" })),
}));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchAuthorizedSelfVersePost: vi.fn(async () => mocks.workRow),
}));
vi.mock("../verseArch/health/healthSignalRecorder.js", async (importOriginal) => ({
  ...(await importOriginal()),
  notePostPublication: () => {},
}));
vi.mock("../verseArch/resources/verseResourceService.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    validateProfileImageResources: vi.fn(async () => ({ ok: true })),
    describeDelegatedImages: vi.fn(async () => new Map()),
    commitProfileImageResourceChange: vi.fn(async () => ({ ok: true })),
    resolveReaderWorkFileClaims: vi.fn(async (ctx, args) => {
      mocks.claimCalls.push({ ctx, args });
      return mocks.claims ? mocks.claims(args) : real.resolveReaderWorkFileClaims(ctx, args);
    }),
    noteReaderWorkFilesPublished: vi.fn(async (_ctx, args) => { mocks.noted.push(args); }),
  };
});

vi.mock("../shared/mediaUpload.js", () => ({
  uploadToBucket: vi.fn(async ({ file, folder }) => {
    const objectKey = `${folder}/replacement-${file.originalname}`;
    mocks.uploads.push(objectKey);
    return { publicUrl: `https://storage.edit-gate.invalid/storage/v1/object/public/rora-media/${objectKey}`, objectKey, bucket: "rora-media", mediaId: "00000000-0000-4000-8000-000000000123" };
  }),
}));
vi.mock("../mediaArch/mediaRestrictions.js", async (importOriginal) => ({
  ...(await importOriginal()),
  recordPostMediaRestriction: vi.fn(async () => ({ ok: true, restricted: 0 })),
}));
vi.mock("../mediaArch/mediaInvalidation.js", async (importOriginal) => ({
  ...(await importOriginal()),
  dispatchMediaInvalidation: vi.fn(async () => {}),
}));
vi.mock("../roraArch/models/feedModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  upload: vi.fn(async (media, hashtags, tweet, type, userId, metadata) => {
    mocks.legacyUploads.push({ media, tweet, type, userId, metadata });
    return { id: 77001, user_id: userId, metadata: metadata ?? {} };
  }),
}));
// PS-FUNC-API-065: an automated hold needs a media verdict this harness cannot
// stage, so one test at a time may fix the verdict; everything else runs the real gate.
vi.mock("../moderationArch/moderation/publicationGate.js", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, screenForPublication: vi.fn(async (...args) => (mocks.gateOverride ? structuredClone(mocks.gateOverride) : real.screenForPublication(...args))) };
});
vi.mock("../shared/composerStagedMedia.js", async (importOriginal) => ({
  ...(await importOriginal()),
  resolveComposerMedia: vi.fn(async (args) => { mocks.stageCalls.push(args); if (mocks.stageError) throw mocks.stageError; return mocks.staged; }),
}));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterPosts: vi.fn(async (rows) => mocks.withheld ? [] : rows),
  moderateMainPost: vi.fn(async () => ({ blocked: false, decision: null })),
}));

const fetchCalls = [];
vi.stubGlobal("fetch", vi.fn(async (url) => { fetchCalls.push(String(url)); return { ok: true, status: 200, text: async () => "{}", json: async () => ({}) }; }));

const verseService = await import("../verseArch/verseService.js");
const showcase = await import("../verseArch/recipes/showcaseRuntimeService.js");
const reader = await import("../verseArch/recipes/readerRuntimeService.js");
const feedService = await import("../roraArch/services/feedService.js");
// Worker parity and stale-metadata release are separately proven by
// recipePublication.contract.mjs against the real Python functions.
const { sourceRevisionFor } = await import("../moderationArch/moderation/publicationGate.js");
const { getPostPublicationReview } = await import("../moderationArch/moderation/publicationReview.js");
const { mediaUrlForObject, resetMediaReferenceKeys } = await import("../mediaArch/mediaReference.js");

const USER = 7;
const POST = 501;
const ORIGINAL = { url: "https://storage.edit-gate.invalid/storage/v1/object/public/rora-media/verse/aesthetics/posts/7/original.jpg",
  storagePath: "verse/aesthetics/posts/7/original.jpg", kind: "image", id: "m1", isCover: true };
const STALE_HOLD = Object.freeze({ hold: true, holdReason: "uncertain_result", reasonCodes: [], heldAt: "2026-10-01T00:00:00.000Z",
  checks: { sourceRevision: "0".repeat(64), media: { required: true } } });

function res() {
  return {
    statusCode: 200, body: null, headers: {}, locals: {},
    setHeader(name, value) { this.headers[name] = value; },
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

async function updateVersePost({ meta, files = [] }) {
  const response = res();
  await verseService.updateAestheticPost({
    headers: { "x-request-id": "edit-gate-tests" }, user: { id: USER }, params: {}, query: {},
    body: { meta: JSON.stringify({ postId: POST, ...meta }) }, files,
    verseCtx: { userId: USER, verseType: "aesthetics", verseId: null, subaccount: { id: 9001, user_id: USER } },
  }, response);
  return response;
}

const lastUpdate = () => mocks.updates[mocks.updates.length - 1];
const revisionOf = (update) => sourceRevisionFor({ text: update.caption, mediaUrls: update.media, metadata: update.metadata });

beforeEach(() => {
  mocks.policy.active = true;
  mocks.recipeKey = "reader";
  mocks.withheld = false;
  mocks.replayed = false;
  mocks.listRows = null;
  mocks.creates.length = 0;
  mocks.workRow = null;
  mocks.policyReads.autoRemove = 0;
  mocks.gateOverride = null;
  mocks.staged = null;
  mocks.stageCalls = [];
  mocks.stageError = null;
  mocks.claims = null;
  mocks.claimCalls = [];
  mocks.noted = [];
  mocks.createError = null;
  mocks.rpcError = null;
  mocks.state = { visibility_state: "visible", decision_state: "clean", actioned_by: null, metadata: {} };
  mocks.existingPost = { id: POST, user_id: USER, text_content: "A harmless caption", media: [ORIGINAL], metadata: { primaryAesthetic: null, allowComments: true } };
  mocks.updates.length = 0;
  mocks.uploads.length = 0;
  mocks.rpcCalls.length = 0;
  mocks.legacyUploads.length = 0;
  fetchCalls.length = 0;
  delete process.env.RORA_PUBLICATION_GATE;
});

describe("Verse post update (also Collection Atlas and Discovery Loop entries)", () => {
  test("an allowed published post edited into review-required text is held, not published", async () => {
    const caption = "A harmless caption, now with edit-gate-held-fixture";
    const response = await updateVersePost({ meta: { caption, mediaMeta: [ORIGINAL] } });
    expect(response.statusCode).toBe(200);
    const update = lastUpdate();
    expect(update.metadata.moderationGate).toMatchObject({ hold: true, holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"] });
    // Bound to exactly what is stored, so the worker can only ever act on this revision.
    expect(update.metadata.moderationGate.checks.sourceRevision).toBe(revisionOf(update));
    expect(response.body.review).toMatchObject({ status: "in_review", reason: "awaiting_human_review", stage: "human" });
  });

  test("freeform display tags cannot bypass an unchanged caption", async () => {
    const response = await updateVersePost({ meta: { caption: "A harmless caption", mediaMeta: [ORIGINAL], vibeTags: ["edit-gate-refused-fixture"] } });
    expect(response.statusCode).toBe(422);
    expect(mocks.updates).toHaveLength(0);
  });

  test("an edit into refused content is never written", async () => {
    const response = await updateVersePost({ meta: { caption: "edit-gate-refused-fixture", mediaMeta: [ORIGINAL] } });
    expect(response.statusCode).toBe(422);
    expect(response.body).toMatchObject({ ok: false, code: "content_refused" });
    expect(mocks.updates).toHaveLength(0);
  });

  test("replacement media bytes are held for media review and wake the scan", async () => {
    const response = await updateVersePost({
      meta: { caption: "A harmless caption", mediaMeta: [{ id: "m2", kind: "image" }] },
      files: [{ originalname: "replacement.jpg", mimetype: "image/jpeg", size: 32, buffer: Buffer.from("fixture") }],
    });
    expect(response.statusCode).toBe(200);
    const update = lastUpdate();
    expect(update.media.map((m) => m.storagePath)).toEqual(["verse/aesthetics/posts/7/replacement-replacement.jpg"]);
    expect(update.metadata.moderationGate).toMatchObject({ hold: true, holdReason: "uncertain_result" });
    expect(update.metadata.moderationGate.checks.media).toMatchObject({ required: true, total: 1 });
    expect(update.metadata.moderationGate.checks.sourceRevision).toBe(revisionOf(update));
    expect(response.body.review).toMatchObject({ status: "in_review", reason: "uncertain_result", stage: "automated" });
    expect(fetchCalls.some((url) => url.startsWith("https://worker.edit-gate.invalid/process"))).toBe(true);
  });

  // Changed deliberately (media safety M04): an outside URL was never staged,
  // so nothing can screen or serve it under Rora's byte authority. It is held
  // for a person and its reason code makes it non-auto-releasable; it never
  // waits as an ordinary "uncertain result" the worker could release.
  test("an attachment added by outside reference is held for a person, never auto-released", async () => {
    const added = { url: "https://elsewhere.edit-gate.invalid/added.png", kind: "image", id: "m3" };
    const response = await updateVersePost({ meta: { caption: "A harmless caption", mediaMeta: [ORIGINAL, added] } });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().metadata.moderationGate).toMatchObject({
      hold: true, holdReason: "awaiting_human_review", reasonCodes: ["external_media_unverified"],
    });
  });

  test("re-saving unchanged content (a pin, a cover, a visibility change) keeps the stored decision and is not re-screened", async () => {
    mocks.existingPost.metadata = { ...mocks.existingPost.metadata, moderationGate: STALE_HOLD };
    const response = await updateVersePost({ meta: { caption: "A harmless caption", mediaMeta: [{ ...ORIGINAL, isCover: true }], visibility: "followers" } });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().metadata.moderationGate).toEqual(STALE_HOLD);
    expect(mocks.policyReads.autoRemove).toBe(0);
    expect(response.body.review).toBeUndefined();
  });

  test("a gateway URL re-posted for the same object is not an edit", async () => {
    resetMediaReferenceKeys();
    const gateway = mediaUrlForObject({ bucket: "rora-media", objectKey: ORIGINAL.storagePath });
    expect(gateway).toMatch(/^https:\/\/api\.edit-gate\.invalid\//);
    mocks.existingPost.media = [{ ...ORIGINAL, url: gateway }];
    mocks.existingPost.metadata = { ...mocks.existingPost.metadata, moderationGate: STALE_HOLD };
    // The browser re-posts the projected URL; the write path turns it back into the Storage URL.
    const response = await updateVersePost({ meta: { caption: "A harmless caption", mediaMeta: [{ ...ORIGINAL, url: gateway }] } });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().media[0].url).toBe(ORIGINAL.url);
    expect(lastUpdate().metadata.moderationGate).toEqual(STALE_HOLD);
    expect(mocks.policyReads.autoRemove).toBe(0);
  });

  test("a pending hold whose URLs were re-spelled is re-bound to the stored revision", async () => {
    resetMediaReferenceKeys();
    const gateway = mediaUrlForObject({ bucket: "rora-media", objectKey: ORIGINAL.storagePath });
    mocks.existingPost.media = [{ ...ORIGINAL, url: gateway }];
    mocks.existingPost.metadata = { ...mocks.existingPost.metadata, moderationGate: STALE_HOLD };
    mocks.state = { visibility_state: "soft_hidden", decision_state: "pending_review", actioned_by: null, metadata: { publicationGate: STALE_HOLD } };
    const response = await updateVersePost({ meta: { caption: "A harmless caption", mediaMeta: [{ ...ORIGINAL, url: gateway }] } });
    expect(response.statusCode).toBe(200);
    const update = lastUpdate();
    expect(update.metadata.moderationGate).toMatchObject({ hold: true, holdReason: "uncertain_result" });
    expect(update.metadata.moderationGate).not.toEqual(STALE_HOLD);
    expect(update.metadata.moderationGate.checks.sourceRevision).toBe(revisionOf(update));
  });

  test("in observe mode the edit's verdict is recorded and the edit is published", async () => {
    process.env.RORA_PUBLICATION_GATE = "observe";
    const response = await updateVersePost({ meta: { caption: "Now with edit-gate-held-fixture", mediaMeta: [ORIGINAL] } });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().metadata.moderationGate).toMatchObject({ hold: false, gateMode: "observe", wouldHold: true });
    expect(response.body.review).toBeUndefined();
  });

  test("an edit the gate approves stores no block (a stale one is dropped) and needs no review", async () => {
    mocks.existingPost = { id: POST, user_id: USER, text_content: "Old words", media: [], metadata: { moderationGate: STALE_HOLD } };
    const response = await updateVersePost({ meta: { caption: "New harmless words", mediaMeta: [] } });
    expect(response.statusCode).toBe(200);
    expect("moderationGate" in lastUpdate().metadata).toBe(false);
    expect(response.body.review).toBeUndefined();
  });
});

describe("Collection Atlas entry update (keeps the stored metadata, so a stale block rides along)", () => {
  const atlasCtx = () => ({ userId: USER, verseType: "boards_collections", verseId: 61,
    subaccount: { id: 9061, user_id: USER }, manifest: { recipe: { key: "collection_atlas" } } });
  const atlasUpdate = async (meta) => {
    const response = res();
    await verseService.updateAestheticPost({
      headers: { "x-request-id": "edit-gate-tests" }, user: { id: USER }, params: {}, query: {},
      body: { meta: JSON.stringify({ postId: POST, verseId: 61, verseType: "boards_collections", ...meta }) }, files: [],
      verseCtx: atlasCtx(),
    }, response);
    return response;
  };
  beforeEach(() => {
    mocks.existingPost = { id: POST, user_id: USER, text_content: "An atlas note", media: [],
      metadata: { collectionAtlas: { title: "Entry", note: "An atlas note", sectionLabel: "Uncategorized" }, moderationGate: STALE_HOLD } };
  });

  test("a changed note is screened and the stored block is replaced, not carried", async () => {
    const response = await atlasUpdate({ caption: `An atlas note with ${"edit-gate-held-fixture"}`, mediaMeta: [], collectionAtlas: { title: "Entry" } });
    expect(response.statusCode).toBe(200);
    const update = lastUpdate();
    expect(update.metadata.collectionAtlas).toMatchObject({ title: "Entry" });
    expect(update.metadata.moderationGate).toMatchObject({ hold: true, holdReason: "awaiting_human_review" });
    expect(update.metadata.moderationGate.checks.sourceRevision).toBe(revisionOf(update));
  });

  test("a title-only partial edit is refused before write", async () => {
    const response = await atlasUpdate({ caption: "An atlas note", mediaMeta: [], collectionAtlas: { title: "edit-gate-refused-fixture" } });
    expect(response.statusCode).toBe(422);
    expect(mocks.updates).toHaveLength(0);
  });

  test("a label-only partial edit is held, and existing title/note are preserved", async () => {
    const response = await atlasUpdate({ caption: "An atlas note", mediaMeta: [], collectionAtlas: { sectionLabel: "edit-gate-held-fixture" } });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().metadata.collectionAtlas).toMatchObject({ title: "Entry", note: "An atlas note" });
    expect(lastUpdate().metadata.moderationGate).toMatchObject({ hold: true });
    expect(response.body.review.status).toBe("in_review");
  });

  test("omitting the recipe namespace preserves accepted metadata", async () => {
    const response = await atlasUpdate({ caption: "An atlas note", mediaMeta: [] });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().metadata.collectionAtlas).toEqual(mocks.existingPost.metadata.collectionAtlas);
  });

  test("an unchanged entry keeps its stored block", async () => {
    const response = await atlasUpdate({ caption: "An atlas note", mediaMeta: [], collectionAtlas: { title: "Entry" } });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().metadata.moderationGate).toEqual(STALE_HOLD);
    expect(mocks.policyReads.autoRemove).toBe(0);
  });
});

describe("Reader work edit (typed route)", () => {
  const work = (text) => ({ id: 41001, user_id: USER, verse_id: "41", verse_subaccount_id: 9101, text_content: text, media: [], hashtags: [], visibility: "public",
    metadata: { reader: { kind: "work", title: "Fixture work", publishedAt: "2026-10-01T00:00:00.000Z" } },
    created_at: "2026-10-01T00:00:00.000Z", updated_at: "2026-10-03T12:00:00.000001+00:00" });
  const edit = (body, key = "00000000-0000-4000-8000-0000000000a1") => reader.mutateReaderWork({
    verseId: 41, userId: USER, workId: 41001, operation: "edit",
    body: { expectedUpdatedAt: "2026-10-03T12:00:00.000001+00:00", idempotencyKey: key,
      changes: { body, visibility: "public", reader: { title: "Fixture work" } } },
  });

  beforeEach(() => { mocks.workRow = work("A harmless body"); });

  test("Reader lists and deep opens withhold prose filtered by publication state", async () => {
    mocks.withheld = true;
    await expect(reader.getReaderWorkProjection({ verseId: 41, userId: USER, workId: 41001 })).rejects.toMatchObject({ httpStatus: 404 });
    expect((await reader.listReaderWorks({ verseId: 41, userId: USER })).works).toEqual([]);
  });

  test("an entirely withheld Reader page still advances its cursor", async () => {
    mocks.withheld = true;
    mocks.listRows = Array.from({ length: 7 }, (_, i) => ({ ...mocks.workRow, id: 41001 + i }));
    const response = await reader.listReaderWorks({ verseId: 41, userId: USER, limit: 6 });
    expect(response.works).toEqual([]);
    expect(response.nextCursor).toBeTruthy();
  });

  test("a body edited into refused content is never written", async () => {
    await expect(edit("edit-gate-refused-fixture")).rejects.toMatchObject({ code: "content_refused", httpStatus: 422 });
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  test("a held body edit carries the gate block in the same write, and a retry still replays", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-10-03T12:00:05.000Z"));
      const first = await edit("A harmless body, now with edit-gate-held-fixture");
      vi.setSystemTime(new Date("2026-10-03T12:00:09.000Z"));
      await edit("A harmless body, now with edit-gate-held-fixture");
      const [a, b] = mocks.rpcCalls;
      expect(a.args.p_patch.moderationGate).toMatchObject({ hold: true, holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"] });
      expect(a.args.p_patch.moderationGate.checks.sourceRevision)
        .toBe(sourceRevisionFor({ text: a.args.p_patch.body, mediaUrls: [], metadata: { reader: a.args.p_patch.reader } }));
      expect(a.args.p_patch.moderationGate.heldAt).not.toBe(b.args.p_patch.moderationGate.heldAt);
      // The fingerprint names the author's change only, so the same retry key replays.
      expect(a.args.p_fingerprint).toBe(b.args.p_fingerprint);
      expect(first.review).toMatchObject({ status: "in_review", reason: "awaiting_human_review", stage: "human" });
    } finally {
      vi.useRealTimers();
    }
  });

  test.each(["title", "excerpt", "topic", "sourceLabel"])("a partial %s edit is refused before the typed RPC", async (field) => {
    await expect(reader.mutateReaderWork({
      verseId: 41, userId: USER, workId: 41001, operation: "edit",
      body: { expectedUpdatedAt: mocks.workRow.updated_at, idempotencyKey: "00000000-0000-4000-8000-0000000000a1",
        changes: { reader: { [field]: "edit-gate-refused-fixture" } } },
    })).rejects.toMatchObject({ code: "content_refused", httpStatus: 422 });
    expect(mocks.rpcCalls).toHaveLength(0);
  });

  test.each([true, false])("lost-response Reader retry reports current hold=%s, not the retained gate flag", async (pending) => {
    mocks.replayed = true;
    mocks.workRow.metadata.moderationGate = STALE_HOLD;
    mocks.state = { visibility_state: pending ? "soft_hidden" : "visible", decision_state: pending ? "pending_review" : "clean",
      metadata: { publicationGate: STALE_HOLD } };
    const result = await edit("A harmless body");
    expect(result.replayed).toBe(true);
    expect(mocks.policyReads.autoRemove).toBe(0);
    if (pending) expect(result.review).toMatchObject({ status: "in_review", reason: "uncertain_result", stage: "automated" });
    else expect(result.review).toBeUndefined();
  });

  test("an edit that leaves the body alone is not re-screened and sends no gate key", async () => {
    const result = await edit("A harmless body");
    expect(Object.keys(mocks.rpcCalls[0].args.p_patch).sort()).toEqual(["body", "reader", "visibility"]);
    expect(mocks.policyReads.autoRemove).toBe(0);
    expect(result.review).toBeUndefined();
  });
});

describe("Legacy Main upload route (/rora/upload)", () => {
  const post = async (body) => {
    const response = res();
    await feedService.post({ body, files: [], user: { id: USER }, headers: {} }, response);
    return response;
  };

  test("refused content is never written", async () => {
    const response = await post({ type: "tweet", tweet: "edit-gate-refused-fixture" });
    expect(response.statusCode).toBe(422);
    expect(response.body).toMatchObject({ code: "content_refused" });
    expect(mocks.legacyUploads).toHaveLength(0);
  });

  test("review-required content is written with the gate block the insert trigger holds", async () => {
    const response = await post({ type: "tweet", tweet: "Words with edit-gate-held-fixture" });
    expect(response.statusCode).toBe(200);
    expect(mocks.legacyUploads[0].metadata.moderationGate).toMatchObject({ hold: true, holdReason: "awaiting_human_review" });
  });
});


describe("Public recipe creates and Discovery Loop partial edits", () => {
  const create = async (key, metadata) => {
    const response = res();
    await verseService.createAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify({ caption: "A harmless body", [key]: metadata }) },
      verseCtx: { userId: USER, verseId: 41, verseType: "aesthetic_club", subaccount: { id: 9101, user_id: USER },
        manifest: { recipe: { key: key === "collectionAtlas" ? "collection_atlas" : key === "discoveryLoop" ? "discovery_loop" : "reader" } } },
    }, response);
    return response;
  };
  test.each(["reader", "collectionAtlas", "discoveryLoop"])("%s title-only prohibited create never reaches storage", async (key) => {
    const response = await create(key, { title: "edit-gate-refused-fixture" });
    expect(response.statusCode).toBe(422);
    expect(mocks.creates).toHaveLength(0);
  });
  test("a Reader create with review-required excerpt writes its hold atomically", async () => {
    const response = await create("reader", { title: "Harmless title", excerpt: "edit-gate-held-fixture" });
    expect(response.statusCode).toBe(200);
    expect(mocks.creates[0].metadata.moderationGate).toMatchObject({ hold: true });
    expect(response.body.review.status).toBe("in_review");
  });
  test("Discovery Loop caption stays unchanged while tag-only edit is refused", async () => {
    mocks.existingPost.metadata = { discoveryLoop: { title: "Harmless", caption: "A harmless caption" } };
    const response = res();
    await verseService.updateAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify({ postId: POST, caption: "A harmless caption", mediaMeta: [ORIGINAL],
        discoveryLoop: { tags: ["edit-gate-refused-fixture"] } }) },
      verseCtx: { userId: USER, verseId: 41, verseType: "media_social", subaccount: { id: 9101, user_id: USER },
        manifest: { recipe: { key: "discovery_loop" } } },
    }, response);
    expect(response.statusCode).toBe(422);
    expect(mocks.updates).toHaveLength(0);
  });
});

describe("Showcase typed writer", () => {
  const COVER = "00000000-0000-4000-8000-000000000012";
  const mutate = (changes) => showcase.mutateShowcaseWork({
    verseId: 41, userId: USER, workId: 41001, operation: "edit", body: {
      expectedUpdatedAt: "2026-10-03T12:00:00.000001+00:00", idempotencyKey: "00000000-0000-4000-8000-0000000000a1",
      changes: { showcase: changes },
    },
  });
  beforeEach(() => {
    mocks.recipeKey = "showcase_wall";
    mocks.workRow = { id: 41001, user_id: USER, verse_id: "41", verse_subaccount_id: 9101, text_content: "", media: [], visibility: "public",
      metadata: { showcase: { kind: "work", title: "Harmless title", coverResourceId: COVER, publishedAt: "2026-10-01T00:00:00.000Z" } },
      updated_at: "2026-10-03T12:00:00.000001+00:00" };
  });
  test("Showcase lists, deep opens and image bytes withhold filtered metadata", async () => {
    mocks.withheld = true;
    const context = { verseId: 41, userId: USER, verse: { owner_user_id: USER }, viewerScope: "member" };
    await expect(showcase.getShowcaseWork(context, 41001)).rejects.toMatchObject({ httpStatus: 404 });
    await expect(showcase.getShowcaseWorkImageTarget(context, 41001)).rejects.toMatchObject({ httpStatus: 404 });
    expect((await showcase.listShowcaseWorks(context)).works).toEqual([]);
  });
  test("an entirely withheld Showcase page still advances its cursor", async () => {
    mocks.withheld = true;
    mocks.listRows = Array.from({ length: 7 }, (_, i) => ({ ...mocks.workRow, id: 41001 + i, created_at: "2026-10-01T00:00:00.000Z" }));
    const response = await showcase.listShowcaseWorks({ verseId: 41, userId: USER, verse: { owner_user_id: USER }, viewerScope: "member" }, { limit: 6 });
    expect(response.works).toEqual([]);
    expect(response.nextCursor).toBeTruthy();
  });
  test("title-only create is refused before storage", async () => {
    mocks.workRow = null;
    await expect(showcase.createShowcaseWork({ verseId: 41, userId: USER, body: {
      idempotencyKey: "00000000-0000-4000-8000-0000000000a1", showcase: { title: "edit-gate-refused-fixture", coverResourceId: COVER },
    } })).rejects.toMatchObject({ code: "content_refused", httpStatus: 422 });
    expect(mocks.creates).toHaveLength(0);
  });
  test.each([true, false])("lost-response Showcase create retry reports current hold=%s", async (pending) => {
    mocks.workRow.metadata.moderationGate = STALE_HOLD;
    mocks.state = { visibility_state: pending ? "soft_hidden" : "visible", decision_state: pending ? "pending_review" : "clean",
      metadata: { publicationGate: STALE_HOLD } };
    const response = await showcase.createShowcaseWork({ verseId: 41, userId: USER, body: {
      idempotencyKey: "00000000-0000-4000-8000-0000000000a1", showcase: { title: "Harmless title", coverResourceId: COVER },
    } });
    expect(response.replayed).toBe(true);
    expect(mocks.creates).toHaveLength(0);
    if (pending) expect(response.review).toMatchObject({ status: "in_review", reason: "uncertain_result", stage: "automated" });
    else expect(response.review).toBeUndefined();
  });
  test.each([true, false])("lost-response Showcase edit retry reports current hold=%s", async (pending) => {
    mocks.replayed = true;
    mocks.workRow.metadata.moderationGate = STALE_HOLD;
    mocks.state = { visibility_state: pending ? "soft_hidden" : "visible", decision_state: pending ? "pending_review" : "clean",
      metadata: { publicationGate: STALE_HOLD } };
    const response = await mutate({ title: "Harmless title" });
    expect(response.replayed).toBe(true);
    expect(mocks.policyReads.autoRemove).toBe(0);
    if (pending) expect(response.review).toMatchObject({ status: "in_review", reason: "uncertain_result", stage: "automated" });
    else expect(response.review).toBeUndefined();
  });
  test("held create stores gate block and returns in-review feedback", async () => {
    mocks.workRow = null;
    const response = await showcase.createShowcaseWork({ verseId: 41, userId: USER, body: {
      idempotencyKey: "00000000-0000-4000-8000-0000000000a1", showcase: { title: "edit-gate-held-fixture", coverResourceId: COVER },
    } });
    expect(mocks.creates[0].metadata.moderationGate.hold).toBe(true);
    expect(response.review.status).toBe("in_review");
  });
  test.each(["title", "statement", "medium", "year", "series", "credits", "client", "location", "dimensions", "processNote"])("%s-only edit is refused before RPC", async (field) => {
    // year is bounded at 20 characters, so use a short synthetic policy pattern.
    mocks.policy.autoRemove = ["refuse-fixture"];
    try { await expect(mutate({ [field]: "refuse-fixture" })).rejects.toMatchObject({ code: "content_refused", httpStatus: 422 }); }
    finally { mocks.policy.autoRemove = ["edit-gate-refused-fixture"]; }
    expect(mocks.rpcCalls).toHaveLength(0);
  });
  test("held series partial edit preserves title and carries gate in the single CAS write", async () => {
    const response = await mutate({ series: "edit-gate-held-fixture" });
    expect(mocks.rpcCalls[0].name).toBe("mutate_showcase_work_v1");
    expect(mocks.rpcCalls[0].args.p_patch.showcase.title).toBe("Harmless title");
    expect(mocks.rpcCalls[0].args.p_patch.moderationGate).toMatchObject({ hold: true });
    expect(response.review.status).toBe("in_review");
  });
  test("a failed required policy read holds metadata edits", async () => {
    mocks.policy.active = false;
    const response = await mutate({ title: "New harmless title" });
    expect(response.review.reason).toBe("provider_unavailable");
    expect(mocks.rpcCalls[0].args.p_patch.moderationGate).toMatchObject({ hold: true });
  });
});

// PS-FUNC-API-065 (release 2.2.2; live classification #1695): a create answered
// `review: { status, reason }` only, so the author's app could not tell an
// automated check (released by the machine in seconds) from a person's queue and
// showed the review notice for both. The create now answers the stage and the
// owner admission view, exactly as every later read of the same state does.
// Additive: status and reason are unchanged; the hold itself never changes.
describe("PS-FUNC-API-065: a held create answers the stage and the owner admission view", () => {
  const COVER = "00000000-0000-4000-8000-000000000012";
  const AUTOMATED = Object.freeze({ outcome: "held", holdReason: "uncertain_result", reasonCodes: [], checks: {} });
  const RESTRICTED = Object.freeze({ outcome: "held", holdReason: "awaiting_human_review", reasonCodes: ["child_safety_review_priority"], checks: {} });
  const GATE_ERROR = Object.freeze({ outcome: "held", holdReason: "uncertain_result", reasonCodes: [], checks: {}, operationalError: "gate_error" });
  const UNCONFIGURED = Object.freeze({ outcome: "held", holdReason: "provider_unavailable", reasonCodes: [], checks: {}, operationalError: "required_capability_unavailable" });
  const createReader = async (excerpt = "A harmless excerpt") => {
    const response = res();
    await verseService.createAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify({ caption: "A harmless body", reader: { title: "Harmless title", excerpt } }) },
      verseCtx: { userId: USER, verseId: 41, verseType: "aesthetic_club", subaccount: { id: 9101, user_id: USER }, manifest: { recipe: { key: "reader" } } },
    }, response);
    return response;
  };
  const createShowcase = (title = "Harmless title") => showcase.createShowcaseWork({ verseId: 41, userId: USER, body: {
    idempotencyKey: "00000000-0000-4000-8000-0000000000a1", showcase: { title, coverResourceId: COVER } } });
  // The row the publication-gate insert trigger writes for a held block (TRACK_B_2026-09-23).
  const materialised = (block) => ({ visibility_state: "soft_hidden", decision_state: "pending_review",
    reason_codes: block.reasonCodes || [], metadata: { publicationGate: block }, updated_at: "2026-11-01T00:00:00.000Z" });
  const stored = () => mocks.creates[0].metadata.moderationGate;
  const agreesWithLaterRead = async (review) => {
    mocks.state = materialised(stored());
    expect(await getPostPublicationReview(POST)).toEqual(review);
  };

  test("Aesthetic/Reader create: an automated check says automated / checking, and the hold is unchanged", async () => {
    mocks.gateOverride = AUTOMATED;
    const response = await createReader();
    expect(response.statusCode).toBe(200);
    expect(stored()).toMatchObject({ hold: true, holdReason: "uncertain_result", reasonCodes: [] });
    expect(response.body.review).toEqual({ status: "in_review", reason: "uncertain_result", stage: "automated",
      admission: { state: "checking", since: stored().heldAt } });
    await agreesWithLaterRead(response.body.review);
  });
  test("Aesthetic/Reader create: a person's queue stays human / awaiting_review, with the owner-safe reason", async () => {
    const response = await createReader("edit-gate-held-fixture");
    expect(response.statusCode).toBe(200);
    expect(stored()).toMatchObject({ hold: true, holdReason: "awaiting_human_review", reasonCodes: ["targeted_harassment"] });
    expect(response.body.review).toEqual({ status: "in_review", reason: "awaiting_human_review", stage: "human",
      admission: { state: "awaiting_review", since: stored().heldAt, reasonCode: "targeted_harassment" } });
    await agreesWithLaterRead(response.body.review);
  });
  test("a restricted child-safety code is never named to the author; the stored block keeps it", async () => {
    mocks.gateOverride = RESTRICTED;
    const response = await createReader();
    expect(stored().reasonCodes).toEqual(["child_safety_review_priority"]);
    expect(response.body.review).toEqual({ status: "in_review", reason: "awaiting_human_review", stage: "human",
      admission: { state: "awaiting_review", since: stored().heldAt } });
    // PS-SEC-API-067: the persisted gate is privileged; author responses keep only the existing safe review.
    expect(response.body.post.metadata).not.toHaveProperty("moderationGate");
    expect(JSON.stringify(response.body)).not.toContain("child_safety_review_priority");
    await agreesWithLaterRead(response.body.review);
  });
  test.each([["gate error", GATE_ERROR], ["required check switched off", UNCONFIGURED]])(
    "an uncertain hold (%s) is never called automated", async (_label, verdict) => {
      mocks.gateOverride = verdict;
      const response = await createReader();
      expect(stored().hold).toBe(true);
      expect(response.body.review).toMatchObject({ status: "in_review", stage: "human", admission: { state: "awaiting_review" } });
      await agreesWithLaterRead(response.body.review);
    });
  test("R222-A1 (cs6-send .7): a held create's response IS the author's post (the feed-insertion source), with its review", async () => {
    mocks.gateOverride = AUTOMATED;
    const response = await createReader();
    expect(response.statusCode).toBe(200);
    // The stored row as the model returned it, projected: id, author persona, text, visibility and media.
    expect(response.body.postId).toBe(POST);
    expect(response.body.post).toMatchObject({ id: POST, user_id: USER, verse_subaccount_id: 9101, verse_id: "41",
      text_content: "A harmless body", visibility: "public" });
    expect(Array.isArray(response.body.post.media)).toBe(true);
    // The hold is in the response (review), and nothing in it tells the author to wait (#286: render as posted).
    expect(response.body.review).toMatchObject({ status: "in_review", stage: "automated" });
    expect(stored()).toMatchObject({ hold: true });
  });
  test("an approved create still answers no review", async () => {
    const response = await createReader();
    expect(response.statusCode).toBe(200);
    expect(stored()).toBeUndefined();
    expect(response.body.review).toBeUndefined();
  });
  test("Showcase create: automated says automated / checking; a person's queue stays human", async () => {
    mocks.recipeKey = "showcase_wall";
    mocks.workRow = null;
    mocks.gateOverride = AUTOMATED;
    const automated = await createShowcase();
    expect(stored().hold).toBe(true);
    expect(automated.review).toEqual({ status: "in_review", reason: "uncertain_result", stage: "automated",
      admission: { state: "checking", since: stored().heldAt } });
    await agreesWithLaterRead(automated.review);

    mocks.creates.length = 0;
    mocks.workRow = null;
    mocks.gateOverride = null;
    const human = await createShowcase("edit-gate-held-fixture");
    expect(human.review).toEqual({ status: "in_review", reason: "awaiting_human_review", stage: "human",
      admission: { state: "awaiting_review", since: stored().heldAt, reasonCode: "targeted_harassment" } });
    await agreesWithLaterRead(human.review);
  });
  test("Showcase create: a restricted code is withheld and an approved create has no review", async () => {
    mocks.recipeKey = "showcase_wall";
    mocks.workRow = null;
    mocks.gateOverride = RESTRICTED;
    const restricted = await createShowcase();
    expect(restricted.review).toEqual({ status: "in_review", reason: "awaiting_human_review", stage: "human",
      admission: { state: "awaiting_review", since: stored().heldAt } });
    mocks.creates.length = 0;
    mocks.workRow = null;
    mocks.gateOverride = null;
    expect((await createShowcase()).review).toBeUndefined();
  });
  test("author feedback reads (Main create, replays, edits) name no restricted code the worker wrote", async () => {
    // A post the machine check escalated: the state carries a restricted code
    // (only privileged viewers may see it). getPostPublicationReview answers
    // the author, so it uses the owner view.
    mocks.state = { visibility_state: "quarantined", decision_state: "pending_review", reason_codes: ["child_safety_review_priority"],
      metadata: { publicationGate: { hold: true, holdReason: "uncertain_result", reasonCodes: [], heldAt: "2026-11-01T00:00:00.000Z" } },
      updated_at: "2026-11-01T00:00:05.000Z" };
    const review = await getPostPublicationReview(POST);
    expect(review).toEqual({ status: "in_review", reason: "uncertain_result", stage: "human",
      admission: { state: "awaiting_review", since: "2026-11-01T00:00:00.000Z" } });
    expect(JSON.stringify(review)).not.toContain("child_safety_review_priority");
    // An ordinary code stays visible to the author, as before.
    mocks.state = { ...mocks.state, reason_codes: ["targeted_harassment"] };
    expect((await getPostPublicationReview(POST)).admission.reasonCode).toBe("targeted_harassment");
  });
});

// PS-FUNC-API-066 (composer-stage-2026-11-01.1): a Verse post create consumes the media staged on attach by
// reference: no multipart upload, the same media item shape, and the real publication gate on those media.
describe("PS-FUNC-API-066: a Verse post create consumes staged media", () => {
  const OP = "1d2c3b4a-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
  const SOURCE = { name: "[sweep-test] square.png", type: "image/png", size: 1601, sha256: "a".repeat(64) };
  const STAGED = { slot: 0, source: SOURCE, alt: "a square", isCover: true,
    publicUrl: "https://storage.edit-gate.invalid/storage/v1/object/public/rora-media/verse/aesthetic_club/posts/7/staged.png",
    bucket: "rora-media", objectKey: "verse/aesthetic_club/posts/7/staged.png", mediaId: "00000000-0000-4000-8000-0000000000a1",
    sha256: "b".repeat(64), mime: "image/png", bytes: 1500, mediaClass: "image" };
  const createPost = async ({ stagedMedia, files = [], verseType = "aesthetic_club" } = {}) => {
    const response = res();
    await verseService.createAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files,
      body: { meta: JSON.stringify({ caption: "[sweep-test] staged", ...(stagedMedia ? { stagedMedia } : {}) }) },
      verseCtx: { userId: USER, verseId: 41, verseType, subaccount: { id: 9101, user_id: USER }, manifest: { recipe: { key: "discovery_loop" } } },
    }, response);
    return response;
  };

  test("the staged object becomes the post's media item; nothing is uploaded again", async () => {
    mocks.recipeKey = "discovery_loop";
    mocks.staged = [STAGED];
    const response = await createPost({ stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE, alt: "a square", isCover: true }] } });
    expect(response.statusCode).toBe(200);
    expect(mocks.uploads).toHaveLength(0);
    expect(mocks.stageCalls).toHaveLength(1);
    expect(mocks.stageCalls[0]).toMatchObject({ kind: "verse_post", userId: USER, scope: { verseType: "aesthetic_club" },
      stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE }] } });
    expect(mocks.creates[0].media).toEqual([expect.objectContaining({ url: STAGED.publicUrl, storagePath: STAGED.objectKey,
      kind: "image", name: SOURCE.name, size: 1500, alt: "a square", isCover: true })]);
  });
  test("files and stagedMedia together are refused; nothing is resolved or created", async () => {
    mocks.recipeKey = "discovery_loop";
    mocks.staged = [STAGED];
    const file = { originalname: "x.png", mimetype: "image/png", size: 4, buffer: Buffer.from("x") };
    const response = await createPost({ stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE }] }, files: [file] });
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBe("staged_media_mixed");
    expect(mocks.stageCalls).toHaveLength(0);
    expect(mocks.creates).toHaveLength(0);
  });
  test("a malformed stagedMedia is refused (400), never ignored", async () => {
    mocks.recipeKey = "discovery_loop";
    const response = await createPost({ stagedMedia: { operationId: OP, items: [{ slot: 9, source: SOURCE }] } });
    expect(response.statusCode).toBe(400);
    expect(response.body.code).toBe("invalid_attachment_source");
    expect(mocks.creates).toHaveLength(0);
  });
  test("an expired stage answers 410 and creates nothing", async () => {
    mocks.recipeKey = "discovery_loop";
    const { mediaError } = await import("../shared/mediaErrors.js");
    mocks.stageError = mediaError("media_upload_expired");
    const response = await createPost({ stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE }] } });
    expect(response.statusCode).toBe(410);
    expect(mocks.creates).toHaveLength(0);
  });
  test("728: an unkeyed create the database refuses (the stage went to another post) answers the definite 409", async () => {
    mocks.recipeKey = "discovery_loop";
    mocks.staged = [STAGED];
    const { createVersePost } = await import("../verseArch/verseModel.js");
    vi.mocked(createVersePost).mockImplementationOnce(async () => { throw Object.assign(new Error("media_upload_already_used"), { code: "P0001" }); });
    const response = await createPost({ stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE }] } });
    expect(response.statusCode).toBe(409);
    expect(response.body.code).toBe("media_upload_key_conflict");
  });
  test("the stage scope uses the kernel verseType normalisation (aesthetic -> aesthetics)", async () => {
    mocks.recipeKey = "discovery_loop";
    mocks.staged = [STAGED];
    await createPost({ stagedMedia: { operationId: OP, items: [{ slot: 0, source: SOURCE }] }, verseType: "aesthetic" });
    expect(mocks.stageCalls[0]?.scope).toEqual({ verseType: "aesthetics" });
  });
});

// R222-READER-RESOURCE-STAGE (release 2.2.2; reader-work-file-stage-2026-11-01.1): a Reader work names the owner's own
// work-file stages in its server-owned `stageClaims`, written with the work (migration 27 consumes them in that write;
// tests/readerWorkFileStages.pgproof.mjs). The claim rules themselves: tests/readerWorkFileStage.test.mjs.
describe("R222-READER-RESOURCE-STAGE: Reader create and edit claim the owner's work-file stages", () => {
  const STAGE = "c93cec57-af28-50db-ab98-48caaffffc1a";
  const PRIOR = "0e1f2a3b-4c5d-5e6f-8a7b-9c0d1e2f3a4b";
  const claimed = (ids, status = "clean") => () => ({ ok: true, stageIds: ids, statuses: new Map(ids.map((id) => [id, status])) });
  const refusal = (code, httpStatus = 409) => () => ({ ok: false, code, error: "fixture refusal", httpStatus });
  const createReader = async (resourceIds) => {
    const response = res();
    await verseService.createAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify({ caption: "A harmless body", reader: { title: "Harmless title", resourceIds } }) },
      verseCtx: { userId: USER, verseId: 41, verseType: "aesthetic_club", subaccount: { id: 9101, user_id: USER }, manifest: { recipe: { key: "reader" } } },
    }, response);
    return response;
  };
  const gateCalls = async () => (await import("../moderationArch/moderation/publicationGate.js")).screenForPublication.mock.calls;
  const workRow = (reader) => ({ id: 41001, user_id: USER, verse_id: "41", verse_subaccount_id: 9101, text_content: "A harmless body", media: [], hashtags: [],
    visibility: "public", metadata: { reader: { kind: "work", title: "Fixture work", publishedAt: "2026-10-01T00:00:00.000Z", ...reader } },
    created_at: "2026-10-01T00:00:00.000Z", updated_at: "2026-10-03T12:00:00.000001+00:00" });
  const edit = (resourceIds) => reader.mutateReaderWork({ verseId: 41, userId: USER, workId: 41001, operation: "edit",
    body: { expectedUpdatedAt: "2026-10-03T12:00:00.000001+00:00", idempotencyKey: "00000000-0000-4000-8000-0000000000b1",
      changes: { body: "A harmless body", visibility: "public", reader: { title: "Fixture work", resourceIds } } } });

  test("create: a stage still being checked is claimed (stageClaims written with the work) and the WORK is held for it (729)", async () => {
    mocks.claims = claimed([STAGE], "pending");
    const response = await createReader([STAGE.toUpperCase()]);
    expect(response.statusCode).toBe(200);
    expect(mocks.claimCalls[0].args).toEqual({ resourceIds: [STAGE.toUpperCase()], allowPending: true });
    expect(mocks.creates[0].metadata.reader).toMatchObject({ resourceIds: [STAGE], stageClaims: [STAGE] });
    const [{ resources }] = (await gateCalls()).at(-1);
    expect(resources).toEqual([{ id: STAGE, moderationStatus: "pending" }]);
    // PS-FUNC-API-729: held for its files in the same insert (the hold trigger materialises it; migration 27 decides it).
    expect(mocks.creates[0].metadata.moderationGate).toMatchObject({ hold: true, holdReason: "awaiting_attached_file", reasonCodes: [], awaitingResources: [STAGE] });
    expect(response.body.review).toMatchObject({ status: "in_review", reason: "awaiting_attached_file" });
    expect(mocks.noted).toEqual([{ resourceIds: [STAGE], workId: POST }]);
  });
  test("729: a clean claimed file writes no hold; the gate's own hold stays and names the files it also waits for", async () => {
    mocks.claims = claimed([STAGE], "clean");
    let response = await createReader([STAGE]);
    expect(response.statusCode).toBe(200);
    expect(mocks.creates[0].metadata.moderationGate).toBeUndefined();
    mocks.creates.length = 0;
    mocks.claims = claimed([STAGE], "pending");
    response = res();
    await verseService.createAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify({ caption: "A harmless body", reader: { title: "Harmless title", excerpt: "edit-gate-held-fixture", resourceIds: [STAGE] } }) },
      verseCtx: { userId: USER, verseId: 41, verseType: "aesthetic_club", subaccount: { id: 9101, user_id: USER }, manifest: { recipe: { key: "reader" } } },
    }, response);
    expect(response.statusCode).toBe(200);
    expect(mocks.creates[0].metadata.moderationGate).toMatchObject({ hold: true, holdReason: "awaiting_human_review",
      reasonCodes: ["targeted_harassment"], awaitingResources: [STAGE] });
  });
  test("729: the files hold is enforced whatever the gate mode (observe records, never publishes unchecked files)", async () => {
    process.env.RORA_PUBLICATION_GATE = "observe";
    try {
      mocks.claims = claimed([STAGE], "pending");
      const response = await createReader([STAGE]);
      expect(response.statusCode).toBe(200);
      expect(mocks.creates[0].metadata.moderationGate).toMatchObject({ hold: true, holdReason: "awaiting_attached_file", awaitingResources: [STAGE] });
    } finally { delete process.env.RORA_PUBLICATION_GATE; }
  });
  test("729: a still-checking file with post media waits (409 READER_WORK_FILE_PENDING, nothing written), so no media release can publish the work first", async () => {
    mocks.claims = claimed([STAGE], "pending");
    const source = { name: "[sweep-test] square.png", type: "image/png", size: 1601, sha256: "a".repeat(64) };
    mocks.staged = [{ slot: 0, source, alt: "", isCover: false,
      publicUrl: "https://storage.edit-gate.invalid/storage/v1/object/public/rora-media/verse/aesthetic_club/posts/7/staged.png",
      bucket: "rora-media", objectKey: "verse/aesthetic_club/posts/7/staged.png", mediaId: "00000000-0000-4000-8000-0000000000a1",
      sha256: "b".repeat(64), mime: "image/png", bytes: 1500, mediaClass: "image" }];
    const response = res();
    await verseService.createAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify({ caption: "A harmless body", reader: { title: "Harmless title", resourceIds: [STAGE] },
        stagedMedia: { operationId: "1d2c3b4a-5e6f-4a7b-8c9d-0e1f2a3b4c5d", items: [{ slot: 0, source }] } }) },
      verseCtx: { userId: USER, verseId: 41, verseType: "aesthetic_club", subaccount: { id: 9101, user_id: USER }, manifest: { recipe: { key: "reader" } } },
    }, response);
    expect(response.statusCode).toBe(409);
    expect(response.body).toMatchObject({ ok: false, code: "READER_WORK_FILE_PENDING", details: { retryable: true } });
    expect(mocks.creates).toHaveLength(0);
  });
  test("create without stages writes no stageClaims and is unchanged", async () => {
    const response = await createReader([]);
    expect(response.statusCode).toBe(200);
    expect(mocks.creates[0].metadata.reader.stageClaims).toBeUndefined();
    expect(mocks.noted).toEqual([]);
  });
  test("create: a refused, unavailable or expired stage is answered as typed and nothing is written", async () => {
    for (const [code, status] of [["READER_WORK_FILE_REFUSED", 409], ["READER_WORK_FILE_UNAVAILABLE", 409], ["UPLOAD_EXPIRED", 410]]) {
      mocks.claims = refusal(code, status);
      const response = await createReader([STAGE]);
      expect(response.statusCode, code).toBe(status);
      expect(response.body).toMatchObject({ ok: false, code });
    }
    expect(mocks.creates).toHaveLength(0);
  });
  test("create: the database refusing the claim (another work consumed it) is a definite 409, never a 400/500, and no events", async () => {
    mocks.claims = claimed([STAGE]);
    mocks.createError = Object.assign(new Error("reader_work_file_stage_used"), { code: "P0001" });
    const response = await createReader([STAGE]);
    expect(response.statusCode).toBe(409);
    expect(response.body).toMatchObject({ ok: false, code: "READER_WORK_FILE_STAGE_USED", details: { reason: "reader_work_file_stage_used" } });
    expect(mocks.noted).toEqual([]);
  });
  test("edit: only references the edit ADDS are offered; a clean stage is claimed next to earlier claims, in the one RPC write", async () => {
    mocks.workRow = workRow({ resourceIds: [PRIOR], stageClaims: [PRIOR] });
    mocks.claims = claimed([STAGE]);
    await edit([PRIOR, STAGE]);
    expect(mocks.claimCalls[0].args).toEqual({ resourceIds: [STAGE], allowPending: false });
    expect(mocks.rpcCalls).toHaveLength(1);
    expect(mocks.rpcCalls[0].args.p_patch.reader).toMatchObject({ resourceIds: [PRIOR, STAGE], stageClaims: [PRIOR, STAGE] });
    expect(mocks.noted).toEqual([{ resourceIds: [STAGE], workId: 41001 }]);
  });
  test("edit: a stage still being checked is 409 READER_WORK_FILE_PENDING before any write; no new reference sends no claim", async () => {
    mocks.workRow = workRow({ resourceIds: [] });
    mocks.claims = refusal("READER_WORK_FILE_PENDING");
    await expect(edit([STAGE])).rejects.toMatchObject({ code: "READER_WORK_FILE_PENDING", httpStatus: 409 });
    expect(mocks.rpcCalls).toHaveLength(0);
    mocks.claims = null;
    mocks.workRow = workRow({ resourceIds: [PRIOR] });
    await edit([PRIOR]);
    expect(mocks.claimCalls.at(-1).args.resourceIds).toEqual([]);
    expect(mocks.rpcCalls[0].args.p_patch.reader.stageClaims).toBeUndefined();
  });
  test("stageClaims is server-owned: a client that sends it is refused on create (400) and edit, and nothing is written", async () => {
    const response = res();
    await verseService.createAestheticPost({
      headers: {}, user: { id: USER }, params: {}, query: {}, files: [],
      body: { meta: JSON.stringify({ caption: "A harmless body", reader: { title: "Harmless title", resourceIds: [STAGE], stageClaims: [STAGE] } }) },
      verseCtx: { userId: USER, verseId: 41, verseType: "aesthetic_club", subaccount: { id: 9101, user_id: USER }, manifest: { recipe: { key: "reader" } } },
    }, response);
    expect(response.statusCode).toBe(400);
    expect(response.body).toMatchObject({ code: "READER_METADATA_INVALID", fields: ["stageClaims"] });
    mocks.workRow = workRow({ resourceIds: [] });
    await expect(reader.mutateReaderWork({ verseId: 41, userId: USER, workId: 41001, operation: "edit",
      body: { expectedUpdatedAt: "2026-10-03T12:00:00.000001+00:00", idempotencyKey: "00000000-0000-4000-8000-0000000000b2",
        changes: { body: "A harmless body", visibility: "public", reader: { title: "Fixture work", resourceIds: [STAGE], stageClaims: [STAGE] } } } }))
      .rejects.toMatchObject({ httpStatus: 400 });
    expect(mocks.creates).toHaveLength(0); expect(mocks.rpcCalls).toHaveLength(0); expect(mocks.claimCalls).toHaveLength(0);
  });
  test("edit: the database refusing the claim inside the RPC write is a typed 409 (nothing was written)", async () => {
    mocks.workRow = workRow({ resourceIds: [] });
    mocks.claims = claimed([STAGE]);
    mocks.rpcError = { code: "P0001", message: "reader_work_file_stage_used" };
    await expect(edit([STAGE])).rejects.toMatchObject({ code: "READER_WORK_FILE_STAGE_USED", httpStatus: 409 });
    expect(mocks.noted).toEqual([]);
  });
});


describe("PS-SEC-API-067: post projection omits the private gate without changing ordinary post fields", () => {
  test.each([{}, { hold: true, reasonCodes: ["spam"], operationalError: "gate_error", checks: { internal: true } }, null, false, "legacy"])(
    "removes only the gate, including legacy values (%j)", (moderationGate) => {
      const metadata = Object.freeze({ moderationGate, reader: { title: "[sweep-test] fixture" }, allowComments: false,
        contentWarning: "benign fixture", primaryAesthetic: "minimal", custom: { preserve: true } });
      const source = Object.freeze({ id: 601, user_id: USER, text_content: "[sweep-test] body", visibility: "only_me", media: [], metadata });
      const output = verseService.projectVersePostForResponse(source);
      const { moderationGate: _private, ...ordinary } = metadata;
      expect(output).toEqual({ ...source, metadata: ordinary });
      expect(source.metadata).toHaveProperty("moderationGate", moderationGate);
      expect(output.metadata).not.toBe(metadata);
    });
  test.each([undefined, null, { reader: { title: "benign" } }])("ordinary metadata is retained (%j)", (metadata) => {
    const source = { id: 602, media: [], ...(metadata === undefined ? {} : { metadata }) };
    expect(verseService.projectVersePostForResponse(source)).toEqual(source);
  });
});

// Release 2.2.17 (owner item 15): "Invalid request body" when editing a post. The app before 2.2.17 sent
// `verseId: null` and `primaryAesthetic: null`; the schema now takes them (the laptop's client no longer sends
// them). Every kind of edit goes through. A NEW image is uploaded through the ordinary upload path (staging, the
// known-content stage, then the worker's screening); an EXISTING image is never uploaded or staged again: the
// worker's earlier provider answers for the same bytes and owner are reused (media_screening_results, 30 days).
const { versePostUpdateSchema } = await import("../verseArch/schemas/versePostUpdateSchema.js");
describe("2.2.17 item 15: every kind of post edit goes through, from an old app too", () => {
  const SECOND = { url: "https://storage.edit-gate.invalid/storage/v1/object/public/rora-media/verse/aesthetics/posts/7/second.jpg",
    storagePath: "verse/aesthetics/posts/7/second.jpg", kind: "image", id: "m2" };
  const OLD_APP = { verseType: "aesthetics", verseId: null, primaryAesthetic: null };
  const edit = async (meta, files = []) => {
    const body = { meta: JSON.stringify({ postId: POST, ...OLD_APP, ...meta }) };
    const parsed = versePostUpdateSchema.safeParse(body);
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    return updateVersePost({ meta: { ...OLD_APP, ...meta }, files });
  };

  test("the schema takes the old app's nulls and a numeric Verse id; a malformed one is still refused", () => {
    for (const meta of [{ verseId: null }, { verseId: 1 }, { verseId: "1" }, { primaryAesthetic: null }, { primaryAesthetic: "grunge" }]) {
      expect(versePostUpdateSchema.safeParse({ meta: JSON.stringify({ postId: 7, verseType: "aesthetics", ...meta }) }).success, JSON.stringify(meta)).toBe(true);
    }
    expect(versePostUpdateSchema.safeParse({ meta: JSON.stringify({ postId: 7, verseType: "aesthetics", verseId: "" }) }).success).toBe(false);
    expect(versePostUpdateSchema.safeParse({ meta: JSON.stringify({ postId: 7, verseType: "aesthetics", verseId: -1 }) }).success).toBe(false);
  });

  test("tags are screened text: saved, and re-checked like a caption (nothing uploaded)", async () => {
    const response = await edit({ caption: "A harmless caption", mediaMeta: [ORIGINAL], vibeTags: ["grunge", "y2k"], hashtags: ["#grunge"] });
    expect(response.statusCode, JSON.stringify(response.body)).toBe(200);
    expect(lastUpdate().metadata.vibeTags).toEqual(["grunge", "y2k"]);
    expect(mocks.uploads).toEqual([]);
  });

  test("settings and the cover: saved, not re-screened, nothing uploaded", async () => {
    for (const meta of [
      { caption: "A harmless caption", mediaMeta: [ORIGINAL], allowComments: false, visibility: "followers" },
      { caption: "A harmless caption", mediaMeta: [{ ...ORIGINAL, isCover: true }], coverIndex: 0 },
    ]) {
      mocks.updates.length = 0;
      const response = await edit(meta);
      expect(response.statusCode, JSON.stringify(response.body)).toBe(200);
      expect(response.body.review).toBeUndefined();
      expect(mocks.uploads).toEqual([]);
    }
    expect(lastUpdate().metadata).toMatchObject({ allowComments: true });
  });

  test("the caption: saved; the post is re-checked over its existing image (no upload, no new stage)", async () => {
    const response = await edit({ caption: "A new caption", mediaMeta: [ORIGINAL] });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().caption).toBe("A new caption");
    expect(mocks.uploads).toEqual([]);
    expect(lastUpdate().media.map((m) => m.storagePath)).toEqual([ORIGINAL.storagePath]);
    expect(lastUpdate().metadata.moderationGate.checks.media).toMatchObject({ required: true, total: 1 });
  });

  test("removing an image: saved with the remaining one; nothing uploaded", async () => {
    mocks.existingPost.media = [ORIGINAL, SECOND];
    const response = await edit({ caption: "A harmless caption", mediaMeta: [ORIGINAL] });
    expect(response.statusCode).toBe(200);
    expect(lastUpdate().media.map((m) => m.storagePath)).toEqual([ORIGINAL.storagePath]);
    expect(mocks.uploads).toEqual([]);
  });

  test("adding an image: only the new file is uploaded (and so staged and screened like any upload); the existing one is kept as it is", async () => {
    const response = await edit({ caption: "A harmless caption", mediaMeta: [ORIGINAL, { id: "m2", kind: "image" }] },
      [{ originalname: "added.jpg", mimetype: "image/jpeg", size: 32, buffer: Buffer.from("fixture") }]);
    expect(response.statusCode, JSON.stringify(response.body)).toBe(200);
    expect(mocks.uploads).toEqual(["verse/aesthetics/posts/7/replacement-added.jpg"]);
    expect(lastUpdate().media.map((m) => m.storagePath)).toEqual([ORIGINAL.storagePath, "verse/aesthetics/posts/7/replacement-added.jpg"]);
    expect(lastUpdate().media[0].url).toBe(ORIGINAL.url);
    expect(response.body.review).toMatchObject({ status: "in_review", stage: "automated" });
    expect(fetchCalls.some((url) => url.startsWith("https://worker.edit-gate.invalid/process"))).toBe(true);
  });
});
