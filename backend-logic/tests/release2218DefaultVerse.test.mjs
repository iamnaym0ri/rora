/**
 * Release 2.2.18 (owner item 10): "I don't want any default verses."
 *   1. DELETE /rora/main/verses/subaccounts/default clears verses.defaultVerse / defaultVerseId and every is_default flag.
 *   2. The Overview's set-default control is offered on the default Verse too (active), so the switch can turn it off.
 *   3. A Settings PATCH of the default (the select's "None": defaultVerse null) moves the is_default flags the same way.
 * REAL: verseHubService.clearDefaultVerse, verseHubModel's flag writers, resolveControls, settingsService's mirror.
 * EMULATED: the settings document and the subaccount table (in memory).
 * Run: npx vitest run tests/release2218DefaultVerse.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const h = vi.hoisted(() => ({ settings: {}, subs: [] }));
function table(name) {
  const filters = [];
  let patch = null;
  const rows = () => (name === "verse_sub_accounts" ? h.subs : []).filter((r) => filters.every(([op, k, v]) => (op === "is" ? r[k] == v : String(r[k]) === String(v))));
  const run = () => {
    if (patch) for (const r of rows()) Object.assign(r, patch);
    return { data: rows(), error: null };
  };
  const q = {
    select: () => q, update(p) { patch = p; return q; },
    eq(k, v) { filters.push(["eq", k, v]); return q; }, is(k, v) { filters.push(["is", k, v]); return q; },
    in: () => q, order: () => q, limit: () => q, maybeSingle: async () => ({ data: rows()[0] || null, error: null }),
    then: (ok, ko) => Promise.resolve(run()).then(ok, ko),
  };
  return q;
}
vi.mock("../shared/db.js", () => ({ supabase: { from: (name) => table(name), rpc: async () => ({ data: null, error: null }) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
vi.mock("../roraArch/models/settingsModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  updateSettingsDocument: vi.fn(async (userId, fn) => { h.settings = fn(structuredClone(h.settings)); return { settings: structuredClone(h.settings) }; }),
}));
vi.mock("../roraArch/services/recommendationService.js", async (importOriginal) => ({ ...(await importOriginal()), invalidateSnapshotCache: vi.fn() }));

const verseHub = await import("../roraArch/services/verseHubService.js");
const { resolveControls } = await import("../roraArch/contracts/verseMembershipPayload.js");
const { mirrorDefaultVerseChoice } = await import("../roraArch/services/settingsService.js");

function response() {
  return { statusCode: 200, body: undefined, status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; } };
}
const USER = 28;
beforeEach(() => {
  h.settings = { verses: { defaultVerse: "aesthetics", defaultVerseId: 1, favouriteVerseIds: [1] } };
  h.subs = [
    { id: 10, user_id: USER, versetype: "aesthetics", verse_id: 1, is_default: true, deactivated_at: null },
    { id: 11, user_id: USER, versetype: "reader", verse_id: 2, is_default: false, deactivated_at: null },
    { id: 12, user_id: 99, versetype: "aesthetics", verse_id: 1, is_default: true, deactivated_at: null },
  ];
});

describe("DELETE /verses/subaccounts/default", () => {
  test("clears the default in settings and every is_default flag of this account only", async () => {
    const res = response();
    await verseHub.clearDefaultVerse({ user: { id: USER }, body: {} }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ message: "No default verse", defaultVerse: null, defaultVerseId: null });
    expect(h.settings.verses).toEqual({ defaultVerse: null, defaultVerseId: null, favouriteVerseIds: [1] });
    expect(h.subs.filter((r) => r.user_id === USER).map((r) => r.is_default)).toEqual([false, false]);
    expect(h.subs.find((r) => r.id === 12).is_default).toBe(true);
  });
  test("is idempotent, and needs a signed-in account", async () => {
    await verseHub.clearDefaultVerse({ user: { id: USER } }, response());
    const again = response();
    await verseHub.clearDefaultVerse({ user: { id: USER } }, again);
    expect(again.statusCode).toBe(200);
    const anon = response();
    await verseHub.clearDefaultVerse({ user: null }, anon);
    expect(anon.statusCode).toBe(401);
  });
  test("the route is mounted next to the POST", () => {
    const src = fs.readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");
    expect(src).toMatch(/router\.delete\("\/verses\/subaccounts\/default", requireAuth, verseHub\.clearDefaultVerse\);/);
  });
});

describe("the Overview control", () => {
  test("is offered on the default Verse too, active, and still on others", () => {
    const on = resolveControls({ role: "member", isDefault: true }).find((c) => c.key === "set-default");
    const off = resolveControls({ role: "member", isDefault: false }).find((c) => c.key === "set-default");
    expect(on).toMatchObject({ key: "set-default", label: "Remove default", destructive: false });
    expect(off).toMatchObject({ key: "set-default", label: "Make default" });
    expect(Object.keys(on).sort()).toEqual(Object.keys(off).sort()); // the same control shape
  });
});

describe("Settings PATCH of the default", () => {
  test("defaultVerse null (the select's None) clears the flags", async () => {
    await mirrorDefaultVerseChoice(USER, { verses: { defaultVerse: null, defaultVerseId: null } }, { verses: { defaultVerse: null, defaultVerseId: null } });
    expect(h.subs.filter((r) => r.user_id === USER).every((r) => r.is_default === false)).toBe(true);
  });
  test("a default chosen there moves the flag to that Verse", async () => {
    await mirrorDefaultVerseChoice(USER, { verses: { defaultVerse: "reader" } }, { verses: { defaultVerse: "reader", defaultVerseId: null } });
    expect(Object.fromEntries(h.subs.filter((r) => r.user_id === USER).map((r) => [r.id, r.is_default]))).toEqual({ 10: false, 11: true });
  });
  test("a patch that does not touch the default leaves the flags alone", async () => {
    await mirrorDefaultVerseChoice(USER, { verses: { favouriteVerseIds: [] } }, { verses: { defaultVerse: null } });
    expect(h.subs.find((r) => r.id === 10).is_default).toBe(true);
  });
});
