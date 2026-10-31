/**
 * PS-AGE-API-031 (the iMac's review of 7d5d944b, C): a sign-up whose store
 * signal adds protection is created HELD in the same insert, and every
 * recovery path keeps it held until a stored, protective store answer
 * releases it. Real code over shared in-memory tables:
 *   - authOnboardingModel.insertUser (the creation insert, with ageHoldReason);
 *   - middlewares/requireAuth (legal acceptance already recorded: mocked to accepted);
 *   - accountAgeSignalService.recordAgeSignal (the app's launch report).
 * The two hold functions are modelled exactly as migration 09 defines them.
 * Synthetic ids; mock signals only, never a real minor.
 *
 *   npx vitest run tests/signupAgeHoldRecovery.test.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ memory: null, userId: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) } }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: true })) }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null) }));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({
  validateSessionUser: vi.fn(async (req) => { req.user = { id: mocks.userId }; return { ok: true, user: req.user }; }),
  clearSessionUser: vi.fn(),
}));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { insertUser } = await import("../roraArch/models/authOnboardingModel.js");
const { default: requireAuth } = await import("../middlewares/requireAuth.js");
const { recordAgeSignal } = await import("../roraArch/services/accountAgeSignalService.js");
const { storeAgeSignalSchema } = await import("../roraArch/contracts/storeAgeSignal.js");

const NOW = new Date("2026-10-29T12:00:00Z");
const sig = (over = {}) => storeAgeSignalSchema.parse({ platform: "ios", source: "apple_declared_age_range", status: "shared", lowerBound: 16, upperBound: 17, observedAt: "2026-10-29T11:00:00Z", ...over });
const PROTECTED = ["confirmed_under_13", "confirmed_under_16"];

beforeEach(() => {
  mocks.memory = createMemoryTables({ rora: [], account_age_signals: [], account_age_install_ids: [], moderation_subject_state: [] }, {
    triggers: { account_age_signals: (row, t) => (t.account_age_signals.filter((r) => String(r.user_id) === String(row.user_id) && r.platform === row.platform).length > 1 ? { code: "23505", message: "duplicate key" } : null) },
    rpc: {
      hold_account_eligibility_v1: ({ p_user_id, p_reason }, t) => {
        const row = t.rora.find((r) => String(r.id) === String(p_user_id));
        row.eligibility_review_reason = row.eligibility_review_required && PROTECTED.includes(row.eligibility_review_reason) && p_reason !== "confirmed_under_13" ? row.eligibility_review_reason : p_reason;
        row.eligibility_review_required = true;
        return "ref";
      },
      release_store_signal_unrecorded_hold_v1: ({ p_user_id }, t) => {
        const row = t.rora.find((r) => String(r.id) === String(p_user_id));
        if (!(row.eligibility_review_required && row.eligibility_review_reason === "store_signal_unrecorded")) return false;
        Object.assign(row, { eligibility_review_required: false, eligibility_review_reason: null, eligibility_review_started_at: null, eligibility_review_reference: null });
        return true;
      },
    },
  });
});

async function created(ageHoldReason) {
  const row = await insertUser({ username: "fixture_roran", passwordHash: "x", name: "Fixture", email: "fixture@example.test", emailVerified: true, createdVia: "password", birthDate: "2000-02-29", ageHoldReason });
  mocks.userId = row.id;
  return row;
}
async function through(route, method = "GET") {
  const req = { route: { path: route }, method, session: { _accountBlockState: "clean", _accountBlockUserId: mocks.userId, _accountBlockAt: Date.now() } };
  const res = { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } };
  const next = vi.fn();
  await requireAuth(req, res, next);
  return { passed: next.mock.calls.length === 1, code: res.body?.code };
}

describe("031 C: the creation hold survives every recovery path", () => {
  test("the insert itself carries the hold (one statement: there is no window without it)", async () => {
    const row = await created("store_signal_unrecorded");
    const writes = mocks.memory.writes.filter((w) => w.table === "rora");
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ op: "insert" });
    expect(writes[0].rows[0]).toMatchObject({ eligibility_review_required: true, eligibility_review_reason: "store_signal_unrecorded" });
    expect(writes[0].rows[0].eligibility_review_reference).toMatch(/^[0-9a-f-]{36}$/);
    expect(row.eligibility_review_required).toBe(true);
    const plain = await insertUser({ username: "fixture_two", passwordHash: "x", name: "Two", email: "two@example.test", emailVerified: true, createdVia: "password", birthDate: "2000-02-29" });
    expect(plain.eligibility_review_required).toBeUndefined();
  });
  test("after legal acceptance, ordinary requests are still refused; only the age-signal report gets through", async () => {
    await created("store_signal_unrecorded");
    for (const [route, method] of [["/feed", "GET"], ["/messages/send", "POST"], ["/auth/complete-birthday", "POST"]]) {
      expect(await through(route, method), `${method} ${route}`).toEqual({ passed: false, code: "eligibility_review_required" });
    }
    expect((await through("/account/age-signal", "POST")).passed).toBe(true);
  });
  test("launch reports: a no-evidence or ADULT answer keeps the hold; a stored 16-17 answer releases it into minor mode", async () => {
    const { id } = await created("store_signal_unrecorded");
    for (const signal of [sig({ status: "unavailable", lowerBound: null, upperBound: null }), sig({ lowerBound: 18, upperBound: null })]) {
      expect((await recordAgeSignal({ userId: id, signal }, { now: NOW })).ageStatus.restricted).toBe(true);
      expect((await through("/feed")).code).toBe("eligibility_review_required");
    }
    // The adult answer is now the stored evidence; a 16-17 answer is more
    // protective, so it is taken whatever its age (restrict-only direction).
    const minor = await recordAgeSignal({ userId: id, signal: sig({ observedAt: "2026-10-29T10:00:00Z" }) }, { now: NOW });
    expect(minor.ageStatus).toMatchObject({ band: "16_17", minorMode: true, restricted: false });
    expect((await through("/feed")).passed).toBe(true);
  });
  test("an account created held for a revoked consent is never released by a report", async () => {
    const { id } = await created("store_consent_revoked");
    expect((await recordAgeSignal({ userId: id, signal: sig() }, { now: NOW })).ageStatus.restricted).toBe(true);
    expect((await through("/feed")).code).toBe("eligibility_review_required");
  });
  test("inventory: only the creation insert writes the hold columns directly; everything else goes through the reviewed functions", () => {
    const roots = ["roraArch", "verseArch", "moderationArch", "middlewares", "shared", "mediaArch", "pushArch"];
    const hits = [];
    const walk = (dir) => { for (const name of readdirSync(dir)) { const p = path.join(dir, name); if (statSync(p).isDirectory()) { if (name !== "node_modules") walk(p); } else if (p.endsWith(".js")) { if (/eligibility_review_required\s*:\s*(true|false)/.test(readFileSync(p, "utf8"))) hits.push(p); } } };
    for (const root of roots) walk(new URL(`../${root}`, import.meta.url).pathname);
    expect(hits.map((p) => p.split("backend-logic/")[1])).toEqual(["roraArch/models/authOnboardingModel.js"]);
  });
});
