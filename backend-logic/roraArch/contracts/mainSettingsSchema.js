import {applyAgePrivacyDefaults} from "./agePrivacyDefaults.js";
/**
 * Main Settings Schema — Single source of truth for rora_main_settings.
 *
 * Governs: allowed keys, types, defaults, enums, and version.
 * All validation and migration logic lives here.
 */

import { LEGACY_NOTIFICATION_CATEGORY_MAP } from "./inboxEventVocabulary.js";
import { FIELD_AUDIENCE_VALUES } from "./profileFieldPrivacy.js";

const PROFILE_FIELD_AUDIENCE = [...FIELD_AUDIENCE_VALUES];

export const MAIN_SETTINGS_VERSION = 3;

// ─── Schema Definition ──────────────────────────────────────────────

const SCHEMA = {
  account: {
    username: { type: "string", default: null, nullable: true },
    email: { type: "string", default: null, nullable: true },
    name: { type: "string", default: null, nullable: true },
    // Toggled ONLY through the verified enrolment flow in
    // accountSecurityService — never by a plain settings PATCH, or turning off
    // your own second factor would need no second factor.
    twoFactorEnabled: { type: "boolean", default: false, serviceOwned: true },
  },
  // How Rora's own chrome is painted. Durable here so the choice follows the
  // account to a new device; the browser also keeps a local copy so the very
  // first frame after load is already correct (see rora-frontend theme/).
  // Default is "dark", matching what every existing account already sees —
  // "system" would silently flip light-OS users on their next load.
  appearance: {
    theme: { type: "string", default: "dark", enum: ["system", "light", "dark"] },
  },
  // Written by legalConsentService when a person actually accepts. Marked
  // serviceOwned because the ordinary settings PATCH used to accept these —
  // a user could POST themselves a consent record they never gave.
  legal: {
    acceptedTermsVersion: { type: "string", default: null, nullable: true, serviceOwned: true },
    acceptedTermsAt: { type: "string", default: null, nullable: true, serviceOwned: true },
    acceptedPrivacyVersion: { type: "string", default: null, nullable: true, serviceOwned: true },
    acceptedPrivacyAt: { type: "string", default: null, nullable: true, serviceOwned: true },
  },
  privacy: {
    profileVisibility: {
      type: "string",
      default: "public",
      enum: ["public", "friends", "private"],
    },
    friendRequestPolicy: {
      type: "string",
      default: "everyone",
      enum: ["everyone", "friends_of_friends", "none"],
    },
    directMessagePolicy: {
      type: "string",
      default: "everyone",
      enum: ["everyone", "friends", "none"],
    },
    showOnlineStatus: { type: "boolean", default: true },
    verseActivityVisibility: {
      type: "string",
      default: "friends",
      enum: ["public", "friends", "specific", "self"],
    },
    verseActivityAllowedUserIds: {
      type: "array",
      default: [],
      itemType: "number",
      positiveItems: true,
      maxItems: 50,
    },
    friendsActivityVisibility: {
      type: "string",
      default: "self",
      enum: ["public", "friends", "specific", "self"],
    },
    friendsActivityAllowedUserIds: {
      type: "array",
      default: [],
      itemType: "number",
      positiveItems: true,
      maxItems: 50,
    },
    // ── Profile field visibility ──
    // These nine rules were already ENFORCED by `buildAggregatedProfile` but
    // had no control anywhere, and the profile row that stored them is written
    // once at registration. Defaults reproduce the live values exactly, so
    // exposing them changes nobody's current visibility.
    // See contracts/profileFieldPrivacy.js — `online_status_visibility` is
    // deliberately absent here; it is derived from `showOnlineStatus`.
    savedContentVisibility:      { type: "string", default: "friends", enum: PROFILE_FIELD_AUDIENCE },
    friendListVisibility:        { type: "string", default: "friends", enum: PROFILE_FIELD_AUDIENCE },
    linkedAccountsVisibility:    { type: "string", default: "public",  enum: PROFILE_FIELD_AUDIENCE },
    connectorActivityVisibility: { type: "string", default: "self",    enum: PROFILE_FIELD_AUDIENCE },
    joinedVerseCountVisibility:  { type: "string", default: "public",  enum: PROFILE_FIELD_AUDIENCE },
    subaccountCountVisibility:   { type: "string", default: "public",  enum: PROFILE_FIELD_AUDIENCE },
    contentCountVisibility:      { type: "string", default: "public",  enum: PROFILE_FIELD_AUDIENCE },
    bannerVisibility:            { type: "string", default: "public",  enum: PROFILE_FIELD_AUDIENCE },
    backgroundVisibility:        { type: "string", default: "public",  enum: PROFILE_FIELD_AUDIENCE },
  },
  // One category per thing a person would actually choose to silence. The old
  // four were inherited from the post/tweet surface and had drifted into
  // mislabelling — see LEGACY_NOTIFICATION_CATEGORY_MAP.
  notifications: {
    friendRequests: { type: "boolean", default: true },
    verseInvites: { type: "boolean", default: true },
    mentions: { type: "boolean", default: true },
    versePostEngagement: { type: "boolean", default: true },
    verseMembership: { type: "boolean", default: true },
    verseJoinRequests: { type: "boolean", default: true },
    directMessages: { type: "boolean", default: true },
    contentShared: { type: "boolean", default: true },
    // The second delivery channel. A CHANNEL, not a second set of preferences:
    // the eight categories above already decided what reaches you, and the
    // digest summarises whatever survived. See contracts/notificationDigest.js.
    emailDigest: {
      type: "object",
      default: { enabled: false, frequency: "daily", lastSentAt: null },
      shape: {
        enabled: { type: "boolean", default: false },
        frequency: { type: "string", default: "daily", enum: ["daily", "weekly"] },
        // Service-written. Present in the shape so a patch carrying it round-trips.
        lastSentAt: { type: "string", default: null, nullable: true },
      },
    },
    // The THIRD delivery channel, and the same kind of thing emailDigest is:
    // a channel, not a second set of preferences. The eight categories above
    // have already decided what reaches this person; push carries a subset of
    // whatever survived them to a phone they registered themselves.
    //
    // One switch, deliberately. The sixteen-toggle matrix was rejected for
    // email above for reasons that apply here unchanged — and push has a
    // second axis email does not: WHICH PHONE. That is a question no
    // account-level category can express, so it lives where it belongs, on
    // the device row (`push_installations.notifications_enabled`), rather
    // than being folded in here as another eight booleans.
    //
    // Default OFF. Push is the only channel that interrupts someone, and iOS
    // and Android both require an explicit permission grant anyway, so an
    // opt-in default is the only one that could be honest.
    //
    // 2.2.19z (#2695, owner 23 Nov): the phone's permission prompt IS that
    // explicit opt-in, and Rora's switch follows it once. When a device that
    // has notifications allowed registers for an account whose person never
    // set this switch, the registration turns `enabled` on
    // (pushRegistrationService.followPhoneGrant). `setByUser` is that "never
    // set" marker: the server writes it true whenever the person's own save
    // carries `enabled` (Settings PATCH, POST /push/preferences), never from
    // a client's value. Once true, only the person changes `enabled`. (A save
    // writes the whole document with defaults, so `enabled: false` alone
    // cannot tell "never set" from "turned off".)
    push: {
      type: "object",
      default: { enabled: false },
      shape: {
        enabled: { type: "boolean", default: false },
        setByUser: { type: "boolean", default: false },
      },
    },
  },
  social: {
    prioritizeFriendsInFeed: { type: "boolean", default: true },
  },
  platform: {
    // Predefined verses are addressed by versetype key; self-verses by verse id.
    // Both lists are declared here because the Verse Hub already writes both,
    // and the Settings API used to reject the id list as an unknown key — so
    // Settings could never write the coordinate that actually governs a
    // self-verse. See `feedInstancePlan.resolveInstanceSettingFlags`.
    quickSwitchPinnedVerses: { type: "array", default: [] },
    quickSwitchPinnedVerseIds: {
      type: "array",
      default: [],
      itemType: "number",
      positiveItems: true,
      maxItems: 100,
    },
    // The first-steps list the tour hands over. It leaves by itself once every
    // step is done; until then this is the only thing that hides it (closing
    // the list just folds it into its button). Read by contracts/onboarding.js.
    showFirstSteps: { type: "boolean", default: true },
  },
  verses: {
    defaultVerse: { type: "string", default: null, nullable: true },
    defaultVerseId: { type: "number", default: null, nullable: true, positive: true },
    favouriteVerses: { type: "array", default: [] },
    favouriteVerseIds: {
      type: "array",
      default: [],
      itemType: "number",
      positiveItems: true,
      maxItems: 100,
    },
    // Unified newest-first identity order. The parallel key/id arrays remain
    // the membership authority; this list only preserves chronology across
    // predefined and created Verse favourites.
    favouriteVerseTimestamps: { type: "object", default: {}, serviceOwned: true },
    favouriteVerseOrder: { type: "array", default: [], maxItems: 200, serviceOwned: true },
  },
  intelligence: {
    recommendVerses: { type: "boolean", default: true },
    explainRecommendations: { type: "boolean", default: true },
  },
  // The Rora Main tutorial. Written ONLY by onboardingService
  // (PATCH /rora/main/onboarding), which enforces the run-tagged, forward-only
  // lifecycle in contracts/onboarding.js — a plain settings PATCH could rewind
  // a finished tour from a stale tab. Null until the tour is first answered.
  onboarding: {
    tutorial: {
      type: "object",
      default: null,
      nullable: true,
      serviceOwned: true,
      shape: {
        version: { type: "number", default: 1 },
        status: { type: "string", default: null, nullable: true, enum: ["active", "skipped", "completed"] },
        runId: { type: "string", default: null, nullable: true },
        stepId: { type: "string", default: null, nullable: true },
        startedAt: { type: "string", default: null, nullable: true },
        finishedAt: { type: "string", default: null, nullable: true },
        updatedAt: { type: "string", default: null, nullable: true },
        checklistDismissed: { type: "boolean", default: false },
        // Set when an operator offers the tour afresh (scripts/offerTutorial.mjs).
        offeredAt: { type: "string", default: null, nullable: true },
        // First steps already celebrated (null until the baseline is taken),
        // and when the finished list took its last bow.
        celebrated: { type: "array", default: null, nullable: true },
        checklistFinishedAt: { type: "string", default: null, nullable: true },
      },
    },
  },
};

