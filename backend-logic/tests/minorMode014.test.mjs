/**
 * PS-SAFE-API-014 (owner 16-6, 16-7, 16-9): minor mode enforced on the server.
 * The REAL rules module, direct-message policy and profile-share recipient
 * search against memory tables (accounts with birthdays, store signals and a
 * parent's controls); the personalisation and discovery consumers are pinned
 * by their wiring. Fixture accounts only; nothing real is read or written.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/minorMode014.test.mjs
 */
import fs from "node:fs";
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const rules = await import("../roraArch/services/minorModeRules.js");
const { checkDirectMessagePolicy, checkMinorDirectThread, resolveDirectMessagePolicy } = await import("../roraArch/contracts/directMessagePolicy.js");
const { searchProfileShareRecipients } = await import("../roraArch/services/profileShareRecipientsService.js");

// 17 all year (a 1 January birthday), whatever year the suite runs in.
const TEEN_BIRTH = `${new Date().getUTCFullYear() - 17}-01-01`;
const ADULT_BIRTH = "1990-01-01";
const VIEWER = 30, TEEN = 61, TEEN_FRIEND = 62, TEEN_LOOSE = 63, SIGNAL_TEEN = 64, ADULT_OPEN = 65, TEEN_VIEWER = 66, NO_BIRTHDAY = 67, NO_ROW = 999;
const everyone = { privacy: { directMessagePolicy: "everyone" } };

function seed(failures = {}) {
  h.store = createMemoryTables({
    rora: [
      { id: VIEWER, username: "fixture_viewer", birth_date: ADULT_BIRTH },
      { id: TEEN, username: "fixture_m_teen", birth_date: TEEN_BIRTH },
      { id: TEEN_FRIEND, username: "fixture_m_friend", birth_date: TEEN_BIRTH },
      { id: TEEN_LOOSE, username: "fixture_m_loose", birth_date: TEEN_BIRTH },
      { id: SIGNAL_TEEN, username: "fixture_m_signal", birth_date: ADULT_BIRTH },
      { id: ADULT_OPEN, username: "fixture_m_adult", birth_date: ADULT_BIRTH },
      { id: TEEN_VIEWER, username: "fixture_teen_viewer", birth_date: TEEN_BIRTH },
      { id: NO_BIRTHDAY, username: "fixture_m_nobirthday" },
    ],
    // The lowest-age rule: an adult birthday, a store range of 16-17.
    account_age_signals: [{ user_id: SIGNAL_TEEN, platform: "ios", source: "apple_declared_age_range", status: "shared", lower_bound: 16, upper_bound: 17, provenance: "self_declared", consent_status: null }],
    parent_link_controls: [{ teen_user_id: TEEN_LOOSE, settings_locks: { "minorMode.adultDiscovery": true, "minorMode.dmsFromFollowedOnly": false } }],
    rora_main_settings: [TEEN, TEEN_FRIEND, TEEN_LOOSE, SIGNAL_TEEN, ADULT_OPEN, NO_BIRTHDAY].map((id) => ({ user_id: id, settings: everyone })),
    user_profiles: [],
    friends: [TEEN_FRIEND].flatMap((id) => [{ user_id: VIEWER, friend_id: id }, { user_id: id, friend_id: VIEWER }]),
    user_blocks: [], account_deactivation_requests: [],
  }, { rpc: { account_content_hidden_v1: async () => false }, failures });
}
beforeEach(() => seed());

const friendsOnly = resolveDirectMessagePolicy({ policy: "friends", isFriend: false }).reason;
const down = { code: "08006", message: "connection lost" };

