// Reviewer harness derived from textScreeningProfiles.test.mjs @ bd51af75259bda440e1f469b8e3637b13f1587bf; imports only rewritten. Run reviewer tests only.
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
import { readFileSync } from "node:fs";

test("reviewer: repeated-dot profile path bypasses the new gate but the real writer normalizes it to bio", async () => {
  const handlers = chain("post", "/settings/path");
  const gate = handlers.find((fn) => fn.textScreeningSurface === "verse_profile");
  const body = { verseType: "aesthetic", path: "profile..bio", value: `[sweep-test] ${CANARY}` };
  const run = await runGate(gate, body);
  expect(run.reached).toBe(true);
  expect(profileSettingPathTexts(body)).toEqual([]);
  const sourcePath = new URL("../../../../../../.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/verseArch/verseService.js", import.meta.url);
  const sourceText = readFileSync(sourcePath, "utf8");
  const actualSetter = sourceText.slice(sourceText.indexOf("function setNestedSettingValue("), sourceText.indexOf("function deleteNestedSettingPath("));
  const setter = new Function("isPlainObj", "sanitizeAny", actualSetter + "; return setNestedSettingValue;")(
    (v) => !!v && typeof v === "object" && !Array.isArray(v), (v) => structuredClone(v));
  const next = setter({ profile: { bio: "before" } }, body.path, body.value);
  expect(next.profile.bio).toBe(body.value);
  expect(body.path.startsWith("profile")).toBe(true); // the real handler also syncs this profile after persisting it
});

const engine = vi.hoisted(() => ({ throws: false }));
vi.mock("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/moderationArch/moderation/decisionService.js", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, moderateAtWriteTime: vi.fn(async (...args) => {
    if (engine.throws) throw new Error("policy engine unavailable");
    return real.moderateAtWriteTime(...args);
  }) };
});

const CANARY = "zqxv-canary-refuse";
const { default: verseRouter } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/verseArch/verseController.js");
const { profileSettingPathTexts } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/middlewares/textScreeningGate.js");
const { moderateVerseIdentityField } = await import("/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic/moderationArch/moderationHooks.js");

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
    for (const profile of [{ bio: `[sweep-test] ${CANARY}` }, { displayName: CANARY }, { links: [{ label: "site", url: `https://x.test/${CANARY}` }] }]) {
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