// ─── Defaults Builder ────────────────────────────────────────────────

export function buildDefaults(user = null) {
  const defaults = {};
  for (const [section, fields] of Object.entries(SCHEMA)) {
    defaults[section] = {};
    for (const [key, spec] of Object.entries(fields)) {
      // Object and array defaults must be cloned, or every user's defaults
      // would share one mutable instance.
      defaults[section][key] = spec.default && typeof spec.default === "object"
        ? JSON.parse(JSON.stringify(spec.default))
        : spec.default;
    }
  }
  // Overlay user-specific account fields
  if (user) {
    defaults.account.username = user.username || null;
    // Never stored: the address belongs to the account row (sealed there) and
    // is resolved into settings responses at read time.
    defaults.account.email = null;
    defaults.account.name = user.name || null;
  }
  defaults.settings_version = MAIN_SETTINGS_VERSION;
  return applyAgePrivacyDefaults(defaults, user);
}

// ─── Validation ──────────────────────────────────────────────────────

function validateValue(key, value, spec) {
  // Nullable check
  if (value === null || value === undefined) {
    if (spec.nullable) return { valid: true };
    return { valid: false, reason: `${key}: cannot be null` };
  }

  // Type check
  if (spec.type === "array") {
    if (!Array.isArray(value)) {
      return { valid: false, reason: `${key}: expected array, got ${typeof value}` };
    }
  } else if (spec.type === "boolean") {
    if (typeof value !== "boolean") {
      return { valid: false, reason: `${key}: expected boolean, got ${typeof value}` };
    }
  } else if (spec.type === "string") {
    if (typeof value !== "string") {
      return { valid: false, reason: `${key}: expected string, got ${typeof value}` };
    }
  } else if (spec.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return { valid: false, reason: `${key}: expected number, got ${typeof value}` };
    }
  }

  if (spec.type === "object") {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return { valid: false, reason: `${key}: expected object, got ${typeof value}` };
    }
    for (const [childKey, childValue] of Object.entries(value)) {
      const childSpec = spec.shape?.[childKey];
      if (!childSpec) {
        return { valid: false, reason: `${key}: unknown key '${childKey}'` };
      }
      const childResult = validateValue(`${key}.${childKey}`, childValue, childSpec);
      if (!childResult.valid) return childResult;
    }
    return { valid: true };
  }

  if (spec.type === "number" && spec.positive && !(Number.isInteger(value) && value > 0)) {
    return { valid: false, reason: `${key}: must be a positive integer id` };
  }

  // Enum check
  if (spec.enum && !spec.enum.includes(value)) {
    return { valid: false, reason: `${key}: value '${value}' not in allowed values [${spec.enum.join(", ")}]` };
  }

  if (spec.type === "array") {
    if (spec.maxItems && value.length > spec.maxItems) {
      return { valid: false, reason: `${key}: cannot contain more than ${spec.maxItems} entries` };
    }
    if (spec.itemType === "number") {
      const invalid = value.find((entry) => (
        typeof entry !== "number"
        || !Number.isInteger(entry)
        || (spec.positiveItems && entry <= 0)
      ));
      if (invalid !== undefined) {
        return { valid: false, reason: `${key}: entries must be positive integer user IDs` };
      }
      if (new Set(value).size !== value.length) {
        return { valid: false, reason: `${key}: entries must be unique` };
      }
    }
  }

  return { valid: true };
}

