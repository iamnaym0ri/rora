/**
 * PS-SAFE-API-011, android #1326: the Reader curator profile save
 * (PATCH /verses/:id/reader/curator/me) on the REAL reader router is screened
 * BEFORE the write: refuse-tier and hold-tier text are refused (the surface is
 * refuse-only: reason hold_refuse_only_surface), an unusable screen fails
 * closed (503), and in each case the curator service is never called.
 * Only the nonsense canaries are used.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/curatorProfileScreening.test.mjs
 */
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ calls: [], screenDown: false }));
vi.mock("../middlewares/requireAuth.js", () => ({ default: (req, _res, next) => { req.user = { id: 41 }; next(); } }));
vi.mock("../shared/rateLimit.js", async (importOriginal) => ({ ...(await importOriginal()), rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn() } }));
vi.mock("../verseArch/recipes/readerRuntimeService.js", async (importOriginal) => ({ ...(await importOriginal()),
  updateReaderCuratorProfile: vi.fn(async (args) => { mocks.calls.push(args); return { profile: { displayName: args.patch.displayName ?? null } }; }) }));
vi.mock("../moderationArch/textSafety/textScreening.js", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, screenText: (...a) => { if (mocks.screenDown) throw new Error("list unreadable"); return real.screenText(...a); } };
});

const { default: readerRouter } = await import("../verseArch/recipes/readerRoutes.js");
const app = express();
app.use(express.json());
app.use("/verses", readerRouter);
const save = (body) => request(app).patch("/verses/61/reader/curator/me").send(body);
beforeEach(() => { mocks.calls.length = 0; mocks.screenDown = false; });

describe("the curator profile save is screened before the write (android #1326)", () => {
  test.each([
    ["displayName", { displayName: "[sweep-test] zqxv-canary-refuse" }],
    ["bio", { bio: "[sweep-test] zqxv-canary-refuse" }],
    ["a link label", { links: [{ label: "zqxv-canary-refuse", url: "https://example.test" }] }],
    ["a link URL", { links: [{ label: "site", url: "https://example.test/zqxv-canary-refuse" }] }],
  ])("refuse tier in %s: 422 content_refused, nothing written", async (_f, body) => {
    const res = await save(body);
    expect([res.status, res.body.code, res.body.surface]).toEqual([422, "content_refused", "verse_profile"]);
    expect(mocks.calls).toHaveLength(0);
  });
  test("hold tier: refused, never held (reason hold_refuse_only_surface), nothing written", async () => {
    const res = await save({ bio: "[sweep-test] zqxv-canary-hold" });
    expect([res.status, res.body.code, res.body.reason]).toEqual([422, "content_refused", "hold_refuse_only_surface"]);
    expect(mocks.calls).toHaveLength(0);
  });
  test("an unusable screen fails closed: 503 text_screening_unavailable, nothing written", async () => {
    mocks.screenDown = true;
    const res = await save({ bio: "[sweep-test] hello" });
    expect([res.status, res.body.code]).toEqual([503, "text_screening_unavailable"]);
    expect(mocks.calls).toHaveLength(0);
  });
  test("ordinary text saves as before (the service is called once with the patch)", async () => {
    const res = await save({ displayName: "[sweep-test] Curator", bio: "[sweep-test] hello" });
    expect(res.status).toBe(200);
    expect(mocks.calls).toEqual([expect.objectContaining({ verseId: "61", userId: 41, patch: { displayName: "[sweep-test] Curator", bio: "[sweep-test] hello" } })]);
  });
});
