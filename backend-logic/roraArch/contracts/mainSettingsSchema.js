/**
 * Main Settings Schema — Single source of truth for rora_main_settings.
 *
 * Governs: allowed keys, types, defaults, enums, and version.
 * All validation and migration logic lives here.
 */

export const MAIN_SETTINGS_VERSION = 2;

// ─── Schema Definition ──────────────────────────────────────────────

const SCHEMA = {
  account: {
    username: { type: "string", default: null, nullable: true },
    email: { type: "string", default: null, nullable: true },
    name: { type: "string", default: null, nullable: true },
  },
  legal: {
    acceptedTermsVersion: { type: "string", default: null, nullable: true },
    acceptedTermsAt: { type: "string", default: null, nullable: true },
    acceptedPrivacyVersion: { type: "string", default: null, nullable: true },
    acceptedPrivacyAt: { type: "string", default: null, nullable: true },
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
  },
  notifications: {
    friendRequests: { type: "boolean", default: true },
    mentions: { type: "boolean", default: true },
    verseActivity: { type: "boolean", default: true },
    directMessages: { type: "boolean", default: true },
  },
  social: {
    prioritizeFriendsInFeed: { type: "boolean", default: true },
    includeFriendVerseActivityInOverview: { type: "boolean", default: true },
  },
  platform: {
    dashboardDensity: {
      type: "string",
      default: "comfortable",
      enum: ["compact", "comfortable", "expanded"],
    },
    quickSwitchPinnedVerses: { type: "array", default: [] },
  },
  verses: {
    defaultVerse: { type: "string", default: null, nullable: true },
    autoSyncSubaccounts: { type: "boolean", default: true },
    favouriteVerses: { type: "array", default: [] },
  },
  intelligence: {
    recommendVerses: { type: "boolean", default: true },
    explainRecommendations: { type: "boolean", default: true },
  },
};

// ─── Defaults Builder ────────────────────────────────────────────────

export function buildDefaults(user = null) {
  const defaults = {};
  for (const [section, fields] of Object.entries(SCHEMA)) {
    defaults[section] = {};
    for (const [key, spec] of Object.entries(fields)) {
      defaults[section][key] = spec.default;
    }
  }
  // Overlay user-specific account fields
  if (user) {
    defaults.account.username = user.username || null;
    defaults.account.email = user.email || null;
    defaults.account.name = user.name || null;
  }
  defaults.settings_version = MAIN_SETTINGS_VERSION;
  return defaults;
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
  const PASSTHROUGH_SECTIONS = new Set(["settings_version", "verseSystem", "verseOverrides", "verse_root_version"]);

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
  const version = settings?.settings_version || 0;

  if (version >= MAIN_SETTINGS_VERSION) return settings;

  return { ...settings, settings_version: MAIN_SETTINGS_VERSION };
}

// ─── Exports for introspection ───────────────────────────────────────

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