/**
 * Validate a section-level patch.
 * @param {string} sectionKey - e.g. "privacy"
 * @param {object} patch - partial key/value pairs for that section
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validatePatch(sectionKey, patch) {
  const sectionSchema = SCHEMA[sectionKey];
  if (!sectionSchema) {
    return { valid: false, errors: [`Unknown settings section: '${sectionKey}'`] };
  }

  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return { valid: false, errors: ["Patch must be a plain object"] };
  }

  const errors = [];

  for (const [key, value] of Object.entries(patch)) {
    const spec = sectionSchema[key];
    if (!spec) {
      errors.push(`Unknown key '${key}' in section '${sectionKey}'`);
      continue;
    }
    if (spec.serviceOwned) {
      errors.push(`'${sectionKey}.${key}' is set by Rora, not by you`);
      continue;
    }
    const result = validateValue(`${sectionKey}.${key}`, value, spec);
    if (!result.valid) {
      errors.push(result.reason);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a full multi-section patch (when no section key is provided).
 * @param {object} patch - e.g. { privacy: { showOnlineStatus: false } }
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateFullPatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return { valid: false, errors: ["Patch must be a plain object"] };
  }

  const errors = [];

  // Sections validated by their own schemas (not main schema)
  // Sections owned by another schema or written as runtime state by a service.
  // `intelligenceState` is the recommender's own store (hidden verses, verse
  // signals) — it lives in this document but is not a user preference, and a
  // full-document patch that carries it must not be rejected as unknown.
  const PASSTHROUGH_SECTIONS = new Set([
    "settings_version",
    "verseSystem",
    "verseOverrides",
    "verse_root_version",
    "intelligenceState",
  ]);

  for (const [sectionKey, sectionPatch] of Object.entries(patch)) {
    if (PASSTHROUGH_SECTIONS.has(sectionKey)) continue;
    if (!SCHEMA[sectionKey]) {
      errors.push(`Unknown settings section: '${sectionKey}'`);
      continue;
    }
    const result = validatePatch(sectionKey, sectionPatch);
    errors.push(...result.errors);
  }

  return { valid: errors.length === 0, errors };
}

// ─── Migration ───────────────────────────────────────────────────────

/**
 * Migrate settings from an older version to current.
 * Older documents are merged with the current defaults by settingsService;
 * this stamp advances them to the activity-audience contract introduced in v2.
 */
