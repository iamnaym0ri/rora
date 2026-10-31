// PS-SAFE-API-011 remainder (Round 2): the Verse persona bio written through
// /verses/settings, and the Verse identity hook failing CLOSED. Fixture proof;
// canary text only.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/textScreeningProfiles.test.mjs
//
//   - the three settings writes (PATCH, PUT, path) carry the gate on the
//     profile's display name, bio and link labels/URLs, BEFORE the runtime
//     context and the handler (the handler persists settings before it syncs
//     the profile, so a later check would come after a write);
//   - a refused profile answers the 011 contract and the handler never runs;
//   - the path route screens only profile paths;
//   - the identity hook returns blocked + unavailable when its engine throws,
//     where it used to return blocked:false (fail open).

import { describe, expect, test, vi } from "vitest";

const engine = vi.hoisted(() => ({ throws: false }));
vi.mock("../moderationArch/moderation/decisionService.js", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, moderateAtWriteTime: vi.fn(async (...args) => {
    if (engine.throws) throw new Error("policy engine unavailable");
    return real.moderateAtWriteTime(...args);
  }) };
});

const CANARY = "zqxv-canary-refuse";
const { default: verseRouter } = await import("../verseArch/verseController.js");
const { profileSettingPathTexts } = await import("../middlewares/textScreeningGate.js");
const { moderateVerseIdentityField } = await import("../moderationArch/moderationHooks.js");

function chain(method, path) {
  const layer = verseRouter.stack.find((l) => l.route?.path === path && l.route.methods[method]);
  expect(layer, `${method} ${path}`).toBeTruthy();
  return layer.route.stack.map((s) => s.handle);
}
async function runGate(gate, body) {
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  let reached = false;
  await gate({ body, user: { id: 30 }, headers: {}, params: {} }, res, () => { reached = true; });
  return { res, reached };
}

describe("the Verse persona bio is screened before the settings write", () => {
  const ROUTES = [
    ["patch", "/settings", (profile) => ({ verseType: "aesthetic", patch: { profile } })],
    ["put", "/settings", (profile) => ({ verseType: "aesthetic", settings: { profile } })],
    ["post", "/settings/path", (profile) => ({ verseType: "aesthetic", path: "profile", value: profile })],
  ];
  test.each(ROUTES)("%s %s: gate before the runtime context and the handler; canary refused, ordinary text passes", async (method, path, body) => {
    const handlers = chain(method, path);
    const gateIndex = handlers.findIndex((h) => h.textScreeningSurface === "verse_profile");
    expect(gateIndex).toBeGreaterThan(-1);
    const contextIndex = handlers.findIndex((h) => h.name === "attachVerseRuntimeContext");
    expect(gateIndex).toBeLessThan(contextIndex === -1 ? handlers.length - 1 : contextIndex);
    for (const profile of [{ bio: `[sweep-test] ${CANARY}` }, { displayName: CANARY }, { username: CANARY }, { links: [{ label: "site", url: `https://x.test/${CANARY}` }] }]) {
      const run = await runGate(handlers[gateIndex], body(profile));
      expect(run.reached).toBe(false);
      expect(run.res.statusCode).toBe(422);
      expect(run.res.body).toMatchObject({ code: "content_refused", surface: "verse_profile", guidelinesPath: "/community-guidelines" });
    }
    expect((await runGate(handlers[gateIndex], body({ bio: "[sweep-test] hello" }))).reached).toBe(true);
  });

  test("the path route screens profile paths only", () => {
    expect(profileSettingPathTexts({ path: "profile.bio", value: CANARY })).toEqual([CANARY]);
    expect(profileSettingPathTexts({ path: "profile.links", value: [{ label: "a", url: "b" }] })).toEqual(["a", "b"]);
    expect(profileSettingPathTexts({ path: "profile", value: { displayName: "n", bio: "b" } })).toEqual(["n", "b"]);
    expect(profileSettingPathTexts({ path: "discovery.saveSearchHistory", value: false })).toEqual([]);
    expect(profileSettingPathTexts({ path: "profileX.bio", value: CANARY })).toEqual([]);
  });

  // The iMac's review of bd51af75: "profile..bio" passed the gate with no text
  // collected, then the writer (which drops empty segments) stored it as bio.
  test("noncanonical paths are parsed exactly as the writer parses them: screened, and the real gate refuses", async () => {
    for (const path of ["profile..bio", ".profile.bio", "profile.bio.", "profile...displayName", "..profile..username", "profile..links..0..label"]) {
      expect(profileSettingPathTexts({ path, value: CANARY }), path).toEqual([CANARY]);
      const gate = chain("post", "/settings/path").find((fn) => fn.textScreeningSurface === "verse_profile");
      const run = await runGate(gate, { verseType: "aesthetic", path, value: `[sweep-test] ${CANARY}` });
      expect(run.reached, path).toBe(false);
      expect(run.res.statusCode).toBe(422);
    }
    expect(profileSettingPathTexts({ path: "profile..", value: { bio: CANARY } })).toEqual([CANARY]);
  });

  test("the writer and the gate share one parser; the handler refuses noncanonical paths before any read or write", async () => {
    const { settingPathParts, isCanonicalSettingPath } = await import("../verseArch/shared/settingsPath.js");
    expect(settingPathParts("profile..bio")).toEqual(["profile", "bio"]);
    expect(isCanonicalSettingPath("profile.bio")).toBe(true);
    expect(isCanonicalSettingPath("discovery.saveSearchHistory")).toBe(true);
    for (const path of ["profile..bio", ".profile.pfp", "profile.banner.", "..", ""]) expect(isCanonicalSettingPath(path), path).toBe(false);
    const source = (await import("node:fs")).readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    for (const fn of ["setNestedSettingValue", "deleteNestedSettingPath"]) {
      const body = source.slice(source.indexOf(`function ${fn}(`), source.indexOf("\n}\n", source.indexOf(`function ${fn}(`)));
      expect(body, fn).toContain("settingPathParts(path)");
    }
    const { setVerseSettingPath } = await import("../verseArch/verseService.js");
    for (const path of ["profile..bio", ".profile.pfp"]) {
      const res = { statusCode: 200, body: null, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
      await setVerseSettingPath({ body: { verseType: "aesthetic", path, value: "[sweep-test] hello" }, user: { id: 30 }, headers: {}, params: {} }, res);
      expect(res.statusCode, path).toBe(400);
      expect(String(res.body?.error || res.body?.message)).toMatch(/Invalid path/);
    }
  });
});

describe("the Verse identity hook fails closed", () => {
  test("an engine error refuses (blocked + unavailable) instead of passing the text", async () => {
    engine.throws = true;
    const result = await moderateVerseIdentityField({ field: "name", value: "[sweep-test] a name", ownerUserId: 30, verseType: "aesthetic" });
    engine.throws = false;
    expect(result).toMatchObject({ blocked: true, unavailable: true });
  });
  test("empty text still passes without calling the engine", async () => {
    engine.throws = true;
    const result = await moderateVerseIdentityField({ field: "name", value: "  ", ownerUserId: 30, verseType: "aesthetic" });
    engine.throws = false;
    expect(result.blocked).toBe(false);
  });
});
