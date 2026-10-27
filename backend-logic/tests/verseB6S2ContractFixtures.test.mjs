/**
 * VERSE-B6S2 contract bundle v1 — wire fixtures from the real code (C6-S2-RS,
 * C6-S2-RES, C6-S2-CHA).
 *
 * Every fixture under shared/contracts/verseCommandPanel/v1/fixtures/ is the
 * answer the REAL router, controller and serializer give for a named case, over
 * in-memory tables (storage and purge are doubles; the media admission is the
 * real one writing to an in-memory ledger). This test regenerates each one and
 * fails when the committed file differs, so a fixture can't drift from the code
 * it describes. It also classifies each answer with the C6-S2-RS rules and
 * checks the state the fixture names.
 *
 * Refresh after an intended change: UPDATE_CONTRACT_FIXTURES=1 npx vitest run tests/verseB6S2ContractFixtures.test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-contract-fixtures.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-fixtures.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-fixture-tests-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6s2-contract-fixture";
  delete process.env.RORA_MEDIA_ADMISSION_MODE;
  // CP05-RECOVERY-01: the keyed request fingerprint needs a verifier key.
  process.env.RORA_VERIFIER_KEY_ACTIVE = "fixtures";
  process.env.RORA_VERIFIER_KEY_FIXTURES = Buffer.alloc(32, 21).toString("base64");
  return { memory: null, uuid: 0, uploads: 0, stored: new Map(), admitPlan: [] };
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
const analytics = await import("../verseArch/services/verseAnalyticsService.js");
const realAdmit = service.__deps.admitResourceMedia;

const here = path.dirname(fileURLToPath(import.meta.url));
const contractDir = path.join(here, "..", "..", "shared", "contracts", "verseCommandPanel", "v1");
const fixtureDir = path.join(contractDir, "fixtures");
const RS = JSON.parse(fs.readFileSync(path.join(contractDir, "result-states.json"), "utf8"));
const UPDATE = process.env.UPDATE_CONTRACT_FIXTURES === "1";

const app = express();
app.use(express.json());
app.use("/verses", resourceRoutes);

const VERSE = 61, OWNER = 7, MEMBER = 9;
const FIXED = "2026-10-25T12:00:00.000Z";
const nextUuid = () => `00000000-0000-4000-8000-${String(++mocks.uuid).padStart(12, "0")}`;
const LIB = "00000000-0000-4000-8000-0000000000a1";
const PUBFILE = "00000000-0000-4000-8000-0000000000a2";
const WORK = "00000000-0000-4000-8000-0000000000a3";
const OP_KEY = "4d2f7a1e-9c3b-4e8a-8f21-5b6c7d8e9f01";

function base(id, fields) {
  return {
    id, verse_id: VERSE, recipe_instance_id: null, resource_type: "text", title: "Untitled", description: null, url: null,
    storage_bucket: null, storage_object_key: null, storage_public_url: null, storage_access_mode: "public", mime_type: null,
    size_bytes: null, original_filename: null, checksum: null, created_by_user_id: OWNER, created_by_subaccount_id: 9701,
    visibility: "members", status: "active", moderation_status: "clean", metadata: {}, created_at: "2026-10-20T09:00:00.000Z",
    updated_at: "2026-10-20T09:00:00.000Z", archived_at: null, deleted_at: null, ...fields,
  };
}

beforeEach(() => {
  // Every timestamp the code stamps (admission markers, deletedAt) is this instant.
  vi.useFakeTimers({ now: new Date(FIXED), toFake: ["Date"] });
  mocks.uuid = 0;
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "harbour-wall", template_key: "gallery_showcase", is_predefined: false, owner_user_id: OWNER,
      visibility: "public", status: "active", compiled_payload: {}, governance: null }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active" },
      { id: 3, verse_id: VERSE, user_id: MEMBER, role: "member", subaccount_id: 9703, status: "active" },
    ],
    verse_resources: [
      base(LIB, { title: "Community guidelines", metadata: { body: "Be kind." } }),
      base(PUBFILE, { resource_type: "pdf", title: "Visitor guide", visibility: "public", mime_type: "application/pdf", size_bytes: 52144,
        storage_bucket: "rora-media", storage_object_key: "verse/61/resources/guide.pdf", original_filename: "guide.pdf",
        created_at: "2026-10-21T09:00:00.000Z", updated_at: "2026-10-21T09:00:00.000Z" }),
      base(WORK, { resource_type: "image", title: "Showcase work image", mime_type: "image/png", storage_bucket: "rora-resource-private",
        storage_object_key: "verse/61/resources/showcase/w.png", storage_access_mode: "private",
        metadata: { authority: "gallery_showcase.work", showcaseSlot: "main", bindingStatus: "bound" }, created_at: "2026-10-22T09:00:00.000Z" }),
    ],
    verse_resource_links: [],
    verse_chat_messages: [
      { id: 1, channel_id: 31, sender_subaccount_id: 9701, created_at: "2026-10-24T08:00:00.000Z" },
      { id: 2, channel_id: 31, sender_subaccount_id: 9703, created_at: "2026-10-24T09:00:00.000Z" },
      { id: 3, channel_id: 31, sender_subaccount_id: 9703, created_at: "2026-10-25T09:00:00.000Z" },
    ],
    verse_channel_pins: [{ id: 1, verse_id: VERSE, channel_id: 31 }],
  }, {
    rpc: { lifecycle_hidden_subjects: () => [] },
    // A real database assigns these; fixed here so a fixture is byte-stable.
    triggers: {
      verse_resources: (row) => { row.id = nextUuid(); row.created_at = FIXED; row.updated_at = FIXED; },
      media_admissions: (row) => { row.admitted_at = FIXED; },
    },
  });
  service.__deps.resolveRecipeInstance = async () => null;
  service.__deps.recordAudit = async () => ({ ok: true });
  service.__deps.observeContentChange = () => {};
  service.__deps.deleteResourceObject = async () => ({ ok: true, disposition: "removed" });
  mocks.uploads = 0;
  mocks.stored = new Map();
  mocks.admitPlan = [];
  service.__deps.uploadResourceObject = async ({ file, accessMode }) => (mocks.uploads += 1, mocks.stored.set(`verse/61/resources/${file.originalname}`, Buffer.from(file.buffer)), {
    storage_bucket: accessMode === "private" ? "rora-resource-private" : "rora-media",
    storage_object_key: `verse/61/resources/${file.originalname}`,
    storage_public_url: null, storage_access_mode: accessMode, mime_type: file.mimetype, size_bytes: file.size,
    original_filename: file.originalname,
  });
  // SR-RESOPS-02: the stored bytes read back, and an admission that can be made to fail.
  service.__deps.readResourceObject = async ({ objectKey }) => mocks.stored.get(objectKey);
  service.__deps.admitResourceMedia = async (args) => {
    if (mocks.admitPlan.shift() === "throw") throw new Error("synthetic admission unavailable");
    return realAdmit(args);
  };
});

afterEach(() => { vi.useRealTimers(); service.__deps.admitResourceMedia = realAdmit; });

// C6-S2-RS, executable.
function classify(status, body) {
  if (status >= 200 && status < 300) {
    if (body?.outcome?.state === "partially_applied") return "partial";
    if (status === 202 || body?.pending === true) return "pending_review";
    return "confirmed";
  }
  if (status === 409 && RS.staleCodes.includes(body?.code)) return "stale";
  if (status === 401 || status === 403) return "refused_permission";
  if ([400, 404, 409, 413, 415, 422].includes(status)) return "refused_invalid";
  if (status === 429 || (status === 503 && body?.code)) return "unavailable";
  return "uncertain";
}

// Volatile values a real deployment varies (absolute URLs, expiry); none in these cases.
const normalise = (value) => JSON.parse(JSON.stringify(value));

function checkFixture(name, fixture) {
  const file = path.join(fixtureDir, `${name}.json`);
  const text = `${JSON.stringify(normalise(fixture), null, 2)}\n`;
  if (UPDATE) { fs.mkdirSync(fixtureDir, { recursive: true }); fs.writeFileSync(file, text); }
  expect(fs.existsSync(file), `${name}.json is committed`).toBe(true);
  expect(fs.readFileSync(file, "utf8")).toBe(text);
}

const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");

const CASES = [
  ["resources.list.owner", "C6-S2-RES-MANAGED", "confirmed", "The owner's library: managed images are not listed; `managedBy` is null on every row.",
    () => request(app).get(`/verses/${VERSE}/resources`).set("x-test-user", OWNER)],
  ["resources.create.text.confirmed", "C6-S2-RS", "confirmed", "A text note saved.",
    () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).send({ resource_type: "text", title: "Welcome", visibility: "members", metadata: { body: "Hello and welcome." } })],
  ["resources.create.pdf.pending-review", "C6-S2-RS", "pending_review", "A PDF stored and waiting for a person (no automated check exists for it). Only the uploader can see it until it is released; it is not in the list yet.",
    () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).field("resource_type", "pdf").field("title", "Price list").field("visibility", "members")
      .attach("file", Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"), { filename: "prices.pdf", contentType: "application/pdf" })],
  ["resources.create.image.pending-review", "C6-S2-RS", "pending_review", "An image stored and being checked automatically.",
    () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).field("resource_type", "image").field("title", "Moodboard").field("visibility", "members")
      .attach("file", PNG, { filename: "mood.png", contentType: "image/png" })],
  ["resources.create.partial", "C6-S2-RS", "partial", "The note was saved to the library; placing it in the channel failed.",
    () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).send({ resource_type: "text", title: "Pinned rules", metadata: { body: "Rules." }, scope_type: "channel", scope_id: "999" })],
  ["resources.delete.confirmed", "C6-S2-RS", "confirmed", "Removed from the library; the stored file was deleted (`removal`).",
    () => request(app).delete(`/verses/${VERSE}/resources/${PUBFILE}`).set("x-test-user", OWNER)],
  ["resources.refused.managed", "C6-S2-RES-MANAGED", "refused_invalid", "Remove from library on a Showcase work's image.",
    () => request(app).delete(`/verses/${VERSE}/resources/${WORK}`).set("x-test-user", OWNER)],
  ["resources.refused.narrowing", "C6-S2-RES-NARROW", "refused_invalid", "A Public file narrowed to Members.",
    () => request(app).patch(`/verses/${VERSE}/resources/${PUBFILE}`).set("x-test-user", OWNER).send({ title: "Visitor guide", visibility: "members" })],
  ["resources.refused.reserved-metadata", "C6-S2-RES-RESERVED", "refused_invalid", "A create that tries to set a server-owned metadata key.",
    () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).send({ resource_type: "text", title: "x", metadata: { body: "x", authority: "channel_hub.profile" } })],
  ["resources.refused.permission", "C6-S2-RS", "refused_permission", "A member tries to remove a library row.",
    () => request(app).delete(`/verses/${VERSE}/resources/${LIB}`).set("x-test-user", MEMBER)],
  // CP05-RECOVERY-01 (turn 26): settlement of a lost answer (C6-S2-RES-OPS).
  ["resources.create.replayed", "C6-S2-RES-OPS", "confirmed", "The same Idempotency-Key and payload again: the committed resource, `replayed`; nothing written.",
    async () => {
      const send = () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .send({ resource_type: "text", title: "Opening hours", visibility: "members", metadata: { body: "Saturdays 10-4." } });
      await send();
      return send();
    }],
  ["resources.create.idempotency-conflict", "C6-S2-RES-OPS", "refused_invalid", "The same key with a different payload: refused, nothing written. Recover the original first.",
    async () => {
      await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .send({ resource_type: "text", title: "Opening hours", visibility: "members", metadata: { body: "Saturdays 10-4." } });
      return request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .send({ resource_type: "text", title: "Opening hours (summer)", visibility: "members", metadata: { body: "Saturdays 10-4." } });
    }],
  ["resources.create.legacy-key", "C6-S2-RES-OPS", "confirmed", "An Idempotency-Key that isn't a UUID (the shared client's fallback `client-<time>-<hex>` on multipart requests): ignored; an unkeyed create, as before.",
    () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", "client-1761480000000-9f3a2b")
      .send({ resource_type: "text", title: "x", metadata: { body: "x" } })],
  ["resources.operation.committed", "C6-S2-RES-OPS", "confirmed", "The settlement read after a lost answer: the create committed; here is the resource.",
    async () => {
      await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .send({ resource_type: "text", title: "Opening hours", visibility: "members", metadata: { body: "Saturdays 10-4." } });
      return request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user", OWNER);
    }],
  ["resources.operation.not-found", "C6-S2-RES-OPS", "confirmed", "The settlement read for a key with no committed create (by this person): send the same request again with the same key.",
    () => request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user", OWNER)],
  ["resources.delete.replayed", "C6-S2-RES-OPS", "confirmed", "Remove an item already removed: `replayed`, the row isn't rewritten; an unfinished cleanup would be retried.",
    async () => {
      await request(app).delete(`/verses/${VERSE}/resources/${PUBFILE}`).set("x-test-user", OWNER);
      return request(app).delete(`/verses/${VERSE}/resources/${PUBFILE}`).set("x-test-user", OWNER);
    }],
  // iMac #916 (turn 27): the whole command settles truthfully.
  ["resources.create.replayed-partial", "C6-S2-RES-OPS", "partial", "SR-RESOPS-01: the same key and payload again after the requested placement failed: still partially_applied (the item is saved; it isn't placed where you asked); nothing attached again.",
    async () => {
      const send = () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .send({ resource_type: "text", title: "Pinned rules", metadata: { body: "Rules." }, scope_type: "channel", scope_id: "999" });
      await send();
      return send();
    }],
  ["resources.operation.committed-partial", "C6-S2-RES-OPS", "confirmed", "SR-RESOPS-01: the settlement read of that create: committed, with the same partially_applied outcome (the read itself succeeded).",
    async () => {
      await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .send({ resource_type: "text", title: "Pinned rules", metadata: { body: "Rules." }, scope_type: "channel", scope_id: "999" });
      return request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user", OWNER);
    }],
  ["resources.create.admission-unavailable", "C6-S2-RES-OPS", "unavailable", "SR-RESOPS-02: the file was stored but its check couldn't be queued: 503 with details (stored and held). With the key, resending the same upload re-queues the check.",
    () => {
      mocks.admitPlan = ["throw"];
      return request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .field("resource_type", "image").field("title", "Moodboard").field("visibility", "members").attach("file", PNG, { filename: "mood.png", contentType: "image/png" });
    }],
  ["resources.create.replayed-requeued", "C6-S2-RES-OPS", "pending_review", "SR-RESOPS-02: the same upload resent: the check is queued from the stored file (no second upload), so it is awaiting its check.",
    async () => {
      mocks.admitPlan = ["throw"];
      const send = () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .field("resource_type", "image").field("title", "Moodboard").field("visibility", "members").attach("file", PNG, { filename: "mood.png", contentType: "image/png" });
      await send();
      return send();
    }],
  ["resources.operation.not-queued", "C6-S2-RES-OPS", "confirmed", "SR-RESOPS-02: the settlement read of a stored, held upload whose check isn't queued: committed, admission not_queued, outcome partially_applied. Resend the same upload to queue it, or remove it.",
    async () => {
      mocks.admitPlan = ["throw"];
      await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .field("resource_type", "image").field("title", "Moodboard").field("visibility", "members").attach("file", PNG, { filename: "mood.png", contentType: "image/png" });
      return request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user", OWNER);
    }],
  ["resources.operation.refused-permission", "C6-S2-RES-OPS", "refused_permission", "SR-RESOPS-03: someone who can't create resources here now (a member, or a creator who left or was demoted) reads an operation: the create route's own 403, whether or not it committed; nothing is disclosed.",
    async () => {
      await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
        .send({ resource_type: "text", title: "Opening hours", visibility: "members", metadata: { body: "Saturdays 10-4." } });
      return request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user", MEMBER);
    }],
  // CP-05 readiness (turn 23): archive is reversible; restore is PATCH {status:"active"}.
  ["resources.archive.confirmed", "C6-S2-RES-LIFE", "confirmed", "Archive a library row: it leaves the shelves and lists, and can be restored.",
    () => request(app).post(`/verses/${VERSE}/resources/${LIB}/archive`).set("x-test-user", OWNER)],
  ["resources.restore.confirmed", "C6-S2-RES-LIFE", "confirmed", "Restore an archived row: PATCH {status:\"active\"}; it is listed again.",
    async () => {
      await request(app).post(`/verses/${VERSE}/resources/${LIB}/archive`).set("x-test-user", OWNER);
      return request(app).patch(`/verses/${VERSE}/resources/${LIB}`).set("x-test-user", OWNER).send({ status: "active" });
    }],
  ["resources.list.archived", "C6-S2-RES-LIFE", "confirmed", "The owner's list with includeArchived=true after an archive: the archived row is there with status \"archived\".",
    async () => {
      await request(app).post(`/verses/${VERSE}/resources/${LIB}/archive`).set("x-test-user", OWNER);
      return request(app).get(`/verses/${VERSE}/resources?includeArchived=true`).set("x-test-user", OWNER);
    }],
  ["resources.not-found.work-gated", "C6-S2-RES-MANAGED", "refused_invalid", "The generic byte route for a Showcase work image: 404, as for a missing row (read it through the Work).",
    () => request(app).get(`/verses/${VERSE}/resources/${WORK}/content`).set("x-test-user", MEMBER)],
];

describe("CP05-RECOVERY-01: an upload's resend under the same key stores nothing again", () => {
  test("a non-UUID key (the client's fallback) is ignored: each send is an unkeyed upload, as before, never refused", async () => {
    const send = () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", "client-1761480000000-9f3a2b")
      .field("resource_type", "image").field("title", "Moodboard").field("visibility", "members")
      .attach("file", PNG, { filename: "mood.png", contentType: "image/png" });
    const first = await send();
    const second = await send();
    expect([first.status, second.status]).toEqual([200, 200]);
    expect(second.body.replayed).toBeUndefined();
    expect(second.body.resource.id).not.toBe(first.body.resource.id);
    expect(mocks.uploads).toBe(2);
  });

  test("a keyed PNG upload, sent twice, uploads once and answers the same resource (replayed)", async () => {
    const send = () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
      .field("resource_type", "image").field("title", "Moodboard").field("visibility", "members")
      .attach("file", PNG, { filename: "mood.png", contentType: "image/png" });
    const first = await send();
    const second = await send();
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.replayed).toBe(true);
    expect(second.body.resource.id).toBe(first.body.resource.id);
    expect(mocks.uploads).toBe(1);
    const other = await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user", OWNER).set("Idempotency-Key", OP_KEY)
      .field("resource_type", "image").field("title", "Moodboard").field("visibility", "members")
      .attach("file", Buffer.concat([PNG, Buffer.from([0])]), { filename: "mood.png", contentType: "image/png" });
    expect(other.status).toBe(409);
    expect(other.body.code).toBe("idempotency_conflict");
    expect(mocks.uploads).toBe(1);
  });
});

describe("C6-S2 v1 fixtures match the real answers", () => {
  for (const [name, contract, state, note, run] of CASES) {
    test(name, async () => {
      const res = await run();
      expect(classify(res.status, res.body)).toBe(state);
      checkFixture(name, { contract, case: note, resultState: state, status: res.status, body: res.body });
    });
  }

  test("channel.analytics.summary (S18: the route answers { summary, traceId }; metrics live under summary.metrics)", async () => {
    try {
      const summary = await analytics.getChannelAnalyticsSummary({ verseId: VERSE, channelId: 31, window: "7d" });
      checkFixture("channel.analytics.summary.ok", {
        contract: "C6-S2-CHA", case: "GET /verses/:id/channels/:channelId/analytics as the owner, 7-day window.",
        resultState: "confirmed", status: 200, body: { summary, traceId: "<trace id>" },
      });
      mocks.memory = createMemoryTables({}, { failures: { verse_chat_messages: { code: "57014", message: "fixture timeout" }, verse_channel_pins: { code: "57014", message: "fixture timeout" } } });
      const failed = await analytics.getChannelAnalyticsSummary({ verseId: VERSE, channelId: 31, window: "7d" });
      checkFixture("channel.analytics.summary.read-failed", {
        contract: "C6-S2-CHA", case: "The same read while the message store fails: each metric says so; nothing is a zero.",
        resultState: "confirmed", status: 200, body: { summary: failed, traceId: "<trace id>" },
      });
    } finally {
      // afterEach restores the clock.
    }
  });
});
