// Track A / A2a (R3) — outreach drafts are absent from every surfacing path.
//
// Two layers of proof:
//
//   1. BEHAVIOUR — the real services run against a recording Supabase double
//      that answers each table with fixture rows and records every filter.
//      Verse 41 is ordinary; Verse 42 is an outreach draft (bound); Verse 43 is
//      an unbound reservation's Verse, known only by its reserved slug. Each
//      test asserts the draft never comes back — and, where the exclusion must
//      happen inside the query so counts and limits stay true, that the query
//      itself excludes it.
//   2. WIRING — a source-level contract that every listed surface still calls
//      the guard, so a later edit cannot silently drop one. This is the repo's
//      existing contract-test culture for read paths (see
//      verseLifecycleReadPaths.mjs).

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ calls: [], answer: null }));

vi.mock("../shared/db.js", () => {
  function builder(table) {
    const record = { table, ops: [] };
    db.calls.push(record);
    const resolveWith = () => Promise.resolve(db.answer(record));
    const proxy = new Proxy({}, {
      get(_target, prop) {
        if (prop === "then") return (onResolve, onReject) => resolveWith().then(onResolve, onReject);
        if (prop === "maybeSingle" || prop === "single") {
          return () => { record.ops.push([prop]); return resolveWith(); };
        }
        return (...args) => { record.ops.push([prop, ...args]); return proxy; };
      },
    });
    return proxy;
  }
  return { supabase: { from: (table) => builder(table), rpc: async () => ({ data: [], error: null }) } };
});
vi.mock("../verseArch/outreach/outreachDraftModel.js", () => {
  const coordinates = [
    { verse_id: 42, verse_slug: "d-bcdfghjk" },
    { verse_id: null, verse_slug: "d-cdfghjkl" },
  ];
  const model = {
    listExcludedDraftCoordinates: async () => coordinates,
    findUnclaimedDraftForVerse: async ({ verseId, verseSlug }) => coordinates.find((row) => (
      (verseId && row.verse_id === Number(verseId)) || (verseSlug && row.verse_slug === verseSlug))) || null,
  };
  return { outreachDraftModel: model, ...model };
});
vi.mock("../roraArch/contracts/verseMetadataRegistry.js", () => ({
  getAllVerseMetadata: async () => new Map(),
  getVerseMetadata: async () => null,
  getBrowsableVerses: async () => [],
}));
vi.mock("../roraArch/contracts/profileVisibility.js", async (importOriginal) => ({
  ...(await importOriginal()),
  canViewUserProfile: async () => ({ allowed: true }),
  getEffectiveProfileVisibilityMany: async (ids) => new Map(ids.map((id) => [Number(id), "public"])),
  canViewAtVisibility: () => true,
}));
vi.mock("../verseSupportArch/verseContainmentGate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  refuseIfContained: async () => false,
  containedVerseIds: async () => new Set(),
}));

const OPERATOR = 7;
const VERSE = (id, slug, extra = {}) => ({
  verse_id: id, slug, owner_user_id: OPERATOR, template_key: "aesthetic_club", status: "active",
  visibility: "invite_only", is_predefined: false, compiled_payload: { name: `Verse ${id}` }, builder_config: {},
  ...extra,
});
const ORDINARY = VERSE(41, "salt-line", { visibility: "public" });
const DRAFT = VERSE(42, "d-bcdfghjk");
const UNBOUND = VERSE(43, "d-cdfghjkl");

beforeEach(() => {
  db.calls.length = 0;
  db.answer = () => ({ data: [], error: null, count: 0 });
  process.env.RORA_OUTREACH_DRAFTS_ENABLED = "true";
  process.env.RORA_OUTREACH_OPERATOR_USER_IDS = String(OPERATOR);
});

function recordedNotIn(table) {
  return db.calls
    .filter((record) => record.table === table)
    .map((record) => record.ops.filter(([op, column, operator]) => op === "not" && column === "verse_id" && operator === "in"));
}

