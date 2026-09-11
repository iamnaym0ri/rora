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
assert.match(deletion, /if \(!eligibility\.canDelete && !force\)/);
assert.match(deletion, /finalizeDeletedOwnerVerses\(userId\)/);
assert.match(lifecycle, /resolveDeactivationForLogin/);
assert.match(lifecycle, /deleteOtherSessionsForUser\(userId, \[\]\)/);
assert.match(preview, /!\["active", "dormant"\]\.includes\(status\)/);
assert.match(preview, /cta = "dormant"/);

console.log("account lifecycle contract: passed");
