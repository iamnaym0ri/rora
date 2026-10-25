/**
 * VERSE-B6S2 CP-03 — Resource Core integrity (LG-ALL-res-13, LG-ALL-res-05, S25).
 *
 *   MANAGED  Showcase work images, member profile images (Channel Hub and
 *            Reader) and the Verse's creation design visuals are Resource rows a
 *            feature owns. The generic library listed them, and any manager
 *            could edit, archive, attach or "Remove from library" one, which
 *            purges the bytes the Work, the profile or the Verse design still
 *            shows. The library now lists none of them and refuses every
 *            generic write on them (409 RESOURCE_MANAGED_ELSEWHERE), over HTTP,
 *            before any row write or purge. Detach stays open (a placement only).
 *   WORK     A Showcase work image is readable only through the Work media
 *            gate, which decides on the Work's visibility. The generic detail,
 *            access, content and `renditions/work.main` routes answer 404.
 *   NARROW   Narrowing a Public file's row leaves its bytes in the public
 *            bucket. Refused (409 RESOURCE_VISIBILITY_NARROWING_REFUSED), no
 *            write; widening and private-to-private changes still save.
 *   RESERVED A request can't set or strip server-owned metadata keys.
 *
 * Isolated: the real router, controller, service and model over in-memory
 * tables; storage, purge and admission are doubles. No network, nothing real.
 * Run: npx vitest run tests/verseB6S2ResourceIntegrity.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-resource-integrity.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-resources.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-resource-tests-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6s2-resource-fixture";
  return { memory: null, purges: [], streamed: [], deletedObjects: [], uploads: [], admissions: [] };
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
// The purge double: a refused delete must never reach it.
vi.mock("../mediaArch/mediaInvalidation.js", async (importOriginal) => ({
  ...(await importOriginal()),
  runMediaRemovalTask: vi.fn(async (task) => { mocks.purges.push(task); return { completed: true }; }),
}));
// The byte streamer double: records what would have been served.
vi.mock("../mediaArch/storageObjectStream.js", async (importOriginal) => ({
  ...(await importOriginal()),
  streamStorageObject: vi.fn(async ({ res, bucket, objectKey }) => {
    mocks.streamed.push({ bucket, objectKey });
    res.status(200).send("BYTES");
  }),
}));

const service = await import("../verseArch/resources/verseResourceService.js");
const { default: resourceRoutes } = await import("../verseArch/resources/verseResourceRoutes.js");

const app = express();
app.use(express.json());
app.use("/verses", resourceRoutes);

const VERSE = 61;
const OWNER = 7, MOD = 8, MEMBER = 9, OUTSIDER = 10;
const ID = Object.freeze({
  LIB: "00000000-0000-4000-8000-000000000001",
  PUBFILE: "00000000-0000-4000-8000-000000000002",
  PRIVFILE: "00000000-0000-4000-8000-000000000003",
  WORK: "00000000-0000-4000-8000-000000000004",
  AVATAR: "00000000-0000-4000-8000-000000000005",
  HERO: "00000000-0000-4000-8000-000000000006",
  HELD: "00000000-0000-4000-8000-000000000007",
  LEGACY: "00000000-0000-4000-8000-000000000008",
});

function resource(id, fields) {
  return {
    id, verse_id: VERSE, recipe_instance_id: "fixture-instance", resource_type: "text", title: `Resource ${id.slice(-1)}`,
    description: null, url: null, storage_bucket: null, storage_object_key: null, storage_public_url: null,
    storage_access_mode: "public", mime_type: null, size_bytes: null, original_filename: null, checksum: null,
    created_by_user_id: OWNER, created_by_subaccount_id: 9701, visibility: "members", status: "active",
    moderation_status: "clean", metadata: {}, created_at: `2026-10-2${id.slice(-1)}T00:00:00.000Z`,
    updated_at: "2026-10-25T00:00:00.000Z", archived_at: null, deleted_at: null, ...fields,
  };
}
const image = (id, fields) => resource(id, { resource_type: "image", mime_type: "image/png", size_bytes: 2048,
  storage_bucket: "rora-resource-private", storage_object_key: `verse/61/resources/${id}.png`, storage_access_mode: "private", ...fields });

function seed() {
  return {
    verses: [{ verse_id: VERSE, slug: "harbour-wall", template_key: "gallery_showcase", is_predefined: false,
      owner_user_id: OWNER, visibility: "public", status: "active", compiled_payload: {}, governance: null }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active" },
      { id: 2, verse_id: VERSE, user_id: MOD, role: "mod", subaccount_id: 9702, status: "active" },
      { id: 3, verse_id: VERSE, user_id: MEMBER, role: "member", subaccount_id: 9703, status: "active" },
    ],
    verse_resources: [
      resource(ID.LIB, { title: "Community guidelines", metadata: { body: "Be kind." } }),
      resource(ID.PUBFILE, { resource_type: "pdf", mime_type: "application/pdf", visibility: "public",
        storage_bucket: "rora-media", storage_object_key: "verse/61/resources/guide.pdf", storage_access_mode: "public" }),
      resource(ID.PRIVFILE, { resource_type: "pdf", mime_type: "application/pdf", visibility: "members",
        storage_bucket: "rora-resource-private", storage_object_key: "verse/61/resources/notes.pdf", storage_access_mode: "private" }),
      image(ID.WORK, { title: "Showcase work image", metadata: { authority: "gallery_showcase.work", showcaseSlot: "main", bindingStatus: "bound" } }),
      image(ID.AVATAR, { title: "Profile avatar", created_by_user_id: MEMBER, created_by_subaccount_id: 9703,
        metadata: { authority: "channel_hub.profile", profileSlot: "avatar", bindingStatus: "bound" } }),
      image(ID.HERO, { title: "Verse hero image", visibility: "public", storage_bucket: "rora-media",
        storage_object_key: "verse/61/resources/hero.png", storage_access_mode: "public",
        metadata: { authority: "verse_creation_visual", visualSlot: "hero" } }),
      resource(ID.HELD, { resource_type: "pdf", mime_type: "application/pdf", moderation_status: "removed",
        storage_bucket: "rora-resource-private", storage_object_key: "verse/61/resources/held.pdf", storage_access_mode: "private",
        metadata: { mediaAdmission: { state: "pending" } } }),
      // Pre-R6 shape: public bytes with a members row (never narrowed through this API).
      resource(ID.LEGACY, { resource_type: "file", mime_type: "text/plain", visibility: "members",
        storage_bucket: "rora-media", storage_object_key: "verse/61/resources/legacy.txt", storage_access_mode: "public" }),
    ],
    verse_resource_links: [
      { id: "link-avatar-1", verse_id: VERSE, resource_id: ID.AVATAR, scope_type: "verse", scope_id: null,
        access_restriction: null, label: null, note: null, sort_index: null, pinned: false, created_by_user_id: OWNER },
    ],
    verse_owner_audit_events: [],
  };
}

const MANAGED = [
  ["Showcase work image", ID.WORK, "showcase_work_image"],
  ["member profile image", ID.AVATAR, "profile_image"],
  ["design visual from creation", ID.HERO, "design_visual"],
];

const row = (id) => mocks.memory.tables.verse_resources.find((candidate) => candidate.id === id);
const resourceWrites = () => mocks.memory.writes.filter((write) => ["verse_resources", "verse_resource_links"].includes(write.table));
const as = (user) => ({ "x-test-user": String(user) });

beforeEach(() => {
  mocks.purges = []; mocks.streamed = []; mocks.deletedObjects = []; mocks.uploads = []; mocks.admissions = [];
  mocks.memory = createMemoryTables(seed(), {
    rpc: { lifecycle_hidden_subjects: () => [] },
  });
  service.__deps.resolveRecipeInstance = async () => ({ id: "fixture-instance" });
  service.__deps.recordAudit = async () => ({ ok: true });
  service.__deps.observeContentChange = () => {};
  service.__deps.deleteResourceObject = async (target) => { mocks.deletedObjects.push(target); return { ok: true, disposition: "removed" }; };
  service.__deps.uploadResourceObject = async ({ accessMode, folder }) => {
    mocks.uploads.push({ accessMode, folder });
    return { storage_bucket: "rora-resource-private", storage_object_key: `${folder || "verse/61/resources"}/u${mocks.uploads.length}.png`,
      storage_public_url: null, storage_access_mode: "private", mime_type: "image/png", size_bytes: 64, original_filename: "u.png" };
  };
  service.__deps.admitResourceMedia = async ({ resourceId }) => { mocks.admissions.push(resourceId); return { view: { state: "checking" } }; };
});

describe("MANAGED: the library lists no managed image", () => {
  test.each([[OWNER, "owner"], [MOD, "moderator"], [MEMBER, "member"]])("%s (%s) gets the library rows only", async (user) => {
    const res = await request(app).get(`/verses/${VERSE}/resources`).set(as(user));
    expect(res.status).toBe(200);
    const ids = res.body.resources.map((entry) => entry.id);
    expect(ids).toEqual(expect.arrayContaining([ID.LIB, ID.PUBFILE, ID.PRIVFILE]));
    for (const [, id] of MANAGED) expect(ids).not.toContain(id);
    expect(res.body.resources.every((entry) => entry.managedBy === null)).toBe(true);
  });

  test("search and the type filter can't surface one either", async () => {
    const res = await request(app).get(`/verses/${VERSE}/resources?resource_type=image`).set(as(OWNER));
    expect(res.status).toBe(200);
    expect(res.body.resources).toEqual([]);
  });

  test("an ordinary image is still listed (the exclusion is by authority, not by type)", async () => {
    mocks.memory.tables.verse_resources.push(image("00000000-0000-4000-8000-000000000009", { title: "Moodboard", metadata: {} }));
    const res = await request(app).get(`/verses/${VERSE}/resources?resource_type=image`).set(as(OWNER));
    expect(res.body.resources.map((entry) => entry.id)).toEqual(["00000000-0000-4000-8000-000000000009"]);
  });
});

describe("MANAGED: generic writes are refused over HTTP, before any write or purge", () => {
  const writes = [
    ["PATCH edit", (id) => request(app).patch(`/verses/${VERSE}/resources/${id}`).send({ title: "Renamed" })],
    ["PATCH visibility", (id) => request(app).patch(`/verses/${VERSE}/resources/${id}`).send({ visibility: "owner_only" })],
    ["POST archive", (id) => request(app).post(`/verses/${VERSE}/resources/${id}/archive`)],
    ["DELETE (Remove from library)", (id) => request(app).delete(`/verses/${VERSE}/resources/${id}`)],
    ["POST attach", (id) => request(app).post(`/verses/${VERSE}/resources/${id}/links`).send({ scope_type: "verse" })],
  ];
  for (const [label, id, managedBy] of MANAGED) {
    for (const [action, send] of writes) {
      test.each([[OWNER], [MOD]])(`${label}: ${action} as %s → 409, row and bytes untouched`, async (user) => {
        const before = structuredClone(row(id));
        const res = await send(id).set(as(user));
        expect(res.status).toBe(409);
        expect(res.body).toMatchObject({ code: "RESOURCE_MANAGED_ELSEWHERE", details: { managedBy } });
        expect(res.body.error).toMatch(/\S/);
        expect(row(id)).toEqual(before);
        expect(resourceWrites()).toEqual([]);
        expect(mocks.purges).toEqual([]);
        expect(mocks.deletedObjects).toEqual([]);
      });
    }
  }

  test("a member is still refused as a non-manager (403), not told which feature owns the image", async () => {
    const res = await request(app).delete(`/verses/${VERSE}/resources/${ID.WORK}`).set(as(MEMBER));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
    expect(mocks.purges).toEqual([]);
  });

  test("detach stays open: it removes a placement and never touches the image or its bytes", async () => {
    const before = structuredClone(row(ID.AVATAR));
    const res = await request(app).delete(`/verses/${VERSE}/resources/${ID.AVATAR}/links/link-avatar-1`).set(as(OWNER));
    expect(res.status).toBe(200);
    expect(row(ID.AVATAR)).toEqual(before);
    expect(mocks.memory.tables.verse_resource_links).toEqual([]);
    expect(mocks.purges).toEqual([]);
  });
});

describe("MANAGED: ordinary library rows keep working", () => {
  test("Remove from library still soft-deletes and runs the purge task", async () => {
    const res = await request(app).delete(`/verses/${VERSE}/resources/${ID.PRIVFILE}`).set(as(OWNER));
    expect(res.status).toBe(200);
    expect(res.body.removal).toMatchObject({ state: "removed_from_library" });
    expect(row(ID.PRIVFILE).status).toBe("deleted");
    expect(mocks.purges).toEqual([expect.objectContaining({ kind: "resource", id: ID.PRIVFILE })]);
  });

  test("edit, archive and attach save on a library row", async () => {
    expect((await request(app).patch(`/verses/${VERSE}/resources/${ID.LIB}`).set(as(MOD)).send({ title: "House rules" })).status).toBe(200);
    expect(row(ID.LIB).title).toBe("House rules");
    expect((await request(app).post(`/verses/${VERSE}/resources/${ID.LIB}/links`).set(as(OWNER)).send({ scope_type: "verse" })).status).toBe(200);
    expect((await request(app).post(`/verses/${VERSE}/resources/${ID.LIB}/archive`).set(as(OWNER))).status).toBe(200);
    expect(row(ID.LIB).status).toBe("archived");
  });
});

describe("WORK: a Showcase work image is read only through the Work gate", () => {
  const reads = [
    ["detail", `/verses/${VERSE}/resources/${ID.WORK}`],
    ["access", `/verses/${VERSE}/resources/${ID.WORK}/access`],
    ["content", `/verses/${VERSE}/resources/${ID.WORK}/content`],
    ["rendition work.main", `/verses/${VERSE}/resources/${ID.WORK}/renditions/work.main`],
  ];
  for (const [label, path] of reads) {
    test.each([[MEMBER], [OWNER]])(`generic ${label} as %s → 404, no bytes`, async (user) => {
      const res = await request(app).get(path).set(as(user));
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("RESOURCE_NOT_FOUND");
      expect(mocks.streamed).toEqual([]);
    });
  }

  test("the Work gate's own resolver still reaches the image", async () => {
    const target = await service.resolveDelegatedImageTarget({ verseId: VERSE, resourceId: ID.WORK, authority: service.SHOWCASE_WORK_IMAGE_AUTHORITY });
    expect(target).toMatchObject({ ok: true, target: { bucket: "rora-resource-private", objectKey: `verse/61/resources/${ID.WORK}.png` } });
  });

  test("control: a member profile avatar is still served to a member through its rendition route", async () => {
    const res = await request(app).get(`/verses/${VERSE}/resources/${ID.AVATAR}/renditions/avatar.sq`).set(as(MEMBER));
    expect(res.status).toBe(200);
    expect(mocks.streamed).toEqual([{ bucket: "rora-resource-private", objectKey: `verse/61/resources/${ID.AVATAR}.png` }]);
  });

  test("control: a private Verse's creation hero is still served by the generic byte route its URL names", async () => {
    mocks.memory.tables.verses[0].visibility = "members";
    Object.assign(row(ID.HERO), { visibility: "members", storage_bucket: "rora-resource-private", storage_access_mode: "private" });
    const res = await request(app).get(`/verses/${VERSE}/resources/${ID.HERO}/content`).set(as(MEMBER));
    expect(res.status).toBe(200);
    expect(mocks.streamed).toHaveLength(1);
  });

  test("the profile and Showcase intakes still stage and discard their own images", async () => {
    const file = { buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]), mimetype: "image/png", size: 7, originalname: "w.png" };
    const staged = await service.createProfileImageResource({ verseId: VERSE, userId: OWNER },
      { slot: "main", file, idempotencyKey: "stage-key-0001", authority: service.SHOWCASE_WORK_IMAGE_AUTHORITY });
    expect(staged).toMatchObject({ ok: true, replayed: false });
    const stagedId = staged.descriptor.resourceId;
    expect(row(stagedId).metadata).toMatchObject({ authority: "gallery_showcase.work", bindingStatus: "staged" });
    const discarded = await service.discardProfileImageResource({ verseId: VERSE, userId: OWNER }, stagedId, undefined,
      { authority: service.SHOWCASE_WORK_IMAGE_AUTHORITY });
    expect(discarded.ok).toBe(true);
    expect(row(stagedId).status).toBe("deleted");
  });
});

describe("NARROW: a Public file's visibility can't be narrowed in place", () => {
  test.each([["members"], ["owner_only"]])("public → %s → 409 with the visibility pair; nothing written", async (visibility) => {
    const before = structuredClone(row(ID.PUBFILE));
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.PUBFILE}`).set(as(OWNER)).send({ title: "Guide", visibility });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: "RESOURCE_VISIBILITY_NARROWING_REFUSED",
      details: { currentVisibility: "public", requestedVisibility: visibility, storageAccessMode: "public" } });
    expect(row(ID.PUBFILE)).toEqual(before);
    expect(resourceWrites()).toEqual([]);
  });

  test("the edit form's unchanged visibility still saves the title", async () => {
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.PUBFILE}`).set(as(OWNER)).send({ title: "Visitor guide", visibility: "public" });
    expect(res.status).toBe(200);
    expect(row(ID.PUBFILE)).toMatchObject({ title: "Visitor guide", visibility: "public" });
  });

  test("a members file made public saves (its bytes stay private; the byte route serves the wider audience)", async () => {
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.PRIVFILE}`).set(as(OWNER)).send({ visibility: "public" });
    expect(res.status).toBe(200);
    expect(row(ID.PRIVFILE)).toMatchObject({ visibility: "public", storage_access_mode: "private" });
    const bytes = await request(app).get(`/verses/${VERSE}/resources/${ID.PRIVFILE}/content`).set(as(OUTSIDER));
    expect(bytes.status).toBe(200);
  });

  test("private → owner only saves (both private)", async () => {
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.PRIVFILE}`).set(as(OWNER)).send({ visibility: "owner_only" });
    expect(res.status).toBe(200);
    expect(row(ID.PRIVFILE).visibility).toBe("owner_only");
  });

  test("a text resource (no bytes) narrows freely", async () => {
    row(ID.LIB).visibility = "public";
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.LIB}`).set(as(OWNER)).send({ visibility: "members" });
    expect(res.status).toBe(200);
  });

  test("a pre-R6 members row on public bytes still saves a title edit that keeps its visibility", async () => {
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.LEGACY}`).set(as(OWNER)).send({ title: "Legacy notes", visibility: "members" });
    expect(res.status).toBe(200);
  });
});

describe("RESERVED: server-owned metadata", () => {
  test("a create can't pose as a managed image (422, nothing inserted or uploaded)", async () => {
    const res = await request(app).post(`/verses/${VERSE}/resources`).set(as(OWNER))
      .send({ resource_type: "text", title: "Fake", metadata: { body: "x", authority: "gallery_showcase.work" } });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: "RESERVED_RESOURCE_METADATA", details: { key: "authority" } });
    expect(resourceWrites()).toEqual([]);
    expect(mocks.uploads).toEqual([]);
  });

  test("a multipart create's JSON-string metadata is read the same way", async () => {
    const res = await request(app).post(`/verses/${VERSE}/resources`).set(as(OWNER))
      .field("resource_type", "text").field("title", "Fake").field("metadata", JSON.stringify({ body: "x", mediaAdmission: { state: "released" } }));
    expect(res.status).toBe(422);
    expect(res.body.details).toEqual({ key: "mediaAdmission" });
  });

  test("an edit can't set one (422)", async () => {
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.LIB}`).set(as(OWNER)).send({ metadata: { body: "x", authority: "channel_hub.profile" } });
    expect(res.status).toBe(422);
    expect(row(ID.LIB).metadata).toEqual({ body: "Be kind." });
  });

  test("an edit that replaces metadata keeps a held file's admission marker", async () => {
    const res = await request(app).patch(`/verses/${VERSE}/resources/${ID.HELD}`).set(as(OWNER)).send({ metadata: { note: "Chapter 2" } });
    expect(res.status).toBe(200);
    expect(row(ID.HELD).metadata).toEqual({ note: "Chapter 2", mediaAdmission: { state: "pending" } });
    expect(row(ID.HELD).moderation_status).toBe("removed");
  });

  test("an ordinary text create still saves", async () => {
    const res = await request(app).post(`/verses/${VERSE}/resources`).set(as(OWNER))
      .send({ resource_type: "text", title: "Welcome", metadata: { body: "Hello" } });
    expect(res.status).toBe(200);
    expect(res.body.resource).toMatchObject({ title: "Welcome", managedBy: null });
  });
});
