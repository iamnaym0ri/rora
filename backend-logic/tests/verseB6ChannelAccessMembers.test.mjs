/**
 * VERSE-B6 S-GRANT-NAME: the owner's channel-access lists name each member by
 * their persona in THIS Verse, never the Main profile.
 *
 * The real `getVerseRecipeStateHandler` and the real `listVerseChannelGrants`,
 * `listVerseChannelAccessRequests` and `listChannelAccessMembers` run over
 * in-memory tables. Only the Verse row, the viewer's membership and the recipe
 * instance are doubled. Nothing real is read or written.
 *
 * Run: npx vitest run tests/verseB6ChannelAccessMembers.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-access-members.env";
  process.env.SUPABASE_URL = "https://storage.b6-access.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-access-tests-not-a-real-key";
  return { memory: null, failSeats: false, policy: {}, shareFails: false };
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
  fetchVerseById: vi.fn(async () => ({ verse_id: 41, owner_user_id: 7, is_predefined: false, slug: "night-switchboard", ...mocks.policy,
    compiled_payload: { name: "Night Switchboard", manifest: { verseType: "chat_community", recipe: { key: "channel_hub" } } } })),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => (Number(userId) === 21
    ? { verse_id: 41, user_id: 21, subaccount_id: 9121, status: "active", role: "member" } : null)),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => null),
}));

vi.mock("../shareArch/shareService.js", () => ({ requirePublicPreviewVerse: async () => {
  if (mocks.shareFails) throw new Error("isolated public authority unavailable");
} }));
vi.mock("../shareArch/publicOrigin.js", () => ({ publicSiteOrigin: () => "https://rorasocial.example" }));

const { getVerseRecipeStateHandler } = await import("../verseArch/verseService.js");

const OWNER = 7;
// Members: 21 named persona, 22 persona with only display_name, 23 left the
// Verse (inactive seat), 24 purged persona, 25 active seat with no name.
function seed() {
  return {
    verse_channel_access_requests: [
      { id: 501, verse_id: 41, channel_id: 3, user_id: 21, note: "please", status: "pending", requested_at: "2026-10-21T10:00:00Z" },
      { id: 502, verse_id: 41, channel_id: 3, user_id: 23, note: null, status: "denied", requested_at: "2026-10-21T09:00:00Z" },
      { id: 503, verse_id: 41, channel_id: 4, user_id: 25, note: null, status: "pending", requested_at: "2026-10-21T08:00:00Z" },
    ],
    verse_chat_channel_grants: [
      { id: 801, verse_id: 41, channel_id: 3, user_id: 22, granted_by_user_id: OWNER, access_request_id: null, status: "active", created_at: "2026-10-21T11:00:00Z" },
      { id: 802, verse_id: 41, channel_id: 4, user_id: 24, granted_by_user_id: OWNER, access_request_id: null, status: "active", created_at: "2026-10-21T10:30:00Z" },
      { id: 803, verse_id: 41, channel_id: 4, user_id: 23, granted_by_user_id: OWNER, access_request_id: null, status: "active", created_at: "2026-10-21T10:15:00Z" },
    ],
    verse_memberships: [
      { verse_id: 41, user_id: 21, subaccount_id: 9121, status: "active", role: "member" },
      { verse_id: 41, user_id: 22, subaccount_id: 9122, status: "active", role: "member" },
      { verse_id: 41, user_id: 23, subaccount_id: 9123, status: "left", role: "member" },
      { verse_id: 41, user_id: 24, subaccount_id: 9124, status: "active", role: "member" },
      { verse_id: 41, user_id: 25, subaccount_id: 9125, status: "active", role: "member" },
      // Another Verse's seat for member 21 must never be used here.
      { verse_id: 99, user_id: 21, subaccount_id: 9921, status: "active", role: "member" },
    ],
    verse_sub_accounts: [
      { id: 9121, user_id: 21, verse_id: 41, profiledata: { displayName: "Lamplighter", username: "lamp" }, purged_at: null },
      { id: 9122, user_id: 22, verse_id: 41, profiledata: { display_name: "Night Owl" }, purged_at: null },
      { id: 9123, user_id: 23, verse_id: 41, profiledata: { displayName: "Gone Away" }, purged_at: null },
      { id: 9124, user_id: 24, verse_id: 41, profiledata: { displayName: "Purged" }, purged_at: "2026-10-20T00:00:00Z" },
      { id: 9125, user_id: 25, verse_id: 41, profiledata: {}, purged_at: null },
      { id: 9921, user_id: 21, verse_id: 99, profiledata: { displayName: "Other Verse Name" }, purged_at: null },
    ],
    // Main profiles exist but must never be the source of a name here.
    rora: [{ id: 21, username: "main_handle_21", name: "Main Name 21" }, { id: 22, username: "main_handle_22" }],
  };
}

function response() {
  const res = { statusCode: 200, body: undefined, headers: {} };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  res.set = (name, value) => { res.headers[String(name).toLowerCase()] = value; return res; };
  res.setHeader = res.set;
  return res;
}
async function recipeState(userId, { failures = {} } = {}) {
  if (Object.keys(failures).length) mocks.memory = createMemoryTables(seed(), { failures });
  const res = response();
  await getVerseRecipeStateHandler({ user: { id: userId }, params: { id: "41" }, query: {}, headers: {}, get: () => undefined }, res);
  return state(res);
}
// The handler answers `{ recipe_state, traceId }`; tests read the state.
function state(res) {
  return { statusCode: res.statusCode, body: res.body?.recipe_state };
}

beforeEach(() => { mocks.memory = createMemoryTables(seed()); mocks.policy = {}; mocks.shareFails = false; });

describe("S-GRANT-NAME: owner access lists carry the member's Verse persona", () => {
  test("W22 recipe-state exposes the persisted policy to readers and actual-owner capability only", async () => {
    mocks.policy = { allow_image_save: false, content_policy_revision: 1 };
    expect((await recipeState(OWNER)).body.capabilities).toMatchObject({ allowImageSave: false, canManageContentPolicy: true });
    expect((await recipeState(21)).body.capabilities).toMatchObject({ allowImageSave: false, canManageContentPolicy: false });
    mocks.policy.allow_image_save = true;
    expect((await recipeState(21)).body.capabilities.allowImageSave).toBe(true);
  });
  test("each grant names its member by their persona in this Verse; stable shape", async () => {
    const res = await recipeState(OWNER);
    expect(res.statusCode).toBe(200);
    const grants = Object.fromEntries(res.body.channel_grants.map((grant) => [grant.userId, grant]));
    expect(grants[22]).toEqual({ id: "801", channelId: 3, userId: 22, accessRequestId: null, grantedAt: "2026-10-21T11:00:00Z",
      member: { subaccountId: 9122, displayName: "Night Owl" } });
    // Purged persona and a member who left: no name.
    expect(grants[24].member).toBeNull();
    expect(grants[23].member).toBeNull();
  });

  test("each access request names its member the same way; the row is otherwise unchanged", async () => {
    const res = await recipeState(OWNER);
    const requests = Object.fromEntries(res.body.access_requests.map((request) => [request.id, request]));
    expect(requests[501]).toMatchObject({ channel_id: 3, user_id: 21, note: "please", status: "pending",
      member: { subaccountId: 9121, displayName: "Lamplighter" } });
    expect(requests[502].member).toBeNull(); // left the Verse
    expect(requests[503].member).toBeNull(); // active seat, no persona name
  });

  test("never the Main profile and never another Verse's persona", async () => {
    const res = await recipeState(OWNER);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/main_handle_|Main Name|Other Verse Name/);
    expect(res.body.access_requests.find((request) => request.id === 501).member.subaccountId).toBe(9121);
  });

  test("a non-owner sees only their own requests, with no member field and no grants", async () => {
    const res = await recipeState(21);
    expect(res.statusCode).toBe(200);
    expect(res.body.channel_grants).toBeUndefined();
    expect(res.body.access_requests).toHaveLength(1);
    expect(res.body.access_requests[0]).not.toHaveProperty("member");
  });

  test("a failed persona lookup keeps both lists, each member null", async () => {
    const res = await recipeState(OWNER, { failures: { "verse_memberships:select": new Error("isolated seat read failure") } });
    expect(res.statusCode).toBe(200);
    expect(res.body.channel_grants).toHaveLength(3);
    expect(res.body.channel_grants.every((grant) => grant.member === null)).toBe(true);
    expect(res.body.access_requests.every((request) => request.member === null)).toBe(true);
  });

  // S2-14 (iMac #851): an unreadable grant list, a missing table included, is
  // unavailable, never an empty list (until then this test pinned `[]`).
  test("pre-migration: no grants table is channel_grants_available:false (no list, not complete) and requests still carry names", async () => {
    const tables = seed();
    delete tables.verse_chat_channel_grants;
    mocks.memory = createMemoryTables(tables, { failures: { "verse_chat_channel_grants:select": Object.assign(new Error("relation \"public.verse_chat_channel_grants\" does not exist"), { code: "42P01" }) } });
    const res = response();
    await getVerseRecipeStateHandler({ user: { id: OWNER }, params: { id: "41" }, query: {}, headers: {}, get: () => undefined }, res);
    const answer = state(res);
    expect(answer.statusCode).toBe(200);
    expect(answer.body.channel_grants).toBeUndefined();
    expect(answer.body.channel_grants_available).toBe(false);
    expect(answer.body.channel_grants_complete).toBe(false);
    expect(answer.body.access_requests.find((request) => request.id === 501).member).toEqual({ subaccountId: 9121, displayName: "Lamplighter" });
  });

  test("a readable list (S2-14): channel_grants_available:true, complete:true, the grants listed", async () => {
    mocks.memory = createMemoryTables(seed());
    const res = await recipeState(OWNER);
    expect(res.body.channel_grants_available).toBe(true);
    expect(res.body.channel_grants_complete).toBe(true);
    expect(Array.isArray(res.body.channel_grants) && res.body.channel_grants.length > 0).toBe(true);
  });

  test("names are bounded to 96 characters", async () => {
    const tables = seed();
    tables.verse_sub_accounts[1].profiledata = { displayName: "x".repeat(300) };
    mocks.memory = createMemoryTables(tables);
    const res = await recipeState(OWNER);
    expect(res.body.channel_grants.find((grant) => grant.userId === 22).member.displayName).toHaveLength(96);
  });
});


test("W24 recipe-state shares only a public active Verse, for owner and reader", async () => {
  mocks.policy = { visibility: "public", status: "active" };
  expect((await recipeState(OWNER)).body.capabilities.canShare).toBe(true);
  expect((await recipeState(21)).body.capabilities.canShare).toBe(true);
  mocks.policy.visibility = "private";
  expect((await recipeState(OWNER)).body.capabilities.canShare).toBe(false);
  mocks.policy.visibility = "public"; mocks.shareFails = true;
  const failed = await recipeState(21);
  expect(failed.statusCode).toBe(200); expect(failed.body.capabilities.canShare).toBe(false);
});

test('W26 recipe-state room capability follows owner and predefined Aesthetic identity', async () => {
  expect((await recipeState(OWNER)).body.capabilities.canCreateRooms).toBe(true);
  expect((await recipeState(21)).body.capabilities.canCreateRooms).toBe(false);
  mocks.policy = { is_predefined: true, template_key: 'aesthetics' };
  expect((await recipeState(OWNER)).body.capabilities.canCreateRooms).toBe(false);
});
