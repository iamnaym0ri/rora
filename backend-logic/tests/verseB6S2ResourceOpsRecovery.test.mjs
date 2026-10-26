/**
 * VERSE-B6S2 C6-S2-RES-OPS boundaries (iMac #916 on e0854ff5): what a replay and
 * the settlement read may say about a committed resource create.
 *
 *   SR-RESOPS-03 (P1, privacy): the settlement read discloses a committed item
 *     only to someone who may create resources here now AND passes the ordinary
 *     read's gate; anyone else gets the create route's own 403, whether or not
 *     the operation committed.
 *   SR-RESOPS-01 (P2): a replay and the read keep the requested placement's
 *     result (partially_applied, notApplied); an unreadable placement list is
 *     `unknown`, never an empty success.
 *   SR-RESOPS-02 (P1, truth): a held upload whose check never queued is never
 *     answered as confirmed. A resend with the same key re-queues the check from
 *     the EXACT stored bytes (no second upload, nothing released); if that fails,
 *     or the check state can't be read, the answer is a typed 503 that says the
 *     item is stored and held.
 *
 * The real router, controller, service and media admission run over in-memory
 * tables (tests/helpers/memoryTables.mjs); storage is a double that stores
 * DIFFERENT bytes from the request (as the real normaliser may), so a check
 * bound to the request's bytes would be caught.
 *
 * Run: npx vitest run tests/verseB6S2ResourceOpsRecovery.test.mjs
 */
import crypto from "node:crypto";
import { beforeEach, afterEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-resops.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-resops.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-resops-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6s2-resops";
  delete process.env.RORA_MEDIA_ADMISSION_MODE;
  process.env.RORA_VERIFIER_KEY_ACTIVE = "resops";
  process.env.RORA_VERIFIER_KEY_RESOPS = Buffer.alloc(32, 33).toString("base64");
  return { memory: null, failures: {}, uuid: 0, uploads: 0, stored: new Map(), reads: [], admitPlan: [], admitCalls: [] };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (...args) => mocks.memory.client.from(...args),
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const id = Number(req.get("x-test-user"));
    if (!id) return res.status(401).json({ code: "UNAUTHENTICATED" });
    req.user = { id };
    return next();
  },
}));
vi.mock("../mediaArch/mediaInvalidation.js", async (importOriginal) => ({
  ...(await importOriginal()),
  runMediaRemovalTask: vi.fn(async () => ({ completed: true })),
}));

const service = await import("../verseArch/resources/verseResourceService.js");
const { default: resourceRoutes } = await import("../verseArch/resources/verseResourceRoutes.js");
const realAdmit = service.__deps.admitResourceMedia;

const app = express();
app.use(express.json());
app.use("/verses", resourceRoutes);

const VERSE = 61, OWNER = 7, MOD = 8, MEMBER = 9, MOD2 = 10;
const KEY = "4d2f7a1e-9c3b-4e8a-8f21-5b6c7d8e9f01";
const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");
const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");

beforeEach(() => {
  mocks.uuid = 0;
  mocks.uploads = 0;
  mocks.stored = new Map();
  mocks.reads = [];
  mocks.admitPlan = [];
  mocks.admitCalls = [];
  for (const key of Object.keys(mocks.failures)) delete mocks.failures[key];
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "harbour-wall", template_key: "gallery_showcase", is_predefined: false, owner_user_id: OWNER,
      visibility: "private", status: "active", compiled_payload: {}, governance: null }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active" },
      { id: 2, verse_id: VERSE, user_id: MOD, role: "mod", subaccount_id: 9702, status: "active" },
      { id: 3, verse_id: VERSE, user_id: MEMBER, role: "member", subaccount_id: 9703, status: "active" },
      { id: 4, verse_id: VERSE, user_id: MOD2, role: "mod", subaccount_id: 9704, status: "active" },
    ],
    verse_resources: [],
    verse_resource_links: [],
  }, {
    failures: mocks.failures,
    rpc: { lifecycle_hidden_subjects: () => [] },
    triggers: {
      verse_resources: (row) => { row.id = `00000000-0000-4000-8000-${String(++mocks.uuid).padStart(12, "0")}`; },
    },
  });
  service.__deps.resolveRecipeInstance = async () => null;
  service.__deps.recordAudit = async () => ({ ok: true });
  service.__deps.observeContentChange = () => {};
  service.__deps.deleteResourceObject = async () => ({ ok: true, disposition: "removed" });
  // The stored bytes differ from the request's, as the real normaliser's may.
  service.__deps.uploadResourceObject = async ({ file, accessMode }) => {
    mocks.uploads += 1;
    const objectKey = `verse/61/resources/${mocks.uploads}-${file.originalname}`;
    mocks.stored.set(objectKey, Buffer.concat([file.buffer, Buffer.from("|stored")]));
    return { storage_bucket: accessMode === "private" ? "rora-resource-private" : "rora-media", storage_object_key: objectKey,
      storage_public_url: null, storage_access_mode: accessMode, mime_type: file.mimetype, size_bytes: file.size, original_filename: file.originalname };
  };
  service.__deps.readResourceObject = async ({ bucket, objectKey }) => {
    mocks.reads.push({ bucket, objectKey });
    const bytes = mocks.stored.get(objectKey);
    if (!bytes) throw Object.assign(new Error("missing"), { code: "OBJECT_UNREADABLE" });
    return bytes;
  };
  // Each admission call takes the next planned outcome ("throw" or the real one).
  service.__deps.admitResourceMedia = async (args) => {
    mocks.admitCalls.push(args);
    if (mocks.admitPlan.shift() === "throw") throw new Error("synthetic admission unavailable");
    return realAdmit(args);
  };
});
afterEach(() => { service.__deps.admitResourceMedia = realAdmit; });

