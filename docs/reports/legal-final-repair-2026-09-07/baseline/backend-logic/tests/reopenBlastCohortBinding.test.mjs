/**
 * R0 / C-1 — the reopen blast dispatches from the cohort that was approved.
 *
 * The recon recorded two structurally identical outbound-mail blasts with an
 * identical Preview → Dry run → Arm → step-up flow and two different
 * guarantees. The confirmation blast bound its approval to a hashed recipient
 * cohort; the reopen blast's intent scope was `{limit, days}`, so the approval
 * said "up to 500, 30-day window" and the send then re-ran its own query and
 * mailed whoever qualified at that moment — a claim code to a recipient nobody
 * reviewed.
 *
 * Everything here runs against an in-memory reservation table and a CAPTURING
 * MAIL STUB. No database, no scheduler, no provider, and no mail leaves the
 * process — the stub records the recipients so the test can assert exactly who
 * would have been contacted.
 */

import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    rows: [],
    sent: [],          // every recipient the mail stub was asked to contact
    allocated: 0,
  };

  /** A very small subset of the Supabase query builder: what this path uses. */
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.op = "select"; this.payload = null; this.limitN = Infinity; }
    select() { return this; }
    eq(column, value) { this.filters.push({ kind: "eq", column, value }); return this; }
    is(column, value) { this.filters.push({ kind: "is", column, value }); return this; }
    in(column, values) { this.filters.push({ kind: "in", column, values: values.map(String) }); return this; }
    order() { return this; }
    limit(n) { this.limitN = n; return this; }
    update(payload) { this.op = "update"; this.payload = payload; return this; }
    maybeSingle() { return this.then((r) => ({ data: r.data?.[0] ?? null, error: r.error })); }

    matched() {
      return state.rows.filter((row) => this.filters.every((f) => {
        if (f.kind === "eq") return String(row[f.column]) === String(f.value);
        if (f.kind === "is") return row[f.column] === f.value;
        if (f.kind === "in") return f.values.includes(String(row[f.column]));
        return true;
      }));
    }

    then(resolve) {
      const rows = [...this.matched()].sort((a, b) => a.id - b.id).slice(0, this.limitN);
      if (this.op === "update") {
        rows.forEach((row) => Object.assign(row, this.payload));
        return Promise.resolve(resolve({ data: rows.map((r) => ({ id: r.id })), error: null }));
      }
      return Promise.resolve(resolve({ data: rows.map((r) => ({ ...r })), count: rows.length, error: null }));
    }
  }

  return {
    state,
    supabase: { from: (table) => new Query(table) },
    sendTransactionalEmail: vi.fn(async ({ to }) => { state.sent.push(to); }),
    allocateReservationClaimCode: vi.fn(async () => {
      state.allocated += 1;
      return { rawCode: `RORA-TEST-${state.allocated}`, codeHash: `hash-${state.allocated}`, prefix: "RORA", last4: "TEST" };
    }),
  };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../roraArch/services/emailSender.js", () => ({
  sendTransactionalEmail: mocks.sendTransactionalEmail,
}));
// Claim codes are minted by the reservation contract. Stubbed so the test mints
// deterministic codes and never touches the real allocator.
vi.mock("../roraArch/contracts/usernameReservation.js", async (importOriginal) => ({
  ...(await importOriginal()),
  allocateReservationClaimCode: mocks.allocateReservationClaimCode,
}));

const { previewReopenBlast, executeReopenBlast, verifyReopenBlast, inspectReopenBlast } =
  await import("../controlPlaneArch/adapters/fulfillmentAdapter.js");
const adminOpsService = await import("../roraArch/services/adminOpsService.js");

function reservation(id, overrides = {}) {
  return {
    id,
    username: `handle_${id}`,
    reserved_for_email: `backer${id}@example.test`,
    reserved_for_name: `Backer ${id}`,
    status: "reserved",
    opening_invite_sent_at: null,
    confirmation_sent_at: null,
    claim_code_hash: null,
    ...overrides,
  };
}

beforeEach(() => {
  mocks.state.rows = [1, 2, 3].map((id) => reservation(id));
  mocks.state.sent = [];
  mocks.state.allocated = 0;
  mocks.sendTransactionalEmail.mockClear();
  mocks.allocateReservationClaimCode.mockClear();
});

describe("the preview carries the recipients, not just a count", () => {
  test("it returns the ordered cohort, its fingerprint and the claim window", async () => {
    const preview = await previewReopenBlast({ limit: 500, days: 30 });
    expect(preview.cohortIds).toEqual(["1", "2", "3"]);
    expect(preview.cohortSize).toBe(3);
    expect(preview.cohortFingerprint).toMatch(/^[0-9a-f]{64}$/);
    // `days` is a material send input: it decides how long each minted claim
    // code lives, so approving 30 must not authorise 365.
    expect(preview.days).toBe(30);
    expect(preview.effect).toMatch(/Only these recipients are mailed/);
  });

  test("an invalid claim window is refused before anything is read", async () => {
    await expect(previewReopenBlast({ limit: 500, days: 0 })).rejects.toMatchObject({ code: "invalid_days" });
    await expect(previewReopenBlast({ limit: 500, days: 400 })).rejects.toMatchObject({ code: "invalid_days" });
  });
});

