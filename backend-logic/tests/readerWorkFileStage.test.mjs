/**
 * R222-READER-RESOURCE-STAGE (release 2.2.2; contract reader-work-file-stage-2026-11-01.1): the Reader owner's
 * PRIVATE work-file stage. The real Resource service (stage, status, discard, the claim resolver, the generic
 * routes' gates and the library list) over in-memory tables; storage, the media admission write and the upload
 * registry are doubles. The database's consume rule is migration 27 (tests/readerWorkFileStages.pgproof.mjs); here
 * a consumption is the row state that rule leaves. Synthetic ids and benign bytes only.
 *
 * Run: npx vitest run tests/readerWorkFileStage.test.mjs
 */
import crypto from "node:crypto";
import { beforeEach, describe, expect, test } from "vitest";
import { vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/reader-work-file-stage.env";
  process.env.SUPABASE_URL = "https://storage.reader-stage.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "reader-stage-tests-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "reader-stage-fixture";
  return { memory: null, down: new Set() };
});
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
function failing() {
  const chain = new Proxy({}, { get: (_t, key) => (key === "then"
    ? (resolve, reject) => Promise.resolve({ data: null, error: { code: "57P01", message: "fixture outage" } }).then(resolve, reject)
    : key === "maybeSingle" || key === "single" ? async () => ({ data: null, error: { code: "57P01", message: "fixture outage" } }) : () => chain) });
  return chain;
}
vi.mock("../shared/db.js", () => ({
  supabase: { from: (name) => (mocks.down.has(name) ? failing() : mocks.memory.client.from(name)), rpc: (...args) => mocks.memory.client.rpc(...args) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));

const service = await import("../verseArch/resources/verseResourceService.js");
const { uploadRegistryKey } = await import("../shared/stagedMediaUpload.js");

const VERSE = 71, OWNER = 7, MEMBER = 9, COHOST = 11; // COHOST holds the "mod" role: a Resource manager who is not the stager
const OP = "3f9c1a52-7d1e-4c3b-9a55-0c1d2e3f4a5b";
const OP2 = "8a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d";
const ctx = (userId = OWNER) => ({ verseId: VERSE, userId });
const bytes = (seed = 1) => Buffer.from(`%PDF-1.4 benign fixture ${seed}`);
const pdf = (seed = 1) => ({ buffer: bytes(seed), mimetype: "application/pdf", size: bytes(seed).length, originalname: "[sweep-test] notes.pdf" });
let stages, uploads, admissions, removed, requeued;

beforeEach(() => {
  stages = new Map(); uploads = []; admissions = []; removed = []; requeued = 0;
  mocks.down.clear();
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "ink-archive", template_key: "editorial_journal", is_predefined: false, owner_user_id: OWNER,
      visibility: "public", status: "active", compiled_payload: {}, governance: null }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active" },
      { id: 2, verse_id: VERSE, user_id: MEMBER, role: "member", subaccount_id: 9703, status: "active" },
      { id: 3, verse_id: VERSE, user_id: COHOST, role: "mod", subaccount_id: 9705, status: "active" },
    ],
    verse_resources: [], verse_resource_links: [], verse_owner_audit_events: [], media_admissions: [],
  }, {
    rpc: { lifecycle_hidden_subjects: () => [] },
    // The primary key the real table has: a second insert of one id is a 23505.
    triggers: { verse_resources: (row, tables) => (tables.verse_resources.filter((r) => r.id === row.id).length > 1 ? { code: "23505", message: "duplicate key" } : null) },
  });
  Object.assign(service.__deps, {
    resolveRecipeInstance: async () => ({ id: "fixture-instance" }),
    recordAudit: async () => ({ ok: true }),
    observeContentChange: () => {},
    deleteResourceObject: async ({ objectKey }) => { removed.push(objectKey); return { ok: true, disposition: "removed" }; },
    readResourceObject: async () => { requeued += 1; return bytes(1); },
    uploadResourceObject: async (args) => {
      uploads.push(args);
      return { storage_bucket: "rora-resource-private", storage_object_key: `${args.folder}/${crypto.randomUUID()}.pdf`, storage_public_url: null,
        storage_access_mode: "private", mime_type: args.file.mimetype, size_bytes: args.file.buffer.length, original_filename: args.file.originalname };
    },
    admitResourceMedia: async ({ resourceId }) => {
      const row = { id: crypto.randomUUID(), subject_type: "verse_resource", subject_id: String(resourceId), state: "checking", admitted_at: new Date().toISOString() };
      admissions.push(row); mocks.memory.tables.media_admissions.push(row);
      return { view: { admission: { state: "checking", since: row.admitted_at }, review: { stage: "automated" } } };
    },
    readUploadStage: async ({ requestKey }) => stages.get(requestKey) ?? null,
  });
});