// Release 2.2.19 (owner, 14 Nov 2026: "allow taste learning for all accounts"): restated where learning was a minor-mode
// rule. Minor mode keeps its DM, discovery and personalised-ordering rules; learning follows the account's own switches
// at every age, a linked parent may turn it off, and unreadable rules still fail closed (UNREADABLE_RULES).
describe("the rules (pure)", () => {
  test("an adult has no rule; a 16-17, unknown or restricted account has the minor defaults; a parent loosens each one", () => {
    expect(rules.rulesFrom({ band: "adult", minorMode: false, restricted: false })).toBe(rules.ADULT_RULES);
    expect(rules.rulesFrom({ band: "16_17", minorMode: true, restricted: false })).toEqual(rules.MINOR_DEFAULT_RULES);
    expect(rules.rulesFrom({ band: "unknown", minorMode: true })).toEqual(rules.MINOR_DEFAULT_RULES);
    expect(rules.rulesFrom({ band: "adult", minorMode: false, restricted: true })).toEqual(rules.MINOR_DEFAULT_RULES);
    expect(rules.rulesFrom(null)).toEqual(rules.MINOR_DEFAULT_RULES);
    expect(rules.rulesFrom({ minorMode: true }, { "minorMode.dmsFromFollowedOnly": false, "minorMode.adultDiscovery": true,
      "verseSystem.data.allowPersonalization": true, "verseSystem.data.allowTasteLearning": true }))
      .toEqual({ minorMode: true, dmsFromFollowedOnly: false, adultDiscovery: true, personalization: true, tasteLearning: true, cooccurrenceLearning: true });
    // 2.2.19: learning no longer needs a parent's personalisation; a parent can turn it off.
    expect(rules.rulesFrom({ minorMode: true }, {}).tasteLearning).toBe(true);
    expect(rules.rulesFrom({ minorMode: true }, { "verseSystem.data.allowTasteLearning": false, "verseSystem.data.allowCooccurrenceLearning": false }))
      .toMatchObject({ tasteLearning: false, cooccurrenceLearning: false, personalization: false });
    expect(rules.UNREADABLE_RULES).toMatchObject({ minorMode: true, personalization: false, tasteLearning: false, cooccurrenceLearning: false });
  });
  test("clampSettings narrows everyone to friends and keeps the person's learning switches; ordering is clamped apart; an adult's document is untouched", () => {
    const doc = { privacy: { directMessagePolicy: "everyone", showOnlineStatus: true }, verseSystem: { data: { allowPersonalization: true, allowTasteLearning: true, allowCooccurrenceLearning: true }, recommendations: { enabled: true } } };
    const clamped = rules.clampSettings(doc, rules.MINOR_DEFAULT_RULES);
    expect(clamped.privacy).toEqual({ directMessagePolicy: "friends", showOnlineStatus: true });
    expect(clamped.verseSystem).toEqual(doc.verseSystem);
    // Personalised ordering (Verse Hub ranking) stays off for minor mode, whatever the switches say.
    expect(rules.clampForOrdering(doc, rules.MINOR_DEFAULT_RULES).verseSystem).toEqual({ data: { allowPersonalization: false, allowTasteLearning: false, allowCooccurrenceLearning: false }, recommendations: { enabled: true } });
    // Unreadable rules (and a parent's off) switch learning off.
    expect(rules.clampSettings(doc, rules.UNREADABLE_RULES).verseSystem.data).toEqual({ allowPersonalization: true, allowTasteLearning: false, allowCooccurrenceLearning: false });
    expect(doc.privacy.directMessagePolicy).toBe("everyone");
    expect(rules.clampSettings(doc, rules.ADULT_RULES)).toBe(doc);
    expect(rules.clampSettings({ privacy: { directMessagePolicy: "none" } }, rules.MINOR_DEFAULT_RULES).privacy.directMessagePolicy).toBe("none");
  });
  test("the limits and the 409: a minor's own patch can't loosen a rule; a parent-set path is the parent's", () => {
    expect(rules.settingLimits(rules.ADULT_RULES)).toEqual({});
    // 2.2.19: only the DM audience is limited; the Data & Learning switches are the person's own.
    expect(rules.settingLimits(rules.MINOR_DEFAULT_RULES)).toEqual({ "privacy.directMessagePolicy": ["friends", "none"] });
    expect(rules.minorModeRefusal({ verseSystem: { data: { allowPersonalization: true, allowTasteLearning: true } } }, rules.MINOR_DEFAULT_RULES)).toBeNull();
    expect(rules.minorModeRefusal({ privacy: { directMessagePolicy: "Everyone" } }, rules.MINOR_DEFAULT_RULES))
      .toMatchObject({ ok: false, code: "setting_limited_by_minor_mode", key: "privacy.directMessagePolicy", allowed: ["friends", "none"] });
    expect(rules.minorModeRefusal({ privacy: { directMessagePolicy: "none" }, verseSystem: { data: { allowPersonalization: false } } }, rules.MINOR_DEFAULT_RULES)).toBeNull();
    expect(rules.minorModeRefusal({ verseSystem: { data: { allowTasteLearning: true } } }, rules.MINOR_DEFAULT_RULES, { "verseSystem.data.allowTasteLearning": true })).toBeNull();
    expect(rules.minorModeRefusal({ privacy: { directMessagePolicy: "everyone" } }, rules.ADULT_RULES)).toBeNull();
  });
  test("the Verse feed: 'for you' serves latest without personalisation; a chosen aesthetic, a search or 'more like this' stays", () => {
    expect(rules.feedModeFor("for_you", rules.MINOR_DEFAULT_RULES)).toEqual({ mode: "latest", personalizationOff: true });
    expect(rules.feedModeFor("for_you", undefined)).toEqual({ mode: "latest", personalizationOff: true });
    expect(rules.feedModeFor("for_you", rules.ADULT_RULES)).toEqual({ mode: "for_you", personalizationOff: false });
    for (const mode of ["aesthetic", "search", "related", "latest"]) expect(rules.feedModeFor(mode, rules.MINOR_DEFAULT_RULES).mode).toBe(mode);
  });
});

