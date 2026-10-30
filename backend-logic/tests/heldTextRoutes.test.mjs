/**
 * PS-SAFE-API-011 hold path, part 2: the release dispatcher against the REAL
 * routers (mainController at /rora/main, verseController at /verses, with the
 * reader, Showcase and Channel Hub routers they mount). Every gated route is
 * found, exactly once, under the mount routes.js gives it; and a release
 * dispatched into the real routers passes their real router-level middleware
 * (containment, telemetry, recipe gates) and reaches the route's real
 * requireAuth, which decides from the account's current state. Canary only.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/heldTextRoutes.test.mjs
 */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { generateKeyMaterial } from "../shared/protectedData.js";
process.env.RORA_VERIFIER_KEY_ACTIVE = "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const h = vi.hoisted(() => ({ memory: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.memory.client.from(...a), rpc: (...a) => h.memory.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(), child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
h.memory = createMemoryTables({});
const { default: mainController } = await import("../roraArch/mainController.js");
const { default: verseController } = await import("../verseArch/verseController.js");
const { gatedRoutes, dispatchHeldRelease, RELEASE_MOUNTS } = await import("../moderationArch/textSafety/heldTextRelease.js");
const { textDigest, HELD_ROUTES, heldOperation, releaseDurability } = await import("../moderationArch/textSafety/heldTextService.js");

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const SOURCES = ["roraArch/mainController.js", "verseArch/verseController.js", "verseArch/recipes/readerRoutes.js", "verseArch/recipes/showcaseRoutes.js", "verseArch/channelHub/send/reliableSendRoutes.js"];
const CONTRACT = JSON.parse(readFileSync(new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/held-text-contract.json", import.meta.url), "utf8"));
const mounted = { "/rora/main": mainController, "/verses": verseController };

describe("every gated route is releasable", () => {
  const all = Object.entries(mounted).flatMap(([path, router]) => gatedRoutes(router).map((r) => ({ mount: path, ...r })));

  test("routes.js mounts the two routers at the release mounts", () => {
    const routes = read("routes.js");
    expect(routes).toContain('app.use("/rora/main", mainController)');
    expect(routes).toContain('app.use("/verses", verseController)');
    expect(RELEASE_MOUNTS.map((m) => m.path)).toEqual(Object.keys(mounted));
  });

  test("the walk finds exactly as many gated routes as the sources declare, and each (method, path) once per mount", () => {
    const declared = SOURCES.reduce((n, f) => n + (read(f).match(/screenTextBeforeWrite\(\s*"/g) || []).length, 0);
    expect(all.length).toBe(declared);
    expect(all.length).toBeGreaterThanOrEqual(30);
    const keys = all.map((r) => `${r.mount} ${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test("the held route table (targets, context, holdability) covers every gated route and nothing else (H3)", () => {
    const keys = all.map((r) => `${r.surface} ${r.method} ${r.path}`);
    expect([...new Set(keys)].sort()).toEqual(Object.keys(HELD_ROUTES).sort());
  });

  test("contract .5 operationScopes is exactly the namespace each real gated route binds (#1293 R3: the exact lookup key)", () => {
    const key = "11111111-2222-4333-8444-555555555555";
    const actual = Object.fromEntries(all.map((g) => {
      const req = { method: g.method, route: { path: g.path }, params: { operationId: key }, body: { actionKey: key, target: { verseId: "61" } }, headers: { "idempotency-key": key }, get(n) { return this.headers[n.toLowerCase()]; } };
      return [`${g.surface} ${g.method} ${g.mount}${g.path === "/" ? "" : g.path}`, heldOperation(req, g.surface, g.receipt).scope.replace(":61", ":<verseId>")];
    }));
    expect(actual).toEqual(CONTRACT.operationScopes.table);
    // The durability classes the contract names follow from the scope.
    const fenced = Object.entries(actual).filter(([, scope]) => releaseDurability({ operation_scope: scope.replace("<verseId>", "61"), operation_key: key }).fence).map(([, s]) => s);
    expect([...new Set(fenced)].sort()).toEqual(["client_operation:main_comment", "client_operation:main_message"]);
  });

  test("every contract surface has a releasable route", () => {
    const surfaces = new Set(all.map((r) => r.surface));
    for (const surface of CONTRACT.surfaces) expect(surfaces.has(surface), surface).toBe(true);
  });
});

describe("a release through the real routers", () => {
  beforeAll(() => {
    h.memory = createMemoryTables({ rora: [], held_texts: [], platform_emergency_state: [{ id: 1, state: "normal", message: null }], moderation_subject_state: [] });
  });
  const TEXT = "[sweep-test] zqxv-canary-hold";
  const row = (over) => ({ id: "88888888-8888-4888-8888-888888888888", user_id: 960001, route_method: "POST", text_digest: textDigest([TEXT], { userId: 960001, surface: over.surface }), ...over });

  test.each([
    ["main comment (mainController, reliable)", row({ surface: "main_comment", request: { url: "/rora/main/content/77/interaction", baseUrl: "/rora/main", routePath: "/content/:postId/interaction", body: { text: TEXT }, headers: { "idempotency-key": "11111111-2222-4333-8444-555555555555" } } })],
    ["Verse DM (verseController)", row({ surface: "verse_dm", request: { url: "/verses/dm/message", baseUrl: "/verses", routePath: "/dm/message", body: { content: TEXT }, headers: {} } })],
    ["reader comment (reader router under verseController)", row({ surface: "reader_comment", request: { url: "/verses/12/reader/works/5/discussion", baseUrl: "/verses", routePath: "/:id/reader/works/:workId/discussion", body: { text: TEXT }, headers: {} } })],
  ])("%s: passes the real router-level middleware and the real requireAuth decides (an account that no longer exists is refused: nothing written)", async (_label, held) => {
    // The session user exists (as when it was held); the account row is gone now.
    const out = await dispatchHeldRelease(held, { sessionUserFor: async (id) => ({ id, username: "gone" }), timeoutMs: 5000 });
    expect(out).toMatchObject({ kind: "refused", status: 401, code: "session_user_missing" });
  });
});
