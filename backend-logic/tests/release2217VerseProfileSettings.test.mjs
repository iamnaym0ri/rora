/**
 * Release 2.2.17 (owner item 11): editing the Aesthetic profile.
 *
 *   1. A refused username (409 taken, 429 cooldown, 400 invalid) saves NOTHING. Before, PATCH /verses/settings wrote
 *      the settings copy (with the refused username) and only then threw, so settings and persona disagreed.
 *   2. GET /verses/settings carries the persona's username, display name and bio where the stored settings have none
 *      (a new account's settings have no profile until the first save, so the editor's fields came up empty).
 *   3. GET /verses/settings exposes the owner's pending picture/banner (`pendingProfileMedia`), so "Checking"
 *      survives an app restart.
 *   4. When the media worker releases a picture, the settings copy the screen reads is updated: for a predefined
 *      Verse that is verse_user_settings, even when an old nested blob is still on the persona row.
 *
 * REAL: verseService's getVerseSettings / patchVerseSettings / replaceVerseSettings / setVerseSettingPath, the
 * username rules, the media field sanitizer, and mediaReleaseEffects.mirrorVerseProfileSetting. EMULATED: the
 * persona lookup, the settings table and the admission rows (in memory).
 *
 * Run: npx vitest run tests/release2217VerseProfileSettings.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const h = vi.hoisted(() => ({ persona: null, settings: new Map(), taken: new Set(), pending: {}, writes: [], profileWrites: [] }));
vi.mock("../shared/db.js", () => ({ supabase: { from() { throw new Error("unexpected database IO"); }, rpc() { throw new Error("unexpected database IO"); } } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSubAccountUserForRequest: vi.fn(async () => (h.persona ? structuredClone(h.persona) : null)),
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getVerseSettingsRow: vi.fn(async ({ userId, verseType }) => {
    const row = h.settings.get(`${userId}:${verseType}`);
    return row ? structuredClone(row) : null;
  }),
  upsertVerseSettings: vi.fn(async ({ userId, verseType, settings }) => {
    const row = { user_id: userId, verse_type: verseType, settings: structuredClone(settings), updated_at: "2026-11-13T00:00:00Z" };
    h.settings.set(`${userId}:${verseType}`, row);
    h.writes.push(row);
    return structuredClone(row);
  }),
  isUsernameTakenInVerseSubaccounts: vi.fn(async ({ username }) => h.taken.has(String(username).toLowerCase())),
  updateProfileDataForSubAccId: vi.fn(async (id, patch) => {
    h.profileWrites.push(patch);
    h.persona = { ...h.persona, profiledata: { ...h.persona.profiledata, ...patch } };
    return structuredClone(h.persona);
  }),
}));
vi.mock("../verseArch/services/verseProfileMediaAdmission.js", async (importOriginal) => ({
  ...(await importOriginal()),
  verseProfileSlotState: vi.fn(async () => ({ pending: h.pending, released: {} })),
}));

const verseService = await import("../verseArch/verseService.js");
const { mirrorVerseProfileSetting } = await import("../verseArch/services/mediaReleaseEffects.js");
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

const USER = 501;
function response() {
  return { statusCode: 200, headers: {}, body: undefined, setHeader(k, v) { this.headers[k] = v; }, set(k, v) { this.headers[k] = v; return this; },
    status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; } };
}
const req = (extra) => ({ headers: {}, session: { user: { id: USER } }, user: { id: USER }, query: {}, body: {}, ...extra });
async function call(handler, request) { const res = response(); await handler(request, res); return res; }
const get = () => call(verseService.getVerseSettings, req({ query: { verseType: "aesthetics" } }));
const patch = (p) => call(verseService.patchVerseSettings, req({ body: { verseType: "aesthetics", patch: p } }));

beforeEach(() => {
  h.persona = { id: 9001, user_id: USER, verse_id: null, versetype: "aesthetics", acc_settings: {}, deactivated_at: null, purged_at: null,
    profiledata: { username: "new_roran", displayName: "New Roran", name: "New Roran", bio: "hello", pfp: "", banner: "" } };
  h.settings.clear(); h.taken = new Set(["taken_name"]); h.pending = {}; h.writes.length = 0; h.profileWrites.length = 0;
});

describe("a refused username saves nothing", () => {
  test("409 taken: no settings write and no persona write; the other fields are not half-saved", async () => {
    h.settings.set(`${USER}:aesthetics`, { settings: { profile: { bio: "old" } } });
    const res = await patch({ profile: { username: "taken_name", bio: "new bio" } });
    expect(res.statusCode).toBe(409);
    expect(res.body.code).toBe("username_taken");
    expect(h.writes).toHaveLength(0);
    expect(h.profileWrites).toHaveLength(0);
    expect(h.settings.get(`${USER}:aesthetics`).settings.profile).toEqual({ bio: "old" });
  });
  test("400 invalid and 429 cooldown: nothing written either", async () => {
    expect((await patch({ profile: { username: "no spaces allowed!" } })).statusCode).toBe(400);
    h.persona.profiledata.usernameChangedAt = new Date().toISOString();
    const cooldown = await patch({ profile: { username: "free_name" } });
    expect(cooldown.statusCode).toBe(429);
    expect(cooldown.body.code).toBe("username_cooldown");
    expect(h.writes).toHaveLength(0);
    expect(h.profileWrites).toHaveLength(0);
  });
  test("PUT and /settings/path refuse the same way before writing", async () => {
    const put = await call(verseService.replaceVerseSettings, req({ body: { verseType: "aesthetics", settings: { profile: { username: "taken_name" } } } }));
    expect(put.statusCode).toBe(409);
    const path = await call(verseService.setVerseSettingPath, req({ body: { verseType: "aesthetics", path: "profile.username", value: "taken_name" } }));
    expect(path.statusCode).toBe(409);
    expect(h.writes).toHaveLength(0);
  });
  test("a free username is saved to both, with the bio", async () => {
    const res = await patch({ profile: { username: "free_name", bio: "new bio" } });
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect(h.settings.get(`${USER}:aesthetics`).settings.profile).toMatchObject({ username: "free_name", bio: "new bio" });
    expect(h.persona.profiledata).toMatchObject({ username: "free_name", bio: "new bio" });
  });
});

describe("GET /verses/settings for the owner", () => {
  test("a new account (no settings row yet): the profile comes from the persona", async () => {
    const res = await get();
    expect(res.statusCode).toBe(200);
    expect(res.body.settings.profile).toMatchObject({ username: "new_roran", displayName: "New Roran", bio: "hello" });
  });
  test("a settings row without a profile: filled from the persona; a stored value wins", async () => {
    h.settings.set(`${USER}:aesthetics`, { settings: { privacy: { allowDMs: "everyone" } } });
    expect((await get()).body.settings.profile).toMatchObject({ username: "new_roran", displayName: "New Roran", bio: "hello" });
    h.settings.set(`${USER}:aesthetics`, { settings: { profile: { bio: "stored bio" } } });
    expect((await get()).body.settings.profile).toMatchObject({ username: "new_roran", bio: "stored bio" });
  });
  test("pendingProfileMedia: the owner's checking picture survives a restart (state, since)", async () => {
    h.pending = { pfp: { state: "checking", admitted_at: "2026-11-13T01:00:00Z", pending_target: { value: "https://cdn.example.test/p.jpg" } } };
    const res = await get();
    expect(res.body.pendingProfileMedia.pfp.admission).toMatchObject({ state: "checking" });
    // 2.2.18 item 15: no previewUrl. It named the staged, unreleased object, which the app could not load ("Image
    // unavailable" on the A16); the client keeps its own preview from the upload.
    expect(res.body.pendingProfileMedia.pfp).not.toHaveProperty("previewUrl");
    h.pending = {};
    expect((await get()).body.pendingProfileMedia).toEqual({});
  });
});

describe("a released picture updates the settings copy the screen reads", () => {
  const db = (rows) => createMemoryTables(rows).client;
  test("a predefined Verse persona with an old nested blob: verse_user_settings is updated, not the blob", async () => {
    const store = createMemoryTables({
      verse_sub_accounts: [{ id: 9001, user_id: USER, verse_id: 1, versetype: "aesthetics", profiledata: { pfp: "https://cdn.example.test/new.jpg" },
        acc_settings: { verse_settings: { profile: { pfp: "old" } } } }],
      verses: [{ verse_id: 1, is_predefined: true }],
      verse_user_settings: [{ user_id: USER, verse_type: "aesthetics", settings: { profile: { pfp: "old", bio: "b" } } }],
    });
    expect(await mirrorVerseProfileSetting("9001:pfp", { db: store.client })).toBe(true);
    expect(store.tables.verse_user_settings[0].settings.profile).toEqual({ pfp: "https://cdn.example.test/new.jpg", bio: "b" });
    expect(store.tables.verse_sub_accounts[0].acc_settings.verse_settings.profile.pfp).toBe("old");
  });
  test("a self-Verse persona: its nested copy is updated", async () => {
    const store = createMemoryTables({
      verse_sub_accounts: [{ id: 9002, user_id: USER, verse_id: 42, versetype: "aesthetic_club", profiledata: { banner: "https://cdn.example.test/b.jpg" },
        acc_settings: { verse_settings: { profile: { banner: "old" } } } }],
      verses: [{ verse_id: 42, is_predefined: false }],
      verse_user_settings: [],
    });
    expect(await mirrorVerseProfileSetting("9002:banner", { db: store.client })).toBe(true);
    expect(store.tables.verse_sub_accounts[0].acc_settings.verse_settings.profile.banner).toBe("https://cdn.example.test/b.jpg");
    void db;
  });
});