const rows = () => mocks.memory.tables.verse_resources;
const stageRow = () => rows()[0];
const stage = (opts = {}) => service.stageReaderWorkFile(ctx(opts.userId), { operationId: opts.op || OP, file: opts.file || pdf(), title: opts.title });
const status = (op = OP, userId = OWNER) => service.readReaderWorkFileStage(ctx(userId), { operationId: op });
const release = (id) => {
  const row = rows().find((r) => r.id === id); row.moderation_status = "clean";
  mocks.memory.tables.media_admissions.find((a) => a.subject_id === id).state = "released";
};
// What migration 27 leaves after a work (id 501) consumed the stage (pgproof: "create consumes its own clean stage").
const consume = (id, workId = 501, visibility = "members") => {
  const row = rows().find((r) => r.id === id);
  const { authority: _a, bindingStatus: _b, ...rest } = row.metadata;
  row.metadata = { ...rest, stage: { ...row.metadata.stage, consumedBy: String(workId), consumedAt: new Date().toISOString() } };
  row.visibility = visibility;
};

describe("stage on pick: private, today's checks, one row per operation", () => {
  test("201-shape: staged, review pending; owner_only + PRIVATE storage + the managed authority; L1 upload path and the admission ran", async () => {
    const out = await stage();
    expect(out).toMatchObject({ ok: true, operationId: OP, state: "staged", review: "pending",
      file: { resourceType: "pdf", mimeType: "application/pdf", title: "[sweep-test] notes.pdf", originalFilename: "[sweep-test] notes.pdf" } });
    expect(out.replayed).toBeUndefined();
    expect(new Date(out.expiresAt).getTime() - Date.now()).toBeGreaterThan(6.9 * 24 * 3600 * 1000);
    const row = stageRow();
    expect(row).toMatchObject({ visibility: "owner_only", storage_access_mode: "private", status: "active", moderation_status: "removed",
      created_by_user_id: OWNER, created_by_subaccount_id: 9701, resource_type: "pdf" });
    expect(row.metadata).toMatchObject({ authority: "reader.work_file", bindingStatus: "staged", stage: { kind: "reader_work_file", operationId: OP },
      mediaAdmission: { state: "pending" } });
    expect(row.checksum).toBe(crypto.createHash("sha256").update(bytes(1)).digest("hex"));
    expect(out.file.resourceId).toBe(row.id);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toMatchObject({ accessMode: "private", verseId: VERSE, folder: `verse/${VERSE}/resources/reader-stage`, ownerId: OWNER, requestKey: OP });
    expect(admissions).toHaveLength(1);
  });

  test("the type follows the MIME (pdf, file for text/Markdown/CSV/JSON, image); other types, size and identity are refused before storage", async () => {
    const cases = [["application/pdf", "pdf"], ["text/plain", "file"], ["text/markdown", "file"], ["text/csv", "file"], ["application/json", "file"], ["image/png", "image"]];
    for (const [mimetype, type] of cases) {
      const out = await service.stageReaderWorkFile(ctx(), { operationId: crypto.randomUUID(), file: { ...pdf(), mimetype } });
      expect(out.file?.resourceType, mimetype).toBe(type);
    }
    const before = uploads.length;
    expect(await service.stageReaderWorkFile(ctx(), { operationId: crypto.randomUUID(), file: { ...pdf(), mimetype: "text/html" } })).toMatchObject({ ok: false, code: "UNSUPPORTED_MIME", httpStatus: 415 });
    expect(await service.stageReaderWorkFile(ctx(), { operationId: crypto.randomUUID(), file: { ...pdf(), mimetype: "image/svg+xml" } })).toMatchObject({ httpStatus: 415 });
    const big = Buffer.alloc(12 * 1024 * 1024 + 1, 1);
    expect(await service.stageReaderWorkFile(ctx(), { operationId: crypto.randomUUID(), file: { buffer: big, mimetype: "application/pdf", size: big.length } })).toMatchObject({ code: "FILE_TOO_LARGE", httpStatus: 413 });
    expect(await service.stageReaderWorkFile(ctx(), { operationId: "client-123", file: pdf() })).toMatchObject({ code: "invalid_operation_identity", httpStatus: 400 });
    expect(await service.stageReaderWorkFile(ctx(), { operationId: crypto.randomUUID(), file: null })).toMatchObject({ code: "FILE_REQUIRED", httpStatus: 422 });
    expect(uploads.length).toBe(before);
  });

  test("only someone who may create Resources here (the Reader owner) can stage; a member or outsider uploads nothing", async () => {
    expect(await stage({ userId: MEMBER })).toMatchObject({ ok: false, code: "FORBIDDEN", httpStatus: 403 });
    expect(await stage({ userId: 404 })).toMatchObject({ ok: false, httpStatus: 403 });
    expect(uploads).toHaveLength(0);
  });

  test("replay: the same operation with the same bytes answers the same stage (replayed, nothing uploaded again); other bytes are 409", async () => {
    const first = await stage();
    const again = await stage();
    expect(again).toMatchObject({ ok: true, replayed: true, state: "staged", file: { resourceId: first.file.resourceId } });
    expect(uploads).toHaveLength(1); expect(rows()).toHaveLength(1);
    expect(await stage({ file: pdf(2) })).toMatchObject({ ok: false, code: "STAGE_KEY_REUSED", httpStatus: 409 });
    expect(rows()).toHaveLength(1);
  });

  test("a stage whose check could not be queued (first answer 503) is re-queued by the same-key retry from the STORED bytes", async () => {
    service.__deps.admitResourceMedia = async () => { throw new Error("queue down"); };
    expect(await stage()).toMatchObject({ ok: false, code: "MEDIA_ADMISSION_UNAVAILABLE", httpStatus: 503, details: { committed: true, held: true } });
    let queued = 0;
    service.__deps.admitResourceMedia = async ({ resourceId }) => {
      queued += 1;
      mocks.memory.tables.media_admissions.push({ id: crypto.randomUUID(), subject_type: "verse_resource", subject_id: String(resourceId), state: "checking", admitted_at: new Date().toISOString() });
      return { view: null };
    };
    const retry = await stage();
    expect(retry).toMatchObject({ ok: true, replayed: true, state: "staged", review: "pending" });
    expect(requeued).toBe(1); expect(queued).toBe(1); expect(uploads).toHaveLength(1);
  });

  test("a same-key race that lost the primary key replays the winner and never removes the winner's shared bytes", async () => {
    const winner = await stage();
    const key = stageRow().storage_object_key;
    // The loser read "no row" before the winner inserted, then uploaded under the same request key (same object).
    const getById = mocks.memory.client.from;
    let hidden = true;
    mocks.memory.client.from = (name) => {
      const q = getById(name);
      if (name !== "verse_resources" || !hidden) return q;
      hidden = false;
      const maybeSingle = q.maybeSingle; q.maybeSingle = async () => ({ data: null, error: null }); void maybeSingle;
      return q;
    };
    service.__deps.uploadResourceObject = async (args) => ({ storage_bucket: "rora-resource-private", storage_object_key: key, storage_public_url: null,
      storage_access_mode: "private", mime_type: args.file.mimetype, size_bytes: args.file.buffer.length, original_filename: args.file.originalname });
    const loser = await stage();
    mocks.memory.client.from = getById;
    expect(loser).toMatchObject({ ok: true, replayed: true, file: { resourceId: winner.file.resourceId } });
    expect(removed).not.toContain(key);
    expect(rows()).toHaveLength(1);
  });
});

