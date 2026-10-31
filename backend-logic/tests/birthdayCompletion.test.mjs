import { beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({ save: vi.fn(), find: vi.fn(), log: vi.fn() }));
vi.mock("../roraArch/models/authOnboardingModel.js", () => ({ saveBirthDateIfMissing: mocks.save }));
vi.mock("../roraArch/models/identityModel.js", () => ({ findUserById: mocks.find }));
vi.mock("../roraArch/models/signupEligibilityModel.js", () => ({ accountNeedsReview: vi.fn(async () => false), holdAccount: vi.fn(async () => "fixture-reference") }));
vi.mock("../shared/logger.js", () => ({ logger: { error: mocks.log } }));
const { completeBirthday } = await import("../roraArch/services/birthdayService.js");
const { validateSessionUser } = await import("../roraArch/contracts/sessionGuard.js");
const { completeBirthdaySchema } = await import("../roraArch/schemas/birthdaySchema.js");
const { validate } = await import("../middlewares/validate.js");

function fixture({ userId = 42, sessionId = 42, saveError = null } = {}) {
  const session = { user: { id: sessionId, birthdayRequired: true }, save: vi.fn(callback => callback(saveError)) };
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = userId ? { id: userId } : null; req.session = session; next(); });
  app.post("/birthday", validate(completeBirthdaySchema), completeBirthday);
  return { app, session };
}

describe("birthday completion and returning sessions", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.save.mockResolvedValue(true); });

  test("only saves for the authenticated account and persists the completion flag", async () => {
    const { app, session } = fixture();
    const result = await request(app).post("/birthday").send({ birthDate: "2000-02-29" });
    expect(result.status).toBe(200);
    expect(mocks.save).toHaveBeenCalledWith(42, "2000-02-29");
    expect(session.user.birthdayRequired).toBe(false);
    expect(session.save).toHaveBeenCalledOnce();
    expect(result.body).toEqual({ birthdayRequired: false });
  });

  // PS-AGE-API-902 (owner 16-5): locked after sign-up.
  test("an account that already has a birthday keeps it: 409 birthday_locked (birthdayRequired false), nothing saved", async () => {
    mocks.save.mockResolvedValue("existing");
    const { app, session } = fixture();
    const result = await request(app).post("/birthday").send({ birthDate: "1999-01-01" });
    expect(result.status).toBe(409);
    expect(result.body).toEqual({ code: "birthday_locked", birthdayRequired: false, contact: "rora-contact@rorasocial.com",
      message: "Your birthday can't be changed. Contact rora-contact@rorasocial.com if it's wrong." });
    expect(session.save).not.toHaveBeenCalled();
    mocks.save.mockResolvedValue("saved");
    expect((await request(app).post("/birthday").send({ birthDate: "2000-02-29" })).status).toBe(200);
  });

  test.each([{ userId: null }, { userId: 41, sessionId: 42 }])("rejects missing or mismatched identity", async (options) => {
    const { app } = fixture(options);
    expect((await request(app).post("/birthday").send({ birthDate: "2000-02-29" })).status).toBe(401);
    expect(mocks.save).not.toHaveBeenCalled();
  });

  test("rejects invalid, underage, and target-account injection requests before writing", async () => {
    const { app } = fixture();
    for (const body of [{}, { birthDate: "2001-02-29" }, { birthDate: "2020-01-01" }, { birthDate: "2000-01-01", userId: 99 }]) {
      expect((await request(app).post("/birthday").send(body)).status).toBe(body.birthDate === "2020-01-01" ? 403 : 400);
    }
    expect(mocks.save).not.toHaveBeenCalled();
  });

  test("failed storage leaves the gate closed and does not disclose birthdays in logs", async () => {
    const { app, session } = fixture();
    mocks.save.mockRejectedValue({ code: "XX000", message: "sensitive birthday 2000-02-29" });
    const result = await request(app).post("/birthday").send({ birthDate: "2000-02-29" });
    expect(result.status).toBe(503);
    expect(session.user.birthdayRequired).toBe(true);
    expect(JSON.stringify(mocks.log.mock.calls)).not.toContain("2000-02-29");
  });

  test("a missing account cannot clear the gate", async () => {
    const { app, session } = fixture();
    mocks.save.mockResolvedValue(false);
    expect((await request(app).post("/birthday").send({ birthDate: "2000-02-29" })).status).toBe(404);
    expect(session.user.birthdayRequired).toBe(true);
  });

  test("session persistence failure returns a retryable error", async () => {
    const { app } = fixture({ saveError: new Error("session unavailable") });
    expect((await request(app).post("/birthday").send({ birthDate: "2000-02-29" })).status).toBe(503);
  });

  test("old sessions refresh birthday status from the database without storing the date", async () => {
    const req = { session: { user: { id: 42 } } };
    mocks.find.mockResolvedValue({ id: 42, birth_date: null });
    expect((await validateSessionUser(req, null, { useCache: false })).ok).toBe(true);
    expect(req.session.user.birthdayRequired).toBe(true);
    mocks.find.mockResolvedValue({ id: 42, birth_date: "2000-02-29" });
    await validateSessionUser(req, null, { useCache: false });
    expect(req.session.user.birthdayRequired).toBe(false);
    expect(JSON.stringify(req.session)).not.toContain("2000-02-29");
  });
});
