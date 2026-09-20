/**
 * Offer the Rora Main tour afresh to one existing account.
 *
 * The tour opens by itself only for accounts created on or after the
 * auto-start date (roraArch/contracts/onboarding.js). This clears one
 * account's answer and stamps `offeredAt`, so the account's next visit to
 * Main opens the new-account welcome — on every device, even one that
 * remembers skipping it — with the first-steps list after it. Nothing else in
 * the settings document is touched.
 *
 * Writes through settingsModel.updateSettingsDocument (conflict-safe: a save
 * landing meanwhile is re-read, never overwritten), then reads the row back
 * to prove the write landed in the database. Dry-run by default.
 *
 * The first steps start over with it. Steps the account has already done are
 * acknowledged silently when the list next appears; `--celebrate` opens the
 * list with an empty baseline instead, so each finished step gets its
 * celebration (and, if all are done, the final one) — how an existing account
 * previews what a newcomer will see.
 *
 * Run from backend-logic/ (its .env picks the database):
 *   node scripts/offerTutorial.mjs --user <username|id>                       # report only
 *   node scripts/offerTutorial.mjs --user <username|id> --apply               # write
 *   node scripts/offerTutorial.mjs --user <username|id> --celebrate --apply   # …and replay the celebrations
 */
import { supabase } from "../shared/db.js";
import * as settingsModel from "../roraArch/models/settingsModel.js";
import { migrateSettings } from "../roraArch/contracts/mainSettingsSchema.js";
import {
  isTutorialEligible,
  normalizeTutorialRecord,
  offerTutorialRecord,
  resolveAutoStartSince,
} from "../roraArch/contracts/onboarding.js";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const CELEBRATE = args.includes("--celebrate");
const userIndex = args.indexOf("--user");
const USER = userIndex >= 0 ? String(args[userIndex + 1] || "").trim() : "";

function fail(message) {
  console.error(`offerTutorial: ${message}`);
  process.exit(1);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

// The document minus the tutorial record — and minus the `onboarding`
// section when the record was all it held (a first write creates it).
function withoutTutorial(settings) {
  const copy = JSON.parse(JSON.stringify(settings || {}));
  if (isPlainObject(copy.onboarding)) {
    delete copy.onboarding.tutorial;
    if (Object.keys(copy.onboarding).length === 0) delete copy.onboarding;
  }
  return copy;
}

// Dot paths whose values differ, ignoring key order (jsonb reorders keys).
function changedPaths(before, after, prefix = "") {
  const paths = [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const key of keys) {
    const path = prefix ? `${prefix}.${key}` : key;
    const a = before?.[key];
    const b = after?.[key];
    if (isPlainObject(a) && isPlainObject(b)) paths.push(...changedPaths(a, b, path));
    else if (JSON.stringify(a) !== JSON.stringify(b)) paths.push(path);
  }
  return paths;
}

async function findAccount(value) {
  const columns = "id, username, created_at";
  if (/^\d+$/.test(value)) {
    const { data, error } = await supabase.from("rora").select(columns).eq("id", Number(value)).maybeSingle();
    if (error) fail(`account lookup failed: ${error.message}`);
    return data || null;
  }
  // Case-insensitive, but exact: escape LIKE's wildcards.
  const pattern = value.replace(/^@/, "").replace(/[\\%_]/g, "\\$&");
  const { data, error } = await supabase.from("rora").select(columns).ilike("username", pattern).limit(2);
  if (error) fail(`account lookup failed: ${error.message}`);
  if ((data || []).length > 1) fail(`"${value}" matches more than one account; pass the id instead`);
  return data?.[0] || null;
}

async function readStoredSettings(userId) {
  const { data, error } = await supabase
    .from("rora_main_settings")
    .select("settings, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) fail(`settings read failed: ${error.message}`);
  return data || null;
}

if (!USER) fail("pass --user <username|id>");

const account = await findAccount(USER);
if (!account) fail(`no account "${USER}"`);

const row = await readStoredSettings(account.id);
// Creating a settings row is the signup bootstrap's job, not this script's.
if (!row) fail(`account ${account.id} has no settings row yet; it will get the tour through the normal first visit`);

const since = resolveAutoStartSince();
const before = normalizeTutorialRecord(row.settings?.onboarding?.tutorial);
const now = new Date();
const planned = offerTutorialRecord(before, now, { celebrateDone: CELEBRATE });

console.log(JSON.stringify({
  mode: APPLY ? "apply" : "dry-run",
  celebrateStepsAlreadyDone: CELEBRATE,
  account: { id: account.id, username: account.username, createdAt: account.created_at },
  autoStartSince: since.toISOString(),
  now: {
    tutorial: before,
    opensByItself: isTutorialEligible(before, account.created_at, since),
  },
  after: {
    tutorial: planned,
    opensByItself: isTutorialEligible(planned, account.created_at, since),
  },
}, null, 2));

if (!APPLY) {
  console.log("\nDry run: nothing written. Add --apply to offer the tour.");
  process.exit(0);
}

let written = null;
await settingsModel.updateSettingsDocument(account.id, (current) => {
  const stored = migrateSettings(current);
  written = offerTutorialRecord(stored?.onboarding?.tutorial, now, { celebrateDone: CELEBRATE });
  return {
    ...stored,
    onboarding: {
      ...(isPlainObject(stored?.onboarding) ? stored.onboarding : {}),
      tutorial: written,
    },
  };
});

// Read the row back from the database itself: the model can fall back to a
// local file when the database refuses, which must not pass for success.
const check = await readStoredSettings(account.id);
const stored = normalizeTutorialRecord(check?.settings?.onboarding?.tutorial);
if (!written || stored.offeredAt !== written.offeredAt || stored.status !== null) {
  fail(`the write did not land in the database (stored: ${JSON.stringify(stored)})`);
}
// Anything besides the tutorial that differs. Expected: nothing, or what
// every settings save does anyway (a version migration; the database's age
// guard filling a privacy key that was missing).
const otherChanges = changedPaths(withoutTutorial(row.settings), withoutTutorial(check.settings));

console.log(`\nOffered. Account ${account.id} (${account.username}) opens the welcome on its next visit to Main.`);
console.log(JSON.stringify({
  stored,
  opensByItself: isTutorialEligible(stored, account.created_at, since),
  migratedFromVersion: Number(row.settings?.settings_version) || 0,
  otherChanges,
  settingsUpdatedAt: check.updated_at,
}, null, 2));
process.exit(0);
