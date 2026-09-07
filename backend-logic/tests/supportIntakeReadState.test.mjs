// A submission is only "new" until somebody actually opens it, and it must stay
// new until then — a list render, a count refresh or a second operator opening
// the same report must not quietly consume that state. These checks drive the
// real service functions over an in-memory stand-in for the two tables so the
// lifecycle is exercised rather than asserted.
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const tables = { bug_reports: [], feedback_submissions: [] };

  class Query {
    constructor(name, mode) {
      this.rows = tables[name];
      this.name = name;
      this.mode = mode;          // "count" | "update" | "read"
      this.filters = [];
      this.patch = null;
    }
    select(_cols, opts) { if (opts?.count) this.mode = "count"; return this; }
    update(patch) { this.mode = "update"; this.patch = patch; return this; }
    is(col, value) { this.filters.push((r) => (r[col] ?? null) === value); return this; }
    eq(col, value) { this.filters.push((r) => r[col] === value); return this; }
    neq(col, value) { this.filters.push((r) => r[col] !== value); return this; }
    #matched() { return this.rows.filter((r) => this.filters.every((f) => f(r))); }
    #settle() {
      const matched = this.#matched();
      if (this.mode === "count") return { data: null, count: matched.length, error: null };
      if (this.mode === "update") {
        matched.forEach((r) => Object.assign(r, this.patch));
        return { data: matched.map((r) => ({ id: r.id })), error: null };
      }
      return { data: matched, error: null };
    }
    then(resolve, reject) { return Promise.resolve(this.#settle()).then(resolve, reject); }
  }

  return {
    tables,
    supabase: { from: vi.fn((name) => new Query(name)) },
  };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../shared/logger.js", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

const bugs = await import("../moderationArch/bugReport/bugReportService.js");
const feedback = await import("../moderationArch/feedback/feedbackService.js");
const { PRIVILEGE_TIERS, BUG_SEVERITY_LEVELS } = await import("../moderationArch/shared/contracts.js");

beforeEach(() => {
  mocks.tables.bug_reports = [
    { id: "b1", severity_level: BUG_SEVERITY_LEVELS.CRITICAL, first_viewed_at: null, first_viewed_by: null },
    { id: "b2", severity_level: BUG_SEVERITY_LEVELS.MODERATE, first_viewed_at: null, first_viewed_by: null },
    { id: "b3", severity_level: BUG_SEVERITY_LEVELS.MINOR, first_viewed_at: "2026-09-01T00:00:00.000Z", first_viewed_by: 7 },
  ];
  mocks.tables.feedback_submissions = [
    { id: "f1", first_viewed_at: null, first_viewed_by: null },
    { id: "f2", first_viewed_at: null, first_viewed_by: null },
  ];
});

describe("a submission stays new until it is opened", () => {
  test("an unopened report is counted as new; an opened one is not", async () => {
    expect(await bugs.countUnviewedBugReports(PRIVILEGE_TIERS.ROOT)).toBe(2);
  });

  test("opening one consumes exactly that one", async () => {
    expect(await bugs.markBugReportViewed("b2", 42)).toBe(true);
    expect(await bugs.countUnviewedBugReports(PRIVILEGE_TIERS.ROOT)).toBe(1);
    expect(mocks.tables.bug_reports.find((r) => r.id === "b2").first_viewed_by).toBe(42);
  });

  test("a second operator opening the same report does NOT rewrite who saw it first", async () => {
    await bugs.markBugReportViewed("b2", 42);
    const firstSeen = mocks.tables.bug_reports.find((r) => r.id === "b2").first_viewed_at;

    // The `.is(first_viewed_at, null)` guard is what makes this idempotent; if
    // it were dropped, the second call would silently steal the attribution.
    expect(await bugs.markBugReportViewed("b2", 99)).toBe(false);
    const row = mocks.tables.bug_reports.find((r) => r.id === "b2");
    expect(row.first_viewed_at).toBe(firstSeen);
    expect(row.first_viewed_by).toBe(42);
  });

  test("the count an admin sees excludes the reports only root may open", async () => {
    // b1 is critical and routes to root only. If it counted here, an admin would
    // see a NEW badge for something they cannot open — a permanently stuck count.
    expect(await bugs.countUnviewedBugReports(PRIVILEGE_TIERS.ADMIN)).toBe(1);
  });

  test("feedback follows the same lifecycle", async () => {
    expect(await feedback.countUnviewedFeedback()).toBe(2);
    expect(await feedback.markFeedbackViewed("f1", 42)).toBe(true);
    expect(await feedback.countUnviewedFeedback()).toBe(1);
    expect(await feedback.markFeedbackViewed("f1", 99)).toBe(false);
    expect(mocks.tables.feedback_submissions.find((r) => r.id === "f1").first_viewed_by).toBe(42);
  });

  test("a new arrival is new again, even after the inbox was emptied", async () => {
    await bugs.markBugReportViewed("b1", 42);
    await bugs.markBugReportViewed("b2", 42);
    expect(await bugs.countUnviewedBugReports(PRIVILEGE_TIERS.ROOT)).toBe(0);

    mocks.tables.bug_reports.push({
      id: "b4", severity_level: BUG_SEVERITY_LEVELS.MODERATE, first_viewed_at: null, first_viewed_by: null,
    });
    expect(await bugs.countUnviewedBugReports(PRIVILEGE_TIERS.ROOT)).toBe(1);
  });
});

test("the fixtures use severities the product actually defines", () => {
  const defined = new Set(Object.values(BUG_SEVERITY_LEVELS));
  for (const row of mocks.tables.bug_reports) {
    expect(defined.has(row.severity_level)).toBe(true);
  }
});