function classify(status, body) {
  if (status >= 200 && status < 300) {
    if (body?.outcome?.state === "partially_applied") return "partial";
    if (status === 202 || body?.pending === true) return "pending_review";
    return "confirmed";
  }
  if (status === 401 || status === 403) return "refused_permission";
  if ([400, 404, 409, 413, 415, 422].includes(status)) return "refused_invalid";
  if (status === 429 || (status === 503 && body?.code)) return "unavailable";
  return "uncertain";
}
const rows = (name) => mocks.memory.tables[name] || [];
const membership = (user) => rows("verse_memberships").find((m) => m.user_id === user);
const read = (user, key = KEY) => request(app).get(`/verses/${VERSE}/resources/operations/${key}`).set("x-test-user", String(user));
const detail = (user, id) => request(app).get(`/verses/${VERSE}/resources/${id}`).set("x-test-user", String(user));
const createText = (user, body) => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", String(user)).set("Idempotency-Key", KEY).send(body);
const uploadPng = (user = OWNER) => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", String(user)).set("Idempotency-Key", KEY)
  .field("resource_type", "image").field("title", "Held image").field("visibility", "members")
  .attach("file", PNG, { filename: "held.png", contentType: "image/png" });

describe("SR-RESOPS-03: the settlement read follows current authority", () => {
  const SECRET = "Private Verse content";
  const staffNote = () => createText(MOD, { resource_type: "text", title: "Private staff note", visibility: "members", metadata: { body: SECRET } });

  test("a creator who left: 403 like the create route, nothing disclosed; the ordinary read is 404; a resend is 403", async () => {
    const first = await staffNote();
    expect(first.status).toBe(200);
    membership(MOD).status = "left";
    const ordinary = await detail(MOD, first.body.resource.id);
    const settled = await read(MOD);
    const resend = await staffNote();
    expect(ordinary.status).toBe(404);
    expect(settled.status).toBe(403);
    expect(settled.body.code).toBe("FORBIDDEN");
    expect(classify(settled.status, settled.body)).toBe("refused_permission");
    for (const body of [settled.body, resend.body]) {
      expect(JSON.stringify(body)).not.toContain(SECRET);
      expect(JSON.stringify(body)).not.toContain("Private staff note");
      expect(JSON.stringify(body)).not.toContain(first.body.resource.id);
    }
    expect(resend.status).toBe(403);
  });

  test("the refusal is the same whether or not the operation committed (no existence oracle)", async () => {
    await staffNote();
    membership(MOD).status = "left";
    const committed = await read(MOD);
    const never = await read(MOD, "11111111-2222-4333-8444-555555555555");
    expect([committed.status, never.status]).toEqual([403, 403]);
    expect(committed.body).toEqual(never.body);
  });

  test("a creator demoted to member: 403 (they can't resend), nothing disclosed", async () => {
    await staffNote();
    membership(MOD).role = "member";
    const settled = await read(MOD);
    expect(settled.status).toBe(403);
    expect(JSON.stringify(settled.body)).not.toContain(SECRET);
  });

  test("visibility narrowed to owner-only: the read discloses exactly what the ordinary read does (a moderator manages it)", async () => {
    const first = await staffNote();
    rows("verse_resources").find((r) => r.id === first.body.resource.id).visibility = "owner_only";
    const ordinary = await detail(MOD, first.body.resource.id);
    const settled = await read(MOD);
    expect(ordinary.status).toBe(200);
    expect(settled.status).toBe(200);
    expect(settled.body.operation.resource).toEqual(ordinary.body.resource);
  });

  test("another person's key: a manager reads not_found (the key is per creator); a member is refused 403", async () => {
    await staffNote();
    const otherManager = await read(MOD2);
    const member = await read(MEMBER);
    expect(otherManager.status).toBe(200);
    expect(otherManager.body.operation).toEqual({ id: KEY, state: "not_found" });
    expect(member.status).toBe(403);
    for (const body of [otherManager.body, member.body]) expect(JSON.stringify(body)).not.toContain(SECRET);
  });

  test("unchanged: anonymous 401, malformed id 400, the creator still in role reads committed", async () => {
    await staffNote();
    expect((await request(app).get(`/verses/${VERSE}/resources/operations/${KEY}`)).status).toBe(401);
    expect((await read(MOD, "not-a-uuid")).status).toBe(400);
    const own = await read(MOD);
    expect(own.status).toBe(200);
    expect(own.body.operation.state).toBe("committed");
    expect(own.body.operation.resource.metadata.body).toBe(SECRET);
  });
});

