/**
 * New Account Defaults — Single source of truth for fresh account initialization.
 *
 * Every new registration must create rows with these defaults so accounts
 * are fully initialized without any client-side follow-up.
 */

import { DEFAULT_PRIVACY } from "./profilePrivacy.js";
import { buildDefaults as buildSettingsDefaults } from "./mainSettingsSchema.js";
import { DEFAULT_PROFILE_PICTURE_URL } from "./profileDefaults.js";

// Default profile picture — canonical backend-enforced fallback
const DEFAULT_PFP = DEFAULT_PROFILE_PICTURE_URL;

// Default banner — null renders as black on the frontend
const DEFAULT_BANNER = null;

// Default background — null renders as black on the frontend
const DEFAULT_BACKGROUND = null;

/**
 * Build canonical profile defaults for a new user.
 * Note: bio column defaults to 'Add Bio' in DB; no counter columns exist on
 * user_profiles. There is also no top-level `profile_visibility` column —
 * visibility lives inside privacy_settings.profileVisibility. Including a
 * non-existent column here used to make the INSERT in ensureProfileDefaults
 * throw, which was caught and silently logged — so new accounts ended up
 * without a profile row at all.
 *
 * CORRECTION (2026-08-26): this note previously claimed profileVisibility was
 * "already covered by DEFAULT_PRIVACY". It was not — the key was absent from
 * that object, so it was never seeded, and the six enforcement paths that read
 * it saw `undefined` on all 40 live profiles. It is seeded now, but the
 * AUTHORITY is `rora_main_settings`; read it through
 * `contracts/profileVisibility.js`, never off the row.
 */
export function buildProfileDefaults() {
  return {
    profile_picture: DEFAULT_PFP,
    banner_picture: DEFAULT_BANNER,
    background_image: DEFAULT_BACKGROUND,
    bio: "",
    privacy_settings: { ...DEFAULT_PRIVACY },
  };
}

/**
 * Build canonical main settings defaults for a new user.
 * Immediately persisted on register — not deferred to read-time.
 */
export function buildNewAccountSettings(user) {
  return buildSettingsDefaults(user);
}

/**
 * Fields to ensure exist on a profile row after creation.
 * Only fills null/missing fields — never overwrites existing non-empty values.
 */
export function getProfileEnsureFields() {
  return buildProfileDefaults();
}
