/**
 * VERSE-B6 Stage 2 — Command Panel settings audit, backend repairs (B6-2.05,
 * B6-2.08, B6-2.12).
 *
 *   R-FAV    The curator's favourites outlive an archived or deleted work, and
 *            the curator editor resubmits the list it was given, so every later
 *            curator save failed its favourites half. The runtime now projects
 *            only ids the favourites write accepts.
 *   R-NOTES  The archive notes board is member-visible archive text and had no
 *            screen at all. A new or changed note passes the identity-field
 *            screen before anything is written.
 *   L13      The live hero or background can be repositioned without a new
 *            upload: PATCH /verses/:id/design/visuals/position, owner-only,
 *            strict, CAS on the live image, written through the same in-process
 *            admin-config writer a released image uses.
 *
 * Isolated: in-memory tables, doubled models and moderation; no network,
 * nothing real is written.
 * Run: npx vitest run tests/verseB6S2CommandPanelSettings.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-panel-settings.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-panel.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-panel-tests-not-a-real-key";
  process.env.PUBLIC_SITE_URL = "https://rorasocial.example";
  return { memory: null, verse: null, failures: {}, screened: [], bridgeCalls: [], bridgeResult: null };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (...args) => mocks.memory.client.from(...args),
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVerseById: vi.fn(async () => mocks.verse),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => ({ verse_id: 41, user_id: Number(userId),
    subaccount_id: Number(userId) === 7 ? 9101 : 9102, status: "active", role: Number(userId) === 7 ? "owner" : "member" })),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => ({ id: "fixture-instance", status: "active", recipe_key: "reader", archetype_key: "editorial_journal" })),
}));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  // The screen under test: anything containing BLOCKME is refused.
  moderateVerseIdentityField: vi.fn(async ({ field, value }) => {
    mocks.screened.push({ field, value });
    return { blocked: /BLOCKME/.test(String(value)), decision: null };
  }),
  // The profile writer's fire-and-forget hook is not under test here.
  moderateVerseProfile: vi.fn(async () => ({ blocked: false, decision: null })),
}));
vi.mock("../verseArch/translation/core/requestBridge.mjs", async (importOriginal) => ({
  ...(await importOriginal()),
  callHandler: vi.fn(async (handler, request) => {
    mocks.bridgeCalls.push({ handler, request });
    return mocks.bridgeResult;
  }),
}));

const reader = await import("../verseArch/recipes/readerRuntimeService.js");
const verseService = await import("../verseArch/verseService.js");

function readerVerse() {
  return {
    verse_id: 41, owner_user_id: 7, is_predefined: false, slug: "harbour-notes", template_key: "aesthetic_club",
    compiled_payload: {
      name: "Harbour Notes",
      routes: { feed: { features: [{ type: "readerArchive", props: { ui: { subtitle: "An archive" } } }] } },
      manifest: { verseType: "editorial_journal", recipe: { key: "reader", firstRunTasks: [] } },
    },
  };
}
const work = (id, reader = {}) => ({ id, user_id: 7, verse_id: "41", visibility: "public",
  metadata: { reader: { kind: "work", title: `Work ${id}`, ...reader } }, updated_at: "2026-10-12T00:00:00Z" });
const NOTE_A = "0b5c3a52-5d1e-4c8e-9a0b-1f2e3d4c5b6a";
const NOTE_B = "1c6d4b63-6e2f-4d9f-8b1c-2a3b4c5d6e7f";

beforeEach(() => {
  mocks.verse = readerVerse();
  mocks.failures = {};
  mocks.screened = [];
  mocks.bridgeCalls = [];
  mocks.bridgeResult = { status: 200, body: { verse: { verse_id: 41, payload_version: 9 } } };
  mocks.memory = createMemoryTables({
    // 501 live, 502 archived, 503 deleted (no row), 504 live.
    rora_posts: [work(501), work(502, { archivedAt: "2026-10-20T00:00:00Z" }), work(504)],
    verse_setup_tasks: [],
    verse_sub_accounts: [
      { id: 9101, user_id: 7, verse_id: 41, deactivated_at: null, purged_at: null, profiledata: {
        displayName: "Curator", readerFavourites: ["502", "501", "503"],
        readerNotes: [{ id: NOTE_A, text: "Opening hours", createdAt: "2026-10-01T00:00:00Z", updatedAt: "2026-10-01T00:00:00Z" }],
      } },
      { id: 9102, user_id: 8, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null },
    ],
  }, { failures: mocks.failures });
});

describe("R-FAV: favourites the archive can still save", () => {
  test("W22 runtime uses persisted policy for owner and member; only owner can manage it", async () => {
    Object.assign(mocks.verse, { allow_image_save: false, content_policy_revision: 1 });
    expect((await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 })).capabilities)
      .toMatchObject({ allowImageSave: false, canManageContentPolicy: true });
    expect((await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 })).capabilities)
      .toMatchObject({ allowImageSave: false, canManageContentPolicy: false });
    mocks.verse.allow_image_save = true;
    expect((await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 })).capabilities.allowImageSave).toBe(true);
  });
  test("the owner's runtime projects only live favourites, in their stored order", async () => {
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    expect(runtime.identity.curator.favouriteWorkIds).toEqual(["501"]);
  });

  test("a member reads the same live list (the Curator page)", async () => {
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 });
    expect(runtime.identity.curator.favouriteWorkIds).toEqual(["501"]);
  });

  test("the editor's round trip saves: the projected list passes the write check", async () => {
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    const saved = await reader.updateReaderFavourites({ verseId: 41, userId: 7, workIds: runtime.identity.curator.favouriteWorkIds });
    expect(saved.favouriteWorkIds).toEqual(["501"]);
  });

  test("the stored list (what the editor resent before) is still refused, so the projection is what changed", async () => {
    await expect(reader.updateReaderFavourites({ verseId: 41, userId: 7, workIds: ["502", "501", "503"] }))
      .rejects.toMatchObject({ code: "READER_FAVOURITES_INVALID", httpStatus: 409 });
  });

  test("the stored document is not rewritten: restoring the work brings the favourite back", async () => {
    await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    const owner = mocks.memory.tables.verse_sub_accounts.find((row) => row.id === 9101);
    expect(owner.profiledata.readerFavourites).toEqual(["502", "501", "503"]);
    const archived = mocks.memory.tables.rora_posts.find((row) => row.id === 502);
    delete archived.metadata.reader.archivedAt;
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    expect(runtime.identity.curator.favouriteWorkIds).toEqual(["502", "501"]);
  });

  test("a failed check keeps the stored ids instead of handing out an empty list", async () => {
    mocks.failures["rora_posts:select"] = { message: "fixture outage" };
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 });
    expect(runtime.identity.curator.favouriteWorkIds).toEqual(["502", "501", "503"]);
  });

  test("the curator save's answer carries the same live list", async () => {
    const result = await reader.updateReaderCuratorProfile({ verseId: 41, userId: 7, patch: { bio: "Keeper of the harbour logs" } });
    expect(result.curator.bio).toBe("Keeper of the harbour logs");
    expect(result.curator.favouriteWorkIds).toEqual(["501"]);
  });
});

describe("R-NOTES: member-visible notes are screened before they are written", () => {
  const storedNotes = () => mocks.memory.tables.verse_sub_accounts.find((row) => row.id === 9101).profiledata.readerNotes;

  test("a changed note that fails the screen is refused and nothing is written", async () => {
    await expect(reader.updateReaderNotes({ verseId: 41, userId: 7, notes: [{ id: NOTE_A, text: "BLOCKME hours" }] }))
      .rejects.toMatchObject({ code: "content_refused", httpStatus: 422, details: { noteId: NOTE_A } });
    expect(storedNotes()).toHaveLength(1);
    expect(storedNotes()[0].text).toBe("Opening hours");
  });

  test("a new note is screened under its own field; a clean board saves", async () => {
    const result = await reader.updateReaderNotes({ verseId: 41, userId: 7, notes: [
      { id: NOTE_A, text: "Opening hours" }, { id: NOTE_B, text: "Closed on Sundays" },
    ] });
    expect(mocks.screened).toEqual([{ field: `reader.note.${NOTE_B}`, value: "Closed on Sundays" }]);
    expect(result.notes.map((note) => note.text).sort()).toEqual(["Closed on Sundays", "Opening hours"]);
  });

  test("an unchanged note is not re-screened, even beside a refused new one", async () => {
    await expect(reader.updateReaderNotes({ verseId: 41, userId: 7, notes: [
      { id: NOTE_A, text: "Opening hours" }, { id: NOTE_B, text: "BLOCKME" },
    ] })).rejects.toMatchObject({ code: "content_refused", details: { noteId: NOTE_B } });
    expect(mocks.screened.map((entry) => entry.field)).toEqual([`reader.note.${NOTE_B}`]);
    expect(storedNotes()).toHaveLength(1);
  });

  test("the authority is unchanged: a member cannot write the board", async () => {
    await expect(reader.updateReaderNotes({ verseId: 41, userId: 8, notes: [] }))
      .rejects.toMatchObject({ code: "READER_PUBLICATION_FORBIDDEN", httpStatus: 403 });
    expect(mocks.screened).toEqual([]);
  });
});

describe("L13: position-only save for the live hero and background", () => {
  const HERO = "https://media.rorasocial.example/verse/41/design/hero/a.webp";
  const showcaseVerse = (showcase) => ({ ...readerVerse(), builder_config: { name: "Harbour Notes", showcase } });
  function fakeRes() {
    return {
      statusCode: 200, body: undefined, locals: {},
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; },
      set() { return this; }, setHeader() {}, getHeader() { return undefined; },
    };
  }
  async function call({ userId = 7, body }) {
    const res = fakeRes();
    await verseService.updateVerseDesignVisualPosition({ user: { id: userId }, params: { id: "41" }, body, headers: {} }, res);
    return res;
  }

  test("the planner refuses a search slot, a malformed position and an out-of-range one", () => {
    const current = { heroImageUrl: HERO };
    expect(verseService.planVerseDesignVisualPosition({ slotKey: "search", imagePosition: "50% 50%", currentShowcase: current }))
      .toMatchObject({ ok: false, status: 400, code: "INVALID_VISUAL_SLOT" });
    expect(verseService.planVerseDesignVisualPosition({ slotKey: "hero", imagePosition: "centre", currentShowcase: current }))
      .toMatchObject({ ok: false, status: 400, code: "INVALID_IMAGE_POSITION" });
    expect(verseService.planVerseDesignVisualPosition({ slotKey: "hero", imagePosition: "101% 50%", currentShowcase: current }))
      .toMatchObject({ ok: false, status: 400, code: "INVALID_IMAGE_POSITION" });
  });

  test("the owner's position is written through the admin-config writer, every other showcase field kept", async () => {
    mocks.verse = showcaseVerse({ heroImageUrl: HERO, heroImagePosition: "50.0% 50.0%", title: "Wall", backgroundImageUrl: "bg" });
    const res = await call({ body: { slot: "hero", imagePosition: "30% 72.25%", expectedUrl: HERO } });
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true, slot: "hero", imagePosition: "30.0% 72.3%", changed: true, verse: { payload_version: 9 } });
    expect(mocks.bridgeCalls).toHaveLength(1);
    const [{ handler, request }] = mocks.bridgeCalls;
    expect(handler).toBe(verseService.updateVerseAdminConfig);
    expect(request.user).toEqual({ id: 7 });
    expect(request.params).toEqual({ id: "41" });
    expect(request.body).toEqual({ builder_config: { showcase: {
      heroImageUrl: HERO, heroImagePosition: "30.0% 72.3%", title: "Wall", backgroundImageUrl: "bg",
    } } });
  });

  test("a member is refused before anything is read or written", async () => {
    mocks.verse = showcaseVerse({ heroImageUrl: HERO });
    const res = await call({ userId: 8, body: { slot: "hero", imagePosition: "30% 70%" } });
    expect(res.statusCode).toBe(403);
    expect(res.body.code).toBe("NOT_VERSE_OWNER");
    expect(mocks.bridgeCalls).toHaveLength(0);
  });

  test("an empty slot and a replaced image are typed conflicts, not silent writes", async () => {
    mocks.verse = showcaseVerse({ heroImageUrl: HERO });
    const empty = await call({ body: { slot: "background", imagePosition: "30% 70%" } });
    expect(empty.statusCode).toBe(409);
    expect(empty.body.code).toBe("VISUAL_SLOT_EMPTY");
    const changed = await call({ body: { slot: "hero", imagePosition: "30% 70%", expectedUrl: "https://media.rorasocial.example/old.webp" } });
    expect(changed.statusCode).toBe(409);
    expect(changed.body).toMatchObject({ code: "VISUAL_SLOT_CHANGED", currentUrl: HERO });
    expect(mocks.bridgeCalls).toHaveLength(0);
  });

  test("an unexpected field is refused; the same position again is a no-op answer", async () => {
    mocks.verse = showcaseVerse({ heroImageUrl: HERO, heroImagePosition: "30.0% 70.0%" });
    const extra = await call({ body: { slot: "hero", imagePosition: "30% 70%", heroImageUrl: "https://elsewhere.example/x.png" } });
    expect(extra.statusCode).toBe(400);
    expect(extra.body.code).toBe("INVALID_POSITION_REQUEST");
    const same = await call({ body: { slot: "hero", imagePosition: "30% 70%" } });
    expect(same.statusCode).toBe(200);
    expect(same.body).toMatchObject({ ok: true, changed: false, imagePosition: "30.0% 70.0%" });
    expect(mocks.bridgeCalls).toHaveLength(0);
  });

  test("the writer's refusal is relayed with its own status and code", async () => {
    mocks.verse = showcaseVerse({ heroImageUrl: HERO });
    mocks.bridgeResult = { status: 503, body: { code: "PHASE3_MAINTENANCE", error: "Paused" } };
    const res = await call({ body: { slot: "hero", imagePosition: "30% 70%" } });
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe("PHASE3_MAINTENANCE");
  });
});
