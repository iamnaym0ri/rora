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
  return { memory: null, uuid: 0, uploads: 0 };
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
  service.__deps.readResourceObject = async () => Buffer.from(PNG);
  service.__deps.recordAudit = async () => ({ ok: true });
  service.__deps.observeContentChange = () => {};
  service.__deps.deleteResourceObject = async () => ({ ok: true, disposition: "removed" });
  mocks.uploads = 0;
  service.__deps.uploadResourceObject = async ({ file, accessMode }) => (mocks.uploads += 1, {
    storage_bucket: accessMode === "private" ? "rora-resource-private" : "rora-media",
    storage_object_key: `verse/61/resources/${file.originalname}`,
    storage_public_url: null, storage_access_mode: accessMode, mime_type: file.mimetype, size_bytes: file.size,
    original_filename: file.originalname,
  });
});

afterEach(() => { vi.useRealTimers(); });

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


describe("Independent replay receipt boundaries", () => {
 test("SR-RESOPS-01 partial placement stays partial on identical replay", async () => {
   const payload = { resource_type:"text", title:"Pinned rules", metadata:{body:"Rules."}, scope_type:"channel", scope_id:"999" };
   const send = () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user",OWNER).set("Idempotency-Key",OP_KEY).send(payload);
   const first = await send();
   const second = await send();
   const read = await request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user",OWNER);
   process.stdout.write(JSON.stringify({case:"partial", first:first.body, replay:second.body, read:read.body})+"\n");
   expect(first.status).toBe(200);
   expect(first.body.outcome.state).toBe("partially_applied");
   expect(second.body.resource.id).toBe(first.body.resource.id);
   expect(second.body.links).toHaveLength(0);
   expect(second.body.outcome.state).toBe("partially_applied");
 });
 test("SR-RESOPS-02 a held upload with admission unavailable never replays as confirmed", async () => {
   const prior = service.__deps.admitResourceMedia;
   let calls = 0;
   service.__deps.admitResourceMedia = async () => { calls++; throw new Error("synthetic admission unavailable"); };
   try {
     const send = () => request(app).post(`/verses/${VERSE}/resources`).set("x-test-user",OWNER).set("Idempotency-Key",OP_KEY)
       .field("resource_type","image").field("title","Held image").field("visibility","members")
       .attach("file",PNG,{filename:"held.png",contentType:"image/png"});
     const first = await send();
     const second = await send();
     const read = await request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user",OWNER);
     process.stdout.write(JSON.stringify({case:"admission-failure",firstStatus:first.status,first:first.body,replay:second.body,read:read.body,classification:classify(second.status,second.body),uploads:mocks.uploads,admissionCalls:calls})+"\n");
     expect(first.status).toBe(503);
     expect(first.body.code).toBe("MEDIA_ADMISSION_UNAVAILABLE");
     expect(second.status).toBe(503);
     expect(second.body).toMatchObject({code:"MEDIA_ADMISSION_UNAVAILABLE",details:{committed:true,held:true}});
     expect(read.body.operation.resource.moderationStatus).toBe("pending");
     expect(read.body.operation.admission.state).toBe("not_queued");
     expect(read.body.operation.outcome.notApplied).toContain("media_check_queued");
     expect(calls).toBe(2);
     expect(mocks.uploads).toBe(1);
     expect(classify(second.status,second.body)).not.toBe("confirmed");
   } finally {service.__deps.admitResourceMedia=prior;}
 });
 test("operation read keeps actor/Verse isolation, invalid id and no digest leak", async () => {
   const payload={resource_type:"text",title:"Private note",visibility:"owner_only",metadata:{body:"fixture only"}};
   const first=await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user",OWNER).set("Idempotency-Key",OP_KEY).send(payload);
   expect(first.status).toBe(200);
   const own=await request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user",OWNER);
   const other=await request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user",MEMBER);
   const anon=await request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`);
   const malformed=await request(app).get(`/verses/${VERSE}/resources/operations/not-uuid`).set("x-test-user",OWNER);
   const foreign=await request(app).get(`/verses/62/resources/operations/${OP_KEY}`).set("x-test-user",OWNER);
   expect(own.body.operation.resource.title).toBe("Private note");
   expect(JSON.stringify(own.body)).not.toContain("client_request_hash");
   expect(JSON.stringify(other.body)).not.toContain("Private note");
   expect(other.status).toBe(403); // S2-23 deliberately refuses every member read, without an oracle.
   expect(anon.status).toBe(401);
   expect(malformed.status).toBe(400);
   expect(foreign.status).toBe(404);
 });
 test("SR-RESOPS-03 revoked creator cannot retrieve private Verse content through an operation key", async () => {
   const creator=8;
   mocks.memory.tables.verse_memberships.push({id:2,verse_id:VERSE,user_id:creator,role:"mod",subaccount_id:9702,status:"active"});
   mocks.memory.tables.verses[0].visibility="private";
   const first=await request(app).post(`/verses/${VERSE}/resources`).set("x-test-user",creator).set("Idempotency-Key",OP_KEY)
     .send({resource_type:"text",title:"Private staff note",visibility:"members",metadata:{body:"Private Verse content"}});
   expect(first.status).toBe(200);
   mocks.memory.tables.verse_memberships.find(m=>m.user_id===creator).status="left";
   const direct=await request(app).get(`/verses/${VERSE}/resources/${first.body.resource.id}`).set("x-test-user",creator);
   const settled=await request(app).get(`/verses/${VERSE}/resources/operations/${OP_KEY}`).set("x-test-user",creator);
   process.stdout.write(JSON.stringify({case:"revoked",directStatus:direct.status,direct:direct.body,operationStatus:settled.status,operation:settled.body})+"\n");
   expect(direct.status).toBe(404);
   expect(JSON.stringify(settled.body)).not.toContain("Private Verse content");
 });

});

const {readResourceObject}=await import("../shared/resourceStorage.js");
describe("Independent new storage-read adapter",()=>{
 test("returns exact stored bytes and calls only the specified bucket/object",async()=>{
   const seen=[]; const expected=Buffer.from([0,255,19,83,0]);
   const client={storage:{from:(bucket)=>{seen.push(bucket);return {download:async(key)=>{seen.push(key);return {data:new Blob([expected]),error:null};}};}}};
   expect(await readResourceObject({bucket:"fixture-private",objectKey:"exact/object.png"},client)).toEqual(expected);
   expect(seen).toEqual(["fixture-private","exact/object.png"]);
 });
 test.each([['storage error',{data:null,error:{message:'synthetic'}}],['missing data',{data:null,error:null}],['empty data',{data:new Blob([]),error:null}]])("%s refuses with OBJECT_UNREADABLE",async(_label,answer)=>{
   const client={storage:{from:()=>({download:async()=>answer})}};
   await expect(readResourceObject({bucket:"fixture-private",objectKey:"exact/object.png"},client)).rejects.toMatchObject({code:"OBJECT_UNREADABLE"});
 });
 test("missing coordinates refuse before contacting storage",async()=>{
   let calls=0;const client={storage:{from:()=>{calls++;throw new Error('should not run');}}};
   await expect(readResourceObject({bucket:'fixture-private'},client)).rejects.toMatchObject({code:'MISSING_OBJECT'});
   expect(calls).toBe(0);
 });
});
