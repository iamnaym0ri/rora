/**
 * VERSE-B6 D-RECOVERY-01: a moderator who sent a report decision and lost the
 * answer can learn the report's CURRENT state in one read.
 *
 *   - GET /verses/:id/moderation/reports/:reportId: owner or moderator, same
 *     projection as the queue, 404 REPORT_NOT_FOUND for another Verse's or a
 *     missing id, 503 REPORT_READ_FAILED for a failed read (never "absent");
 *   - the queue's failed read is 503 REPORTS_READ_FAILED, never an empty 200.
 *
 * The real `moderationRoutes` router and `verseModerationService` run over
 * in-memory tables (supertest); only the Verse row and memberships are doubled.
 * Run: npx vitest run tests/verseB6ReportRecovery.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-report-recovery.env";
  process.env.SUPABASE_URL = "https://storage.b6-recovery.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-recovery-tests-not-a-real-key";
  return { memory: null };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (...args) => mocks.memory.client.from(...args),
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const actor = req.get("x-actor");
    if (!actor) return res.status(401).json({ error: "Unauthorized" });
    req.user = { id: Number(actor) };
    return next();
  },
}));
const OWNER = 7, MOD = 30, MEMBER = 40, OUTSIDER = 50;
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVerseById: vi.fn(async (verseId) => (Number(verseId) === 41 ? { verse_id: 41, owner_user_id: OWNER, governance: null } : null)),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => ({
    [MOD]: { verse_id: 41, user_id: MOD, subaccount_id: 930, status: "active", role: "mod" },
    [MEMBER]: { verse_id: 41, user_id: MEMBER, subaccount_id: 940, status: "active", role: "member" },
  }[Number(userId)] || null)),
}));

const { default: router } = await import("../verseArch/moderationRoutes.js");

function app() {
  const server = express();
  server.use(express.json());
  server.use("/verses", router);
  return server;
}
const reportRow = (id, overrides = {}) => ({
  id, verse_id: 41, target_type: "message", channel_id: 3, room_id: 2, message_id: `m-${id}`, reported_user_id: 44,
  reporter_user_id: 21, reporter_type: "user", reporter_ref: null, reason: "spam", details: "Adverts", status: "open",
  severity: "low", metadata: { internal: "x" }, created_at: "2026-10-21T00:00:00Z", updated_at: "2026-10-21T00:00:00Z",
  resolved_at: null, resolved_by: null, resolution_note: null, ...overrides,
});
const get = (path, actor = OWNER) => request(app()).get(path).set("x-actor", String(actor));

beforeEach(() => {
  // Report 5 is old; 60 newer open reports bury it beyond the queue's first page.
  const newer = Array.from({ length: 60 }, (_, i) => reportRow(100 + i));
  mocks.memory = createMemoryTables({
    verse_moderation_reports: [reportRow(5), ...newer, reportRow(9, { verse_id: 99 })],
    verse_moderation_actions: [],
  });
});

describe("D-RECOVERY-01: one report by id", () => {
  test("a lost decision is recoverable in one read, even beyond the queue's first page", async () => {
    // The decision committed (the PATCH answer was lost): the row now says so.
    Object.assign(mocks.memory.tables.verse_moderation_reports.find((r) => r.id === 5),
      { status: "resolved", resolved_by: MOD, resolved_at: "2026-10-21T12:00:00Z", resolution_note: "handled" });

    const firstPage = await get("/verses/41/moderation/reports");
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.reports).toHaveLength(50);
    expect(firstPage.body.reports.some((r) => r.id === 5)).toBe(false);

    const one = await get("/verses/41/moderation/reports/5", MOD);
    expect(one.status).toBe(200);
    expect(one.body.report).toMatchObject({ id: 5, status: "resolved", resolved_by: MOD, resolution_note: "handled" });
    // Same projection as the queue: no reporter id, no raw metadata.
    expect(one.body.report).not.toHaveProperty("reporter_user_id");
    expect(one.body.report).not.toHaveProperty("metadata");
    expect(one.body.report.reporter).toEqual({ kind: "member", isYou: false });
  });

  test("an open report reads as open (the decision did not commit)", async () => {
    const one = await get("/verses/41/moderation/reports/5");
    expect(one.status).toBe(200);
    expect(one.body.report.status).toBe("open");
  });

  test("another Verse's report and an unknown id are 404 REPORT_NOT_FOUND", async () => {
    for (const id of [9, 777]) {
      const res = await get(`/verses/41/moderation/reports/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("REPORT_NOT_FOUND");
      expect(res.body).not.toHaveProperty("report");
    }
  });

  test("the queue's gate applies: member and outsider 403, signed-out 401, bad id 400", async () => {
    expect((await get("/verses/41/moderation/reports/5", MEMBER)).status).toBe(403);
    expect((await get("/verses/41/moderation/reports/5", OUTSIDER)).status).toBe(403);
    expect((await request(app()).get("/verses/41/moderation/reports/5")).status).toBe(401);
    for (const bad of ["0", "-1", "abc", "1.5"]) {
      expect((await get(`/verses/41/moderation/reports/${bad}`)).status).toBe(400);
    }
  });

  test("a failed read is 503 REPORT_READ_FAILED, never an absent report", async () => {
    mocks.memory = createMemoryTables({ verse_moderation_reports: [reportRow(5)] },
      { failures: { "verse_moderation_reports:select": Object.assign(new Error("isolated read failure"), { code: "08006" }) } });
    const res = await get("/verses/41/moderation/reports/5");
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("REPORT_READ_FAILED");
  });

  test("before the moderation tables exist: 404 with available:false", async () => {
    mocks.memory = createMemoryTables({}, { failures: { "verse_moderation_reports:select": Object.assign(new Error("relation \"public.verse_moderation_reports\" does not exist"), { code: "42P01" }) } });
    const res = await get("/verses/41/moderation/reports/5");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: "REPORT_NOT_FOUND", available: false });
  });
});

describe("D-RECOVERY-01: the queue never reports a failed read as empty", () => {
  test("a failed queue read is 503 REPORTS_READ_FAILED", async () => {
    mocks.memory = createMemoryTables({ verse_moderation_reports: [reportRow(5)] },
      { failures: { "verse_moderation_reports:select": Object.assign(new Error("isolated read failure"), { code: "08006" }) } });
    const res = await get("/verses/41/moderation/reports?status=open");
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("REPORTS_READ_FAILED");
  });

  test("a genuinely empty queue is still 200 []; a missing table is still available:false", async () => {
    mocks.memory = createMemoryTables({ verse_moderation_reports: [] });
    const empty = await get("/verses/41/moderation/reports");
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ reports: [], available: true, nextCursor: null });
    mocks.memory = createMemoryTables({}, { failures: { "verse_moderation_reports:select": Object.assign(new Error("relation does not exist"), { code: "42P01" }) } });
    const missing = await get("/verses/41/moderation/reports");
    expect(missing.status).toBe(200);
    expect(missing.body).toMatchObject({ reports: [], available: false });
  });

  test("pagination still walks every report (the cursor contract is unchanged)", async () => {
    const seen = [];
    let cursor = null;
    for (let page = 0; page < 5; page += 1) {
      const res = await get(`/verses/41/moderation/reports${cursor ? `?cursor=${cursor}` : ""}`);
      expect(res.status).toBe(200);
      seen.push(...res.body.reports.map((r) => r.id));
      cursor = res.body.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toContain(5);
    expect(seen).toHaveLength(61);
  });
});