describe("one account's rules from the database (birthday, store signal, parent)", () => {
  test("16-17 by birthday, by store signal (lowest-age rule) and an unknown age are minor mode; an adult is not; a parent's loosening applies", async () => {
    expect(await rules.minorModeFor(TEEN)).toEqual(rules.MINOR_DEFAULT_RULES);
    expect(await rules.minorModeFor(SIGNAL_TEEN)).toEqual(rules.MINOR_DEFAULT_RULES);
    expect(await rules.minorModeFor(NO_BIRTHDAY)).toEqual(rules.MINOR_DEFAULT_RULES);
    expect(await rules.minorModeFor(ADULT_OPEN)).toBe(rules.ADULT_RULES);
    expect(await rules.minorModeFor(TEEN_LOOSE)).toMatchObject({ minorMode: true, dmsFromFollowedOnly: false, adultDiscovery: true, personalization: false });
  });
  test("unreadable: minorModeFor throws; minorModeOrDefault answers the fail-closed rules (never the adult answer)", async () => {
    seed({ rora: down });
    await expect(rules.minorModeFor(ADULT_OPEN)).rejects.toMatchObject({ code: "age_status_unavailable" });
    expect(await rules.minorModeOrDefault(ADULT_OPEN)).toBe(rules.UNREADABLE_RULES);
    seed({ parent_link_controls: down });
    await expect(rules.minorModeFor(TEEN)).rejects.toBeTruthy();
  });
});

describe("16-6 direct messages: only from friends, enforced whatever the teen's own setting says", () => {
  test("a new conversation: a stranger is refused with the ordinary friends-only answer; a friend, a parent-loosened teen and an adult accept", async () => {
    expect(await checkDirectMessagePolicy(TEEN, VIEWER)).toEqual({ allowed: false, reason: friendsOnly, policy: "friends" });
    expect(await checkDirectMessagePolicy(SIGNAL_TEEN, VIEWER)).toMatchObject({ allowed: false, policy: "friends" });
    expect(await checkDirectMessagePolicy(NO_BIRTHDAY, VIEWER)).toMatchObject({ allowed: false, policy: "friends" });
    expect(await checkDirectMessagePolicy(TEEN_FRIEND, VIEWER)).toMatchObject({ allowed: true });
    expect(await checkDirectMessagePolicy(TEEN_LOOSE, VIEWER)).toMatchObject({ allowed: true, policy: "everyone" });
    expect(await checkDirectMessagePolicy(ADULT_OPEN, VIEWER)).toMatchObject({ allowed: true, policy: "everyone" });
  });
  test("an existing direct thread toward a minor-mode account: only its friends may keep writing; toward an adult, anyone", async () => {
    expect(await checkMinorDirectThread(TEEN, VIEWER)).toEqual({ allowed: false, reason: friendsOnly, policy: "friends" });
    expect(await checkMinorDirectThread(TEEN_FRIEND, VIEWER)).toMatchObject({ allowed: true });
    expect(await checkMinorDirectThread(TEEN_LOOSE, VIEWER)).toMatchObject({ allowed: true });
    expect(await checkMinorDirectThread(ADULT_OPEN, VIEWER)).toMatchObject({ allowed: true, policy: "open" });
    // v2 (owner 31 Oct 2026): both directions. The teen writing to an account it doesn't follow (Main: a
    // non-friend) is refused with its own answer; to its friend it may write.
    expect(await checkMinorDirectThread(VIEWER, TEEN)).toEqual({ allowed: false, reason: "You can only message your friends.", policy: "friends" });
    expect(await checkMinorDirectThread(VIEWER, TEEN_FRIEND)).toMatchObject({ allowed: true });
  });
  test("rules that can't be read deny (both checks), never open the conversation", async () => {
    seed({ account_age_signals: down });
    expect(await checkDirectMessagePolicy(TEEN, VIEWER)).toMatchObject({ allowed: false, policy: "unavailable" });
    expect(await checkMinorDirectThread(ADULT_OPEN, VIEWER)).toMatchObject({ allowed: false, policy: "unavailable" });
  });
});

