// CHILD-SAFETY-L1 chunk 2 (PLATFORM-SWEEP Part 3), on mocks: the report-pending
// case clock and queue, the restricted known-content code (backend, portal
// mirror, the lift guard), the platform heartbeat carrying the known-content
// summary, and its tolerance of a schema without the column. The quarantine
// itself (the live ban layer reading the match suspension) is proven on a
// disposable Postgres in tests/childSafetyL1Evidence.pgproof.mjs.
import { describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";

const calls = vi.hoisted(() => ({ list: [] }));
vi.mock("../shared/db.js", () => {
  const builder = () => {
    const q = {
      select: (...a) => (calls.list.push(["select", ...a]), q),
      order: (...a) => (calls.list.push(["order", ...a]), q),
      range: (...a) => (calls.list.push(["range", ...a]), q),
      eq: (...a) => (calls.list.push(["eq", ...a]), q),
      then: (resolve) => resolve({
        data: [
          { case_reference: "RORA-a", subject_type: "upload_admission", subject_id: "e1", state: "awaiting_external_report", external_report_status: "not_reported", opened_at: "2026-10-28T00:00:00Z" },
          { case_reference: "RORA-b", subject_type: "post", subject_id: "9", state: "awaiting_external_report", external_report_status: "reported", opened_at: "2026-10-27T00:00:00Z" },
        ],
        error: null, count: 2,
      }),
    };
    return q;
  };
  return { supabase: { from: () => builder(), rpc: async () => ({ data: null, error: null }) } };
});

const caseService = await import("../moderationArch/privilege/childSafetyCaseService.js");
const contracts = await import("../moderationArch/shared/contracts.js");
const guard = await import("../moderationArch/privilege/moderationDecisionGuard.js");
const portalSafety = await import("../../rora-admin-portal/src/lib/mediaSafety.js");
const clock = await import("../../rora-admin-portal/src/lib/caseClock.js");
const { createPlatformHeartbeatWriter } = await import("../verseArch/platformHeartbeat/platformHeartbeatWriter.js");
const { createPlatformHeartbeatModel } = await import("../verseArch/platformHeartbeat/platformHeartbeatModel.js");
const stageModule = await import("../mediaArch/knownContent/admissionStage.js");

describe("report-pending case clock (§4.6)", () => {
  test("withCaseClock marks only awaiting-and-unreported cases, and names a blocked upload", () => {
    const pending = caseService.withCaseClock({ state: "awaiting_external_report", external_report_status: "not_reported", opened_at: "T", subject_type: "upload_admission" });
    expect(pending).toMatchObject({ reportPending: true, reportPendingSince: "T", subjectKind: "blocked_upload" });
    expect(caseService.withCaseClock({ state: "awaiting_external_report", external_report_status: "reported", opened_at: "T", subject_type: "post" }))
      .toMatchObject({ reportPending: false, reportPendingSince: null, subjectKind: "content" });
    expect(caseService.withCaseClock({ state: "open", external_report_status: "not_reported", opened_at: "T", subject_type: "post" }).reportPending).toBe(false);
  });

  test("the report-pending queue filters both axes and lists the oldest first; rows carry the clock", async () => {
    calls.list = [];
    const out = await caseService.listCases({ reportPending: true });
    expect(calls.list).toContainEqual(["eq", "state", "awaiting_external_report"]);
    expect(calls.list).toContainEqual(["eq", "external_report_status", "not_reported"]);
    const firstOrder = calls.list.find((c) => c[0] === "order");
    expect(firstOrder).toEqual(["order", "opened_at", { ascending: true }]);
    expect(String(calls.list.find((c) => c[0] === "select")[1])).toContain("origin");
    expect(out.cases[0]).toMatchObject({ reportPending: true, subjectKind: "blocked_upload" });
  });

  test("the default listing keeps its order (open work first, then most recently touched)", async () => {
    calls.list = [];
    await caseService.listCases({});
    expect(calls.list.filter((c) => c[0] === "order").map((c) => c[1])).toEqual(["resolved_at", "updated_at"]);
    expect(calls.list.some((c) => c[0] === "eq")).toBe(false);
  });

  test("the route passes reportPending through and reports it in appliedFilters", () => {
    const router = readFileSync(new URL("../moderationArch/privilege/privilegeRouter.js", import.meta.url), "utf8");
    expect(router).toMatch(/const reportPending = req\.query\.reportPending === "true";/);
    expect(router).toMatch(/appliedFilters: \{ state, externalReportStatus, reportPending \}/);
  });

  test("portal clock: age labels, the one-day attention mark, and the blocked-upload subject label", () => {
    const start = "2026-10-28T00:00:00Z";
    const at = (ms) => Date.parse(start) + ms;
    expect(clock.caseAge(start, at(45 * 60000))).toMatchObject({ label: "45m", attention: false });
    expect(clock.caseAge(start, at((3 * 60 + 12) * 60000))).toMatchObject({ label: "3h 12m", attention: false });
    expect(clock.caseAge(start, at((52 * 60) * 60000))).toMatchObject({ label: "2d 4h", attention: true });
    expect(clock.caseAge("not a date")).toBe(null);
    expect(clock.isReportPending({ reportPending: false, state: "awaiting_external_report", external_report_status: "not_reported" })).toBe(false);
    expect(clock.isReportPending({ state: "awaiting_external_report", external_report_status: "not_reported" })).toBe(true);
    expect(clock.caseSubjectLabel({ subject_type: "upload_admission", subject_id: "e1" })).toBe("Blocked upload (known-content match) · evidence e1");
    expect(clock.caseSubjectLabel({ subject_type: "post", subject_id: "9" })).toBe("post:9");
  });

  test("the Safety screen wires the clock, the queue filter and the no-media note for a blocked upload", () => {
    const screen = readFileSync(new URL("../../rora-admin-portal/src/screens/SafetyScreen.jsx", import.meta.url), "utf8");
    expect(screen).toContain('reportPending: pendingOnly ? "true" : undefined');
    expect(screen).toContain("<PendingClock row={row} now={now} />");
    expect(screen).toContain('selected.subjectKind === "blocked_upload"');
    expect(screen).not.toMatch(/blocked_upload[\s\S]{0,400}<img/);
  });
});

describe("the restricted known-content code", () => {
  test("child_safety_match is a restricted system code the owner never sees, and the portal mirror matches the server set", () => {
    expect(contracts.SYSTEM_REASON_CODES.CHILD_SAFETY_MATCH).toBe("child_safety_match");
    expect(contracts.CHILD_SAFETY_RESTRICTED_CODES.has("child_safety_match")).toBe(true);
    expect(contracts.ownerSafeReasonCode("child_safety_match")).toBe(null);
    expect([...portalSafety.CHILD_SAFETY_RESTRICTED_CODES].sort()).toEqual([...contracts.CHILD_SAFETY_RESTRICTED_CODES].sort());
  });

  test("a person cannot attach it, and only a safety operator can lift the suspension it rides on", async () => {
    expect(() => guard.validateHumanReasonCodes(["child_safety_match"])).toThrow();
    const state = { reason_codes: ["csam_match", "child_safety_match"] };
    const db = { from: () => { const q = { select: () => q, eq: () => q, not: () => q, limit: async () => ({ data: [], error: null }) }; return q; } };
    await expect(guard.assertMayDecideSubject({ actor: { tier: "mod" }, action: "lift_ban", subjectType: "user_profile", subjectId: "70", state, db }))
      .rejects.toMatchObject({ code: "child_safety_restricted" });
    await expect(guard.assertMayDecideSubject({ actor: { tier: "admin" }, action: "lift_ban", subjectType: "user_profile", subjectId: "70", state, db }))
      .resolves.toMatchObject({ restricted: true });
  });
});

describe("Shield in the platform heartbeat (§5)", () => {
  const silent = { info() {}, warn() {}, error() {} };

  test("each tick carries the components summary; a throwing provider never costs the tick", async () => {
    const rows = [];
    const model = { recordTick: async (row) => (rows.push(row), { ok: true }) };
    const writer = createPlatformHeartbeatWriter({ model, logger: silent, writerId: "api:test", components: () => ({ knownContent: { state: "ready", successRate: 1 } }) });
    await writer.tickOnce({ at: new Date("2026-10-28T00:00:00Z") });
    expect(rows[0].components).toEqual({ knownContent: { state: "ready", successRate: 1 } });
    writer.setComponents(() => { throw new Error("boom"); });
    await writer.tickOnce({ at: new Date("2026-10-28T00:05:00Z") });
    expect(rows[1]).not.toHaveProperty("components");
    expect(rows).toHaveLength(2);
  });

  test("a database without the components column still records the tick (retried without it)", async () => {
    const sent = [];
    const db = { from: () => ({ upsert: async (row) => {
      sent.push(row);
      return row.components !== undefined
        ? { error: { code: "PGRST204", message: "Could not find the 'components' column of 'platform_heartbeats' in the schema cache" } }
        : { error: null };
    } }) };
    const model = createPlatformHeartbeatModel({ db, logger: silent });
    const out = await model.recordTick({ tick_at: "T", writer_id: "api:test", components: { knownContent: {} } });
    expect(out.ok).toBe(true);
    expect(sent).toHaveLength(2);
    expect(sent[1]).not.toHaveProperty("components");
  });

  test("the heartbeat summary is public-safe (no match count) and server.js wires it", () => {
    const summary = stageModule.knownContentHeartbeatSummary();
    expect(Object.keys(summary).sort()).toEqual(expect.arrayContaining(["state", "scans", "successRate", "p95Ms", "holds"]));
    expect(JSON.stringify(summary)).not.toMatch(/match(es|Count)/i);
    const server = readFileSync(new URL("../server.js", import.meta.url), "utf8");
    expect(server).toContain("startPlatformHeartbeat({ components: () => ({ knownContent: knownContentHeartbeatSummary() }) });");
  });
});