describe("SR-RESOPS-01: a replay and the read keep the placement's result", () => {
  const pinned = { resource_type: "text", title: "Pinned rules", metadata: { body: "Rules." }, scope_type: "channel", scope_id: "999" };

  test("a failed placement stays partially_applied on replay and in the read; nothing is attached again", async () => {
    const first = await createText(OWNER, pinned);
    const linksBefore = rows("verse_resource_links").length;
    const replay = await createText(OWNER, pinned);
    const settled = await read(OWNER);
    expect(first.body.outcome).toMatchObject({ state: "partially_applied", notApplied: ["requested_placement_attached"] });
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.outcome).toMatchObject({ state: "partially_applied", reason: "REQUESTED_PLACEMENT_NOT_ATTACHED",
      applied: ["resource_created"], notApplied: ["requested_placement_attached"] });
    expect(replay.body.links).toEqual([]);
    expect(classify(replay.status, replay.body)).toBe("partial");
    expect(settled.body.operation.outcome).toEqual(replay.body.outcome);
    expect(settled.body.operation.links).toEqual([]);
    expect(rows("verse_resource_links").length).toBe(linksBefore);
  });

  test("an attached placement settles completed with both parts and the shelf to refresh", async () => {
    const library = { resource_type: "text", title: "Shelf note", metadata: { body: "x" }, scope_type: "verse" };
    const first = await createText(OWNER, library);
    const replay = await createText(OWNER, library);
    const settled = await read(OWNER);
    expect(first.body.outcome.state).toBe("completed");
    expect(replay.body.outcome).toEqual({ state: "completed", applied: ["resource_created", "requested_placement_attached"], notApplied: [] });
    expect(replay.body.changedScopes).toEqual([{ scopeType: "verse", scopeId: null }]);
    expect(settled.body.operation.outcome).toEqual(replay.body.outcome);
    expect(rows("verse_resource_links").length).toBe(1);
  });

  test("an unreadable placement list is `unknown`, never an empty success (links: null; partial)", async () => {
    await createText(OWNER, pinned);
    mocks.failures["verse_resource_links:select"] = { code: "XX000", message: "synthetic link read failure" };
    const replay = await createText(OWNER, pinned);
    const settled = await read(OWNER);
    expect(replay.body.links).toBeNull();
    expect(replay.body.outcome).toMatchObject({ state: "partially_applied", reason: "PLACEMENT_STATE_UNAVAILABLE",
      applied: ["resource_created"], notApplied: [], unknown: ["requested_placement_attached"] });
    expect(classify(replay.status, replay.body)).toBe("partial");
    expect(settled.body.operation.links).toBeNull();
    expect(settled.body.operation.outcome).toEqual(replay.body.outcome);
  });

  test("no placement asked: an unreadable list is links: null, and the create itself is complete", async () => {
    const plain = { resource_type: "text", title: "Plain", metadata: { body: "x" } };
    await createText(OWNER, plain);
    mocks.failures["verse_resource_links:select"] = { code: "XX000", message: "synthetic link read failure" };
    const replay = await createText(OWNER, plain);
    expect(replay.body.links).toBeNull();
    expect(replay.body.outcome).toEqual({ state: "completed", applied: ["resource_created"], notApplied: [] });
  });
});

