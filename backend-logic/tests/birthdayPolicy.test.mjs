import { legalCatalog } from "../roraArch/contracts/legalCatalog.js";
import { describe, expect, test } from "vitest";
import { validateBirthDate } from "../roraArch/contracts/birthdayPolicy.js";
import { birthDateError } from "../../rora-frontend/src/pages/auth/birthdayPolicy.js";
import { signupCompleteProfileSchema } from "../roraArch/schemas/signupCompleteProfileSchema.js";
import { oauthCompleteProfileSchema } from "../roraArch/schemas/oauthCompleteProfileSchema.js";
import { completeBirthdaySchema } from "../roraArch/schemas/birthdaySchema.js";
import { buildSessionUser } from "../roraArch/contracts/sessionUser.js";

describe("birthday calendar and age policy", () => {
  const now = new Date("2026-09-05T12:00:00Z");
  test.each([
    ["2010-09-05", true], ["2010-09-06", false], ["2000-02-29", true],
    ["2001-02-29", false], ["2000-04-31", false], ["2000-13-01", false],
    ["2027-01-01", false], ["1899-01-01", false], ["2000-00-00", false],
    ["2000-1-1", false], ["2000-01-01T00:00:00Z", false], ["", false],
  ])("validates %s consistently on client and server", (value, valid) => {
    expect(validateBirthDate(value, now).valid).toBe(valid);
    expect(birthDateError(value, now) === "").toBe(valid);
  });

  test("rejects non-string and absent birthday input", () => {
    for (const value of [null, undefined, 20000101, {}, []]) expect(validateBirthDate(value, now).valid).toBe(false);
  });

  test("handles the leap-day age boundary", () => {
    expect(validateBirthDate("2012-02-29", new Date("2028-02-28T23:59:59Z")).valid).toBe(false);
    expect(validateBirthDate("2012-02-29", new Date("2028-02-29T00:00:00Z")).valid).toBe(true);
  });

  test("password signup requires a birthday; social signup validates one when sent; both preserve legal consent", () => {
    const input = { signupToken: "verified", username: "birthday_user", acceptedTerms: true, acceptedPrivacy: true, shownLegal: { idempotencyKey: "11111111-1111-4111-8111-111111111111", ...Object.fromEntries(Object.entries(legalCatalog.current).map(([key,id]) => [key,{ id, sha256: legalCatalog.documents[id].sha256 }])) } };
    for (const schema of [signupCompleteProfileSchema, oauthCompleteProfileSchema]) {
      expect(schema.safeParse({ ...input, birthDate: "2000-02-29" }).success).toBe(true);
      expect(schema.safeParse({ ...input, birthDate: "2000-02-30" }).success).toBe(false);
      expect(schema.safeParse({ ...input, birthDate: "2000-02-29", acceptedTerms: false }).success).toBe(false);
    }
    expect(signupCompleteProfileSchema.safeParse(input).success).toBe(false);
    // Release 2.2.16 (owner brief, provider sign-up): a provider that shared a complete birthday supplied it on the
    // pending signup, so the request may omit it; the handler requires one whenever the pending signup has none
    // (release2216ProviderSignup.test.mjs).
    expect(oauthCompleteProfileSchema.safeParse(input).success).toBe(true);
    expect(completeBirthdaySchema.safeParse({ birthDate: "2000-02-29", userId: 999 }).success).toBe(false);
  });

  test("session payload only exposes the completion flag, never the birthday", () => {
    const account = { id: 1, username: "birthday_user", email: "demo@example.test", birth_date: "2000-02-29" };
    const session = buildSessionUser({ userRow: account, profileRow: {} });
    expect(session.birthdayRequired).toBe(false);
    expect(JSON.stringify(session)).not.toContain("2000-02-29");
    expect(session).not.toHaveProperty("birth_date");
    expect(session).not.toHaveProperty("birthDate");
    expect(buildSessionUser({ userRow: { ...account, birth_date: null }, profileRow: {} }).birthdayRequired).toBe(true);
    expect(buildSessionUser({ userRow: { id: 1 }, profileRow: {} }).birthdayRequired).toBe(true);
    expect(buildSessionUser({ userRow: { id: 1, birth_date: "2020-01-01" }, profileRow: {} }).birthdayRequired).toBe(true);
  });
});
