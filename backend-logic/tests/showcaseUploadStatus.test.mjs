/**
 * PS-FUNC-IOS-717 (server half): the read-only upload status for a Showcase
 * Work image, by the client's upload id. The real Resource service (intake,
 * discard and the new status read) over in-memory tables; storage, admission
 * and the upload registry are doubles. Synthetic ids only.
 *
 * Run: npx vitest run tests/showcaseUploadStatus.test.mjs
 */
import crypto from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/upload-status.env";
  process.env.SUPABASE_URL = "https://storage.upload-status.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "upload-status-tests-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "upload-status-fixture";
  return { memory: null };
});
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
vi.mock("../shared/db.js", () => ({
  supabase: { from: (...args) => mocks.memory.client.from(...args), rpc: (...args) => mocks.memory.client.rpc(...args) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));

const service = await import("../verseArch/resources/verseResourceService.js");
const { uploadRegistryKey, cleanupStagedMediaUploads } = await import("../shared/stagedMediaUpload.js");
const { default: showcaseRoutes } = await import("../verseArch/recipes/showcaseRoutes.js");

const VERSE = 61, OWNER = 7, OTHER = 9;
const AUTH = service.SHOWCASE_WORK_IMAGE_AUTHORITY;
const ctx = (userId = OWNER) => ({ verseId: VERSE, userId });
const file = () => ({ buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), mimetype: "image/png", size: 7, originalname: "w.png" });
let stages;

beforeEach(() => {
  stages = new Map();
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "harbour-wall", template_key: "gallery_showcase", is_predefined: false, owner_user_id: OWNER, visibility: "public", status: "active", compiled_payload: {}, governance: null }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active" },
      { id: 2, verse_id: VERSE, user_id: OTHER, role: "member", subaccount_id: 9703, status: "active" },
    ],
    verse_resources: [], verse_resource_links: [], verse_owner_audit_events: [],
  }, { rpc: { lifecycle_hidden_subjects: () => [] } });
  Object.assign(service.__deps, {
    resolveRecipeInstance: async () => ({ id: "fixture-instance" }),
    recordAudit: async () => ({ ok: true }),
    observeContentChange: () => {},
    deleteResourceObject: async () => ({ ok: true, disposition: "removed" }),
    uploadResourceObject: async ({ folder }) => ({ storage_bucket: "rora-resource-private", storage_object_key: `${folder}/u.png`,
      storage_public_url: null, storage_access_mode: "private", mime_type: "image/png", size_bytes: 7, original_filename: "w.png" }),
    admitResourceMedia: async () => ({ view: null }),
    readUploadStage: async ({ requestKey }) => stages.get(requestKey) ?? null,
  });
});

const status = (key, userId = OWNER) => service.readProfileImageIntake(ctx(userId), { idempotencyKey: key, authority: AUTH });
const stageKey = (key, userId = OWNER) => uploadRegistryKey({ ownerId: userId, authority: "resource", folder: `verse/${VERSE}/resources/showcase`, requestKey: key });