describe("SR-RESOPS-02: a held upload whose check never queued", () => {
  const ledger = () => rows("media_admissions").filter((r) => r.subject_type === "verse_resource");

  test("the first answer says the item is stored and held (503 with details)", async () => {
    mocks.admitPlan = ["throw"];
    const first = await uploadPng();
    expect(first.status).toBe(503);
    expect(first.body).toMatchObject({ code: "MEDIA_ADMISSION_UNAVAILABLE", details: { committed: true, held: true } });
    const row = rows("verse_resources")[0];
    expect(first.body.details.resourceId).toBe(row.id);
    expect(row.moderation_status).toBe("removed");
    expect(ledger()).toHaveLength(0);
  });

  test("a resend with the same key re-queues the check from the STORED bytes: one upload, one ledger row, held, pending", async () => {
    mocks.admitPlan = ["throw", "real"];
    await uploadPng();
    const replay = await uploadPng();
    expect(replay.status).toBe(200);
    expect(replay.body.replayed).toBe(true);
    expect(replay.body.pending).toBe(true);
    expect(replay.body._moderation.admission.state).toBe("checking");
    expect(replay.body.outcome).toEqual({ state: "completed", applied: ["resource_created"], notApplied: [], recovered: ["media_check_queued"] });
    expect(classify(replay.status, replay.body)).toBe("pending_review");
    expect(mocks.uploads).toBe(1);
    const stored = [...mocks.stored.values()][0];
    expect(mocks.reads).toHaveLength(1);
    expect(ledger()).toHaveLength(1);
    expect(ledger()[0].objects[0].sha256).toBe(sha(stored));
    expect(ledger()[0].objects[0].sha256).not.toBe(sha(PNG));
    expect(rows("verse_resources")[0].moderation_status).toBe("removed");
  });

  test("once queued, a further resend reads the queued check and re-queues nothing", async () => {
    mocks.admitPlan = ["throw", "real"];
    await uploadPng();
    await uploadPng();
    const again = await uploadPng();
    expect(again.body.pending).toBe(true);
    expect(again.body.outcome.recovered).toBeUndefined();
    expect(mocks.admitCalls).toHaveLength(2);
    expect(ledger()).toHaveLength(1);
  });

  test("if re-queuing fails again: 503 stored-and-held, never confirmed; still one upload, nothing released", async () => {
    mocks.admitPlan = ["throw", "throw"];
    await uploadPng();
    const replay = await uploadPng();
    expect(replay.status).toBe(503);
    expect(replay.body).toMatchObject({ code: "MEDIA_ADMISSION_UNAVAILABLE", details: { committed: true, held: true } });
    expect(classify(replay.status, replay.body)).toBe("unavailable");
    expect(mocks.uploads).toBe(1);
    expect(rows("verse_resources")[0].moderation_status).toBe("removed");
  });

  test("the settlement read of an unqueued check: committed, admission not_queued, partially_applied; it queues nothing", async () => {
    mocks.admitPlan = ["throw"];
    await uploadPng();
    const settled = await read(OWNER);
    expect(settled.status).toBe(200);
    expect(settled.body.operation).toMatchObject({ state: "committed", admission: { state: "not_queued" },
      outcome: { state: "partially_applied", reason: "MEDIA_CHECK_NOT_QUEUED", notApplied: ["media_check_queued"] } });
    expect(settled.body.operation.pending).toBeUndefined();
    expect(mocks.admitCalls).toHaveLength(1);
    expect(mocks.reads).toHaveLength(0);
  });

  test("an unreadable check state: replay and read are 503 MEDIA_ADMISSION_STATE_UNAVAILABLE; nothing is re-queued", async () => {
    mocks.admitPlan = ["throw"];
    await uploadPng();
    mocks.failures["media_admissions:select"] = { code: "XX000", message: "synthetic admission read failure" };
    const replay = await uploadPng();
    const settled = await read(OWNER);
    for (const res of [replay, settled]) {
      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ code: "MEDIA_ADMISSION_STATE_UNAVAILABLE", details: { committed: true, held: true } });
    }
    expect(mocks.admitCalls).toHaveLength(1);
    expect(mocks.reads).toHaveLength(0);
    expect(mocks.uploads).toBe(1);
  });

  test("withdrawn by the Verse while held: a resend re-queues nothing, and the removal stands", async () => {
    mocks.admitPlan = ["throw"];
    await uploadPng();
    const row = rows("verse_resources")[0];
    row.metadata = { ...row.metadata, mediaAdmission: { ...row.metadata.mediaAdmission, state: "withdrawn_by_verse" } };
    const replay = await uploadPng();
    expect(replay.status).toBe(200);
    expect(replay.body.pending).toBeUndefined();
    expect(mocks.admitCalls).toHaveLength(1);
    expect(mocks.reads).toHaveLength(0);
    expect(ledger()).toHaveLength(0);
  });
});
