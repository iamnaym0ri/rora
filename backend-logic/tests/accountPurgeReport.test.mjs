// THE PURGE MUST NOT DISCARD ITS OWN EVIDENCE (A4R, R3).
//
// `purge_account_database_v2` returns a per-table row report and `purgeUserData`
// hands it back. `purgeAccount` dropped it, so after a purge ran there was no
// way to answer "did that account's rows really leave table X?" — the counting
// had to happen before and after, by hand, which is exactly what nobody can do
// for an erasure that already happened.
//
// The other half of the requirement is that the report stay free of the person:
// table names, column names and integers, and nothing else.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ logs: [], report: [], claim: null, purgeThrows: null, steps: [], purged: false }));

vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../mediaArch/mediaInvalidation.js", () => ({ dispatchMediaInvalidation: async () => {} }));
vi.mock("../roraArch/services/verseOwnershipService.js", () => ({ loadOwnedVerseSummaries: async () => [] }));
vi.mock("../roraArch/models/identityModel.js", () => ({ findUserByIdentifier: async () => null }));
vi.mock("../roraArch/models/sessionModel.js", () => ({ deleteOtherSessionsForUser: async () => true }));
vi.mock("../roraArch/services/accountCleanupService.js", () => ({
  runCleanupPrerequisites: async () => ({ subjectEmail: "departing@example.invalid" }),
}));
vi.mock("../roraArch/models/accountDeletionModel.js", () => ({
  claimPurge: async () => state.claim,
  purgeUserData: async () => {
    if (state.purgeThrows) throw Object.assign(new Error("nope"), { code: state.purgeThrows });
    return { ok: true, steps: state.report, failures: [] };
  },
  recordStep: async (_id, _token, step) => { state.steps.push(step); },
  markPurged: async () => { state.purged = true; },
  describeManifest: () => ({ entries: 100, columns: 106, counts: {} }),
  findPendingRequest: async () => null,
  listDueRequests: async () => [],
  createRequest: async () => null,
  cancelRequest: async () => null,
}));
vi.mock("../shared/logger.js", async (importOriginal) => {
  const actual = await importOriginal();
  const { Writable } = await import("node:stream");
  const sink = new Writable({ write(chunk, _e, cb) { state.logs.push(String(chunk)); cb(); } });
  return { ...actual, logger: actual.createLogger({ destination: sink, pretty: false }) };
});

const { purgeAccount } = await import("../roraArch/services/accountDeletionService.js");

/** The one log line the report travels in. */
function reportLine() {
  const found = state.logs
    .map((line) => { try { return JSON.parse(line); } catch { return null; } })
    .filter((entry) => entry?.context === "purgeAccount.database");
  expect(found.length).toBe(1);
  return found[0];
}

beforeEach(() => {
  state.logs = []; state.steps = []; state.purged = false; state.purgeThrows = null;
  state.claim = { id: 4242, claim_token: "0f5f3a1e-0000-4000-8000-00000000abcd", cleanup_user_id: 276 };
  state.report = [
    { table: "verse_member_first_join", column: "user_id", rows: 3 },
    { table: "verse_content_publications", column: "user_id", rows: 0 },
    { table: "notifications", column: "user_id", rows: 11 },
    { table: "rora_main_settings", column: "user_id", rows: 1 },
    { table: "privileged_accounts", column: "linked_user_id", rows: 0 },
  ];
});
afterEach(() => vi.clearAllMocks());

describe("the per-table purge report", () => {
  it("a purge of a user with rows in several tables produces a complete report", async () => {
    const result = await purgeAccount({ id: 4242 });
    expect(result).toEqual({ ok: true });

    const line = reportLine();
    expect(line.userId).toBe(276);
    expect(line.requestId).toBe(4242);
    // Complete: every manifest entry the function reported, not just the ones
    // that had rows. A table that reported 0 when you expected rows is evidence.
    expect(line.manifestEntries).toBe(5);
    expect(line.perTable).toEqual(state.report);
    expect(line.rowsDeleted).toBe(15);
    // And the short answer, for a human scanning a production log.
    expect(line.clearedTables).toEqual([
      { table: "verse_member_first_join", column: "user_id", rows: 3 },
      { table: "notifications", column: "user_id", rows: 11 },
      { table: "rora_main_settings", column: "user_id", rows: 1 },
    ]);
  });

  it("says what it covers, so the number is not read as the whole purge", async () => {
    await purgeAccount({ id: 4242 });
    // The hand-written detachment SQL runs before the manifest loop inside the
    // same transaction, so a manifest entry can honestly report 0.
    expect(reportLine().covers).toMatch(/manifest entries only/);
  });

  it("logs counts and names only — never a value from a deleted row", async () => {
    await purgeAccount({ id: 4242 });
    const line = reportLine();
    for (const entry of [...line.perTable, ...line.clearedTables]) {
      expect(Object.keys(entry).sort()).toEqual(["column", "rows", "table"]);
      expect(typeof entry.table).toBe("string");
      expect(typeof entry.column).toBe("string");
      expect(typeof entry.rows).toBe("number");
    }
    // The subject's own address passes through purgeAccount on its way to the
    // staff-record review. It must not arrive in the log with the report.
    const raw = state.logs.join("\n");
    expect(raw).not.toContain("departing@example.invalid");
  });

  it("survives a report that is missing, malformed or partial rather than losing the purge", async () => {
    for (const steps of [undefined, null, "not-an-array"]) {
      state.logs = [];
      state.report = steps;
      const result = await purgeAccount({ id: 4242 });
      expect(result).toEqual({ ok: true });
      const line = reportLine();
      expect(line.manifestEntries).toBe(0);
      expect(line.rowsDeleted).toBe(0);
    }
    state.logs = [];
    state.report = [{ table: "notifications" }, { table: "x", column: "y", rows: "seven" }];
    await purgeAccount({ id: 4242 });
    expect(reportLine().perTable).toEqual([
      { table: "notifications", column: undefined, rows: 0 },
      { table: "x", column: "y", rows: 0 },
    ]);
  });

  it("reports nothing when the database phase did not run", async () => {
    state.purgeThrows = "copy_review_required";
    const result = await purgeAccount({ id: 4242 });
    expect(result).toEqual({ ok: false, reason: "copy_review_required" });
    expect(state.logs.filter((l) => l.includes("purgeAccount.database"))).toEqual([]);
    expect(state.purged).toBe(false);
  });

  it("does not report on a dry run, which purges nothing", async () => {
    const result = await purgeAccount({ id: 4242 }, { dryRun: true });
    expect(result.dryRun).toBe(true);
    expect(state.logs.filter((l) => l.includes("purgeAccount.database"))).toEqual([]);
  });

  it("does not report when the request could not be claimed", async () => {
    state.claim = null;
    const result = await purgeAccount({ id: 4242 });
    expect(result).toEqual({ ok: false, skipped: true, reason: "not_due_or_claimed" });
    expect(state.logs.filter((l) => l.includes("purgeAccount.database"))).toEqual([]);
  });
});