describe("an unbound send is refused, not degraded", () => {
  test("executing with no approved cohort throws pre-effect and mails nobody", async () => {
    await expect(executeReopenBlast({ params: { limit: 500, days: 30 }, previewPayload: null }))
      .rejects.toMatchObject({ code: "cohort_binding_required", preEffect: true });
    expect(mocks.state.sent).toEqual([]);
  });

  test("a preview without cohortIds is equally refused", async () => {
    await expect(executeReopenBlast({
      params: { limit: 500, days: 30 },
      previewPayload: { limit: 500, days: 30, cohortSize: 3, cohortFingerprint: "abc" },
    })).rejects.toMatchObject({ code: "cohort_binding_required" });
    expect(mocks.state.sent).toEqual([]);
  });
});

describe("drift: nobody outside the approved cohort is ever contacted", () => {
  test("a reservation created after the approval is recorded and NOT mailed", async () => {
    const preview = await previewReopenBlast({ limit: 500, days: 30 });
    expect(preview.cohortIds).toEqual(["1", "2", "3"]);

    // Two more people reserve a username between approval and execution.
    mocks.state.rows.push(reservation(4), reservation(5));

    const result = await executeReopenBlast({ params: { limit: 500, days: 30 }, previewPayload: preview });

    expect(mocks.state.sent.sort()).toEqual([
      "backer1@example.test", "backer2@example.test", "backer3@example.test",
    ]);
    expect(mocks.state.sent).not.toContain("backer4@example.test");
    expect(mocks.state.sent).not.toContain("backer5@example.test");
    expect(result.newlyEligibleNotMailed).toBe(2);

    const verdict = verifyReopenBlast({ result });
    expect(verdict.outcome).toBe("verified");
    expect(verdict.evidence.newlyEligibleNotMailed).toBe(2);
    expect(verdict.evidence.note).toMatch(/deliberately not mailed/);
  });

  test("an approved recipient who became ineligible is reported as skipped, not silently dropped", async () => {
    const preview = await previewReopenBlast({ limit: 500, days: 30 });

    // Reservation 2 is claimed by its owner before the send runs.
    mocks.state.rows.find((row) => row.id === 2).status = "claimed";

    const result = await executeReopenBlast({ params: { limit: 500, days: 30 }, previewPayload: preview });

    expect(mocks.state.sent.sort()).toEqual(["backer1@example.test", "backer3@example.test"]);
    expect(result.stats.sent).toBe(2);
    expect(result.stats.skipped).toBe(1);
    expect(result.noLongerEligibleCount).toBe(1);
    expect(result.failures).toContainEqual({ id: "2", reason: "no_longer_eligible" });

    // Every approved recipient is accounted for as sent or skipped.
    const verdict = verifyReopenBlast({ result });
    expect(verdict.outcome).toBe("verified");
    expect(verdict.evidence.sent + verdict.evidence.skipped).toBe(result.approvedCohortSize);
  });
});

describe("replay and retry cannot double-send", () => {
  test("running the same approved cohort twice mails each recipient exactly once", async () => {
    const preview = await previewReopenBlast({ limit: 500, days: 30 });

    const first = await executeReopenBlast({ params: { limit: 500, days: 30 }, previewPayload: preview });
    expect(first.stats.sent).toBe(3);
    expect(mocks.state.sent).toHaveLength(3);

    // A replayed request with the SAME approved preview. In production the
    // single-use intent stops this first; the per-row guard is the second
    // line, and it is what this asserts.
    const second = await executeReopenBlast({ params: { limit: 500, days: 30 }, previewPayload: preview });
    expect(second.stats.sent).toBe(0);
    expect(second.stats.skipped).toBe(3);
    expect(mocks.state.sent).toHaveLength(3);
  });
});

describe("the approved window is what gets applied", () => {
  test("the claim deadline comes from the bound preview, not from a later parameter", async () => {
    const preview = await previewReopenBlast({ limit: 500, days: 7 });

    // The caller asks for 365 days at execution time. The bound approval wins.
    const result = await executeReopenBlast({ params: { limit: 500, days: 365 }, previewPayload: preview });
    expect(result.days).toBe(7);

    const mailed = mocks.state.rows.find((row) => row.id === 1);
    const windowDays = Math.round(
      (new Date(mailed.claim_deadline_at) - new Date(mailed.claim_window_started_at)) / 86400000,
    );
    expect(windowDays).toBe(7);
  });

  test("a cohort larger than the approved limit is refused", async () => {
    const preview = await previewReopenBlast({ limit: 500, days: 30 });
    await expect(adminOpsService.executeReservationReopenBlast({
      limit: 2, days: 30, dryRun: false, explicitIds: preview.cohortIds,
    })).rejects.toMatchObject({ code: "cohort_exceeds_limit" });
    expect(mocks.state.sent).toEqual([]);
  });
});

describe("the dry run stays a dry run", () => {
  test("it mails nobody and mints no codes", async () => {
    const result = await inspectReopenBlast({ params: { limit: 500, days: 30 } });
    expect(result.dryRun).toBe(true);
    expect(result.stats.sent).toBe(3);
    expect(mocks.state.sent).toEqual([]);
    expect(mocks.state.allocated).toBe(0);
    expect(mocks.state.rows.every((row) => row.opening_invite_sent_at === null)).toBe(true);
  });
});
