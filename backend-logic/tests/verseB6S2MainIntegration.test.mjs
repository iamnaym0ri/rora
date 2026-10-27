/**
 * VERSE-B6S2 CP-07 / B6-2.09–2.10 server halves — Verse setting changes reach
 * Rora Main through its existing interfaces, with no stale title or access.
 *
 *   CARDS     Main's Library, Look Into, share previews and Feed interactions
 *             read a Verse through `loadVerseCards` (verseEngagementService).
 *             The REAL loader over in-memory tables: a rename shows on the
 *             next read; an archived Verse is absent; a restored one is back;
 *             a member who left is no longer an active member; an invite-only
 *             Verse keeps its catalog description for a stranger (to ask to
 *             join), a private one withholds it.
 *   OVERVIEW  Main's Overview serves a per-user snapshot for up to 45 s
 *             (recommendationService). An archive or a restore now drops this
 *             process's snapshots; a repeated restore (no change) doesn't.
 *
 * Run: npx vitest run tests/verseB6S2MainIntegration.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const mocks = vi.hoisted(() => ({ invalidated: [], notices: [] }));
vi.mock("../roraArch/services/recommendationService.js", () => ({
  invalidateSnapshotCache: (userId) => { mocks.invalidated.push(userId ?? "all"); },
}));
vi.mock("../roraArch/services/inboxService.js", () => ({
  emitVerseLifecycleChanged: async (event) => { mocks.notices.push(event.eventType); },
}));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { loadVerseCards } = await import("../roraArch/services/verseEngagementService.js");
const { makeVerseLifecycleService } = await import("../verseArch/lifecycle/verseLifecycleService.js");

const VERSE = 81, OWNER = 7, MEMBER = 9, STRANGER = 12;
let memory;
const verse = () => memory.tables.verses[0];
const cards = async (viewer) => loadVerseCards([VERSE], viewer, {
  database: memory.client,
  guard: { filterRows: async (rows) => rows },
  blocked: async () => [],
  visibilityOf: async () => new Map(),
  contained: async () => new Set(),
});

beforeEach(() => {
  mocks.invalidated = []; mocks.notices = [];
  memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "harbour-notes", owner_user_id: OWNER, template_key: "aesthetic_club", visibility: "public", status: "active",
      is_predefined: false, founding_at: null,
      builder_config: { description: "Notes from the harbour" },
      compiled_payload: { name: "Harbour Notes", manifest: { recipe: { key: "reader" } } } }],
    verse_recipe_instances: [{ verse_id: VERSE, recipe_key: "reader", status: "active" }],
    verse_sub_accounts: [{ id: 9709, user_id: MEMBER, verse_id: VERSE, versetype: "aesthetic_club", deactivated_at: null, purged_at: null }],
    verse_memberships: [{ verse_id: VERSE, user_id: MEMBER, status: "active", role: "member" }],
    profile_verse_publications: [], verse_engagement_settings: [], friends: [],
    rora: [{ id: OWNER, username: "owner", name: "Owner" }], user_profiles: [],
  });
});

describe("CARDS: Main's Library, Look Into, share previews", () => {
  test("a rename shows on the next read (no cache)", async () => {
    expect((await cards(MEMBER)).get(VERSE).identity.name).toBe("Harbour Notes");
    verse().compiled_payload = { ...verse().compiled_payload, name: "Harbour Notes, Winter" };
    expect((await cards(MEMBER)).get(VERSE).identity.name).toBe("Harbour Notes, Winter");
  });

  test("archived: absent for the member and the owner; restored: back", async () => {
    verse().status = "archived";
    expect((await cards(MEMBER)).has(VERSE)).toBe(false);
    expect((await cards(OWNER)).has(VERSE)).toBe(false);
    verse().status = "active";
    expect((await cards(MEMBER)).get(VERSE)).toMatchObject({ activeMember: true, isOwner: false });
  });

  test("a member who left: no longer an active member (ever joined stays true)", async () => {
    memory.tables.verse_memberships[0].status = "inactive";
    memory.tables.verse_sub_accounts[0].deactivated_at = "2026-10-26T00:00:00Z";
    expect((await cards(MEMBER)).get(VERSE)).toMatchObject({ activeMember: false, everJoined: true });
  });

  test("visibility: invite-only keeps its catalog description for a stranger (to ask to join); a private Verse withholds it; the member reads both", async () => {
    verse().visibility = "invite_only";
    const asked = (await cards(STRANGER)).get(VERSE);
    expect(asked).toMatchObject({ inviteOnly: true, joinMode: "invite_only" });
    expect(asked.identity.descriptionState).toBe("present");
    verse().visibility = "private";
    const stranger = (await cards(STRANGER)).get(VERSE);
    expect(stranger.inviteOnly).toBe(true);
    expect(stranger.identity).toMatchObject({ description: null, descriptionState: "withheld" });
    expect((await cards(MEMBER)).get(VERSE).identity.description).toBe("Notes from the harbour");
  });
});

describe("OVERVIEW: the 45-second snapshot follows an archive or restore", () => {
  const service = () => {
    const state = { status: "active" };
    return makeVerseLifecycleService({
      fetchVerseById: async () => ({ verse_id: VERSE, owner_user_id: OWNER, is_predefined: false, slug: "harbour-notes", status: state.status, compiled_payload: {} }),
      setVerseStatus: async (_id, status) => { state.status = status; return { verse_id: VERSE, status }; },
      fetchOwnedVersesByStatus: async () => [],
      readVerseBuilderState: async () => ({ pinnedLegacy: false }),
      recordOwnerAuditEvent: async () => ({ id: 1 }),
    });
  };
  test("archive and restore each drop the snapshots; a repeated restore (no change) doesn't", async () => {
    const lifecycle = service();
    expect((await lifecycle.archiveVerse({ verseId: VERSE, actorUserId: OWNER })).ok).toBe(true);
    expect(mocks.invalidated).toEqual(["all"]);
    expect((await lifecycle.restoreVerse({ verseId: VERSE, actorUserId: OWNER })).ok).toBe(true);
    expect(mocks.invalidated).toEqual(["all", "all"]);
    expect((await lifecycle.restoreVerse({ verseId: VERSE, actorUserId: OWNER })).changed).toBe(false);
    expect(mocks.invalidated).toEqual(["all", "all"]);
    expect(mocks.notices).toEqual(["verse_archived", "verse_restored"]);
  });
});
