/**
 * VERSE-B6 Showcase: owner Q4 (option B), SC-4 and SC-OP.
 *
 *   Q4   Share hands out Rora's canonical /s links (wall → /s/verse, work →
 *        /s/verse-post) with an absolute `url` on the public origin; the
 *        signed-out wall shows the artist under B5's anonymous-author rule.
 *   SC-4 "Add work details" is read from the whole wall, never one page; an
 *        unreachable answer is `done: null`.
 *   SC-OP a keyed Showcase create is one B5 operation (kind main_post): an
 *        original and a retry can't both publish; failures are typed.
 *
 * The real Showcase runtime, the real Verse post writer, the real B5 operation
 * identity and the real publication gate run over an isolated in-memory store
 * whose `rora_posts` insert trigger models the live `record_client_operation`
 * (proven on PostgreSQL in tests/verseB6Sr6Boundaries.pgproof.mjs).
 *
 * Run: npx vitest run tests/verseB6ShowcaseOwnerDecisions.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-showcase-owner.env";
  process.env.SUPABASE_URL = "https://storage.b6-showcase.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-showcase-tests-not-a-real-key";
  process.env.RORA_VERIFIER_KEY_ACTIVE = "test1";
  process.env.RORA_VERIFIER_KEY_TEST1 = Buffer.alloc(32, 7).toString("base64");
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.b6-showcase.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6-showcase-reference-secret";
  delete process.env.RORA_PUBLICATION_GATE;
  return { memory: null, verse: null, card: null, cardFails: false, removed: new Set(), subjectFails: false,
    pause: null, failDetails: false, setupTasks: [], failures: {} };
});
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicy: async () => ({ id: "fixture-policy", is_active: true, policy_config: {} }),
  getActivePolicyId: async () => "fixture-policy",
  getAutoRemovePatterns: async () => [],
  getTextBlocklist: async () => [],
  isClassifierEnabled: async (name) => name === "textPatternMatching",
  getAutoQuarantineThresholds: async () => ({ reportCount: 5, confidenceScore: 0.9 }),
  getAutoFlagThresholds: async () => ({ reportCount: 2, confidenceScore: 0.6 }),
  getRateLimits: async () => ({}), getPolicyConfig: async () => ({}), invalidatePolicyCache: () => {},
}));
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getSubjectState: vi.fn(async () => { if (h.subjectFails) throw new Error("isolated moderation read failure"); return null; }),
}));
vi.mock("../shared/db.js", () => ({ supabase: {
  from: (table) => {
    const q = h.memory.client.from(table);
    if (table === "rora_posts" && h.pause) {
      // Pause the next INSERT (not a read) at its database round trip.
      const insert = q.insert.bind(q);
      q.insert = (...args) => {
        const gate = h.pause;
        if (gate) {
          h.pause = null;
          const single = q.single.bind(q);
          q.single = async () => { gate.reached(); await gate.release; return single(); };
        }
        return insert(...args);
      };
    }
    if (table === "rora_posts" && h.failDetails) {
      const ilike = q.ilike.bind(q);
      q.ilike = (column, pattern) => {
        if (column !== "metadata->showcase->>title") return ilike(column, pattern);
        const failing = { order: () => failing, range: () => failing,
          then: (resolve, reject) => Promise.resolve({ data: null, error: { code: "57014", message: "statement timeout" } }).then(resolve, reject) };
        return failing;
      };
    }
    return q;
  },
  rpc: (...args) => h.memory.client.rpc(...args),
} }));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVerseById: vi.fn(async (id) => (Number(id) === 41 ? h.verse : null)),
  fetchVerseBySlug: vi.fn(async (slug) => (slug === h.verse.slug ? { verse_id: 41 } : null)),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => ({ id: Number(userId), verse_id: 41, user_id: Number(userId),
    subaccount_id: Number(userId) === 7 ? 9101 : 9102, status: "active", role: Number(userId) === 7 ? "owner" : "member" })),
  upsertVerseSetupTask: vi.fn(async (row) => { h.setupTasks.push(row); return row; }),
  listVerseSetupTasksForUser: vi.fn(async () => []),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => ({ id: "fixture-instance", status: "active", recipe_key: "showcase_wall", archetype_key: "gallery_showcase" })),
}));
vi.mock("../verseArch/resources/verseResourceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  validateProfileImageResources: vi.fn(async () => ({ ok: true, moderationStatuses: ["clean"] })),
  commitProfileImageResourceChange: vi.fn(async () => ({ ok: true })),
  describeDelegatedImages: vi.fn(async () => new Map()),
}));
vi.mock("../verseArch/resources/verseResourceModel.js", async (importOriginal) => ({ ...(await importOriginal()), listResourcesForVerse: vi.fn(async () => []) }));
vi.mock("../verseArch/designStudio/designStudioService.js", () => ({ designStudioService: { runtimePresentation: async () => null } }));
vi.mock("../roraArch/services/verseEngagementService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  loadVerseCard: vi.fn(async () => { if (h.cardFails) throw new Error("card read failed"); return h.card; }),
}));
vi.mock("../verseArch/services/auditService.js", () => ({ recordVerseAuditEvent: vi.fn(async () => ({ recorded: true })) }));
vi.mock("../verseArch/health/healthSignalRecorder.js", async (importOriginal) => ({ ...(await importOriginal()), notePostPublication: () => {} }));
vi.mock("../verseArch/operationalTelemetry/contentEventEmitter.js", async (importOriginal) => ({ ...(await importOriginal()), observeContentChange: () => {} }));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterPosts: vi.fn(async (rows) => rows.map((row) => (h.removed.has(String(row.id)) ? { ...row, _moderation: { moderationState: "removed" } } : row))),
  moderateSharedContent: vi.fn(async () => ({ blocked: false })),
}));
vi.mock("../shareArch/publicOrigin.js", () => ({ publicSiteOrigin: () => (h.publicOrigin === undefined ? "https://rorasocial.example" : h.publicOrigin) }));
vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, text: async () => "{}", json: async () => ({}) })));

// W24 public authority boundaries; actual runtime and share action remain under test.
vi.mock("../shareArch/shareService.js", () => ({ requirePublicPreviewVerse: async () => {
  if (h.shareFails) throw new Error("isolated public authority unavailable");
} }));
vi.mock("../roraArch/services/mainPostAccess.js", async original => ({ ...(await original()),
  visiblePostReferences: async ids => new Map(h.memory.tables.rora_posts
    .filter(row => ids.includes(Number(row.id)) && row.visibility === "public" && !h.shareDenied.has(String(row.id)))
    .map(row => [String(row.id), row])),
}));

const showcase = await import("../verseArch/recipes/showcaseRuntimeService.js");

const OWNER = 7;
const KEY = "1b6c0f3e-1d2a-4c5b-9e8f-7a6b5c4d3e2f";
const COVER = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const TASKS = ["add-wall-statement", "publish-first-work", "add-work-details", "feature-first-work", "add-first-material",
  "create-first-series", "share-showcase"].map((key) => ({ key, label: key }));
const workBody = (showcaseFields = {}) => ({ idempotencyKey: KEY, visibility: "public",
  showcase: { title: "Harbour at dusk", statement: "Oil on board.", coverResourceId: COVER, ...showcaseFields } });
const rows = () => h.memory.tables.rora_posts;
const receipts = () => h.memory.tables.client_operation_receipts || [];
function pauseNextInsert() {
  let release;
  const gate = { reached: null, release: new Promise((r) => { release = r; }) };
  const arrived = new Promise((r) => { gate.reached = r; });
  h.pause = gate;
  return { arrived, release };
}
const work = (id, showcaseFields = {}, extra = {}) => ({ id, user_id: OWNER, verse_type: "self_verse", verse_id: "41", verse_subaccount_id: 9101, visibility: "public",
  text_content: "", media: [], hashtags: [], created_at: new Date(Date.UTC(2026, 9, 1) + id * 60_000).toISOString(),
  metadata: { showcase: { kind: "work", title: `Work ${id}`, featured: false, ...showcaseFields } }, ...extra });

beforeEach(() => {
  Object.assign(h, { card: { anonymous: false, isRora: false, author: { kind: "owner", displayName: "Main Name" } }, cardFails: false,
    removed: new Set(), subjectFails: false, pause: null, failDetails: false, setupTasks: [], shareFails: false, shareDenied: new Set() });
  for (const key of Object.keys(h.failures)) delete h.failures[key];
  h.verse = { verse_id: 41, owner_user_id: OWNER, is_predefined: false, slug: "harbour-wall", visibility: "public", status: "active",
    compiled_payload: { name: "Harbour Wall", manifest: { verseType: "gallery_showcase", recipe: { key: "showcase_wall", firstRunTasks: TASKS } } } };
  h.memory = createMemoryTables({
    rora_posts: [], client_operation_receipts: [],
    verse_sub_accounts: [
      { id: 9101, user_id: OWNER, verse_id: 41, profiledata: { displayName: "Studio Persona", bio: "Paints harbours.", links: [] }, deactivated_at: null, purged_at: null },
      { id: 9102, user_id: 8, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null },
    ],
  }, { failures: h.failures, triggers: {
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

describe("Q4: Share hands out Rora's canonical links", () => {
  test("the wall: /s/verse/<id>/<slug>, absolute on the public origin, and the setup step is recorded", async () => {
    const result = await showcase.resolveShowcaseShare({ verseId: 41, userId: OWNER, target: "wall" });
    expect(result).toMatchObject({ target: "wall", path: "/s/verse/41/harbour-wall", url: "https://rorasocial.example/s/verse/41/harbour-wall",
      publiclyReadable: true, setupPersisted: true });
    expect(result.path).not.toContain("/showcase/");
  });
  test("W24 public work uses canonical post identity; members-only work is refused before setup completion", async () => {
    h.memory.tables.rora_posts.push(work(501, { title: "Harbour at dusk" }), work(502, {}, { visibility: "members" }));
    expect(await showcase.resolveShowcaseShare({ verseId: 41, userId: OWNER, target: "work", workId: 501 }))
      .toMatchObject({ path: "/s/verse-post/501/work", url: "https://rorasocial.example/s/verse-post/501/work", publiclyReadable: true });
    const count = h.setupTasks.length;
    await expect(showcase.resolveShowcaseShare({ verseId: 41, userId: OWNER, target: "work", workId: 502 })).rejects.toMatchObject({ code: "SHOWCASE_SHARE_UNAVAILABLE", httpStatus: 403 });
    expect(h.setupTasks).toHaveLength(count);
  });
  test("W24 invite-only Verse refuses sharing", async () => {
    h.verse.visibility = "invite_only";
    await expect(showcase.resolveShowcaseShare({ verseId: 41, userId: OWNER, target: "wall" })).rejects.toMatchObject({ code: "SHOWCASE_SHARE_UNAVAILABLE", httpStatus: 403 });
    expect(h.setupTasks).toHaveLength(0);
  });
});

describe("Q4: the signed-out wall follows B5's anonymous-author rule", () => {
  const wall = () => showcase.getPublicShowcaseWall({ slug: "harbour-wall" });
  test("an owner shown on Main: the wall names the Verse persona, as before (avatar withheld from visitors)", async () => {
    h.memory.tables.rora_posts.push(work(501));
    const result = await wall();
    expect(result.identity.artist).toMatchObject({ displayName: "Studio Persona", subaccountId: "9101", bio: "Paints harbours." });
    expect(result.works[0].artist.displayName).toBe("Studio Persona");
  });
  test("an anonymous Verse: the anonymous author's name, no persona id, avatar, bio or links, on the wall and on every work", async () => {
    h.card = { anonymous: true, isRora: false, author: { kind: "anonymous", displayName: "quiet harbour" } };
    h.memory.tables.rora_posts.push(work(501));
    const result = await wall();
    expect(result.identity.artist).toEqual({ subaccountId: null, displayName: "quiet harbour", avatar: null, bio: null, links: [] });
    expect(result.works[0].artist).toEqual({ displayName: "quiet harbour", avatar: null, subaccountId: null });
  });
  test("if the B5 reading fails, the wall fails closed to the default anonymous author", async () => {
    h.cardFails = true;
    const result = await wall();
    expect(result.identity.artist.displayName).toBe("username");
    expect(result.identity.artist.subaccountId).toBeNull();
  });
  test("members (signed in) still see the persona: the rule is for signed-out visitors", async () => {
    h.card = { anonymous: true, isRora: false, author: { kind: "anonymous", displayName: "quiet harbour" } };
    const context = await showcase.resolveShowcaseRuntimeAuthority({ verseId: 41, userId: 8 });
    const page = await showcase.listShowcaseWorks(context, {});
    expect(page.works).toEqual([]);
    h.memory.tables.rora_posts.push(work(501));
    expect((await showcase.listShowcaseWorks(context, {})).works[0].artist.displayName).toBe("Studio Persona");
  });
});

describe("E-PUBLIC-SHARE-01: the signed-out wall shares the canonical Verse link", () => {
  const wall = () => showcase.getPublicShowcaseWall({ slug: "harbour-wall" });
  test("share is exactly { wallUrl }, the same canonical /s/verse link members share", async () => {
    const result = await wall();
    expect(result.share).toEqual({ wallUrl: "https://rorasocial.example/s/verse/41/harbour-wall" });
    const member = await showcase.resolveShowcaseShare({ verseId: 41, userId: OWNER, target: "wall" });
    expect(result.share.wallUrl).toBe(member.url);
    expect(result.share.wallUrl).not.toContain("/showcase/");
  });
  test("no configured public origin: wallUrl is null, never a relative path", async () => {
    h.publicOrigin = null;
    try {
      expect((await wall()).share).toEqual({ wallUrl: null });
    } finally { delete h.publicOrigin; }
  });
  test("an invite-only or private Verse has no public wall, so nothing to share (404)", async () => {
    for (const visibility of ["invite_only", "private", null]) {
      h.verse.visibility = visibility;
      await expect(wall()).rejects.toMatchObject({ code: "SHOWCASE_NOT_FOUND", httpStatus: 404 });
    }
  });
  test("signed-out authority: public works only, no member data, no management capability", async () => {
    h.memory.tables.rora_posts.push(work(501, { title: "Harbour at dusk" }), work(502, {}, { visibility: "members" }));
    const result = await wall();
    expect(result.viewer).toEqual({ scope: "public", subaccountId: null });
    expect(Object.entries(result.capabilities).filter(([, allowed]) => allowed).map(([name]) => name)).toEqual(["canShare"]);
    expect(result.works.map((w) => String(w.id))).toEqual(["501"]);
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/owner_user_id|membership|"role"|"user_id"/);
    await expect(showcase.getPublicShowcaseWork({ slug: "harbour-wall", workId: 502 })).rejects.toMatchObject({ code: "SHOWCASE_WORK_NOT_FOUND", httpStatus: 404 });
    expect((await showcase.getPublicShowcaseWork({ slug: "harbour-wall", workId: 501 })).work).toBeTruthy();
  });
});

describe("E-CREATE-RECOVERY-01: the Showcase runtime carries the keyed-create signal", () => {
  test("W22 runtime projects the saved policy without granting members management", async () => {
    Object.assign(h.verse, { allow_image_save: false, content_policy_revision: 1 });
    expect((await showcase.getShowcaseRuntimeProjection({ verseId: 41, userId: OWNER })).capabilities)
      .toMatchObject({ allowImageSave: false, canManageContentPolicy: true });
    expect((await showcase.getPublicShowcaseWall({ slug: 'harbour-wall' })).capabilities)
      .toMatchObject({ allowImageSave: false, canManageContentPolicy: false });
    h.verse.allow_image_save = true;
    expect((await showcase.getShowcaseRuntimeProjection({ verseId: 41, userId: 8 })).capabilities)
      .toMatchObject({ allowImageSave: true, canManageContentPolicy: false });
    expect((await showcase.getPublicShowcaseWall({ slug: 'harbour-wall' })).capabilities)
      .toMatchObject({ allowImageSave: true, canManageContentPolicy: false });
  });
  test("the member runtime says keyedCreateReplay: true; the signed-out wall (no create) does not", async () => {
    const runtime = await showcase.getShowcaseRuntimeProjection({ verseId: 41, userId: OWNER });
    expect(runtime.operations).toEqual({ keyedCreateReplay: true });
    const wall = await showcase.getPublicShowcaseWall({ slug: "harbour-wall" });
    expect(wall).not.toHaveProperty("operations");
  });
});

describe("SC-4: 'Add work details' is read from the whole wall", () => {
  const progress = async () => Object.fromEntries((await showcase.showcaseSetupProgress({ verseId: 41, userId: OWNER })).map((r) => [r.key, r.done]));
  test("a detailed work past the first page completes the step (the first page holds only bare works)", async () => {
    for (let id = 100; id < 180; id += 1) h.memory.tables.rora_posts.push(work(id));
    h.memory.tables.rora_posts.push(work(1, { statement: "Oil on board." }));
    expect((await progress())["add-work-details"]).toBe(true);
  });
  test("a removed detailed work doesn't count; without any, the step is not done", async () => {
    h.memory.tables.rora_posts.push(work(1, { statement: "Oil on board." }));
    h.removed.add("1");
    expect((await progress())["add-work-details"]).toBe(false);
  });
  test("a work with details but no title doesn't count", async () => {
    h.memory.tables.rora_posts.push(work(1, { title: "", statement: "Oil on board." }));
    expect((await progress())["add-work-details"]).toBe(false);
  });
  test("if the wall can't be read for it, the step is not observed (null), never false", async () => {
    h.memory.tables.rora_posts.push(work(1, { statement: "Oil on board." }));
    h.failDetails = true;
    expect((await progress())["add-work-details"]).toBeNull();
  });
});

describe("SC-OP: a keyed Showcase create is one durable operation", () => {
  const create = (body = workBody(), userId = OWNER) => showcase.createShowcaseWork({ verseId: 41, userId, body });
  test("first create writes the work and its receipt; a sequential retry replays without a second row", async () => {
    const first = await create();
    expect(first.replayed).toBe(false);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ client_operation_id: KEY, metadata: { showcaseIntake: { key: KEY, actorUserId: OWNER } } });
    expect(receipts()).toHaveLength(1);
    const retry = await create();
    expect(retry).toMatchObject({ replayed: true, work: { id: first.work.id } });
    expect(rows()).toHaveLength(1);
  });
  test("PAUSE / RETRY / RESUME: a retry that overtakes a still-running original yields one work; both name it", async () => {
    const paused = pauseNextInsert();
    const original = create();
    await paused.arrived;
    const retry = await create();
    paused.release();
    const resumed = await original;
    expect(retry.replayed).toBe(false);
    expect(resumed).toMatchObject({ replayed: true, work: { id: retry.work.id } });
    expect(rows()).toHaveLength(1);
    expect(receipts()).toHaveLength(1);
  });
  test("the same key with different content is a conflict (409), never a replay", async () => {
    await create();
    await expect(create(workBody({ title: "Another work" }))).rejects.toMatchObject({ code: "SHOWCASE_IDEMPOTENCY_MISMATCH", httpStatus: 409 });
    expect(rows()).toHaveLength(1);
  });
  test("a work the deployed (pre-B6) API created under this key still replays", async () => {
    h.memory.tables.rora_posts.push(work(777, { coverResourceId: COVER }, { metadata: { showcase: { kind: "work", title: "Harbour at dusk", featured: false, coverResourceId: COVER },
      showcaseIntake: { key: KEY, actorUserId: OWNER } } }));
    expect(await create()).toMatchObject({ replayed: true, work: { id: "777" } });
    expect(rows()).toHaveLength(1);
  });
  test("removed since: a typed committed-but-unavailable answer, no new work", async () => {
    const first = await create();
    h.removed.add(String(first.work.id));
    await expect(create()).rejects.toMatchObject({ code: "SHOWCASE_CREATE_COMMITTED_UNAVAILABLE", httpStatus: 410, details: { committed: true } });
    expect(rows()).toHaveLength(1);
  });
  test("its review state unreadable: the replay says unknown, never plain success", async () => {
    await create();
    h.subjectFails = true;
    expect((await create()).review).toEqual({ status: "unknown", reason: "publication_state_unavailable" });
  });
  test("the receipt can't be read: unknown (503, retryable), and nothing is written", async () => {
    h.failures["client_operation_receipts:select"] = { code: "57014", message: "statement timeout" };
    await expect(create()).rejects.toMatchObject({ code: "SHOWCASE_CREATE_STATE_UNKNOWN", httpStatus: 503, details: { retryable: true } });
    expect(rows()).toHaveLength(0);
  });
  test("the insert fails without an answer: unknown (503); the same-key retry then publishes exactly once", async () => {
    h.failures["rora_posts:insert"] = { code: "08006", message: "connection failure" };
    await expect(create()).rejects.toMatchObject({ code: "SHOWCASE_CREATE_STATE_UNKNOWN", httpStatus: 503 });
    delete h.failures["rora_posts:insert"];
    expect((await create()).replayed).toBe(false);
    expect((await create()).replayed).toBe(true);
    expect(rows()).toHaveLength(1);
  });
});


describe("W24 Showcase capabilities", () => {
  test("private owner runtime keeps content but no wall/item share", async () => {
    h.verse.visibility = "private";
    h.memory.tables.rora_posts.push(work(501));
    const runtime = await showcase.getShowcaseRuntimeProjection({ verseId: 41, userId: OWNER });
    const page = await showcase.listShowcaseWorks(await showcase.resolveShowcaseRuntimeAuthority({ verseId: 41, userId: OWNER }), {});
    expect(runtime.capabilities.canShare).toBe(false); expect(runtime.share).toBeNull();
    expect(page.works[0].capabilities.canShare).toBe(false); expect(page.works[0].showcase.title).toBe("Work 501");
  });
  test("list/detail retain own-held content with item share disabled; public work remains shareable", async () => {
    h.memory.tables.rora_posts.push(work(501), work(502, {}, { _moderation: { moderationState: "soft_hidden", viewerVisibility: "own_content" } }));
    h.shareDenied.add("502");
    const runtime = await showcase.getShowcaseRuntimeProjection({ verseId: 41, userId: OWNER });
    const page = await showcase.listShowcaseWorks(await showcase.resolveShowcaseRuntimeAuthority({ verseId: 41, userId: OWNER }), {});
    const context = await showcase.resolveShowcaseRuntimeAuthority({ verseId: 41, userId: OWNER });
    expect(runtime.capabilities.canShare).toBe(true);
    for (const id of [501, 502]) {
      const detail = await showcase.getShowcaseWork(context, id);
      for (const projected of [detail, page.works.find(w => w.id === String(id))]) {
        expect(projected.capabilities.canShare).toBe(id === 501);
        expect(projected.showcase.title).toBe(`Work ${id}`);
      }
    }
    await expect(showcase.resolveShowcaseShare({ verseId: 41, userId: OWNER, target: "work", workId: 502 })).rejects.toMatchObject({ code: "SHOWCASE_SHARE_UNAVAILABLE" });
    expect(h.setupTasks).toHaveLength(0);
  });
  test("unknown public authority fails share closed without breaking runtime", async () => {
    h.shareFails = true; h.memory.tables.rora_posts.push(work(501));
    const runtime = await showcase.getShowcaseRuntimeProjection({ verseId: 41, userId: OWNER });
    const page = await showcase.listShowcaseWorks(await showcase.resolveShowcaseRuntimeAuthority({ verseId: 41, userId: OWNER }), {});
    expect(runtime.capabilities.canShare).toBe(false); expect(page.works[0].capabilities.canShare).toBe(false);
    await expect(showcase.resolveShowcaseShare({ verseId: 41, userId: OWNER })).rejects.toMatchObject({ code: "SHOWCASE_SHARE_UNAVAILABLE" });
    expect(h.setupTasks).toHaveLength(0);
  });
  test("mutation projection is false until a fresh read establishes authority", () => {
    const projected = showcase.projectShowcaseWork({ verseId: 41 }, work(501), null, null);
    expect(projected.capabilities.canShare).toBe(false); expect(projected.share).toBeNull();
  });
});


test("W24 authorized public wall carries positive work capability and disables it on unknown share authority", async () => {
  h.memory.tables.rora_posts.push(work(501));
  const wall = await showcase.getPublicShowcaseWall({ slug: h.verse.slug });
  expect(wall.capabilities.canShare).toBe(true);
  expect(wall.works[0].share).toMatchObject({ type: "verse-post", id: "501" });
  h.shareFails = true;
  const unknown = await showcase.getPublicShowcaseWall({ slug: h.verse.slug });
  expect(unknown.capabilities.canShare).toBe(false); expect(unknown.share).toEqual({ wallUrl: null });
  expect(unknown.works[0].capabilities.canShare).toBe(false);
});
