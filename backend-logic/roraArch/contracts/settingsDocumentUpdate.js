/**
 * Read-modify-write of one account's settings document, without losing a
 * concurrent save.
 *
 * `rora_main_settings.settings` is ONE jsonb document that many services
 * edit a part of: the Settings page, the Verse Hub's default/pinned Verses,
 * the recommender's signals, the account-name sync, the 2FA flag, the email
 * digest marker, the tutorial. Each used to read the row, change its part and
 * write the WHOLE document back blind — so a save that landed in between (a
 * finished tutorial, a privacy change, a digest switched off) was silently
 * put back by whoever wrote last.
 *
 * Every writer now goes through `update(userId, mutate)`:
 *   1. read the row;
 *   2. `mutate(copy, row)` returns the document to save (or null for none);
 *   3. save with the read's `updated_at` as the expectation —
 *      `save_main_settings_choices_v1` refuses a stale expectation (40001);
 *   4. on that refusal, go back to 1: the mutation is re-applied to the fresh
 *      document, so both writes land.
 *
 * Pure (the reads and writes are injected) so the contract test can drive a
 * real conflict without a database. `settingsModel.updateSettingsDocument` is
 * the wired instance.
 */

export const SETTINGS_CONFLICT_CODE = "40001";
export const DEFAULT_SETTINGS_UPDATE_ATTEMPTS = 3;

function copyDocument(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? JSON.parse(JSON.stringify(value))
    : {};
}

export function createSettingsDocumentUpdater({ read, save }) {
  if (typeof read !== "function" || typeof save !== "function") {
    throw new TypeError("createSettingsDocumentUpdater needs read and save functions");
  }

  return async function updateSettingsDocument(userId, mutate, { attempts = DEFAULT_SETTINGS_UPDATE_ATTEMPTS } = {}) {
    const limit = Math.max(1, Number(attempts) || 1);
    for (let attempt = 1; ; attempt += 1) {
      const row = await read(userId);
      const next = await mutate(copyDocument(row?.settings), row || null);
      // Nothing to change: report what is stored, write nothing.
      if (!next) return row || null;
      try {
        return await save(userId, next, row?.updatedAt || null);
      } catch (error) {
        if (error?.code === SETTINGS_CONFLICT_CODE && attempt < limit) continue;
        throw error;
      }
    }
  };
}