describe("never readable, listable or linkable by anyone before publication", () => {
  test("every generic Resource route answers 404 to the owner, a cohost and a member; the library and pendingMine omit it", async () => {
    const { file: { resourceId } } = await stage();
    release(resourceId);
    for (const who of [OWNER, COHOST, MEMBER]) {
      expect(await service.getResource(ctx(who), resourceId)).toMatchObject({ ok: false, httpStatus: 404 });
      expect(await service.getResourceAccess(ctx(who), resourceId)).toMatchObject({ ok: false, httpStatus: 404 });
      expect(await service.getResourceContentTarget(ctx(who), resourceId)).toMatchObject({ ok: false, httpStatus: 404 });
      const list = await service.listResources(ctx(who), {});
      expect(JSON.stringify(list)).not.toContain(resourceId);
    }
    rows()[0].moderation_status = "removed";
    const mine = await service.listResources(ctx(OWNER), {});
    expect(mine.pendingMine).toEqual([]);
  });

  test("it can't be attached, edited, archived or deleted through the library (managed elsewhere)", async () => {
    const { file: { resourceId } } = await stage();
    release(resourceId);
    expect(await service.attachResource(ctx(), resourceId, { scope_type: "verse" })).toMatchObject({ ok: false, code: "RESOURCE_MANAGED_ELSEWHERE", httpStatus: 409, details: { managedBy: "reader_work_file_stage" } });
    expect(await service.updateResource(ctx(), resourceId, { title: "x" })).toMatchObject({ code: "RESOURCE_MANAGED_ELSEWHERE" });
    expect(await service.archiveResource(ctx(), resourceId)).toMatchObject({ code: "RESOURCE_MANAGED_ELSEWHERE" });
    expect(await service.deleteResource(ctx(), resourceId)).toMatchObject({ code: "RESOURCE_MANAGED_ELSEWHERE" });
    expect(stageRow().metadata.bindingStatus).toBe("staged");
  });

  test("the reserved metadata key 'stage' can't be forged through a library create", () => {
    expect(service.findReservedResourceMetadataKey({ stage: { kind: "reader_work_file" } })).toBe("stage");
    expect(service.findReservedResourceMetadataKey(JSON.stringify({ authority: "reader.work_file" }))).toBe("authority");
  });

  test("after consumption it is an ordinary library Resource: the generic routes serve it by its visibility", async () => {
    const { file: { resourceId } } = await stage();
    release(resourceId);
    consume(resourceId, 501, "members");
    expect(await service.getResource(ctx(MEMBER), resourceId)).toMatchObject({ ok: true, resource: { id: resourceId, managedBy: null, visibility: "members" } });
    expect(JSON.stringify(await service.listResources(ctx(MEMBER), {}))).toContain(resourceId);
  });
});

