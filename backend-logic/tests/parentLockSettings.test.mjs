/**
 * PS-AGE-API-904: the teen's own settings save honours a linked parent's
 * locks (the REAL settingsService.updateSettings and parentLockReads; the
 * settings and identity models and the database are doubles).
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/parentLockSettings.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

// birth: the account's birthday (PS-SAFE-API-014 reads its age): a 16-17 account by default.
const TEEN_BIRTH = `${new Date().getUTCFullYear() - 17}-01-01`; // 17 all year
const mocks = vi.hoisted(() => ({ locks: null, lockError: null, saved: [], birth: null, row: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (table) => {
  const q = { select: () => q, eq: () => q, maybeSingle: async () => (table === "parent_link_controls"
    ? (mocks.lockError ? { data: null, error: mocks.lockError } : { data: mocks.locks ? { settings_locks: mocks.locks } : null, error: null })
    : table === "rora" ? { data: { birth_date: mocks.birth }, error: null } : { data: null, error: null }) };
  return q;
}, rpc: async () => ({ data: null, error: null }) } }));
vi.mock("../roraArch/models/settingsModel.js", () => ({
  getSettingsRow: vi.fn(async () => mocks.row),
  saveSettingsChoices: vi.fn(async (userId, settings) => { mocks.saved.push(settings); return { userId, settings, updatedAt: "2026-10-30T00:00:00Z", source: "db" }; }),
}));
vi.mock("../roraArch/models/identityModel.js", () => ({ findUserById: vi.fn(async () => ({ id: 1, username: "sweep_teen", name: "Sweep" })), updateDisplayName: vi.fn() }));
vi.mock("../roraArch/services/recommendationService.js", () => ({ invalidateSnapshotCache: vi.fn() }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../roraArch/models/verseHubModel.js", async (importOriginal) => ({ ...(await importOriginal()), getJoinedVerseSubaccounts: vi.fn(async () => []) }));

const { updateSettings, getSettings } = await import("../roraArch/services/settingsService.js");
const { getVerseRootSettings, patchVerseRootSettings } = await import("../roraArch/services/verseRootSettingsService.js");
const res = () => ({ statusCode: 200, status(s) { this.statusCode = s; return this; }, json(b) { this.body = b; return this; } });
const req = (body) => ({ user: { id: 1, username: "sweep_teen", name: "Sweep" }, session: { user: { id: 1, username: "sweep_teen", name: "Sweep" } }, body, get: () => undefined });

beforeEach(() => { mocks.locks = null; mocks.lockError = null; mocks.saved.length = 0; mocks.birth = TEEN_BIRTH; mocks.row = null; });

describe("the teen's settings save under a parent's locks", () => {
  test("a change to a locked key is refused 409 setting_locked_by_parent and nothing is saved", async () => {
    mocks.locks = { "privacy.directMessagePolicy": "friends" };
    const r = res();
    await updateSettings(req({ privacy: { directMessagePolicy: "everyone" } }), r);
    expect([r.statusCode, r.body.code, r.body.key, r.body.lockedTo]).toEqual([409, "setting_locked_by_parent", "privacy.directMessagePolicy", "friends"]);
    expect(mocks.saved).toHaveLength(0);
  });
  test("any other change saves, and the saved document carries the parent's values (a loosened one too); minor-mode rules are not settings", async () => {
    mocks.locks = { "privacy.directMessagePolicy": "everyone", "privacy.profileVisibility": "private", "verseSystem.data.allowPersonalization": true, "minorMode.adultDiscovery": true };
    const r = res();
    await updateSettings(req({ privacy: { showOnlineStatus: false } }), r);
    expect(r.statusCode).toBe(200);
    expect(mocks.saved.at(-1).privacy).toMatchObject({ showOnlineStatus: false, directMessagePolicy: "everyone", profileVisibility: "private" });
    expect(mocks.saved.at(-1).verseSystem.data.allowPersonalization).toBe(true);
    expect(mocks.saved.at(-1).minorMode).toBeUndefined();
  });
  test("no link, adult account: nothing changes", async () => {
    mocks.birth = "1990-01-01";
    const r = res();
    await updateSettings(req({ privacy: { directMessagePolicy: "everyone" } }), r);
    expect(r.statusCode).toBe(200);
    expect(mocks.saved.at(-1).privacy.directMessagePolicy).toBe("everyone");
  });
  test("no link, 16-17 account: its own patch cannot widen DMs or turn personalisation on (409 setting_limited_by_minor_mode, PS-SAFE-API-014)", async () => {
    for (const patch of [{ privacy: { directMessagePolicy: "everyone" } }, { privacy: { showOnlineStatus: false }, verseSystem: { data: { allowPersonalization: true } } }]) {
      const r = res();
      await updateSettings(req(patch), r);
      expect([r.statusCode, r.body.code]).toEqual([409, "setting_limited_by_minor_mode"]);
    }
    expect(mocks.saved).toHaveLength(0);
    const r = res();
    await updateSettings(req({ privacy: { directMessagePolicy: "none" } }), r);
    expect(r.statusCode).toBe(200);
  });
  test("a parent who loosened the DM rule lets the teen choose everyone", async () => {
    mocks.locks = { "minorMode.dmsFromFollowedOnly": false };
    const r = res();
    await updateSettings(req({ privacy: { directMessagePolicy: "everyone" } }), r);
    expect(r.statusCode).toBe(200);
  });
  test("the locks can't be read: nothing is saved (500), never a save that skips them", async () => {
    mocks.lockError = { code: "08006", message: "down" };
    const r = res();
    await updateSettings(req({ privacy: { directMessagePolicy: "everyone" } }), r);
    expect(r.statusCode).toBe(500);
    expect(mocks.saved).toHaveLength(0);
  });
});

describe("PS-SAFE-API-014: the settings reads show what the server enforces", () => {
  const stored = { settings_version: 99, privacy: { directMessagePolicy: "everyone" }, verseSystem: { data: { allowPersonalization: true, allowTasteLearning: true } } };
  test("a 16-17 account: everyone reads friends, personalisation reads off, and meta.minorMode lists what it may choose", async () => {
    mocks.row = { settings: stored, updatedAt: "2026-10-30T00:00:00Z", source: "db" };
    const r = res();
    await getSettings(req(), r);
    expect(r.statusCode).toBe(200);
    expect(r.body.settings.privacy.directMessagePolicy).toBe("friends");
    expect(r.body.settings.verseSystem.data).toMatchObject({ allowPersonalization: false, allowTasteLearning: false });
    expect(r.body.meta.minorMode).toEqual({ active: true, adultDiscovery: false, limits: {
      "privacy.directMessagePolicy": ["friends", "none"], "verseSystem.data.allowPersonalization": [false],
      "verseSystem.data.allowTasteLearning": [false], "verseSystem.data.allowCooccurrenceLearning": [false] } });
  });
  test("an adult account: the stored values, and minor mode inactive", async () => {
    mocks.birth = "1990-01-01";
    mocks.row = { settings: stored, updatedAt: "2026-10-30T00:00:00Z", source: "db" };
    const r = res();
    await getSettings(req(), r);
    expect(r.body.settings.privacy.directMessagePolicy).toBe("everyone");
    expect(r.body.meta.minorMode).toEqual({ active: false, adultDiscovery: true, limits: {} });
  });
  test("the Verse settings read clamps the same way; its save refuses a minor's own loosening and a parent-set value (904 gap closed)", async () => {
    mocks.row = { settings: stored, updatedAt: "2026-10-30T00:00:00Z", source: "db" };
    let r = res();
    await getVerseRootSettings(req(), r);
    expect(r.body.verseSystem.data).toMatchObject({ allowPersonalization: false, allowTasteLearning: false });
    expect(r.body.meta.minorMode.active).toBe(true);
    r = res();
    await patchVerseRootSettings(req({ verseSystem: { data: { allowPersonalization: true } } }), r);
    expect([r.statusCode, r.body.code]).toEqual([409, "setting_limited_by_minor_mode"]);
    mocks.locks = { "verseSystem.data.allowPersonalization": false };
    r = res();
    await patchVerseRootSettings(req({ verseSystem: { data: { allowPersonalization: true } } }), r);
    expect([r.statusCode, r.body.code]).toEqual([409, "setting_locked_by_parent"]);
    expect(mocks.saved).toHaveLength(0);
    // A parent who allowed personalisation: the teen may turn it on, and the save carries the parent's values.
    mocks.locks = { "verseSystem.data.allowPersonalization": true, "privacy.profileVisibility": "private" };
    r = res();
    await patchVerseRootSettings(req({ verseSystem: { data: { allowPersonalization: true } } }), r);
    expect(r.statusCode).toBe(200);
    expect(mocks.saved.at(-1).privacy.profileVisibility).toBe("private");
  });
});
