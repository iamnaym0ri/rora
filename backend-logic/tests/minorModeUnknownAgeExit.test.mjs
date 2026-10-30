/**
 * PS-SAFE-API-014 follow-up (coordinator, from #1340): an account with no known
 * age is in minor mode, and the path out of it is the existing birthday prompt.
 * requireAuth answers 403 birthday_required on every non-recovery route, the
 * client shows the birthday step, POST /auth/complete-birthday saves it once,
 * and the very next read gives adult rules (no cache anywhere on that path).
 * The REAL rules, the REAL completion handler and the REAL save model run
 * against memory tables. Fixture accounts only.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/minorModeUnknownAgeExit.test.mjs
 */
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({ accountNeedsReview: vi.fn(async () => false), holdAccount: vi.fn(async () => "fixture-reference") }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const rules = await import("../roraArch/services/minorModeRules.js");
const { readAgeStatus } = await import("../roraArch/contracts/ageRepresentation.js");
const { completeBirthday } = await import("../roraArch/services/birthdayService.js");
const { completeBirthdaySchema } = await import("../roraArch/schemas/birthdaySchema.js");
const { validate } = await import("../middlewares/validate.js");

const VIEWER = 30, LEGACY = 71, LEGACY_TEEN = 72;
const TEEN_BIRTH = `${new Date().getUTCFullYear() - 17}-01-01`;

beforeEach(() => {
  h.store = createMemoryTables({
    rora: [
      { id: VIEWER, username: "fixture_viewer", birth_date: "1990-01-01", eligibility_review_required: false },
      // A legacy account from before the birthday step: no birthday in either form, not held (live: 31 such, all not held).
      { id: LEGACY, username: "fixture_legacy", eligibility_review_required: false },
      { id: LEGACY_TEEN, username: "fixture_legacy_teen", eligibility_review_required: false },
    ],
    account_age_signals: [], parent_link_controls: [], friends: [], user_blocks: [],
  }, { rpc: { account_content_hidden_v1: async () => false } });
});

function app(userId) {
  const session = { user: { id: userId, birthdayRequired: true }, save: (cb) => cb(null) };
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => { req.user = { id: userId }; req.session = session; next(); });
  a.post("/auth/complete-birthday", validate(completeBirthdaySchema), completeBirthday);
  return a;
}
const row = (id) => h.store.tables.rora.find((r) => r.id === id);

describe("an account with no known age leaves minor mode through the birthday prompt", () => {
  test("before: minor mode, hidden from an adult's discovery, and every non-recovery route asks for the birthday", async () => {
    expect((await rules.minorModeFor(LEGACY)).minorMode).toBe(true);
    expect([...await rules.hiddenFromViewer(VIEWER, [LEGACY])]).toEqual([LEGACY]);
    // The status requireAuth reads: unknown, so 403 birthday_required (middlewares/requireAuth.js).
    expect(readAgeStatus(row(LEGACY))).toMatchObject({ known: false, valid: false, code: "birthday_required" });
  });

  test("an adult birthday, once: adult rules and visible again on the very next read; a second date is refused", async () => {
    const done = await request(app(LEGACY)).post("/auth/complete-birthday").send({ birthDate: "1988-06-15" });
    expect(done.status).toBe(200);
    expect(done.body).toEqual({ birthdayRequired: false });
    expect(readAgeStatus(row(LEGACY))).toMatchObject({ known: true, valid: true, isMinor: false });
    const after = await rules.minorModeFor(LEGACY);
    expect(after.minorMode).toBe(false);
    expect(after).toEqual(rules.ADULT_RULES);
    expect([...await rules.hiddenFromViewer(VIEWER, [LEGACY])]).toEqual([]);
    const again = await request(app(LEGACY)).post("/auth/complete-birthday").send({ birthDate: "2008-01-01" });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("birthday_locked");
    expect((await rules.minorModeFor(LEGACY)).minorMode).toBe(false);
  });

  test("a 16-17 birthday keeps minor mode (correctly); an under-16 date is held, not saved", async () => {
    const teen = await request(app(LEGACY_TEEN)).post("/auth/complete-birthday").send({ birthDate: TEEN_BIRTH });
    expect(teen.status).toBe(200);
    expect((await rules.minorModeFor(LEGACY_TEEN)).minorMode).toBe(true);
    const child = await request(app(LEGACY)).post("/auth/complete-birthday").send({ birthDate: `${new Date().getUTCFullYear() - 12}-01-01` });
    expect(child.status).toBe(403);
    expect(child.body.code).toBe("eligibility_review_required");
    expect(row(LEGACY).birth_date ?? null).toBe(null);
  });
});