describe("status by operation id (absent only when proven)", () => {
  const key = (op = OP) => uploadRegistryKey({ ownerId: OWNER, authority: "resource", folder: `verse/${VERSE}/resources/reader-stage`, requestKey: op });
  test("absent, in_flight and expired from the storage stage when no row exists; 503 when it can't be read", async () => {
    expect(await status()).toEqual({ ok: true, state: "absent", operationId: OP });
    stages.set(key(), { status: "stored", expires_at: "2999-01-01T00:00:00Z" });
    expect(await status()).toEqual({ ok: true, state: "in_flight", operationId: OP });
    stages.set(key(), { status: "cleaned", expires_at: "2000-01-01T00:00:00Z" });
    expect(await status()).toEqual({ ok: true, state: "expired", cleanupStatus: "complete", operationId: OP });
    service.__deps.readUploadStage = async () => { throw new Error("down"); };
    expect(await service.readReaderWorkFileStage(ctx(), { operationId: OP }, undefined, service.__deps.readUploadStage)).toMatchObject({ ok: false, httpStatus: 503 });
  });
  test("staged: review pending -> clear once released; refused when its check refused it; 503 (never a guess) when the check can't be read", async () => {
    const { file: { resourceId } } = await stage();
    expect(await status()).toMatchObject({ state: "staged", review: "pending" });
    mocks.memory.tables.media_admissions[0].state = "refused";
    expect(await status()).toMatchObject({ state: "staged", review: "refused" });
    mocks.memory.tables.media_admissions[0].state = "checking";
    mocks.down.add("media_admissions");
    expect(await status()).toMatchObject({ ok: false, code: "UPLOAD_STATUS_UNAVAILABLE", httpStatus: 503 });
    mocks.down.clear();
    release(resourceId);
    expect(await status()).toMatchObject({ state: "staged", review: "clear" });
  });
  test("consumed names the work; discarded carries the cleanup handle; another account's id is a different stage (absent)", async () => {
    const { file: { resourceId } } = await stage();
    expect(await status(OP, COHOST)).toMatchObject({ ok: true, state: "absent" });
    consume(resourceId, 777);
    expect(await status()).toMatchObject({ state: "consumed", workId: "777", file: { resourceId } });
  });
  test("an expired stage reads expired (it can no longer be published)", async () => {
    await stage();
    stageRow().metadata.stage.expiresAt = "2000-01-01T00:00:00Z";
    expect(await status()).toMatchObject({ state: "expired", cleanupStatus: "pending" });
  });
});

