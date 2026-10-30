/**
 * PS-AGE-API-904: the teen's own settings save honours a linked parent's
 * locks (the REAL settingsService.updateSettings and parentLockReads; the
 * settings and identity models and the database are doubles).
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/parentLockSettings.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ locks: null, lockError: null, saved: [] }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (table) => {
  const q = { select: () => q, eq: () => q, maybeSingle: async () => (table === "parent_link_controls"
    ? (mocks.lockError ? { data: null, error: mocks.lockError } : { data: mocks.locks ? { settings_locks: mocks.locks } : null, error: null })
    : { data: null, error: null }) };
  return q;
}, rpc: async () => ({ data: null, error: null }) } }));
vi.mock("../roraArch/models/settingsModel.js", () => ({
  getSettingsRow: vi.fn(async () => null),
  saveSettingsChoices: vi.fn(async (userId, settings) => { mocks.saved.push(settings); return { userId, settings, updatedAt: "2026-10-30T00:00:00Z", source: "db" }; }),
}));
vi.mock("../roraArch/models/identityModel.js", () => ({ findUserById: vi.fn(async () => ({ id: 1, username: "sweep_teen", name: "Sweep" })), updateDisplayName: vi.fn() }));
vi.mock("../roraArch/services/recommendationService.js", () => ({ invalidateSnapshotCache: vi.fn() }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

const { updateSettings } = await import("../roraArch/services/settingsService.js");
const res = () => ({ statusCode: 200, status(s) { this.statusCode = s; return this; }, json(b) { this.body = b; return this; } });
const req = (body) => ({ user: { id: 1, username: "sweep_teen", name: "Sweep" }, session: { user: { id: 1, username: "sweep_teen", name: "Sweep" } }, body, get: () => undefined });

beforeEach(() => { mocks.locks = null; mocks.lockError = null; mocks.saved.length = 0; });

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
  test("no link: nothing changes", async () => {
    const r = res();
    await updateSettings(req({ privacy: { directMessagePolicy: "everyone" } }), r);
    expect(r.statusCode).toBe(200);
    expect(mocks.saved.at(-1).privacy.directMessagePolicy).toBe("everyone");
  });
  test("the locks can't be read: nothing is saved (500), never a save that skips them", async () => {
    mocks.lockError = { code: "08006", message: "down" };
    const r = res();
    await updateSettings(req({ privacy: { directMessagePolicy: "everyone" } }), r);
    expect(r.statusCode).toBe(500);
    expect(mocks.saved).toHaveLength(0);
  });
});
