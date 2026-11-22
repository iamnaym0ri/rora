// REFINEMENT List 03 part 5 (is Redis worth more? measured first): the largest database cost on every authenticated
// request was not a cacheable read but three independent fresh reads made one after another in requireAuth
// (live, 22 Nov, p50: account 23 ms + lifecycle 23 ms + legal status 69 ms = 116 ms; the legal status itself was three
// reads in sequence). They now start together and are evaluated in exactly the old order, so every answer is the same.
// Real: middlewares/requireAuth.js. Faked: the reads (each with a fixed delay) and the session validation.
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ calls: [], eligibility: null, eligibilityError: null, lifecycle: null, lifecycleError: null, legal: null, legalError: null, delay: 40 }));
const later = (value, error) => new Promise((resolve, reject) => setTimeout(() => (error ? reject(error) : resolve(value)), h.delay));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (table) => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q,
    maybeSingle: () => { h.calls.push(`read:${table}`); return later({ data: h.eligibility, error: h.eligibilityError }); } };
  return q; } } }));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({ validateSessionUser: async (req) => { req.user = { id: 28 }; return { ok: true }; }, clearSessionUser: async () => {} }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: () => { h.calls.push("read:lifecycle"); return later(h.lifecycle, h.lifecycleError); } }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ getLegalStatusForUser: () => { h.calls.push("read:legal"); return later(h.legal, h.legalError); } }));
vi.mock("../roraArch/services/parentTimeLimit.js", () => ({ timeLimitRefusal: async () => null, timeLimitStatus: () => 200 }));
vi.mock("../roraArch/contracts/ageRepresentation.js", () => ({ AGE_STATUS_COLUMNS: "birth_date", readAgeStatus: () => ({ valid: true }) }));
vi.mock("../roraArch/contracts/contentEligibility.js", () => ({ viewerEligibility: () => ({ adult: true }) }));

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
const { default: requireAuth } = await import("../middlewares/requireAuth.js");

const run = async ({ path = "/settings", method = "GET" } = {}) => {
  const req = { session: { user: { id: 28 }, _accountBlockState: "clean", _accountBlockUserId: 28, _accountBlockAt: Date.now() }, path, method, route: { path } };
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
  let passed = false;
  const t = performance.now();
  await requireAuth(req, res, () => { passed = true; });
  return { passed, status: res.statusCode, code: res.body?.code ?? null, ms: performance.now() - t };
};

beforeEach(() => {
  h.calls = []; h.delay = 40;
  h.eligibility = { birth_date: "2000-01-01", eligibility_review_required: false, eligibility_review_reason: null };
  h.eligibilityError = null; h.lifecycle = null; h.lifecycleError = null; h.legal = { acceptedAll: true }; h.legalError = null;
});

it("a clean account passes after ONE round-trip's wait, not three (the reads overlap)", async () => {
  const r = await run();
  console.log("L03 requireAuth with three 40 ms reads:", Math.round(r.ms), "ms");
  expect(r.passed).toBe(true);
  expect(h.calls.sort()).toEqual(["read:legal", "read:lifecycle", "read:rora"]);
  expect(r.ms).toBeLessThan(100);            // sequential would be >= 120 ms
});

it("the answers keep their old precedence, whatever the later reads do", async () => {
  // Review required wins over a lifecycle read that failed (before: the lifecycle read never ran).
  h.eligibility = { ...h.eligibility, eligibility_review_required: true, eligibility_review_reason: "x" };
  h.lifecycleError = new Error("lifecycle down");
  expect(await run()).toMatchObject({ passed: false, status: 403, code: "eligibility_review_required" });

  // Pending deletion wins over a legal read that failed.
  h.eligibility = { ...h.eligibility, eligibility_review_required: false }; h.lifecycleError = null;
  h.lifecycle = { status: "pending", purge_after: "2026-12-30" }; h.legalError = new Error("legal down");
  expect(await run()).toMatchObject({ passed: false, status: 403, code: "account_pending_deletion" });

  // Legal not accepted.
  h.lifecycle = null; h.legalError = null; h.legal = { acceptedAll: false };
  expect(await run()).toMatchObject({ passed: false, status: 403, code: "legal_acceptance_required" });

  // A failed read that is consulted is still a 503, never a pass.
  h.legal = { acceptedAll: true }; h.legalError = new Error("legal down");
  expect(await run()).toMatchObject({ passed: false, status: 503, code: "account_status_unavailable" });
  h.legalError = null; h.eligibilityError = { code: "57014" };
  expect(await run()).toMatchObject({ passed: false, status: 503, code: "account_status_unavailable" });

  // A missing account is still 401.
  h.eligibilityError = null; h.eligibility = null;
  expect(await run()).toMatchObject({ passed: false, status: 401, code: "session_user_missing" });
});

it("a recovery route never starts the legal read, and passes while the account is pending deletion", async () => {
  h.lifecycle = { status: "pending", purge_after: "2026-12-30" };
  const r = await run({ path: "/legal/consent-status", method: "GET" });
  expect(r.passed).toBe(true);
  expect(h.calls).not.toContain("read:legal");
});