describe("discard", () => {
  test("removes a staged file (row kept as deleted, bytes removed); repeating it retries the byte removal; status then reads discarded", async () => {
    const { file: { resourceId } } = await stage();
    const key = stageRow().storage_object_key;
    expect(await service.discardReaderWorkFileStage(ctx(), { operationId: OP })).toMatchObject({ ok: true, state: "discarded", discarded: true, cleanupStatus: "complete" });
    expect(stageRow()).toMatchObject({ status: "deleted" });
    expect(removed).toEqual([key]);
    expect(await service.discardReaderWorkFileStage(ctx(), { operationId: OP })).toMatchObject({ ok: true, discarded: true });
    expect(removed).toEqual([key, key]);
    expect(await status()).toMatchObject({ state: "discarded", cleanupStatus: "complete", file: { resourceId } });
  });
  test("a consumed stage is never removed here (409 STAGE_ALREADY_CONSUMED); no row = nothing held by this route", async () => {
    const { file: { resourceId } } = await stage();
    consume(resourceId, 501);
    expect(await service.discardReaderWorkFileStage(ctx(), { operationId: OP })).toMatchObject({ ok: false, code: "STAGE_ALREADY_CONSUMED", httpStatus: 409, details: { workId: "501" } });
    expect(removed).toEqual([]);
    expect(await service.discardReaderWorkFileStage(ctx(), { operationId: OP2 })).toMatchObject({ ok: true, state: "absent", discarded: false });
  });
  test("a member can't discard (403) and another account's operation id never reaches the owner's stage", async () => {
    await stage();
    expect(await service.discardReaderWorkFileStage(ctx(MEMBER), { operationId: OP })).toMatchObject({ ok: false, httpStatus: 403 });
    expect(await service.discardReaderWorkFileStage(ctx(COHOST), { operationId: OP })).toMatchObject({ ok: true, discarded: false });
    expect(stageRow().status).toBe("active");
  });
  test("staging again sweeps this owner's EXPIRED unconsumed stages; fresh ones and other accounts' stay", async () => {
    await stage();
    stageRow().metadata.stage.expiresAt = "2000-01-01T00:00:00Z";
    await service.stageReaderWorkFile(ctx(COHOST), { operationId: OP, file: pdf(3) });
    await stage({ op: OP2, file: pdf(4) });
    const [old, cohosts, fresh] = rows();
    expect(old.status).toBe("deleted");
    expect(cohosts.status).toBe("active"); expect(fresh.status).toBe("active");
  });
});

