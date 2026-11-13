// Release 2.2.17 (owner item 1): a successful password reset signs the person in.
import test from "node:test";
import assert from "node:assert/strict";
import {
  RESET_REGION, RESET_SIGNED_IN, RESET_SIGN_IN_YOURSELF, RESET_TWO_FACTOR, signInAfterPasswordReset,
} from "../../pages/auth/passwordResetSignIn.js";

const failing = (status, data = {}) => () => Promise.reject(Object.assign(new Error("fail"), { response: { status, data } }));

test("the new password signs in once, with the reset email, and goes to the app", async () => {
  const calls = [];
  const login = async (...args) => { calls.push(args); return { user: { id: 7 } }; };
  assert.deepEqual(await signInAfterPasswordReset(login, "a@b.co", "new-password-1"), { to: "/app", notice: RESET_SIGNED_IN });
  assert.deepEqual(calls, [["a@b.co", "new-password-1", "login"]]);
});

test("two-factor accounts finish on Login's code step", async () => {
  assert.deepEqual(await signInAfterPasswordReset(async () => ({ twoFactorRequired: true }), "a@b.co", "pw"),
    { to: "/login", notice: RESET_TWO_FACTOR });
});

test("the region gate continues on Login's region step, as Login does", async () => {
  assert.deepEqual(await signInAfterPasswordReset(failing(428, { code: "region_required" }), "a@b.co", "pw"),
    { to: "/login?error=region_required", notice: RESET_REGION });
});

test("any other failure falls back to Login with the reset confirmed", async () => {
  for (const login of [failing(403, { code: "account_suspended" }), failing(401, {}), failing(503, {}), () => Promise.reject(new Error("offline")),
    async () => ({})]) {
    assert.deepEqual(await signInAfterPasswordReset(login, "a@b.co", "pw"), { to: "/login", notice: RESET_SIGN_IN_YOURSELF });
  }
  // A 428 without the region code is not the region gate.
  assert.deepEqual(await signInAfterPasswordReset(failing(428, { code: "other" }), "a@b.co", "pw"), { to: "/login", notice: RESET_SIGN_IN_YOURSELF });
});