export function migrateSettings(settings) {
  const version = Number(settings?.settings_version) || 0;
  if (version >= MAIN_SETTINGS_VERSION) return settings;

  let next = { ...(settings || {}) };

  // v2 → v3: the four notification categories became eight. A user who turned
  // an old one OFF meant it, so that choice is carried onto every category the
  // old one used to cover. Defaults (on) need no carrying — the new keys are
  // simply absent and resolve to their default.
  if (version < 3) {
    const legacy = next.notifications && typeof next.notifications === "object"
      ? next.notifications
      : {};
    const notifications = { ...legacy };

    for (const [oldKey, newKeys] of Object.entries(LEGACY_NOTIFICATION_CATEGORY_MAP)) {
      if (legacy[oldKey] !== false) continue;
      for (const newKey of newKeys) {
        if (notifications[newKey] === undefined) notifications[newKey] = false;
      }
    }

    // `verseActivity` no longer exists as a category. Its choice has been
    // carried above; leaving the key would fail validation as unknown.
    delete notifications.verseActivity;

    next = { ...next, notifications };
  }

  return { ...next, settings_version: MAIN_SETTINGS_VERSION };
}

// ─── Exports for introspection ───────────────────────────────────────

/** Keys a service owns — present in the document, refused from a user patch. */
export function getServiceOwnedKeys() {
  const out = [];
  for (const [section, fields] of Object.entries(SCHEMA)) {
    for (const [key, spec] of Object.entries(fields)) {
      if (spec.serviceOwned) out.push(`${section}.${key}`);
    }
  }
  return out;
}

export function getSchemaKeys() {
  const keys = {};
  for (const [section, fields] of Object.entries(SCHEMA)) {
    keys[section] = Object.keys(fields);
  }
  return keys;
}

export function getSectionNames() {
  return Object.keys(SCHEMA);
}
