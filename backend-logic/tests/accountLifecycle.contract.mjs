import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), "utf8");

const migration = read("scripts/sql/2026-09-01_account_lifecycle.sql");
const routes = read("roraArch/mainController.js");
const schema = read("roraArch/schemas/accountSecuritySchemas.js");
const deletion = read("roraArch/services/accountDeletionService.js");
const lifecycle = read("roraArch/services/accountLifecycleService.js");
const preview = read("verseArch/verseService.js");

assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.account_deactivation_requests/);
assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.verse_dormancy_records/);
assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS account_deactivation_one_active/);
assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS verse_dormancy_one_live_record/);
assert.match(migration, /REVOKE ALL ON public\.account_deactivation_requests FROM anon, authenticated/);
assert.match(migration, /REVOKE ALL ON public\.verse_dormancy_records FROM anon, authenticated/);
assert.match(migration, /CREATE OR REPLACE FUNCTION public\.restore_account_verse_dormancy/);
assert.match(migration, /CREATE OR REPLACE FUNCTION public\.finalize_deleted_owner_verses/);

assert.match(routes, /router\.post\("\/account\/deactivation", requireAuth, validate\(requestDeactivationSchema\)/);
assert.match(schema, /durationDays: z\.number\(\)\.int\(\)\.min\(1\)\.max\(90\)/);
assert.match(schema, /additionalInfo: z\.string\(\)\.trim\(\)\.max\(2000\)/);
// Owning a Verse no longer blocks deletion. It used to, unless the caller
// passed `force`, and this file asserted that gate for months after
// c326823e removed it deliberately: a person must be able to delete their
// account, so the owned Verses are archived and given a dormancy record
// instead of refusing the request. The assertion below is the current rule,
// not the old one, and it is worth pinning because reintroducing a blocker
// here is an App Store 5.1.1(v) failure, not just a product regression.
assert.match(deletion, /canDelete: true/);
assert.match(deletion, /willArchive: eligibility\.owned/);
assert.doesNotMatch(deletion, /verses_block_deletion/,
  "owning a Verse must not refuse an account deletion");

// The owned-Verse finalisation moved into the purge transaction, so it cannot
// half-apply between the application and the database.
const purge = read("scripts/sql/2026-09-14_admin_erasure_subject_address.sql");
assert.match(purge, /PERFORM finalize_deleted_owner_verses\(uid\)/);

// The cleanup-step vocabulary is closed: `record_account_cleanup_step_v2` only
// UPDATEs, so recording a step outside the seeded five raises
// `unknown_cleanup_step` and no account is ever erased. This is exactly how
// `apple_revocation` broke every purge. Proof:
// tests/appleRevocationCleanupStep.pgproof.mjs.
const appleRevocation = read("roraArch/services/appleRevocationService.js");
const seededSteps = ["media", "derived_data", "database", "sessions", "retained_copies"];
for (const [, step] of appleRevocation.matchAll(/recordStep\([^)]*?,\s*"([a-z_]+)"/g)) {
  assert.ok(seededSteps.includes(step),
    `appleRevocationService records "${step}", which request_account_deletion_v2 never seeds`);
}
assert.match(lifecycle, /resolveDeactivationForLogin/);
assert.match(lifecycle, /deleteOtherSessionsForUser\(userId, \[\]\)/);
// The preview used to be asserted by the exact shape of a status allow-list
// expression, which stopped matching the moment the check was rewritten while
// behaving identically. Assert the behaviour instead: a Verse archived by an
// account deletion previews as dormant — it offers no entry call to action and
// it says what happened — rather than presenting as a live Verse.
assert.match(preview, /const isDormant = String\(verse\?\.status \|\| ""\)/);
assert.match(preview, /cta = "dormant"/);
assert.match(preview, /state: "dormant"/);
assert.match(preview, /ownerDeleted: dormancy\.resolution === "owner_deleted"/);
assert.match(preview, /cta = "dormant"/);

console.log("account lifecycle contract: passed");
