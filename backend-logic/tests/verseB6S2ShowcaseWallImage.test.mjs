/**
 * VERSE-B6S2 CP-03 (LG-S-res-14 follow-up, coordinator #780 check): the Showcase
 * wall's own image gate still serves a Work's image after the generic Resource
 * Core routes stopped serving Showcase work images.
 *
 *   GET /verses/:id/showcase/works/:workId/image   → 200, the Work's bytes
 *   GET /verses/:id/resources/:resourceId/content  → 404 for the same image
 *   a Private Work's image                         → 404 to a member, 200 to the owner
 *
 * The real Showcase router, runtime authority, Work gate and Resource Core
 * resolver over in-memory tables. Doubled: the byte streamer (records what it
 * would send), the publication read filter and the recipe compatibility gate
 * (their own proofs are recipePublicationRead / recipeCompatibilityGate tests).
 * Writes the wire fixture shared/contracts/verseCommandPanel/v1/fixtures/
 * showcase.work-image.member.json (UPDATE_CONTRACT_FIXTURES=1).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-showcase-image.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-showcase.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-showcase-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6s2-showcase-fixture";
  return { memory: null, streamed: [] };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { SHOWCASE_RECIPE_KEY, SHOWCASE_ARCHETYPE_KEY } = await import("../verseArch/recipes/showcaseMetadata.js");

vi.mock("../shared/db.js", () => ({
  supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) },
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
vi.mock("../shared/rateLimit.js", async (importOriginal) => ({ ...(await importOriginal()), rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../mediaArch/storageObjectStream.js", async (importOriginal) => ({
  ...(await importOriginal()),
  streamStorageObject: vi.fn(async ({ res, bucket, objectKey, cacheControl }) => {
    mocks.streamed.push({ bucket, objectKey, cacheControl });
    res.status(200).send("WORK-BYTES");
  }),
}));
vi.mock("../verseArch/recipes/recipePublicationRead.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterRecipePublicationRows: async (rows) => rows,
}));
vi.mock("../verseArch/shared/recipeCompatibilityGate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  assertRecipeCompatibility: () => {},
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: async () => ({ id: "showcase-instance", status: "active", recipe_key: SHOWCASE_RECIPE_KEY, archetype_key: SHOWCASE_ARCHETYPE_KEY }),
}));

const { default: showcaseRoutes } = await import("../verseArch/recipes/showcaseRoutes.js");
const { default: resourceRoutes } = await import("../verseArch/resources/verseResourceRoutes.js");
const resourceService = await import("../verseArch/resources/verseResourceService.js");

const app = express();
app.use(express.json());
app.use("/verses", showcaseRoutes);
app.use("/verses", resourceRoutes);

const VERSE = 81, OWNER = 7, MEMBER = 9;
const IMAGE = "00000000-0000-4000-8000-0000000000c1";
const PRIVATE_IMAGE = "00000000-0000-4000-8000-0000000000c2";
const image = (id) => ({
  id, verse_id: VERSE, recipe_instance_id: "showcase-instance", resource_type: "image", title: "Showcase work image", description: null, url: null,
  storage_bucket: "rora-resource-private", storage_object_key: `verse/81/resources/showcase/${id}.png`, storage_public_url: null,
  storage_access_mode: "private", mime_type: "image/png", size_bytes: 2048, original_filename: "w.png", checksum: null,
  created_by_user_id: OWNER, created_by_subaccount_id: 9701, visibility: "members", status: "active", moderation_status: "clean",
  metadata: { authority: "gallery_showcase.work", showcaseSlot: "main", bindingStatus: "bound", width: 1, height: 1 },
  created_at: "2026-10-22T09:00:00.000Z", updated_at: "2026-10-22T09:00:00.000Z", archived_at: null, deleted_at: null,
});
const work = (id, visibility, coverResourceId) => ({
  id, user_id: OWNER, verse_id: String(VERSE), verse_subaccount_id: 9701, text_content: "", media: [], hashtags: [], visibility,
  view_count: 0, created_at: "2026-10-22T09:00:00.000Z", updated_at: "2026-10-22T09:00:00.000Z",
  metadata: { showcase: { kind: "work", title: `Work ${id}`, featured: false, resourceIds: [], coverResourceId } },
});

beforeEach(() => {
  mocks.streamed = [];
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "harbour-wall", template_key: "gallery_showcase", is_predefined: false, owner_user_id: OWNER,
      visibility: "public", status: "active", governance: null,
      compiled_payload: { manifest: { recipe: { key: SHOWCASE_RECIPE_KEY } } } }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active" },
      { id: 2, verse_id: VERSE, user_id: MEMBER, role: "member", subaccount_id: 9703, status: "active" },
    ],
    verse_sub_accounts: [
      { id: 9701, user_id: OWNER, verse_id: VERSE, profiledata: { displayName: "Artist" }, deactivated_at: null, purged_at: null },
      { id: 9703, user_id: MEMBER, verse_id: VERSE, profiledata: { displayName: "Visitor" }, deactivated_at: null, purged_at: null },
    ],
    rora_posts: [work(1001, "public", IMAGE), work(1002, "private", PRIVATE_IMAGE)],
    verse_resources: [image(IMAGE), image(PRIVATE_IMAGE)],
  }, { rpc: { lifecycle_hidden_subjects: () => [] } });
  resourceService.__deps.resolveRecipeInstance = async () => null;
});

describe("the wall's own image gate still serves", () => {
  test("a member reads a public Work's image through /showcase/works/:id/image; the generic route answers 404", async () => {
    const res = await request(app).get(`/verses/${VERSE}/showcase/works/1001/image`).set("x-test-user", String(MEMBER));
    expect(res.status).toBe(200);
    expect(mocks.streamed).toEqual([{ bucket: "rora-resource-private", objectKey: `verse/81/resources/showcase/${IMAGE}.png`, cacheControl: "private, no-store" }]);

    const generic = await request(app).get(`/verses/${VERSE}/resources/${IMAGE}/content`).set("x-test-user", String(MEMBER));
    expect(generic.status).toBe(404);
    expect(mocks.streamed).toHaveLength(1);

    const here = path.dirname(fileURLToPath(import.meta.url));
    const file = path.join(here, "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures", "showcase.work-image.member.json");
    const fixture = {
      contract: "C6-S2-RES-MANAGED",
      case: "A member reads a public Work's image through the wall's own gate (200); the same image through the generic byte route is 404.",
      resultState: "confirmed",
      wall: { request: "GET /verses/:id/showcase/works/:workId/image", status: res.status, cacheControl: res.headers["cache-control"], corp: res.headers["cross-origin-resource-policy"] },
      generic: { request: "GET /verses/:id/resources/:resourceId/content", status: generic.status, body: generic.body },
    };
    const text = `${JSON.stringify(fixture, null, 2)}\n`;
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    expect(fs.readFileSync(file, "utf8")).toBe(text);
  });

  test("a Private Work's image: 404 to a member, served to the owner", async () => {
    expect((await request(app).get(`/verses/${VERSE}/showcase/works/1002/image`).set("x-test-user", String(MEMBER))).status).toBe(404);
    expect((await request(app).get(`/verses/${VERSE}/showcase/works/1002/image`).set("x-test-user", String(OWNER))).status).toBe(200);
    expect(mocks.streamed).toEqual([expect.objectContaining({ objectKey: `verse/81/resources/showcase/${PRIVATE_IMAGE}.png` })]);
  });
});

// VERSE-B6S2 LG-S-work-held-01 (W-1): a work whose image waits for review.
describe("LG-S-work-held-01: the author is told why a work shows no picture", () => {
  const HELD = "00000000-0000-4000-8000-0000000000c3";
  const seedHeld = ({ holdReason = "adult_policy_violation", failures = {} } = {}) => {
    const tables = mocks.memory.tables;
    tables.rora_posts.push(work(1003, "public", HELD));
    tables.verse_resources.push({ ...image(HELD), moderation_status: "removed",
      metadata: { ...image(HELD).metadata, mediaAdmission: { state: "pending", since: "2026-10-24T18:01:35.000Z" } } });
    tables.media_admissions = [{ id: "a-1", subject_type: "verse_resource", subject_id: HELD, state: "awaiting_review", hold_reason: holdReason,
      admitted_at: "2026-10-24T18:01:35.000Z", decided_at: "2026-10-24T18:01:50.000Z", released_at: null, human_decision: null }];
    mocks.memory = createMemoryTables(tables, { rpc: { lifecycle_hidden_subjects: () => [] }, failures });
  };
  const wall = async (user) => (await request(app).get(`/verses/${VERSE}/showcase/works`).set("x-test-user", String(user))).body.works;
  const imageOf = (works, id) => works.find((w) => w.id === String(id))?.image;

  test("the author: media_held with the owner view (state, since, human review, reason code)", async () => {
    seedHeld();
    const works = await wall(OWNER);
    expect(imageOf(works, 1003)).toEqual({ kind: "unavailable", reason: "media_held", _moderation: {
      admission: { state: "awaiting_review", since: "2026-10-24T18:01:50.000Z", reasonCode: "adult_policy_violation" }, review: { stage: "human" } } });
    expect(imageOf(works, 1001)).toMatchObject({ kind: "resource" }); // a released image is unchanged
    const one = await request(app).get(`/verses/${VERSE}/showcase/works/1003`).set("x-test-user", String(OWNER));
    expect(one.body.work?.image ?? one.body.image).toMatchObject({ reason: "media_held" });
    const here = path.dirname(fileURLToPath(import.meta.url));
    const file = path.join(here, "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures", "showcase.work-image.held-author.json");
    const text = `${JSON.stringify({ contract: "C6-S2-WORK-HELD", case: "The author's own work: its image waits for a person's review.", resultState: "pending_review", status: 200, body: { image: imageOf(works, 1003) } }, null, 2)}\n`;
    if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
    expect(fs.readFileSync(file, "utf8")).toBe(text);
  });

  test("anyone else: media_unavailable and nothing about the review", async () => {
    seedHeld();
    const image = imageOf(await wall(MEMBER), 1003);
    expect(image).toEqual({ kind: "unavailable", reason: "media_unavailable" });
  });

  test("a child-safety hold reason never reaches the author; a failed admission read claims nothing", async () => {
    seedHeld({ holdReason: "csam_uncertain" });
    const cs = imageOf(await wall(OWNER), 1003);
    expect(cs).toMatchObject({ reason: "media_held", _moderation: { admission: { state: "awaiting_review" } } });
    expect(cs._moderation.admission.reasonCode).toBeUndefined();
    mocks.memory = createMemoryTables({ ...mocks.memory.tables }, { rpc: { lifecycle_hidden_subjects: () => [] }, failures: { "media_admissions:select": { code: "57014", message: "timeout" } } });
    expect(imageOf(await wall(OWNER), 1003)).toEqual({ kind: "unavailable", reason: "media_unavailable" });
  });
});