describe("717: upload status by upload id", () => {
  test("absent: no stage and no Resource (nothing to remove on the server)", async () => {
    expect(await status("upload-absent-0001")).toEqual({ ok: true, state: "absent" });
  });
  test("in_flight: a live or published stage without a Resource", async () => {
    stages.set(stageKey("upload-flight-0001"), { status: "reserved", expires_at: "2999-01-01T00:00:00Z" });
    expect(await status("upload-flight-0001")).toEqual({ ok: true, state: "in_flight" });
    stages.set(stageKey("upload-flight-0001"), { status: "stored", expires_at: "2999-01-01T00:00:00Z" });
    expect((await status("upload-flight-0001")).state).toBe("in_flight");
    stages.set(stageKey("upload-flight-0001"), { status: "published", expires_at: "2000-01-01T00:00:00Z" });
    expect((await status("upload-flight-0001")).state).toBe("in_flight");
  });
  // The iMac's review of 35a36bb9 (U): expiry is not proof of deletion, and an
  // expired, cleanup or cleaned key can never be stored again (410).
  test("expired, never absent, while a stage row exists: pending until the bytes are removed, complete once cleaned", async () => {
    for (const [stage, cleanupStatus] of [
      [{ status: "reserved", expires_at: "2000-01-01T00:00:00Z" }, "pending"],
      [{ status: "stored", expires_at: "2000-01-01T00:00:00Z" }, "pending"],
      [{ status: "cleanup", expires_at: "2999-01-01T00:00:00Z" }, "pending"],
      [{ status: "cleanup", expires_at: "2000-01-01T00:00:00Z" }, "pending"],
      [{ status: "cleaned", expires_at: "2000-01-01T00:00:00Z" }, "complete"],
    ]) {
      stages.set(stageKey("upload-expired-01"), stage);
      expect(await status("upload-expired-01"), JSON.stringify(stage)).toEqual({ ok: true, state: "expired", cleanupStatus });
    }
    stages.set(stageKey("upload-expired-01"), { status: "mystery", expires_at: "2999-01-01T00:00:00Z" });
    expect(await status("upload-expired-01")).toMatchObject({ ok: false, httpStatus: 503 });
  });
  test("the real cleanup worker with a FAILED removal: the stage stays in cleanup and the status says expired/pending, not absent; a later successful run says complete", async () => {
    const key = "upload-cleanup-01";
    const stage = { id: 1, bucket: "fixture-private", object_key: "fixture.png", status: "stored", expires_at: "2000-01-01T00:00:00Z" };
    stages.set(stageKey(key), stage);
    const db = { rpc: async (name) => {
      if (name === "claim_expired_media_uploads_v1") { stage.status = "cleanup"; stage.expires_at = "2999-01-01T00:00:00Z"; return { data: [stage], error: null }; }
      if (name === "complete_expired_media_upload_v1") { stage.status = "cleaned"; return { error: null }; }
      throw new Error("unexpected rpc");
    } };
    expect(await cleanupStagedMediaUploads({ db, remove: async () => ({ ok: false, disposition: "retry_required" }) })).toEqual({ claimed: 1, completed: 0 });
    expect(await status(key)).toEqual({ ok: true, state: "expired", cleanupStatus: "pending" });
    expect(await cleanupStagedMediaUploads({ db, remove: async () => ({ ok: true }) })).toEqual({ claimed: 1, completed: 1 });
    expect(await status(key)).toEqual({ ok: true, state: "expired", cleanupStatus: "complete" });
    // Purged 30 days after cleaning: only then, with no row and no Resource, is it absent.
    stages.delete(stageKey(key));
    expect(await status(key)).toEqual({ ok: true, state: "absent" });
  });
  test("an expired upload id is refused 410 UPLOAD_EXPIRED by the upload itself (never a generic 502)", async () => {
    service.__deps.uploadResourceObject = async () => { throw Object.assign(new Error("This upload expired. Pick the file again."), { code: "media_upload_expired", status: 410 }); };
    const refused = await service.createProfileImageResource(ctx(), { slot: "main", file: file(), idempotencyKey: "upload-expired-02", authority: AUTH });
    expect(refused).toMatchObject({ ok: false, code: "UPLOAD_EXPIRED", httpStatus: 410 });
  });
  test("lost receipt: a discard whose removal failed reports retry_required WITH its resourceId, and the DELETE retry by that id completes", async () => {
    const key = "upload-retry-0001";
    const staged = await service.createProfileImageResource(ctx(), { slot: "main", file: file(), idempotencyKey: key, authority: AUTH });
    service.__deps.deleteResourceObject = async () => ({ ok: false, disposition: "retry_required" });
    expect(await service.discardProfileImageResource(ctx(), staged.descriptor.resourceId, undefined, { authority: AUTH })).toMatchObject({ ok: true, cleanupStatus: "retry_required" });
    // A client that kept only the upload id (restart, lost receipt):
    const receipt = await status(key);
    expect(receipt).toEqual({ ok: true, state: "discarded", cleanupStatus: "retry_required", media: { resourceId: staged.descriptor.resourceId } });
    service.__deps.deleteResourceObject = async () => ({ ok: true, disposition: "removed" });
    expect(await service.discardProfileImageResource(ctx(), receipt.media.resourceId, undefined, { authority: AUTH })).toMatchObject({ ok: true, cleanupStatus: "complete" });
    expect(await status(key)).toEqual({ ok: true, state: "discarded", cleanupStatus: "complete", media: { resourceId: staged.descriptor.resourceId } });
    // Another account cannot use the handle.
    expect((await service.discardProfileImageResource(ctx(OTHER), receipt.media.resourceId, undefined, { authority: AUTH })).ok).toBe(false);
  });
  test("staged after intake (with the media descriptor): review pending while the automatic review holds it, clear after", async () => {
    const staged = await service.createProfileImageResource(ctx(), { slot: "main", file: file(), idempotencyKey: "upload-staged-0001", authority: AUTH });
    expect(staged.ok).toBe(true);
    // The real intake stores every new upload held, pending admission.
    expect(await status("upload-staged-0001")).toMatchObject({ ok: true, state: "staged", review: "pending", media: { resourceId: staged.descriptor.resourceId, renditionKey: "work.main" } });
    const row = mocks.memory.tables.verse_resources.find((r) => r.id === staged.descriptor.resourceId);
    const { mediaAdmission: _marker, ...cleared } = row.metadata;
    Object.assign(row, { moderation_status: "clean", metadata: cleared });
    expect((await status("upload-staged-0001")).review).toBe("clear");
  });
  test("bound once it belongs to saved state; discarded after the owner's discard, with cleanupStatus", async () => {
    const staged = await service.createProfileImageResource(ctx(), { slot: "main", file: file(), idempotencyKey: "upload-bound-0001", authority: AUTH });
    const row = mocks.memory.tables.verse_resources.find((r) => r.id === staged.descriptor.resourceId);
    row.metadata = { ...row.metadata, bindingStatus: "bound" };
    expect(await status("upload-bound-0001")).toEqual({ ok: true, state: "bound" });
    const other = await service.createProfileImageResource(ctx(), { slot: "main", file: file(), idempotencyKey: "upload-gone-00001", authority: AUTH });
    expect((await service.discardProfileImageResource(ctx(), other.descriptor.resourceId, undefined, { authority: AUTH })).ok).toBe(true);
    expect(await status("upload-gone-00001")).toEqual({ ok: true, state: "discarded", cleanupStatus: "complete", media: { resourceId: other.descriptor.resourceId } });
  });
  test("another account's read of the same upload id never sees the owner's upload", async () => {
    await service.createProfileImageResource(ctx(), { slot: "main", file: file(), idempotencyKey: "upload-mine-00001", authority: AUTH });
    stages.set(stageKey("upload-mine-00001"), { status: "published", expires_at: "2000-01-01T00:00:00Z" });
    expect(await status("upload-mine-00001", OTHER)).toEqual({ ok: true, state: "absent" });
  });
  test("a failed read is 503, never absent; a malformed id is 400; a non-member is 403", async () => {
    service.__deps.readUploadStage = async () => { throw new Error("down"); };
    expect(await status("upload-error-0001")).toMatchObject({ ok: false, code: "UPLOAD_STATUS_UNAVAILABLE", httpStatus: 503 });
    mocks.memory = createMemoryTables({ ...mocks.memory.tables }, { failures: { "verse_resources:select": { code: "57014", message: "timeout" } }, rpc: { lifecycle_hidden_subjects: () => [] } });
    expect((await status("upload-error-0001")).httpStatus).toBe(503);
    mocks.memory = createMemoryTables({ ...mocks.memory.tables }, { rpc: { lifecycle_hidden_subjects: () => [] } });
    expect((await status("bad id")).httpStatus).toBe(400);
    expect((await status("upload-nonmember-1", 12345)).httpStatus).toBe(403);
  });
  test("one registry-key derivation: the stage path and the status read agree (the 717 coordinates)", () => {
    const inline = crypto.createHash("sha256").update(JSON.stringify([28, "resource", "verse/215/resources/showcase", "ca58256e-0edb-4d0f-9c3c-009accc9efe6"])).digest("hex");
    expect(uploadRegistryKey({ ownerId: 28, authority: "resource", folder: "verse/215/resources/showcase", requestKey: "ca58256e-0edb-4d0f-9c3c-009accc9efe6" })).toBe(inline);
  });
  test("the route is mounted read-only behind authentication", () => {
    const layer = showcaseRoutes.stack.find((l) => l.route?.path === "/:id/showcase/media/uploads/:uploadId");
    expect(layer?.route.methods).toEqual({ get: true });
    expect(layer.route.stack.map((s) => s.name)).toContain("requireAuth");
  });
});
