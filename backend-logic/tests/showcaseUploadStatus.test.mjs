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
const { uploadRegistryKey } = await import("../shared/stagedMediaUpload.js");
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
  test("in_flight: a live stage without a Resource; an expired or cleaned stage is absent", async () => {
    stages.set(stageKey("upload-flight-0001"), { status: "reserved", expires_at: "2999-01-01T00:00:00Z" });
    expect(await status("upload-flight-0001")).toEqual({ ok: true, state: "in_flight" });
    stages.set(stageKey("upload-flight-0001"), { status: "stored", expires_at: "2999-01-01T00:00:00Z" });
    expect((await status("upload-flight-0001")).state).toBe("in_flight");
    for (const stage of [{ status: "reserved", expires_at: "2000-01-01T00:00:00Z" }, { status: "cleanup", expires_at: "2999-01-01T00:00:00Z" }, { status: "cleaned", expires_at: "2000-01-01T00:00:00Z" }]) {
      stages.set(stageKey("upload-flight-0001"), stage);
      expect((await status("upload-flight-0001")).state, JSON.stringify(stage)).toBe("absent");
    }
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
    expect(await status("upload-gone-00001")).toEqual({ ok: true, state: "discarded", cleanupStatus: "complete" });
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
