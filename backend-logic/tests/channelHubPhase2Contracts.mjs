// PHASE 11UX Phase 2 — pure contract tests for the policy gates that
// back the new action-sheet flows. These cover the role/policy decision
// table that the verseService chat path enforces (checkChannelWriteAllowed
// + isReadAllowedForChannel both ride on `policyAllows`). The point is
// to lock the table down so future refactors can't quietly let an
// unauthorized role through the channel write path.
//
// No DB I/O, no HTTP. Imports the exported `__test.policyAllows` directly
// from verseService and asserts every (policy, role) combination the
// Channel Hub UI exposes today.

// Dummy env so verseService.js can import shared/db.js without throwing
// at module load. The Supabase client is never actually called from these
// pure contract checks.
process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const { __test } = await import("../verseArch/verseService.js");
const { policyAllows } = __test;

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value === true) {
    passed += 1;
    return;
  }
  failed += 1;
  failures.push(`✗ ${label}`);
}

// ─── Members policy — every member can post / read ─────────────────────
assert("members: owner allowed",  policyAllows("members", "owner",  true));
assert("members: mod allowed",    policyAllows("members", "mod",    false));
assert("members: member allowed", policyAllows("members", "member", false));

// ─── Mod policy — owner + mod allowed; member denied ───────────────────
assert("mod: owner allowed",        policyAllows("mod", "owner",  true));
assert("mod: mod allowed",          policyAllows("mod", "mod",    false));
assert("mod: member denied",       !policyAllows("mod", "member", false));

// ─── Owner policy — only owner allowed ────────────────────────────────
assert("owner: owner allowed",       policyAllows("owner", "owner",  true));
assert("owner: mod denied",         !policyAllows("owner", "mod",    false));
assert("owner: member denied",      !policyAllows("owner", "member", false));

// ─── Defaults / unknown policies fall back to safe behavior ────────────
// Unknown policy → deny non-owners (current behavior — explicit allow-list).
assert("unknown policy: owner allowed",   policyAllows("???",   "owner",  true));
assert("unknown policy: member denied",  !policyAllows("???",   "member", false));
assert("missing policy → members default: member allowed",
  policyAllows(undefined, "member", false));
assert("missing policy → members default: mod allowed",
  policyAllows(undefined, "mod",    false));

// ─── isOwner short-circuits any policy ────────────────────────────────
// (Owners can always post/read by contract — the isOwner flag wins.)
assert("isOwner overrides owner-only",  policyAllows("owner", "member", true));
assert("isOwner overrides mod-only",    policyAllows("mod",   "member", true));
assert("isOwner overrides members",     policyAllows("members", "member", true));

const total = passed + failed;
console.log(`Channel Hub Phase 2 policy contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
