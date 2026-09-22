import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  DELETION_REAUTH_PURPOSE,
  DELETION_REAUTH_CHALLENGE_TTL_MS,
  requiresEmailReauth,
  buildDeletionChallenge,
  checkDeletionChallenge,
} from "../roraArch/contracts/accountDeletionReauth.js";
import { TWO_FACTOR_ENROLL_PURPOSE, TWO_FACTOR_LOGIN_PURPOSE } from "../roraArch/contracts/twoFactor.js";

// Read as text rather than imported: accountSecurityService reaches the
// Supabase client at module load, and this contract must stay runnable with no
// environment at all.
const PASSWORD_RESET_PURPOSE = "password_reset";

test("only an account with no usable password takes the email path", () => {
  assert.equal(requiresEmailReauth({ password: "$2b$12$realbcrypthash" }), false);
  // Every shape that bcrypt.compare could not evaluate means the same thing.
  for (const password of [undefined, null, "", 0, false, 12345, {}, []]) {
    assert.equal(requiresEmailReauth({ password }), true, `password=${JSON.stringify(password)}`);
  }
  assert.equal(requiresEmailReauth(undefined), true, "a missing row is not a password");
});

test("the purpose is its own namespace, never shared with another code flow", () => {
  // Confirm the literal above still matches the service, so this stays a real
  // collision check rather than a comparison against a stale copy.
  const serviceSrc = readFileSync(
    new URL("../roraArch/services/accountSecurityService.js", import.meta.url),
    "utf8",
  );
  assert.match(
    serviceSrc,
    new RegExp(`PASSWORD_RESET_PURPOSE\\s*=\\s*"${PASSWORD_RESET_PURPOSE}"`),
    "password reset purpose drifted; update this collision check",
  );

  const others = [PASSWORD_RESET_PURPOSE, TWO_FACTOR_ENROLL_PURPOSE, TWO_FACTOR_LOGIN_PURPOSE];
  assert.equal(others.includes(DELETION_REAUTH_PURPOSE), false);
  // The digest is domain-separated by purpose, so a code minted for password
  // reset must not be redeemable as a deletion proof.
  assert.equal(DELETION_REAUTH_PURPOSE, "account_deletion_reauth");
});

test("a challenge binds to the account that requested it", () => {
  const challenge = buildDeletionChallenge({ userId: 7, email: "  Owner@Example.COM " });
  assert.equal(challenge.userId, 7);
  assert.equal(challenge.email, "owner@example.com", "the address is normalised once, at build time");

  assert.equal(checkDeletionChallenge(challenge, 7).valid, true);

  const wrongAccount = checkDeletionChallenge(challenge, 8);
  assert.equal(wrongAccount.valid, false);
  assert.equal(wrongAccount.reason, "challenge_account_changed",
    "a challenge must never re-bind to whoever is signed in now");
});

test("a challenge expires, and an expired one is named as such", () => {
  const now = Date.now();
  const challenge = buildDeletionChallenge({ userId: 7, email: "owner@example.com", now });

  assert.equal(checkDeletionChallenge(challenge, 7, { now: now + DELETION_REAUTH_CHALLENGE_TTL_MS - 1 }).valid, true);

  const expired = checkDeletionChallenge(challenge, 7, { now: now + DELETION_REAUTH_CHALLENGE_TTL_MS + 1 });
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, "challenge_expired");
});

test("a missing or malformed challenge is refused, never treated as absent proof", () => {
  for (const pending of [undefined, null, "", 0, "a-string", [], {}]) {
    const result = checkDeletionChallenge(pending, 7);
    assert.equal(result.valid, false, `pending=${JSON.stringify(pending)}`);
    assert.equal(result.reason, "no_challenge");
  }

  assert.equal(checkDeletionChallenge({ userId: 0, email: "a@b.c", expiresAt: new Date(Date.now() + 60_000).toISOString() }, 0).reason, "no_challenge");
  assert.equal(checkDeletionChallenge({ userId: -3, email: "a@b.c", expiresAt: new Date(Date.now() + 60_000).toISOString() }, -3).reason, "no_challenge");
  assert.equal(checkDeletionChallenge({ userId: 7, email: "   ", expiresAt: new Date(Date.now() + 60_000).toISOString() }, 7).reason, "no_challenge",
    "a challenge with no address could never have delivered a code");
});

test("an unparseable expiry is expired, not eternal", () => {
  for (const expiresAt of [undefined, null, "", "not-a-date", NaN, {}]) {
    const result = checkDeletionChallenge({ userId: 7, email: "a@b.c", expiresAt }, 7);
    assert.equal(result.valid, false, `expiresAt=${JSON.stringify(expiresAt)}`);
    assert.equal(result.reason, "challenge_expired");
  }
});

test("the account check precedes the expiry check, so a stale cross-account challenge is named correctly", () => {
  const stale = buildDeletionChallenge({ userId: 7, email: "a@b.c", now: Date.now() - 60 * 60 * 1000 });
  assert.equal(checkDeletionChallenge(stale, 9).reason, "challenge_account_changed");
  assert.equal(checkDeletionChallenge(stale, 7).reason, "challenge_expired");
});
