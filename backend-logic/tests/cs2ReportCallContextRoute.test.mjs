// CS-2 / 16-6b (PS-AGE-API-907): POST /rora/main/moderation/report from inside a call. The REAL controller,
// reporting service and repository over in-memory rows; the database function (record_report_call_context_v1,
// proved on Postgres in cs2ReportCallContext.pgproof.mjs) is a fake here. No real report is filed.
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null, calls: [], answer: { data: "attached", error: null } }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../middlewares/requireAuth.js", () => ({ default: (req, res, next) => (req.session?.user?.id ? next() : res.status(401).json({ error: "Unauthorized" })) }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../moderationArch/moderation/policyService.js", () => ({ getActivePolicyId: async () => null,
  getAutoQuarantineThresholds: async () => ({ reportCount: 5 }), getAutoFlagThresholds: async () => ({ reportCount: 2 }) }));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordUserEvent: async () => {}, recordSystemEvent: async () => {}, recordPrivilegedEvent: async () => {}, getSubjectAuditTrail: async () => [] }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { default: moderationRouter } = await import("../moderationArch/moderationController.js");
const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.session = { user: { id: 30 } }; next(); }); app.use(moderationRouter);
const body = { subject_type: "user_profile", subject_id: "28", origin_architecture: "main", reason_code: "spam" };

beforeEach(() => {
  h.calls = []; h.answer = { data: "attached", error: null };
  h.store = createMemoryTables({ rora: [{ id: 30, username: "fixture_reporter" }, { id: 28, username: "fixture_subject" }, { id: 41, username: "fixture_subject_2" }], moderation_subject_state: [], child_safety_cases: [] },
    { rpc: { record_report_call_context_v1: async (args) => { h.calls.push(args); if (h.answer.error) return h.answer; return h.answer.data; } } });
});

describe("a report from inside a call", () => {
  test("the report is filed, then the call's details attached; the answer says so", async () => {
    const res = await request(app).post("/report").send({ ...body, call_session_id: "12" });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ reportId: expect.any(String), callContext: "attached" });
    expect(h.calls).toEqual([{ p_report: res.body.reportId, p_session: 12 }]);
    expect(h.store.tables.content_reports).toHaveLength(1);
  });

  test("an unproven call attaches nothing, and a failure answers 'unavailable': the report stands either way", async () => {
    h.answer = { data: "not_in_call", error: null };
    let res = await request(app).post("/report").send({ ...body, call_session_id: 12 });
    expect(res.status).toBe(201); expect(res.body.callContext).toBe("not_attached");
    h.answer = { data: null, error: { code: "PGRST202", message: "missing" } };
    res = await request(app).post("/report").send({ ...body, subject_id: "41", call_session_id: 12 });
    expect(res.status).toBe(201); expect(res.body.callContext).toBe("unavailable");
    expect(h.store.tables.content_reports).toHaveLength(2);
  });

  test("without a call the answer is unchanged; a malformed session id is refused by the schema before anything is filed", async () => {
    let res = await request(app).post("/report").send(body);
    expect(res.status).toBe(201); expect(res.body).not.toHaveProperty("callContext");
    expect(h.calls).toEqual([]);
    res = await request(app).post("/report").send({ ...body, call_session_id: "12; drop" });
    expect(res.status).toBe(400);
    expect(h.store.tables.content_reports).toHaveLength(1);
  });
});