describe("16-9 kept out of adult discovery", () => {
  const all = [TEEN, TEEN_FRIEND, TEEN_LOOSE, SIGNAL_TEEN, ADULT_OPEN, TEEN_VIEWER, NO_BIRTHDAY, NO_ROW];
  test("an adult viewer: every minor-mode account is hidden except a friend or a parent-allowed one; an account without a row is hidden", async () => {
    const hidden = await rules.hiddenFromViewer(VIEWER, all);
    expect([...hidden].sort((a, b) => a - b)).toEqual([TEEN, SIGNAL_TEEN, TEEN_VIEWER, NO_BIRTHDAY, NO_ROW].sort((a, b) => a - b));
  });
  test("a 16-17 viewer sees other 16-17 accounts; a viewer of unknown age does not", async () => {
    expect((await rules.hiddenFromViewer(TEEN_VIEWER, all)).size).toBe(0);
    expect((await rules.hiddenFromViewer(NO_BIRTHDAY, [TEEN])).has(TEEN)).toBe(true);
  });
  test("the profile-share recipient search drops hidden accounts; unreadable rules answer 503, never the unfiltered list", async () => {
    const app = express();
    app.use((req, _res, next) => { req.session = { user: { id: VIEWER } }; next(); });
    app.get("/r", searchProfileShareRecipients);
    const ok = await request(app).get("/r?q=fixture_m");
    expect(ok.status).toBe(200);
    expect(ok.body.users.map((u) => u.userId).sort((a, b) => a - b)).toEqual([TEEN_FRIEND, TEEN_LOOSE, ADULT_OPEN].sort((a, b) => a - b));
    seed({ account_age_signals: down });
    const failed = await request(app).get("/r?q=fixture_m");
    expect([failed.status, failed.body.users]).toEqual([503, undefined]);
  });
});

describe("the consumers are wired to the rules (source)", () => {
  const src = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  test.each([
    ["Main DMs, existing thread, after the receipt", "roraArch/services/messagingService.js", /const previous = await readOperationResult\(operation\);[\s\S]{0,1000}checkMinorDirectThread\(dmCounterpartId, userId\)/],
    ["people search", "roraArch/services/identityService.js", /hiddenFromViewer\(viewerId, visibleCandidates\.map/],
    ["Verse Hub recommendations: personalisation", "roraArch/services/recommendationService.js", /clampForOrdering\(\(await loadUserSettings\(userId\)\)\.settings, await minorModeOrDefault\(userId\)\)/],
    ["Verse Hub recommendations: minor-owned Verses", "roraArch/services/recommendationV2Service.js", /discoverableFleetRows = hiddenOwners \? safeFleetRows\.filter/],
    ["Verse Hub learning", "roraArch/services/verseEventService.js", /minorModeOrDefault\(userId\)\)\.tasteLearning\) allowPersonalization = false/],
    // 2.2.19: the ordering gate reads the minor-mode rule AND the account's own switches (personalOrdering.js).
    ["Verse feed 'for you'", "verseArch/verseService.js", /if \(selection\.mode === "for_you"\) \{\s*const ordering = await personalOrderingFor\(ctx\.userId\);\s*const served = feedModeFor\(selection\.mode, \{ personalization: ordering\.personalization \}\)/],
    ["the ordering gate reads the minor-mode rule first", "roraArch/services/personalOrdering.js", /const r = rules \|\| await minorModeOrDefault\(userId\);\s*if \(!r\?\.personalization\) return \{ personalization: false, reason: ORDERING_OFF\.MINOR_MODE \};/],
    ["Verse taste learning from interactions", "verseArch/verseService.js", /tasteLearning\) return \{ ok: false, reason: "learning_off_by_parent_or_unreadable" \}/],
    ["Verse taste learning from feed events", "verseArch/verseService.js", /tasteLearning\) \{\s*return res\.json\(\{ ok: true, traceId, tasteUpdated: false \}\);/],
    ["Verse taste learning from search", "verseArch/verseService.js", /const learnTaste = \(await minorModeOrDefault\(userId\)\)\.tasteLearning;[\s\S]{0,2500}if \(queryEmb && learnTaste\)/],
    ["Aesthetic discovery suggestions", "verseArch/verseService.js", /const personalized = \(await personalOrderingFor\(userId\)\)\.personalization;/],
    ["Aesthetic explore taste row", "verseArch/verseService.js", /const explorePersonalized = \(await personalOrderingFor\(userId\)\)\.personalization;/],
    ["settings save", "roraArch/services/settingsService.js", /minorModeRefusal\(fullPatch, await minorModeFor\(userId\), parentLocks\)/],
    ["Verse settings save (parent locks too)", "roraArch/services/verseRootSettingsService.js", /lockRefusal\(patch, parentLocks\)[\s\S]{0,200}minorModeRefusal\(patch, await minorModeFor\(userId\), parentLocks\)/],
  ])("%s", (_name, file, pattern) => {
    expect(src(file)).toMatch(pattern);
  });
});
