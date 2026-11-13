/**
 * PS-SAFE-API-014 v2 (owner decision 31 Oct 2026, 16-6): direct messages for a minor-mode account only with
 * accounts the TEEN follows, both directions, new and existing threads. In a Verse the teen's persona must follow
 * the other persona (a Main friendship plays no part); Rora Main has no follow, so its friend connection stands in.
 * Blocks are separate (contactBoundary.assertContactPersonas / blockModel) and run first in every caller.
 * The REAL rules module, direct-message policy and Verse contact boundary over memory tables. Fixtures only.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/minorModeFollowRule.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { checkDirectMessagePolicy, checkMinorDirectThread, checkMinorFollowRule, cachedMinorModeFor } = await import("../roraArch/contracts/directMessagePolicy.js");
const { assertDirectMessagePersonas } = await import("../roraArch/services/contactBoundary.js");

const TEEN_BIRTH = `${new Date().getUTCFullYear() - 17}-01-01`;
const ADULT_BIRTH = "1990-01-01";
// Accounts
const ADULT = 30, TEEN = 61, FRIEND = 62, LOOSE = 63, TEEN2 = 64, STRANGER = 65, ADULT_FRIENDS_ONLY = 66, CLOSED = 67;
// Their personas in one Verse
const P = { [ADULT]: 300, [TEEN]: 610, [FRIEND]: 620, [LOOSE]: 630, [TEEN2]: 640, [STRANGER]: 650, [ADULT_FRIENDS_ONLY]: 660, [CLOSED]: 670 };
const setting = (directMessagePolicy) => ({ privacy: { directMessagePolicy } });
const persona = (user, following = [], extra = {}) => ({ id: P[user], user_id: user, versetype: "aesthetics", acc_settings: { following: following.map((u) => String(P[u])), ...extra } });

function seed(failures = {}) {
  h.store = createMemoryTables({
    rora: [
      { id: ADULT, username: "fixture_f_adult", birth_date: ADULT_BIRTH },
      { id: TEEN, username: "fixture_f_teen", birth_date: TEEN_BIRTH },
      { id: FRIEND, username: "fixture_f_friend", birth_date: ADULT_BIRTH },
      { id: LOOSE, username: "fixture_f_loose", birth_date: TEEN_BIRTH },
      { id: TEEN2, username: "fixture_f_teen2", birth_date: TEEN_BIRTH },
      { id: STRANGER, username: "fixture_f_stranger", birth_date: ADULT_BIRTH },
      { id: ADULT_FRIENDS_ONLY, username: "fixture_f_adult_friends", birth_date: ADULT_BIRTH },
      { id: CLOSED, username: "fixture_f_closed", birth_date: ADULT_BIRTH },
    ],
    account_age_signals: [],
    parent_link_controls: [{ teen_user_id: LOOSE, settings_locks: { "minorMode.dmsFromFollowedOnly": false } }],
    // The teens keep the 16-6 default 'friends' (agePrivacyDefaults); the adults are open, except two.
    rora_main_settings: [
      ...[TEEN, LOOSE, TEEN2].map((user_id) => ({ user_id, settings: setting("friends") })),
      ...[ADULT, FRIEND, STRANGER].map((user_id) => ({ user_id, settings: setting("everyone") })),
      { user_id: ADULT_FRIENDS_ONLY, settings: setting("friends") }, { user_id: CLOSED, settings: setting("none") },
    ],
    friends: [[TEEN, FRIEND], [LOOSE, FRIEND]].flatMap(([a, b]) => [{ user_id: a, friend_id: b }, { user_id: b, friend_id: a }]),
    verse_sub_accounts: [
      // The teen's persona follows the adult, the second teen and the friends-only adult; its request to the
      // stranger is still pending. The Main friend's persona follows the teen, not the other way round.
      persona(TEEN, [ADULT, TEEN2, ADULT_FRIENDS_ONLY, CLOSED], { follow_requests_sent: [String(P[STRANGER])] }),
      persona(ADULT), persona(FRIEND, [TEEN]), persona(LOOSE), persona(TEEN2, [TEEN]), persona(STRANGER, [TEEN]),
      persona(ADULT_FRIENDS_ONLY), persona(CLOSED),
    ],
  }, { failures });
}
beforeEach(() => seed());

const FRIENDS_ONLY = { allowed: false, reason: "This person only accepts messages from friends.", policy: "friends" };
const OWN_MAIN = { allowed: false, reason: "You can only message your friends.", policy: "friends" };
const verseDm = (actor, other) => assertDirectMessagePersonas(actor, [P[actor], P[other]]);
const down = { code: "08006", message: "connection lost" };

describe("Rora Main (no follow relationship: the friend connection the teen chose stands in)", () => {
  test("new conversation, both directions: toward the teen the ordinary friends-only answer; the teen's own answer names its rule", async () => {
    expect(await checkDirectMessagePolicy(TEEN, STRANGER)).toEqual(FRIENDS_ONLY);
    expect(await checkDirectMessagePolicy(STRANGER, TEEN)).toEqual(OWN_MAIN);
    expect(await checkDirectMessagePolicy(TEEN, FRIEND)).toMatchObject({ allowed: true });
    expect(await checkDirectMessagePolicy(FRIEND, TEEN)).toMatchObject({ allowed: true, policy: "everyone" });
    expect(JSON.stringify(await checkDirectMessagePolicy(TEEN, STRANGER))).not.toMatch(/\b(minor|age|under|18|teen)\b/i);
  });
  test("existing thread, both directions (checked after the operation receipt by messagingService)", async () => {
    expect(await checkMinorDirectThread(TEEN, STRANGER)).toEqual(FRIENDS_ONLY);
    expect(await checkMinorDirectThread(STRANGER, TEEN)).toEqual(OWN_MAIN);
    expect(await checkMinorDirectThread(FRIEND, TEEN)).toEqual({ allowed: true, reason: null, policy: "open" });
    expect(await checkMinorDirectThread(STRANGER, ADULT)).toMatchObject({ allowed: true, policy: "open" });
  });
  test("a parent who loosened the rule lifts it (the teen's own setting still decides who may write to it); 'none' stays 'none'", async () => {
    expect(await checkDirectMessagePolicy(STRANGER, LOOSE)).toMatchObject({ allowed: true });
    expect(await checkMinorDirectThread(STRANGER, LOOSE)).toMatchObject({ allowed: true });
    expect(await checkDirectMessagePolicy(LOOSE, STRANGER)).toEqual(FRIENDS_ONLY);
    expect(await checkDirectMessagePolicy(CLOSED, TEEN)).toMatchObject({ allowed: false, policy: "none" });
  });
});

describe("a Verse: the teen's persona must follow the other persona, not a Main friendship", () => {
  test("toward the teen: a persona it follows may write although they are not Main friends and its Main setting is 'friends'", async () => {
    await expect(verseDm(ADULT, TEEN)).resolves.toBeUndefined();
    await expect(verseDm(TEEN2, TEEN)).resolves.toBeUndefined();
  });
  test("toward the teen: its Main friend whose persona it doesn't follow is refused; a pending follow request doesn't count", async () => {
    await expect(verseDm(FRIEND, TEEN)).rejects.toMatchObject({ code: "dm_policy_blocked", status: 403 });
    await expect(verseDm(STRANGER, TEEN)).rejects.toMatchObject({ code: "dm_policy_blocked", status: 403 });
  });
  test("the teen writing: only to personas it follows; the other account's own setting still applies", async () => {
    await expect(verseDm(TEEN, ADULT)).resolves.toBeUndefined();
    await expect(verseDm(TEEN, STRANGER)).rejects.toMatchObject({ code: "dm_policy_blocked" });
    await expect(verseDm(TEEN, FRIEND)).rejects.toMatchObject({ code: "dm_policy_blocked" });
    // Release 2.2.17 (owner item 7): the adult chose 'friends' for itself, and in a Verse the teen's follow of it is
    // that connection (before 2.2.17 a Main friendship was required, so this was refused). 'none' still refuses.
    await expect(verseDm(TEEN, ADULT_FRIENDS_ONLY)).resolves.toBeUndefined();
    await expect(verseDm(TEEN, CLOSED)).rejects.toMatchObject({ code: "dm_policy_blocked" });
  });
  test("the answers: toward the teen the ordinary Verse refusal, the teen's own names its rule; the route answers 'Contact is unavailable' for both", async () => {
    const row = (u) => h.store.tables.verse_sub_accounts.find((r) => r.user_id === u);
    const party = (u) => ({ userId: u, ref: row(u) });
    expect(await checkDirectMessagePolicy(TEEN, STRANGER, { scope: "verse", requester: party(STRANGER), other: party(TEEN) }))
      .toEqual({ allowed: false, reason: "This person isn't accepting new messages.", policy: "none" });
    expect(await checkDirectMessagePolicy(STRANGER, TEEN, { scope: "verse", requester: party(TEEN), other: party(STRANGER) }))
      .toEqual({ allowed: false, reason: "You can only message people you follow.", policy: "following" });
  });
  test("adults are unaffected; a parent-loosened teen follows the ordinary rules", async () => {
    await expect(verseDm(STRANGER, ADULT)).resolves.toBeUndefined();
    await expect(verseDm(LOOSE, STRANGER)).resolves.toBeUndefined();
    // The loosened teen's own 'friends' setting still asks for a Main friend when someone writes to it.
    await expect(verseDm(STRANGER, LOOSE)).rejects.toMatchObject({ code: "dm_policy_blocked" });
  });
  test("a stored acc_settings string is read; an unreadable one follows nobody", async () => {
    const row = h.store.tables.verse_sub_accounts.find((r) => r.user_id === TEEN);
    row.acc_settings = JSON.stringify({ following: [String(P[ADULT])] });
    await expect(verseDm(ADULT, TEEN)).resolves.toBeUndefined();
    row.acc_settings = "{not json";
    await expect(verseDm(ADULT, TEEN)).rejects.toMatchObject({ code: "dm_policy_blocked" });
  });
});

describe("fails closed", () => {
  test("rules that can't be read deny everywhere, adults included; a missing persona denies", async () => {
    seed({ account_age_signals: down });
    expect(await checkDirectMessagePolicy(STRANGER, ADULT)).toMatchObject({ allowed: false, policy: "unavailable" });
    expect(await checkMinorDirectThread(STRANGER, ADULT)).toMatchObject({ allowed: false, policy: "unavailable" });
    await expect(verseDm(ADULT, TEEN)).rejects.toMatchObject({ code: "dm_policy_blocked" });
    seed();
    await expect(assertDirectMessagePersonas(ADULT, [P[ADULT], 999])).rejects.toMatchObject({ code: "contact_authority_unavailable", status: 503 });
    expect(await checkMinorFollowRule(TEEN, "x")).toMatchObject({ allowed: false, policy: "unavailable" });
  });
  test("one rules read per account across a request; a failed read is not remembered", async () => {
    let reads = 0, fail = true;
    const rulesFor = cachedMinorModeFor(async () => { reads += 1; if (fail) throw new Error("down"); return { dmsFromFollowedOnly: false }; });
    await expect(rulesFor(1)).rejects.toThrow();
    fail = false;
    await rulesFor(1); await rulesFor(1); await rulesFor("1");
    expect(reads).toBe(2);
  });
});

// Release 2.2.17 (owner item 7): "Message" from an Aesthetic profile after following someone. Before: an adult whose
// Main audience is 'friends' (or who has no settings row, which reads as 'friends') was reachable in a Verse only by a
// Main friend, so a Verse follow never allowed a DM (403 dm_policy_blocked). After: a persona may message a persona it
// follows, or one that follows it, or a Main friend; blocks, 'none', the Verse's own allowDMs and every minor-mode rule
// are unchanged.
describe("2.2.17 item 7: a Verse follow, in either direction, meets an adult's 'friends' audience", () => {
  const A = 81, B = 82, C = 83, T = 84, U = 85;
  const ids = { [A]: 810, [B]: 820, [C]: 830, [T]: 840, [U]: 850 };
  const row = (user, following = []) => ({ id: ids[user], user_id: user, versetype: "aesthetics", acc_settings: { following: following.map((u) => String(ids[u])) } });
  const dm = (actor, other) => assertDirectMessagePersonas(actor, [ids[actor], ids[other]]);
  beforeEach(() => {
    h.store = createMemoryTables({
      rora: [
        { id: A, username: "fixture_i7_a", birth_date: ADULT_BIRTH }, { id: B, username: "fixture_i7_b", birth_date: ADULT_BIRTH },
        { id: C, username: "fixture_i7_c", birth_date: ADULT_BIRTH }, { id: T, username: "fixture_i7_teen", birth_date: TEEN_BIRTH },
        { id: U, username: "fixture_i7_unknown_age" },
      ],
      account_age_signals: [], parent_link_controls: [],
      // B has no settings row (reads as 'friends', the new-account case); C chose 'none'; the teen keeps 'friends'.
      rora_main_settings: [{ user_id: C, settings: setting("none") }, { user_id: T, settings: setting("friends") }, { user_id: U, settings: setting("friends") }],
      friends: [],
      verse_sub_accounts: [row(A, [B, C, T, U]), row(B), row(C, [A]), row(T), row(U)],
    });
  });
  test("A follows B (B has no settings row): before refused, now allowed; and B may answer A (A follows B)", async () => {
    await expect(dm(A, B)).resolves.toBeUndefined();
    await expect(dm(B, A)).resolves.toBeUndefined();
  });
  test("no follow either way and no Main friendship: still refused, with a reason that names the connection", async () => {
    h.store.tables.verse_sub_accounts.find((r) => r.user_id === A).acc_settings.following = [];
    await expect(dm(A, B)).rejects.toMatchObject({ code: "dm_policy_blocked", status: 403,
      message: "This person only accepts messages from people they follow, people who follow them, or friends." });
  });
  test("a Main friendship still counts without a follow", async () => {
    h.store.tables.verse_sub_accounts.find((r) => r.user_id === A).acc_settings.following = [];
    h.store.tables.friends.push({ user_id: B, friend_id: A }, { user_id: A, friend_id: B });
    await expect(dm(A, B)).resolves.toBeUndefined();
  });
  test("'none' still refuses, follow or not (C follows A and A follows C)", async () => {
    await expect(dm(A, C)).rejects.toMatchObject({ code: "dm_policy_blocked" });
  });
  test("minor safety unchanged: an adult who follows a minor-mode account (16-17, or age unknown) is refused until it follows back", async () => {
    await expect(dm(A, T)).rejects.toMatchObject({ code: "dm_policy_blocked" });
    await expect(dm(A, U)).rejects.toMatchObject({ code: "dm_policy_blocked" });
    h.store.tables.verse_sub_accounts.find((r) => r.user_id === T).acc_settings.following = [String(ids[A])];
    await expect(dm(A, T)).resolves.toBeUndefined();
    // The teen writing to an adult it doesn't follow is refused, although the adult follows the teen.
    h.store.tables.verse_sub_accounts.find((r) => r.user_id === T).acc_settings.following = [];
    await expect(dm(T, A)).rejects.toMatchObject({ code: "dm_policy_blocked", message: "You can only message people you follow." });
  });
});