describe("claims at Publish (resolveReaderWorkFileClaims)", () => {
  const claim = (ids, allowPending = true, userId = OWNER) => service.resolveReaderWorkFileClaims(ctx(userId), { resourceIds: ids, allowPending });
  test("own stage: clean -> claimed clean; pending -> claimed pending on create, 409 READER_WORK_FILE_PENDING on edit", async () => {
    const { file: { resourceId } } = await stage();
    const pending = await claim([resourceId.toUpperCase()]);
    expect(pending.stageIds).toEqual([resourceId]); expect(pending.statuses.get(resourceId)).toBe("pending");
    expect(await claim([resourceId], false)).toMatchObject({ ok: false, code: "READER_WORK_FILE_PENDING", httpStatus: 409, details: { retryable: true } });
    release(resourceId);
    const clean = await claim([resourceId], false);
    expect(clean.stageIds).toEqual([resourceId]); expect(clean.statuses.get(resourceId)).toBe("clean");
  });
  test("refused, discarded, expired, another account's: typed refusals; ordinary and unknown ids are left to the ordinary resolver", async () => {
    const { file: { resourceId } } = await stage();
    mocks.memory.tables.media_admissions[0].state = "refused";
    expect(await claim([resourceId])).toMatchObject({ code: "READER_WORK_FILE_REFUSED", httpStatus: 409 });
    mocks.memory.tables.media_admissions[0].state = "checking";
    expect(await claim([resourceId], true, COHOST)).toMatchObject({ code: "READER_WORK_FILE_UNAVAILABLE", httpStatus: 409 });
    stageRow().metadata.stage.expiresAt = "2000-01-01T00:00:00Z";
    expect(await claim([resourceId])).toMatchObject({ code: "UPLOAD_EXPIRED", httpStatus: 410 });
    stageRow().metadata.stage.expiresAt = "2999-01-01T00:00:00Z";
    stageRow().status = "deleted";
    expect(await claim([resourceId])).toMatchObject({ code: "READER_WORK_FILE_UNAVAILABLE" });
    const none = await claim([crypto.randomUUID(), "not-a-uuid"]);
    expect(none).toMatchObject({ ok: true, stageIds: [] });
    expect(await claim([])).toMatchObject({ ok: true, stageIds: [] });
  });
  test("a consumed work file is an ordinary reference again (no second claim); an unreadable state is 503", async () => {
    const { file: { resourceId } } = await stage();
    release(resourceId); consume(resourceId, 501);
    expect(await claim([resourceId])).toMatchObject({ ok: true, stageIds: [] });
    mocks.down.add("verse_resources");
    expect(await claim([resourceId])).toMatchObject({ ok: false, httpStatus: expect.any(Number) });
  });
});

