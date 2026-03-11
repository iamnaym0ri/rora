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
 * Note: bio column defaults to 'Add Bio' in DB; no counter columns exist on user_profiles.
 */
export function buildProfileDefaults() {
  return {
    profile_picture: DEFAULT_PFP,
    banner_picture: DEFAULT_BANNER,
    background_image: DEFAULT_BACKGROUND,
    bio: "",
    profile_visibility: "public",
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
