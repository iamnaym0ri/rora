// Release 2.2.19v follow-up (Redis session speed-ups): requireAuth's 30 s "clean" account-block verdict lives in the
// process, not in the session. Written into the session it changed the session every 30 s, and express-session saved
// the whole session to Postgres each time (the remaining session writes, live after 2.2.19v). Same window, same
// answers: a ban is still enforced within 30 s, and a read error still falls back only to a recent clean verdict.
// Real: middlewares/requireAuth.js. Faked: the reads and the session validation.
import { beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ blockReads: 0, blockRow: null, blockError: null }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (table) => {
  const result = () => {
    if (table === "moderation_subject_state") { h.blockReads += 1; return h.blockError ? { data: null, error: h.blockError } : { data: h.blockRow ? [h.blockRow] : [], error: null }; }
    return { data: null, error: null };
  };
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, update: () => q,
    maybeSingle: async () => ({ data: { birth_date: "2000-01-01", eligibility_review_required: false }, error: null }),
    then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject) };
  return q; } } }));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({ validateSessionUser: async (req) => { req.user = { id: Number(req.session.user.id) }; return { ok: true }; }, clearSessionUser: async (req) => { delete req.session.user; } }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: async () => null }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ getLegalStatusForUser: async () => ({ acceptedAll: true }) }));
vi.mock("../roraArch/services/parentTimeLimit.js", () => ({ timeLimitRefusal: async () => null, timeLimitStatus: () => 200 }));
vi.mock("../roraArch/contracts/ageRepresentation.js", () => ({ AGE_STATUS_COLUMNS: "birth_date", readAgeStatus: () => ({ valid: true }) }));
vi.mock("../roraArch/contracts/contentEligibility.js", () => ({ viewerEligibility: () => ({ adult: true }) }));

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
const { default: requireAuth } = await import("../middlewares/requireAuth.js");

let n = 0;
const reqFor = (id = 28, sessionID = `verdict-sid-${(n += 1)}`) => ({ sessionID, session: { user: { id } }, path: "/settings", method: "GET", route: { path: "/settings" } });
const run = async (req) => {
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
  let passed = false;
  await requireAuth(req, res, () => { passed = true; });
  return { passed, status: res.statusCode, code: res.body?.code ?? null };
};

beforeEach(() => { h.blockReads = 0; h.blockRow = null; h.blockError = null; vi.useRealTimers(); });

it("reads the moderation state once per 30 s per session, and never modifies the session (no session write)", async () => {
  const req = reqFor();
  const before = JSON.stringify(req.session);
  for (let i = 0; i < 5; i += 1) expect((await run(req)).passed).toBe(true);
  expect(h.blockReads).toBe(1);
  expect(JSON.stringify(req.session)).toBe(before);
  expect(Object.keys(req.session).some((k) => k.startsWith("_accountBlock"))).toBe(false);
});

it("is per session and per account; it expires after the window, and a ban found then is refused", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const req = reqFor();
  await run(req);
  await run(reqFor()); // another session reads for itself
  expect(h.blockReads).toBe(2);
  await run({ ...req, session: { user: { id: 30 } } }); // same session id, another account
  expect(h.blockReads).toBe(3);
  vi.setSystemTime(Date.now() + 30_001);
  h.blockRow = { visibility_state: "removed", metadata: {} };
  const banned = await run(req);
  expect(banned.passed).toBe(false);
  expect(banned.status).toBe(403);
  expect(h.blockReads).toBe(4);
});

it("a read error falls back to a clean verdict only within its window, else 503", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const req = reqFor();
  await run(req);
  vi.setSystemTime(Date.now() + 30_001);
  h.blockError = new Error("read failed");
  const r = await run(req);
  expect(r.status).toBe(503);
  expect(r.code).toBe("account_status_unavailable");
});

it("a verdict stamped in the session by the earlier version is still honoured within its window, never written", async () => {
  const req = reqFor();
  Object.assign(req.session, { _accountBlockState: "clean", _accountBlockUserId: 28, _accountBlockAt: Date.now() });
  expect((await run(req)).passed).toBe(true);
  expect(h.blockReads).toBe(0);
  const stale = reqFor();
  Object.assign(stale.session, { _accountBlockState: "clean", _accountBlockUserId: 28, _accountBlockAt: Date.now() - 31_000 });
  expect((await run(stale)).passed).toBe(true);
  expect(h.blockReads).toBe(1);
  expect(stale.session._accountBlockAt).toBeLessThan(Date.now() - 30_000);
});
