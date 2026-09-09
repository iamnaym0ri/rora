import crypto from "node:crypto";
import { beforeEach, describe, expect, test, vi } from "vitest";
const fixtures = vi.hoisted(() => ({ record: vi.fn(), read: vi.fn(), needsReview: vi.fn(), hold: vi.fn(), log: vi.fn() }));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({ recordDecision: fixtures.record, readDecision: fixtures.read, accountNeedsReview: fixtures.needsReview, holdAccount: fixtures.hold }));
vi.mock("../shared/logger.js", () => ({ logger: { error: fixtures.log } }));
const { screenSignupBirthday, assertSignupEligibility, checkAccountBirthday } = await import("../roraArch/services/signupEligibilityService.js");
function req(value = "2000-02-29") {
  return { body: { birthDate: value }, sessionID: "synthetic-session", session: { save: vi.fn(cb => cb()) }, user: { id: 42 } };
}
function res() { return { statusCode: 200, status(code) { this.statusCode = code; return this; }, set() { return this; }, json(body) { this.body = body; return this; } }; }
beforeEach(() => {
  vi.clearAllMocks();
  fixtures.read.mockResolvedValue(null);
  fixtures.record.mockImplementation(async (_key, hash, rejected) => ({ state: rejected ? "rejected" : "eligible", birth_hash: hash }));
  fixtures.needsReview.mockResolvedValue(false);
});
describe("neutral birthday screening before account/provider collection", () => {
  test("a successful screen persists a session without the birthday or raw identifier in decision storage", async () => {
    const request = req(); const response = res(); await screenSignupBirthday(request, response);
    expect(response.body).toEqual({ eligible: true });
    expect(request.session.save).toHaveBeenCalledOnce();
    expect(JSON.stringify([request.session, response.body, fixtures.record.mock.calls])).not.toMatch(/2000-02-29|synthetic-session/);
  });
  test("missing, malformed and future dates do not create an eligible decision", async () => {
    for (const value of [undefined, "", "2000-02-30", "2999-01-01"]) {
      const request = req(value); if (value === undefined) request.body = {};
      const response = res(); await screenSignupBirthday(request, response);
      expect(response.statusCode).toBe(400);
    }
    expect(fixtures.record).not.toHaveBeenCalled();
  });
  test("rejection is stored without the date and cannot be overwritten by a corrected eligible date", async () => {
    const request = req("2020-01-01"); const response = res(); await screenSignupBirthday(request, response);
    expect(response.statusCode).toBe(403); expect(response.body.code).toBe("eligibility_review_required");
    expect(fixtures.record).toHaveBeenCalledWith(expect.any(String), null, true);
    fixtures.record.mockResolvedValue({ state: "rejected" });
    request.body.birthDate = "2000-02-29";
    const retry = res(); await screenSignupBirthday(request, retry); expect(retry.statusCode).toBe(403);
  });
  test("direct start/completion without a live decision, or from another session, fails", async () => {
    await expect(assertSignupEligibility(req())).rejects.toMatchObject({ code: "eligibility_required" });
    fixtures.read.mockResolvedValue({ state: "eligible", birth_hash: "wrong-session-hash", pending_token: "token" });
    await expect(assertSignupEligibility(req(), { token: "token" })).rejects.toMatchObject({ code: "eligibility_changed" });
    fixtures.read.mockResolvedValue({ state: "eligible", birth_hash: crypto.createHmac("sha256", "synthetic-session").update("2000-02-29").digest("hex"), pending_token: "own-token" });
    await expect(assertSignupEligibility(req(), { token: "other-token" })).rejects.toMatchObject({ code: "eligibility_session_required" });
  });
  test("storage failure is closed and does not log a private birthday", async () => {
    fixtures.record.mockRejectedValue({ code: "XX000", message: "private 2000-02-29" });
    const response = res(); await screenSignupBirthday(req(), response);
    expect(response.statusCode).toBe(503); expect(JSON.stringify(fixtures.log.mock.calls)).not.toContain("2000-02-29");
  });
  test("known ineligible existing accounts are held separately and cannot resubmit a different date", async () => {
    const request = req();
    await expect(checkAccountBirthday(request, "2020-01-01")).rejects.toMatchObject({ code: "eligibility_review_required" });
    expect(fixtures.hold).toHaveBeenCalledWith(42, "self_declared_under_13");
    fixtures.needsReview.mockResolvedValue(true);
    await expect(checkAccountBirthday(request, "2000-02-29")).rejects.toMatchObject({ code: "eligibility_review_required" });
  });
});
