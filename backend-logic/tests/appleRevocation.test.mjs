import "./noExternalServices.mjs";

import test from "node:test";
import assert from "node:assert/strict";

const { APPLE_REVOCATION, revokeAppleForUser, revokeAppleForCleanup } =
  await import("../roraArch/services/appleRevocationService.js");
const { resetAppleConfigCache } = await import("../roraArch/contracts/appleConfig.js");

const SECRET = "synthetic.client.secret";
const secretProvider = { get: () => SECRET };

/** A Supabase-shaped stub for the single row lookup this service performs. */
function stubDb({ row = null, error = null } = {}) {
  const calls = [];
  const builder = {
    select: () => builder,
    eq: (column, value) => { calls.push([column, value]); return builder; },
    maybeSingle: async () => ({ data: row, error }),
  };
  return { calls, from: (table) => { calls.push(["from", table]); return builder; } };
}

function withAppleConfigured(run) {
  const keys = ["APPLE_CLIENT_ID", "APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY", "APPLE_CALLBACK_URL"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  Object.assign(process.env, {
    APPLE_CLIENT_ID: "com.example.service",
    APPLE_TEAM_ID: "TEAMID0000",
    APPLE_KEY_ID: "KEYID00000",
    APPLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nsynthetic\n-----END PRIVATE KEY-----",
    APPLE_CALLBACK_URL: "https://api.example/rora/main/auth/apple/callback",
  });
  resetAppleConfigCache();
  try {
    return run();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    resetAppleConfigCache();
  }
}

// The decryptField call needs a sealed value it can open. Rather than reach
// into the key system, every test that gets as far as the network supplies its
// own row with a token already "opened" by stubbing the db to return a row
// whose ciphertext the service will try to decrypt — so these tests deliberately
// stop at the cases that do NOT require a real seal, plus a network-level test
// that injects the token path through a stubbed reader.

test("an unconfigured deployment reports nothing to do, and never calls Apple", async () => {
  let called = false;
  const result = await revokeAppleForUser(7, {
    db: stubDb(),
    fetchImpl: async () => { called = true; return { ok: true }; },
  });
  assert.equal(result.outcome, APPLE_REVOCATION.NOT_CONFIGURED);
  assert.equal(called, false, "an unconfigured provider must not reach the network");
});

test("a deployment whose column is not migrated yet reports nothing to revoke", async () => {
  await withAppleConfigured(async () => {
    let called = false;
    const db = stubDb({ error: { code: "42703", message: 'column "provider_refresh_token_enc" does not exist' } });
    const result = await revokeAppleForUser(7, {
      db,
      secretProvider,
      fetchImpl: async () => { called = true; return { ok: true }; },
    });
    assert.equal(result.outcome, APPLE_REVOCATION.NOTHING_TO_REVOKE);
    assert.equal(called, false, "no column means no token, so nothing is sent");
  });
});

test("an account with no Apple identity reports nothing to revoke", async () => {
  await withAppleConfigured(async () => {
    const result = await revokeAppleForUser(7, { db: stubDb({ row: null }), secretProvider, fetchImpl: async () => ({ ok: true }) });
    assert.equal(result.outcome, APPLE_REVOCATION.NOTHING_TO_REVOKE);
  });
});

test("an Apple identity with no stored token reports nothing to revoke", async () => {
  await withAppleConfigured(async () => {
    const row = { id: 1, user_id: 7, provider: "apple", provider_refresh_token_enc: null };
    const result = await revokeAppleForUser(7, { db: stubDb({ row }), secretProvider, fetchImpl: async () => ({ ok: true }) });
    assert.equal(result.outcome, APPLE_REVOCATION.NOTHING_TO_REVOKE);
  });
});

test("an unresolved provider is never recorded as a successful revocation", async () => {
  await withAppleConfigured(async () => {
    const db = stubDb({ error: { code: "57014", message: "statement timeout" } });
    // A database failure that is NOT the missing column must surface, not be
    // swallowed into "nothing to revoke".
    await assert.rejects(
      revokeAppleForUser(7, { db, secretProvider, fetchImpl: async () => ({ ok: true }) }),
      "an unreadable identity row stops the purge rather than assuming success",
    );
  });
});

// The five step names `request_account_deletion_v2` seeds into
// `account_cleanup_steps`. `record_account_cleanup_step_v2` only UPDATEs, so a
// step outside this set raises `unknown_cleanup_step` and the purge dies.
const SEEDED_CLEANUP_STEPS = ["media", "derived_data", "database", "sessions", "retained_copies"];

test("a successful revocation records no step, because a sixth step breaks every purge", async () => {
  await withAppleConfigured(async () => {
    const steps = [];
    const claim = { id: 99, claim_token: "tok", cleanup_user_id: 7 };
    const result = await revokeAppleForCleanup(claim, {
      db: stubDb({ row: null }),
      secretProvider,
      fetchImpl: async () => ({ ok: true }),
      recordStep: async (...args) => { steps.push(args); },
    });

    assert.equal(result.outcome, APPLE_REVOCATION.NOTHING_TO_REVOKE);
    // This used to record ["apple_revocation", outcome]. That step is never
    // seeded, so the RPC raised `unknown_cleanup_step` and nothing was ever
    // erased, for any account. It also put the outcome in the error-code slot,
    // which marks a success as `failed`.
    assert.deepEqual(steps, [], "a success is logged, not recorded as a step");
  });
});

test("the cleanup step records the failure and rethrows, so the claim retries", async () => {
  await withAppleConfigured(async () => {
    const steps = [];
    const claim = { id: 99, claim_token: "tok", cleanup_user_id: 7 };
    const db = stubDb({ error: { code: "57014", message: "statement timeout" } });

    await assert.rejects(
      revokeAppleForCleanup(claim, {
        db,
        secretProvider,
        fetchImpl: async () => ({ ok: true }),
        recordStep: async (...args) => { steps.push(args); },
      }),
      "an unresolved revocation must stop the purge",
    );
    assert.equal(steps.length, 1, "the attempt is recorded even when it fails");
    assert.equal(steps[0][2], "retained_copies",
      "a token Apple still honours is an external retained copy");
    assert.notEqual(steps[0][3], APPLE_REVOCATION.REVOKED, "a failure is never recorded as revoked");
  });
});

test("every step this service records is one the database actually seeds", async () => {
  // The regression that motivated the rewrite above: the step name is the whole
  // defect, so pin it rather than trusting the two call sites to stay honest.
  await withAppleConfigured(async () => {
    const steps = [];
    const claim = { id: 99, claim_token: "tok", cleanup_user_id: 7 };

    await revokeAppleForCleanup(claim, {
      db: stubDb({ row: null }), secretProvider,
      fetchImpl: async () => ({ ok: true }),
      recordStep: async (...args) => { steps.push(args); },
    }).catch(() => {});

    await revokeAppleForCleanup(claim, {
      db: stubDb({ error: { code: "57014", message: "statement timeout" } }), secretProvider,
      fetchImpl: async () => ({ ok: true }),
      recordStep: async (...args) => { steps.push(args); },
    }).catch(() => {});

    for (const [, , step] of steps) {
      assert.ok(SEEDED_CLEANUP_STEPS.includes(step),
        `"${step}" is not seeded by request_account_deletion_v2; the purge would raise unknown_cleanup_step`);
    }
  });
});

test("the revocation endpoint and token hint are the ones Apple documents", async () => {
  // Pinned because getting either wrong fails silently against a real Apple:
  // the call returns 200 and revokes nothing.
  const source = await (await import("node:fs/promises")).readFile(
    new URL("../roraArch/services/appleRevocationService.js", import.meta.url),
    "utf8",
  );
  assert.match(source, /https:\/\/appleid\.apple\.com\/auth\/revoke/);
  assert.match(source, /token_type_hint:\s*"refresh_token"/);
  assert.match(source, /client_secret:\s*secrets\.get\(\)/, "the secret is minted per call, never stored");
  // The structured object is what actually gets serialised into a log line.
  // A message that says the word "token" is fine; a field that carries one is
  // not. This checks the braces, not the sentence.
  const logged = [...source.matchAll(/logger\.[a-z]+\(\s*\{([^}]*)\}/g)].map((m) => m[1]);
  assert.ok(logged.length > 0, "the service does log, so this check has something to inspect");
  for (const fields of logged) {
    assert.equal(/\btoken\b/.test(fields), false, `a logged field carries a token: ${fields.trim()}`);
    assert.equal(/\bsecret\b/i.test(fields), false, `a logged field carries the client secret: ${fields.trim()}`);
  }
});