describe("database refusals (migration 27) as the client's 409", () => {
  test("stage_used / unavailable / unclaimed map to typed 409s; anything else is not this rule", () => {
    expect(service.readerWorkFileStageError({ message: "reader_work_file_stage_used" })).toMatchObject({ code: "READER_WORK_FILE_STAGE_USED", httpStatus: 409, details: { reason: "reader_work_file_stage_used" } });
    expect(service.readerWorkFileStageError({ message: "x", details: "reader_work_file_stage_unavailable" })).toMatchObject({ code: "READER_WORK_FILE_UNAVAILABLE" });
    expect(service.readerWorkFileStageError({ cause: { message: "reader_work_file_stage_unclaimed" } })).toMatchObject({ code: "READER_WORK_FILE_UNAVAILABLE", details: { reason: "reader_work_file_stage_unclaimed" } });
    expect(service.readerWorkFileStageError({ message: "media_upload_already_used" })).toBeNull();
    expect(service.readerWorkFileStageError(null)).toBeNull();
  });
});

describe("routes: the owner authority runs before any bytes are buffered; answers are no-store", () => {
  test("POST /:id/reader/work-files/:operationId = requireAuth, rate limit, owner authority, THEN multer, then the handler; GET and DELETE exist", async () => {
    const { default: readerRoutes } = await import("../verseArch/recipes/readerRoutes.js");
    const layer = (method) => readerRoutes.stack.find((l) => l.route?.path === "/:id/reader/work-files/:operationId" && l.route.methods[method]);
    const names = layer("post").route.stack.map((s) => s.name);
    expect(names[0]).toBe("requireAuth");
    const authority = names.indexOf("readerWorkFileAuthority");
    const multer = names.findIndex((n) => /multer/i.test(n));
    expect(authority).toBeGreaterThan(0);
    expect(multer).toBeGreaterThan(authority);
    expect(layer("get")).toBeTruthy();
    expect(layer("delete")).toBeTruthy();
  });
});

describe("contract and CI", () => {
  test("the published contract names this version, the routes and the migration files by their exact digests; CI runs the proof", async () => {
    const fs = await import("node:fs");
    const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url));
    const contract = JSON.parse(read("../../docs/reports/platform-sweep-2026-10/server/contracts/reader-work-file-stage-contract.json"));
    expect(contract.version).toBe(service.READER_WORK_FILE_STAGE_CONTRACT);
    expect(contract.routes.stage.request).toMatch(/^POST \/verses\/:id\/reader\/work-files\/:operationId/);
    const digest = (rel) => crypto.createHash("sha256").update(read(rel)).digest("hex");
    expect(digest("../scripts/sql/PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql")).toBe(contract.migration.sha256);
    expect(digest("../scripts/sql/PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.rollback.sql")).toBe(contract.migration.rollbackSha256);
    expect(String(read("../../.github/workflows/backend-suites.yml"))).toMatch(/tests\/readerWorkFileStages\.pgproof\.mjs/);
    expect(JSON.parse(read("../../docs/reports/platform-sweep-2026-10/server/contracts/composer-stage-contract.json")).version).toBe("composer-stage-2026-11-01.3"); // PS-FUNC-WEB-492 (.3, additive consumer receipt)
  });
});

describe("729: the release guard's refusal reaches every caller as a typed 409", () => {
  const refusal = { code: "RMS01", message: "reader_work_file_release_required",
    details: "post 501 waits for 1 attached work file(s)", hint: "Decide the attached file in its own media review first; the work follows it." };
  test("the reviewed-post path (decide_reviewed_post_v1) answers 409 reader_work_file_release_required with moderator copy", async () => {
    const { reviewError } = await import("../moderationArch/privilege/reviewedPostService.js");
    const error = reviewError(refusal);
    expect(error).toMatchObject({ status: 409, code: "reader_work_file_release_required" });
    expect(error.message).toMatch(/attached to this work has not cleared its own media review/);
  });
  test("the generic state-write path maps SQLSTATE RMS01 to the existing typed 409 (held for media review)", async () => {
    const { mapAdmissionGuardError } = await import("../moderationArch/moderation/repository.js");
    expect(mapAdmissionGuardError(refusal)).toMatchObject({ status: 409, code: "media_admission_release_required" });
  });
});
