/**
 * CS-3 follow-up (android #1502 CS-GROOMING-VERSE-LOCAL, PS-SAFE-API-908; contract report-reasons-2026-10-31.2):
 * a child-safety reason on the Verse-local report sheet never reaches Verse moderators. The real moderationRoutes
 * router and the real Verse target resolution run over in-memory tables; the global reportingService.submitReport
 * (the restricted child-safety flow, proven elsewhere) is a recorder here.
 *
 *   npx vitest run tests/verseChildSafetyReportRouting.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture-key";
  return { memory: null, submitted: [], submitError: null };
});
const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../shared/db.js", () => ({
  supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
// The route's keyed limiter (10 reports an hour per actor) is not under test here; these tests file more than ten.
vi.mock("../shared/rateLimit.js", async (importOriginal) => ({ ...(await importOriginal()), rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const actor = req.get("x-actor");
    if (!actor) return res.status(401).json({ error: "Unauthorized" });
    req.user = { id: Number(actor) };
    return next();
  },
}));
const OWNER = 7, REPORTER = 40, REPORTED = 44, OUTSIDER = 50;
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVerseById: vi.fn(async (verseId) => (Number(verseId) === 41 ? { verse_id: 41, owner_user_id: OWNER, governance: null } : null)),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => ({
    [REPORTER]: { verse_id: 41, user_id: REPORTER, subaccount_id: 940, status: "active", role: "member" },
    [REPORTED]: { verse_id: 41, user_id: REPORTED, subaccount_id: 944, status: "active", role: "member" },
  }[Number(userId)] || null)),
}));
vi.mock("../moderationArch/moderation/reportingService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  submitReport: vi.fn(async (args) => {
    if (mocks.submitError) throw mocks.submitError;
    mocks.submitted.push(args);
    return { report: { id: "c0ffee00-0000-4000-8000-000000000001", status: "open" }, autoActioned: false };
  }),
}));

const { default: router } = await import("../verseArch/moderationRoutes.js");
const app = () => { const s = express(); s.use(express.json()); s.use("/verses", router); return s; };
const post = (body, actor = REPORTER) => request(app()).post("/verses/41/moderation/reports").set("x-actor", String(actor)).send(body);
const MSG = "11111111-0000-4000-8000-000000000001";

beforeEach(() => {
  mocks.submitted = []; mocks.submitError = null;
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: 41, owner_user_id: OWNER, template_key: "aesthetic_club", status: "active" }],
    verse_memberships: [
      { id: 1, verse_id: 41, user_id: REPORTER, subaccount_id: 940, status: "active", role: "member" },
      { id: 2, verse_id: 41, user_id: REPORTED, subaccount_id: 944, status: "active", role: "member" },
    ],
    verse_chat_rooms: [{ id: 2, verse_id: 41, status: "active" }],
    verse_chat_channels: [{ id: 3, room_id: 2, verse_id: 41, status: "active" }],
    verse_chat_messages: [{ id: MSG, channel_id: 3, room_id: 2, sender_subaccount_id: 944 }],
    rora_posts: [{ id: 5001, verse_id: "41", user_id: REPORTED, verse_subaccount_id: 944 }],
    verse_moderation_reports: [],
    verse_moderation_actions: [],
  });
});

describe("CS-GROOMING-VERSE-LOCAL: child-safety reasons leave the Verse", () => {
  test.each(["csam", "child_grooming"])("%s on a chat message: filed globally as verse_chat_message; no Verse moderation report", async (reason) => {
    const res = await post({ target_type: "message", channel_id: 3, room_id: 2, message_id: MSG, reason, details: "[sweep-test] fixture" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ childSafety: true, reportId: "c0ffee00-0000-4000-8000-000000000001", status: "open", available: true });
    expect(res.body.report).toBeUndefined();
    expect(mocks.submitted).toEqual([{ reporterUserId: REPORTER, reporterSubaccountId: 940, subjectType: "verse_chat_message", subjectId: MSG,
      originArchitecture: "verse", verseType: "aesthetic_club", reasonCode: reason, details: "[sweep-test] fixture" }]);
    expect(mocks.memory.tables.verse_moderation_reports).toHaveLength(0);
  });

  test("on a post: filed as post; on a member: filed as that member's persona in this Verse (verse_profile)", async () => {
    expect((await post({ target_type: "post", post_id: 5001, reason: "child_grooming" })).status).toBe(201);
    expect((await post({ target_type: "user", reported_user_id: REPORTED, reason: "child_grooming" })).status).toBe(201);
    expect(mocks.submitted.map((s) => [s.subjectType, s.subjectId])).toEqual([["post", "5001"], ["verse_profile", "944"]]);
    expect(mocks.memory.tables.verse_moderation_reports).toHaveLength(0);
  });

  test("a target with no global child-safety subject (channel, verse, resource, prompt, ...) is refused; nothing is filed anywhere", async () => {
    for (const target of [{ target_type: "channel", channel_id: 3 }, { target_type: "verse" }, { target_type: "resource", message_id: "r-1" }, { target_type: "prompt", message_id: "p-1" }]) {
      const res = await post({ ...target, reason: "csam" });
      expect(res.status, target.target_type).toBe(422);
      expect(res.body.code).toBe("child_safety_target_unsupported");
    }
    expect(mocks.submitted).toHaveLength(0);
    expect(mocks.memory.tables.verse_moderation_reports).toHaveLength(0);
  });

  test("a message from another Verse, a member who isn't one, yourself, or an outsider reporter: refused, nothing filed", async () => {
    mocks.memory.tables.verse_chat_messages.push({ id: "22222222-0000-4000-8000-000000000002", channel_id: 99, room_id: 98 });
    const foreign = await post({ target_type: "message", message_id: "22222222-0000-4000-8000-000000000002", reason: "csam" });
    expect(foreign.status).toBeGreaterThanOrEqual(400);
    const ghost = await post({ target_type: "user", reported_user_id: 999, reason: "csam" });
    expect(ghost.status).toBeGreaterThanOrEqual(400);
    const self = await post({ target_type: "user", reported_user_id: REPORTER, reason: "child_grooming" });
    expect([self.status, self.body.code]).toEqual([400, "report_own_content"]);
    const outsider = await post({ target_type: "message", channel_id: 3, room_id: 2, message_id: MSG, reason: "csam" }, OUTSIDER);
    expect(outsider.status).toBeGreaterThanOrEqual(400);
    expect(mocks.submitted).toHaveLength(0);
    expect(mocks.memory.tables.verse_moderation_reports).toHaveLength(0);
  });

  test("the global flow's typed refusals pass through (a duplicate is 409); nothing reaches the Verse queue", async () => {
    mocks.submitError = Object.assign(new Error("You have already reported this content"), { status: 409, code: "report_duplicate" });
    const res = await post({ target_type: "message", channel_id: 3, room_id: 2, message_id: MSG, reason: "child_grooming" });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("report_duplicate");
    expect(mocks.memory.tables.verse_moderation_reports).toHaveLength(0);
  });

  test("ordinary reasons still go to this Verse's moderators, exactly as before", async () => {
    const res = await post({ target_type: "message", channel_id: 3, room_id: 2, message_id: MSG, reason: "spam" });
    expect(res.status).toBe(201);
    expect(res.body.childSafety).toBeUndefined();
    expect(mocks.submitted).toHaveLength(0);
    expect(mocks.memory.tables.verse_moderation_reports).toHaveLength(1);
    expect(mocks.memory.tables.verse_moderation_reports[0].reason).toBe("spam");
  });

  test("an unknown reason is still refused by the schema", async () => {
    expect((await post({ target_type: "message", message_id: MSG, reason: "self_harm" })).status).toBe(400);
  });
});
