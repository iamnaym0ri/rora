/**
 * Settings repair backfill — 2026-08-26.
 *
 * Two stores drifted from the code that reads them. This script closes both.
 *
 *  1. `rora_main_settings.settings_version`
 *     Live: '1' on 39 of 39 rows, while MAIN_SETTINGS_VERSION is 2. The read
 *     path migrated into the response but never wrote back (fixed in
 *     `settingsService.getSettings`), so nothing ever advanced. This stamps the
 *     stored documents so the fix has nothing left to catch up on.
 *
 *  2. `user_profiles.privacy_settings`
 *     Live: `profileVisibility` present on 0 of 40 rows, and the two
 *     `*_allowed_user_ids` keys present on 0 of 40, because
 *     `ensureProfileDefaults` only fills null COLUMNS — never missing JSON
 *     keys. Six enforcement paths read `profileVisibility` off this row.
 *
 *     The legacy key is seeded with the RESOLVED value (main settings win), not
 *     a blanket default, so the two stores agree rather than merely both being
 *     populated. A user who chose `private` in Settings gets `private` here.
 *
 * Idempotent. Dry-run by default.
 *
 *   node scripts/backfillSettingsRepair.mjs            # report only
 *   node scripts/backfillSettingsRepair.mjs --apply    # write
 */
import { supabase } from "../shared/db.js";
import {
  MAIN_SETTINGS_VERSION,
  migrateSettings,
} from "../roraArch/contracts/mainSettingsSchema.js";
import { DEFAULT_PRIVACY } from "../roraArch/contracts/profilePrivacy.js";
import { resolveProfileVisibility } from "../roraArch/contracts/profileVisibility.js";

const APPLY = process.argv.includes("--apply");

function log(...args) {
  console.log(...args);
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

async function backfillSettingsVersion(settingsRows) {
  const stale = settingsRows.filter(
    (row) => (Number(row.settings?.settings_version) || 0) < MAIN_SETTINGS_VERSION,
  );

  log(`\n[1] settings_version`);
  log(`    rows total ............ ${settingsRows.length}`);
  log(`    below v${MAIN_SETTINGS_VERSION} ............... ${stale.length}`);

  if (stale.length === 0) {
    log(`    nothing to do`);
    return { scanned: settingsRows.length, changed: 0, failed: 0 };
  }

  if (!APPLY) {
    log(`    would stamp ${stale.length} row(s) to v${MAIN_SETTINGS_VERSION}`);
    return { scanned: settingsRows.length, changed: 0, failed: 0 };
  }

  let changed = 0;
  let failed = 0;
  for (const row of stale) {
    const migrated = migrateSettings({ ...(row.settings || {}) });
    const { error } = await supabase
      .from("rora_main_settings")
      .update({ settings: migrated, updated_at: new Date().toISOString() })
      .eq("user_id", row.user_id);
    if (error) {
      failed += 1;
      log(`    ! user ${row.user_id}: ${error.message}`);
      continue;
    }
    changed += 1;
  }
  log(`    stamped ${changed}, failed ${failed}`);
  return { scanned: settingsRows.length, changed, failed };
}

async function backfillProfilePrivacy(settingsRows) {
  const { data: profiles, error } = await supabase
    .from("user_profiles")
    .select("user_id, privacy_settings");
  if (error) throw error;

  const settingsByUserId = new Map(
    settingsRows.map((row) => [Number(row.user_id), row.settings || {}]),
  );

  const defaultKeys = Object.keys(DEFAULT_PRIVACY);
  const pending = [];

  for (const profile of profiles || []) {
    const userId = Number(profile.user_id);
    const legacy = isPlainObject(profile.privacy_settings) ? profile.privacy_settings : {};

    const next = { ...legacy };
    let touched = false;

    // Fill any DEFAULT_PRIVACY key the row is missing. Never overwrite a value
    // the user (or an earlier backfill) already set.
    for (const key of defaultKeys) {
      if (Object.hasOwn(next, key)) continue;
      const fallback = DEFAULT_PRIVACY[key];
      next[key] = Array.isArray(fallback) ? [...fallback] : fallback;
      touched = true;
    }

    // profileVisibility gets the RESOLVED value so both stores agree.
    const resolved = resolveProfileVisibility({
      mainSettings: settingsByUserId.get(userId) || {},
      legacyPrivacy: legacy,
    });
    if (next.profileVisibility !== resolved) {
      next.profileVisibility = resolved;
      touched = true;
    }

    if (touched) pending.push({ userId, next });
  }

  log(`\n[2] user_profiles.privacy_settings`);
  log(`    profiles total ........ ${(profiles || []).length}`);
  log(`    missing/stale keys .... ${pending.length}`);

  const visibilityCounts = pending.reduce((acc, entry) => {
    acc[entry.next.profileVisibility] = (acc[entry.next.profileVisibility] || 0) + 1;
    return acc;
  }, {});
  if (Object.keys(visibilityCounts).length > 0) {
    log(`    resolved visibility ... ${JSON.stringify(visibilityCounts)}`);
  }

  if (pending.length === 0) {
    log(`    nothing to do`);
    return { scanned: (profiles || []).length, changed: 0, failed: 0 };
  }

  if (!APPLY) {
    log(`    would patch ${pending.length} profile(s)`);
    return { scanned: (profiles || []).length, changed: 0, failed: 0 };
  }

  let changed = 0;
  let failed = 0;
  for (const entry of pending) {
    const { error: updateError } = await supabase
      .from("user_profiles")
      .update({ privacy_settings: entry.next })
      .eq("user_id", entry.userId);
    if (updateError) {
      failed += 1;
      log(`    ! user ${entry.userId}: ${updateError.message}`);
      continue;
    }
    changed += 1;
  }
  log(`    patched ${changed}, failed ${failed}`);
  return { scanned: (profiles || []).length, changed, failed };
}

async function main() {
  log(`Settings repair backfill — ${APPLY ? "APPLY" : "DRY RUN"}`);

  const { data: settingsRows, error } = await supabase
    .from("rora_main_settings")
    .select("user_id, settings");
  if (error) throw error;

  const versionResult = await backfillSettingsVersion(settingsRows || []);
  const privacyResult = await backfillProfilePrivacy(settingsRows || []);

  const failed = versionResult.failed + privacyResult.failed;
  log(`\n${APPLY ? "Applied" : "Dry run complete"}. failures: ${failed}`);
  if (!APPLY) log(`Re-run with --apply to write.`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
