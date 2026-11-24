/**
 * 2.2.19z (owner, 23 Nov, #2679): the one-time "Your Verse is built with AI"
 * sheet is remembered per ACCOUNT, on any device, not per device or persona.
 *
 * Storage: the account's own settings document (rora_main_settings.settings),
 * under AI_SETUP_CONSENT_KEY. That row is the person's own data: account
 * erasure purges it (contracts/accountDeletion.js DELETION_MANIFEST,
 * rora_main_settings PURGE; FK user_id -> rora(id) ON DELETE CASCADE), so the
 * consent goes with the account and no new table or erasure rule is needed.
 *
 * The section is service-owned runtime state, not a preference: it is not in
 * mainSettingsSchema (a settings PATCH that names it is refused as an unknown
 * section) and the settings responses leave it out (withoutAiSetupConsent),
 * so GET/PATCH /settings answer exactly as before and a client that saves a
 * whole document can never carry it back. Only the ai-consent routes write it.
 *
 * No server enforcement on Assemble: the client asks before sending, and an
 * old client keeps working.
 */
export const AI_SETUP_CONSENT_KEY = "aiSetupConsent";
export const AI_SETUP_COPY_VERSION_PATTERN = /^[a-z0-9-]{1,40}$/;

const isIso = (value) => typeof value === "string" && Number.isFinite(Date.parse(value));

/** The stored record, or null when absent or malformed (a malformed one reads as "not consented"). */
function storedRecord(settings) {
  const raw = settings && typeof settings === "object" ? settings[AI_SETUP_CONSENT_KEY] : null;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  if (!isIso(raw.consentedAt) || typeof raw.copyVersion !== "string" || !AI_SETUP_COPY_VERSION_PATTERN.test(raw.copyVersion)) return null;
  return raw;
}

/** GET's answer: { consented, consentedAt, copyVersion }. */
export function readAiSetupConsent(settings) {
  const record = storedRecord(settings);
  return record
    ? { consented: true, consentedAt: record.consentedAt, copyVersion: record.copyVersion }
    : { consented: false, consentedAt: null, copyVersion: null };
}

/**
 * The document to save for a consent to `copyVersion` at `nowIso`, or null when
 * nothing changes (idempotent). The FIRST consentedAt is always kept. A newer
 * copyVersion (one that sorts after the stored one: the versions are dated,
 * e.g. ai-setup-2026-11-23) replaces it, with the time it was accepted; the
 * same or an older one changes nothing, so an old client can't downgrade it.
 */
export function applyAiSetupConsent(settings, copyVersion, nowIso) {
  if (typeof copyVersion !== "string" || !AI_SETUP_COPY_VERSION_PATTERN.test(copyVersion)) {
    throw new TypeError("invalid copyVersion");
  }
  const record = storedRecord(settings);
  if (record && copyVersion <= record.copyVersion) return null;
  const next = { ...(settings && typeof settings === "object" ? settings : {}) };
  next[AI_SETUP_CONSENT_KEY] = record
    ? { consentedAt: record.consentedAt, copyVersion, copyVersionAt: nowIso }
    : { consentedAt: nowIso, copyVersion, copyVersionAt: nowIso };
  return next;
}

/** A settings document without the consent section (for the settings responses). */
export function withoutAiSetupConsent(settings) {
  if (!settings || typeof settings !== "object" || !(AI_SETUP_CONSENT_KEY in settings)) return settings;
  const { [AI_SETUP_CONSENT_KEY]: _omitted, ...rest } = settings;
  return rest;
}
