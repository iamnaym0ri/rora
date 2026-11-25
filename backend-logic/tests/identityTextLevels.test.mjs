/**
 * #2840 (owner, 25 Nov 2026): public identity text gets the public levels.
 *
 *   names (Main display name, Verse name/slug, persona display name/username): level 1 + level 2, never density;
 *   other identity text (tagline, description, notes): levels 1, 2 and 3;
 *   an invite-only Verse's identity text: no check;
 *   the policy's identity blocklist: only the entries the levels don't cover (doxxing and scam phrasings).
 *
 * Real terms appear here as fixtures only.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/identityTextLevels.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ engineCalls: [], textPolicy: "extreme", blocklist: [], saved: [], renamed: [] }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(), child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }) } }));
vi.mock("../moderationArch/textSafety/textPolicy.js", async (importOriginal) => ({ ...(await importOriginal()), verseTextPolicy: vi.fn(async () => h.textPolicy) }));
vi.mock("../moderationArch/moderation/policyService.js", () => ({
  getActivePolicyId: async () => "p1", getTextBlocklist: async () => h.blocklist, getAutoRemovePatterns: async () => [],
  isClassifierEnabled: async (name) => name === "textPatternMatching", getRateLimits: async () => ({}),
  getAutoQuarantineThresholds: async () => ({ confidenceScore: 0.9 }), getAutoFlagThresholds: async () => ({ confidenceScore: 0.6 }),
}));
vi.mock("../moderationArch/moderation/decisionService.js", async (importOriginal) => {
  const real = await importOriginal();
  // The real evaluate (the real blocklist matcher), without persisting a subject state.
  return { ...real, moderateAtWriteTime: vi.fn(async (subject, options) => { h.engineCalls.push(options); return real.evaluate(subject, options); }) };
});
vi.mock("../roraArch/models/settingsModel.js", () => ({
  getSettingsRow: vi.fn(async () => null),
  saveSettingsChoices: vi.fn(async (userId, settings) => { h.saved.push(settings); return { userId, settings, updatedAt: "2026-11-25T00:00:00Z", source: "db" }; }),
}));
vi.mock("../roraArch/models/identityModel.js", () => ({ findUserById: vi.fn(async () => ({ id: 1, username: "sweep_adult", name: "Sweep" })),
  updateDisplayName: vi.fn(async (id, name) => { h.renamed.push(name); return { id, name }; }) }));
vi.mock("../roraArch/services/recommendationService.js", () => ({ invalidateSnapshotCache: vi.fn() }));
vi.mock("../roraArch/services/parentLockReads.js", () => ({ settingsLocksFor: async () => null, lockRefusal: () => null, imposeLocks: () => {} }));
vi.mock("../roraArch/services/minorModeRules.js", async (importOriginal) => ({ ...(await importOriginal()), minorModeFor: async () => null, minorModeRefusal: () => null }));

const { identityTextLevel, displayNameRefusal, identityBlocklistKeeps, isNameField } = await import("../moderationArch/textSafety/identityText.js");
const { AIMED_MESSAGE, LESS_SWEARING_MESSAGE } = await import("../moderationArch/textSafety/publicTextLevels.js");
const { textVerdict, screenTextBeforeWrite, profileSettingPathTexts } = await import("../middlewares/textScreeningGate.js");
const { moderateVerseIdentityField } = await import("../moderationArch/moderationHooks.js");
const { updateSettings } = await import("../roraArch/services/settingsService.js");
const { signupNameRefusal } = await import("../roraArch/services/authOnboardingService.js");

const CANARY = "zqxv-canary-refuse";
// Modelled on the policy's 15-entry identity blocklist, one or more per category (threats, child exploitation, doxxing, scams).
const BLOCKLIST = ["kill yourself", "i will kill you", "child porn", "underage nudes", "his home address is", "dox them", "double your bitcoin", "free crypto giveaway"];

beforeEach(() => { h.engineCalls.length = 0; h.textPolicy = "extreme"; h.blocklist = BLOCKLIST; h.saved.length = 0; h.renamed.length = 0; });

describe("identityText", () => {
  test("names: level 1 and level 2, never density; other identity text: all three", () => {
    expect(["name", "slug", "profile.displayName", "patch.profile.username", "displayName"].every(isNameField)).toBe(true);
    expect(["tagline", "description", "reader.note.7", "bio", "showcase.title"].some(isNameField)).toBe(false);
    expect(identityTextLevel(CANARY, { name: true })).toMatchObject({ decision: "refuse", refusal: null, rule: "extreme" });
    expect(identityTextLevel("fuck you", { name: true })).toMatchObject({ refusal: "aimed_at_someone", message: AIMED_MESSAGE });
    expect(identityTextLevel("send nudes", { name: true })).toMatchObject({ refusal: "aimed_at_someone", rule: "sexual" });
    expect(identityTextLevel("fuck fuck shit", { name: true })).toBeNull();
    expect(identityTextLevel("fuck fuck shit", { name: false })).toMatchObject({ refusal: "less_swearing", message: LESS_SWEARING_MESSAGE });
    expect(identityTextLevel("Badass Bitches Book Club", { name: true })).toBeNull(); // everyday swearing in a name passes
  });
  test("a refused display name answers the gate's own bodies", () => {
    expect(displayNameRefusal(CANARY).body).toEqual(textVerdict([CANARY], "main_display_name").body);
    expect(displayNameRefusal("fuck you").body).toEqual(textVerdict(["fuck you"], "main_display_name").body);
    expect(displayNameRefusal("fuck you").status).toBe(422);
    expect(displayNameRefusal("Sam the Builder")).toBeNull();
    expect(displayNameRefusal("x", "main_display_name", { screen: () => { throw new Error("list"); } }))
      .toMatchObject({ status: 503, body: { code: "text_screening_unavailable" } });
  });
  test("the blocklist keeps only what the levels don't cover: doxxing and scams stay, threats and child exploitation go to the levels", () => {
    expect(BLOCKLIST.filter(identityBlocklistKeeps)).toEqual(["his home address is", "dox them", "double your bitcoin", "free crypto giveaway"]);
    expect(identityBlocklistKeeps({ term: "claim your prize now" })).toBe(true);
    expect(identityBlocklistKeeps("")).toBe(false);
  });
});

describe("the Verse identity hook (Verse names, taglines, descriptions, notes)", () => {
  const hook = (field, value, extra = {}) => moderateVerseIdentityField({ field, value, ownerUserId: 28, verseType: "self-verse", verseId: 500, ...extra });
  test("a public Verse: levels first, refused in place without the engine", async () => {
    expect(await hook("name", "fuck you")).toMatchObject({ blocked: true, refusal: "aimed_at_someone", message: AIMED_MESSAGE });
    expect(await hook("tagline", "fuck fuck shit")).toMatchObject({ blocked: true, refusal: "less_swearing" });
    expect(await hook("description", CANARY)).toMatchObject({ blocked: true, refusal: null });
    expect(await hook("reader.note.1", "you stupid bitch")).toMatchObject({ blocked: true, refusal: "aimed_at_someone" });
    expect(h.engineCalls).toHaveLength(0);
  });
  test("density does not apply to a Verse name; everyday swearing passes", async () => {
    expect((await hook("name", "fuck fuck shit")).blocked).toBe(false);
    expect((await hook("tagline", "this is fucking amazing")).blocked).toBe(false);
  });
  test("the remaining blocklist still refuses doxxing and scam phrasing; a covered threat is decided by level 1", async () => {
    expect((await hook("description", "Double your bitcoin today")).blocked).toBe(true);
    expect(h.engineCalls.at(-1).blocklistFilter).toBe(identityBlocklistKeeps);
    expect(await hook("tagline", "kill yourself")).toMatchObject({ blocked: true, refusal: null }); // level 1, before the engine
  });
  test("an invite-only Verse: no check at all", async () => {
    h.textPolicy = "none";
    for (const value of ["fuck you", "fuck fuck shit", CANARY, "double your bitcoin"]) {
      expect(await hook("name", value), value).toMatchObject({ blocked: false, privateText: true });
    }
    expect(h.engineCalls).toHaveLength(0);
  });
});

describe("persona and Channel Hub names through the gate: no density for a name", () => {
  const run = async (gate, body) => {
    const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
    let nexted = false;
    await gate({ method: "PATCH", body, user: { id: 28 }, headers: {}, params: {} }, res, () => { nexted = true; });
    return { res, nexted };
  };
  const opts = { policy: async () => "extreme", spam: null };
  test("a display name made of swear words passes; the same text as a bio is refused; an aimed name is refused", async () => {
    const gate = screenTextBeforeWrite("verse_profile", ["patch.profile.displayName", "patch.profile.bio"], opts);
    expect((await run(gate, { patch: { profile: { displayName: "fuck fuck shit" } } })).nexted).toBe(true);
    expect((await run(gate, { patch: { profile: { bio: "fuck fuck shit" } } })).res.body.refusal).toBe("less_swearing");
    expect((await run(gate, { patch: { profile: { displayName: "fuck you" } } })).res.body.refusal).toBe("aimed_at_someone");
    const path = screenTextBeforeWrite("verse_profile", [profileSettingPathTexts], opts);
    expect((await run(path, { path: "profile.displayName", value: "fuck fuck shit" })).nexted).toBe(true);
    expect((await run(path, { path: "profile.bio", value: "fuck fuck shit" })).res.statusCode).toBe(422);
  });
});

describe("Main display names (settings and sign-up)", () => {
  const res = () => ({ statusCode: 200, status(s) { this.statusCode = s; return this; }, json(b) { this.body = b; return this; } });
  const req = (body) => ({ user: { id: 1, username: "sweep_adult", name: "Sweep" }, session: { user: { id: 1, username: "sweep_adult", name: "Sweep" } }, body, get: () => undefined });
  test("settings: an aimed or extreme name is refused before anything is saved; a dense or ordinary name saves", async () => {
    for (const [name, refusal] of [["fuck you", "aimed_at_someone"], [CANARY, undefined]]) {
      const r = res();
      await updateSettings(req({ account: { name } }), r);
      expect([r.statusCode, r.body.code, r.body.refusal], name).toEqual([422, "content_refused", refusal]);
    }
    expect(h.saved).toHaveLength(0);
    expect(h.renamed).toHaveLength(0);
    for (const name of ["fuck fuck shit", "Sam the Builder"]) {
      const r = res();
      await updateSettings(req({ account: { name } }), r);
      expect(r.statusCode, name).toBe(200);
    }
    expect(h.renamed).toEqual(["fuck fuck shit", "Sam the Builder"]);
  });
  test("sign-up: the same rule, in both completions, before the first read", async () => {
    expect(signupNameRefusal("fuck you")).toMatchObject({ status: 422, body: { code: "content_refused", refusal: "aimed_at_someone" } });
    expect(signupNameRefusal(CANARY)).toMatchObject({ status: 422, body: { error: "This message can't be sent" } });
    expect(signupNameRefusal("fuck fuck shit")).toBeNull();
    expect(signupNameRefusal("")).toBeNull();
    expect(signupNameRefusal(undefined)).toBeNull();
    const source = (await import("node:fs")).readFileSync(new URL("../roraArch/services/authOnboardingService.js", import.meta.url), "utf8");
    for (const fn of ["export async function signupCompleteProfile(", "export async function oauthCompleteProfile("]) {
      const body = source.slice(source.indexOf(fn), source.indexOf("\nexport ", source.indexOf(fn) + 10));
      const check = body.indexOf("signupNameRefusal(name)");
      expect(check, fn).toBeGreaterThan(0);
      expect(check, fn).toBeLessThan(body.indexOf("authModel.getPendingSignup"));
    }
  });
});