describe("behaviour", () => {
  it("discovery never returns a draft", async () => {
    db.answer = (record) => (record.table === "verses"
      ? { data: [ORDINARY, DRAFT, UNBOUND], error: null }
      : { data: [], error: null });
    const { fetchDiscoverUserVerses } = await import("../verseArch/verseModel.js");
    const rows = await fetchDiscoverUserVerses({ limit: 30 });
    expect(rows.map((row) => row.verse_id)).toEqual([41]);
  });

  it("the joined hub list never returns a draft", async () => {
    db.answer = (record) => (record.table === "verse_memberships"
      ? {
        data: [ORDINARY, DRAFT, UNBOUND].map((verse) => ({
          verse_id: verse.verse_id, user_id: OPERATOR, status: "active", subaccount_id: verse.verse_id,
          subaccount: { id: verse.verse_id, versetype: "aesthetic_club" }, verse,
        })),
        error: null,
      }
      : { data: [], error: null });
    const { getJoinedMemberships } = await import("../roraArch/models/verseHubModel.js");
    const rows = await getJoinedMemberships(OPERATOR);
    expect(rows.map((row) => row.verseId)).toEqual([41]);
  });

  it("the profile library excludes drafts IN THE QUERY and in its public count", async () => {
    const { fetchProfileVerseLibrary } = await import("../roraArch/services/profileVerseLibraryService.js");
    for (const [viewer, relation] of [[OPERATOR, "self"], [12, "friend"], [null, "outsider"]]) {
      db.calls.length = 0;
      await fetchProfileVerseLibrary({ ownerUserId: OPERATOR, viewerUserId: viewer, viewerRelation: relation });
      const verseQueries = recordedNotIn("verses");
      expect(verseQueries.length).toBe(2); // page query + count query
      for (const ops of verseQueries) expect(ops).toEqual([["not", "verse_id", "in", "(42)"]]);
    }
  });

  it("Friends Corner excludes drafts IN THE QUERY, so its limit still yields real posts", async () => {
    db.answer = (record) => (record.table === "friends"
      ? { data: { friend_id: OPERATOR }, error: null }
      : { data: [], error: null });
    const { getFriendVerses } = await import("../roraArch/services/friendsCornerService.js");
    const res = { status: vi.fn(() => res), json: vi.fn(() => res) };
    await getFriendVerses({ session: { user: { id: 12 } }, params: { friendId: String(OPERATOR) } }, res);
    expect(res.status).not.toHaveBeenCalledWith(500);
    const verseQueries = recordedNotIn("verses");
    expect(verseQueries).toHaveLength(1);
    expect(verseQueries[0]).toEqual([["not", "verse_id", "in", "(42)"]]);
  });

  it("friend activity: a draft's creation and entry are never fanned out; an ordinary Verse's are", async () => {
    const fanouts = [];
    db.answer = (record) => {
      if (record.table === "friends") return { data: [{ friend_id: 12 }, { user_id: 12 }], error: null };
      return { data: [], error: null };
    };
    const models = await import("../roraArch/models/friendActivityModel.js");
    vi.spyOn(models, "insertFanout").mockImplementation(async (rows) => { fanouts.push(...rows); });
    const service = await import("../roraArch/services/friendActivityService.js");
    await service.emitCreatedVerse(OPERATOR, { verseId: 42, slug: "d-bcdfghjk", name: "Salt Line Writers" });
    await service.emitCreatedVerse(OPERATOR, { verseId: 999, slug: "d-cdfghjkl", name: "Reserved" });
    await service.emitEnteredVerse(OPERATOR, "aesthetic_club", { verseId: 42, slug: "d-bcdfghjk" });
    await service.emitJoinedVerse(OPERATOR, "aesthetic_club", { verseId: 42, slug: "d-bcdfghjk" });
    const draftRows = fanouts.filter((row) => [42, 999].includes(Number(row.payload?.verseId)));
    expect(draftRows).toHaveLength(0);
    // Positive control: the same path DOES fan out an ordinary Verse, so the
    // assertion above cannot pass merely because nobody was eligible.
    await service.emitCreatedVerse(OPERATOR, { verseId: 41, slug: "salt-line", name: "Salt Line" });
    expect(fanouts.filter((row) => Number(row.payload?.verseId) === 41).length).toBeGreaterThan(0);
  });

  it("a join request to a draft answers 404 and never reaches the operator", async () => {
    db.answer = (record) => (record.table === "verses"
      ? { data: DRAFT, error: null }
      : { data: null, error: null });
    const { createJoinRequest } = await import("../roraArch/services/verseJoinRequestService.js");
    const res = { status: vi.fn(() => res), json: vi.fn(() => res) };
    await createJoinRequest({ user: { id: 12 }, params: { verseId: "42" }, body: {} }, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(db.calls.some((record) => record.table === "verse_join_requests")).toBe(false);
    // Positive control: an ordinary invite_only Verse gets past the draft
    // refusal (here it reaches the block check), so the 404 above is the guard.
    db.answer = (record) => (record.table === "verses"
      ? { data: VERSE(44, "invite-only-club"), error: null }
      : { data: null, error: null });
    const res2 = { status: vi.fn(() => res2), json: vi.fn(() => res2) };
    await createJoinRequest({ user: { id: 12 }, params: { verseId: "44" }, body: {} }, res2);
    expect(res2.status).not.toHaveBeenCalledWith(404);
  });

  it("with the flag off the surfaces behave exactly as before (the draft is not filtered by the guard)", async () => {
    process.env.RORA_OUTREACH_DRAFTS_ENABLED = "";
    db.answer = (record) => (record.table === "verses"
      ? { data: [ORDINARY, DRAFT], error: null }
      : { data: [], error: null });
    const { fetchDiscoverUserVerses } = await import("../verseArch/verseModel.js");
    const rows = await fetchDiscoverUserVerses({ limit: 30 });
    // MAIN-B4 C-11.1: the catalog lists every visibility mode, so persisted
    // drafts stay excluded there even with the creation flag off.
    expect(rows.map((row) => row.verse_id)).toEqual([41]);
    const { fetchProfileVerseLibrary } = await import("../roraArch/services/profileVerseLibraryService.js");
    db.calls.length = 0;
    await fetchProfileVerseLibrary({ ownerUserId: OPERATOR, viewerUserId: OPERATOR, viewerRelation: "self" });
    for (const ops of recordedNotIn("verses")) expect(ops).toEqual([]);
  });
});

// ── wiring contract ─────────────────────────────────────────────────────────

const SURFACES = [
  ["discovery", "verseArch/verseModel.js", /outreachDraftGuard\.filterRows\(rows\)/],
  ["recommendation fleet", "roraArch/services/recommendationV2Service.js", /safeFleetRows = await outreachDraftGuard\.filterRows\(/],
  ["recommendation snapshot + search", "roraArch/services/recommendationService.js", /const snapshotServed = await withholdOutreachDrafts\(/],
  ["snapshot seat lists", "roraArch/services/recommendationService.js", /subaccountPanel: \(draftFree\.subaccountPanel/],
  ["joined-member feed", "roraArch/services/contentDeliveryService.js", /outreachDraftGuard\.filterRows\(verseRows/],
  ["hub: My Verses", "verseArch/verseService.js", /ownedVisible {2}= await outreachDraftGuard\.filterRows\(/],
  ["hub: joined list", "roraArch/models/verseHubModel.js", /await outreachDraftGuard\.filterRows\(servable/],
  ["profile library", "roraArch/services/profileVerseLibraryService.js", /countQuery = countQuery\.not\("verse_id", "in", verseIdInList/],
  ["profile post (like/comment)", "roraArch/services/profileVerseLibraryService.js", /a draft's profile post cannot be opened/],
  ["share to DM", "roraArch/services/profileVerseLibraryService.js", /a draft cannot be shared into a DM/],
  ["Friends Corner", "roraArch/services/friendsCornerService.js", /exclusionForOwner\(friendId\)/],
  ["friend activity (write)", "roraArch/services/friendActivityService.js", /return unlessOutreachDraft\(userId, coordinates/],
  ["friend activity (read)", "roraArch/services/friendActivityService.js", /const listedVerseRows = await outreachDraftGuard\.filterRows/],
  ["profile Verse activity", "roraArch/services/verseActivityService.js", /verseRows = await outreachDraftGuard\.filterRows\(/],
  ["join requests", "roraArch/services/verseJoinRequestService.js", /outreachDraftGuard\.hidesVerse\(\{ verseId, slug: verse\.slug/],
  ["referral creation", "verseArch/verseService.js", /\|\| await outreachDraftGuard\.hidesVerse\(\{ verseId, slug: verse\.slug, ownerId: verse\.owner_user_id \}\)\) \{/],
  ["public profile Verse count", "roraArch/mainController.js", /async function countProfileVerseSeats[\s\S]*verse_id\.is\.null,verse_id\.not\.in/],
];

describe("wiring contract: every surfacing path applies the one guard", () => {
  for (const [surface, file, pattern] of SURFACES) {
    it(surface, () => {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      expect(source).toMatch(pattern);
    });
  }

  it("the public profile count is used at all three profile call sites", () => {
    const source = readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");
    expect(source.match(/countProfileVerseSeats\(/g)).toHaveLength(4); // definition + three calls
  });
});
