/**
 * Verse Root Settings Schema — V1
 *
 * Governs verse-system-wide settings stored inside rora_main_settings
 * under sections: verseSystem, verseOverrides.
 *
 * These controls data permissions, cross-verse privacy defaults,
 * and fine-grained recommendation engine behavior.
 */

export const VERSE_ROOT_SETTINGS_VERSION = 1;

// ─── Schema ─────────────────────────────────────────────────────────

const VERSE_SYSTEM_SCHEMA = {
  data: {
    allowPersonalization: { type: "boolean", default: true },
    allowCooccurrenceLearning: { type: "boolean", default: true },
    allowTasteLearning: { type: "boolean", default: true },
  },
  recommendations: {
    enabled: { type: "boolean", default: true },
    explain: { type: "boolean", default: true },
    useFriendSignals: { type: "boolean", default: true },
    useMomentum: { type: "boolean", default: true },
    useSimilarity: { type: "boolean", default: true },
    useTaste: { type: "boolean", default: true },
  },
};

// REMOVED 2026-08-26 — the per-verse override plane.
//
// It offered three keys (`privacy.allowDMs`, `notifications.directMessages`,
// `discovery.saveSearchHistory`) that NOTHING read: the values were validated,
// stored and echoed back to the UI, and no enforcement path ever consulted
// them. Live adoption was 0 rows, so nothing is lost.
//
// The capability it advertised now exists where it is actually enforced — the
// Verse's own settings surface, declared in
// `verseArch/contracts/verseSettingsDeclaration.js`, which carries a real
// per-Verse notification set including "Mute this Verse".
//
// The `verseSystem.privacy.*` group went the same way: "defaults applied when
// you join new verses" that the join flow never read.
const OVERRIDE_ALLOWED_KEYS = {};

// ─── Defaults ───────────────────────────────────────────────────────

export function buildVerseSystemDefaults() {
  const out = {};
  for (const [group, fields] of Object.entries(VERSE_SYSTEM_SCHEMA)) {
    out[group] = {};
    for (const [key, spec] of Object.entries(fields)) {
      out[group][key] = spec.default;
    }
  }
  return out;
}

// ─── Validation ─────────────────────────────────────────────────────

function validateValue(path, value, spec) {
  if (value === undefined) {
    return { valid: false, reason: `${path}: cannot be undefined` };
  }
  if (value === null) {
    return { valid: false, reason: `${path}: cannot be null` };
  }
  if (spec.type === "boolean" && typeof value !== "boolean") {
    return { valid: false, reason: `${path}: expected boolean, got ${typeof value}` };
  }
  if (spec.type === "string" && typeof value !== "string") {
    return { valid: false, reason: `${path}: expected string, got ${typeof value}` };
  }
  if (spec.enum && !spec.enum.includes(value)) {
    return { valid: false, reason: `${path}: value '${value}' not in [${spec.enum.join(", ")}]` };
  }
  return { valid: true };
}

function validateOverrideValue(path, value, spec) {
  if (value === null) {
    // Null is a delete marker for override leaf reset.
    return { valid: true };
  }
  return validateValue(path, value, spec);
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function pushFlattenError(errors, path, message) {
  errors.push(path ? `${path}: ${message}` : message);
}

/**
 * Flatten nested override objects into dot-path leaf entries.
 * Accepts both flat keys ("privacy.allowDMs") and nested keys ({ privacy: { allowDMs: true } }).
 */
export function flattenOverrideLeafPatch(value) {
  const flat = {};
  const errors = [];

  const walk = (node, prefix = "") => {
    if (!isPlainObject(node)) {
      pushFlattenError(errors, prefix, "must be a plain object");
      return;
    }

    for (const [rawKey, rawValue] of Object.entries(node)) {
      const key = String(rawKey || "").trim();
      if (!key) {
        pushFlattenError(errors, prefix, "contains an empty key");
        continue;
      }

      const path = prefix ? `${prefix}.${key}` : key;
      if (isPlainObject(rawValue)) {
        walk(rawValue, path);
        continue;
      }
      if (Array.isArray(rawValue)) {
        pushFlattenError(errors, path, "arrays are not supported");
        continue;
      }
      flat[path] = rawValue;
    }
  };

  walk(value, "");
  return { flat, errors };
}

/**
 * Validate a verseSystem patch.
 * Patch shape: { data: {...}, privacy: {...}, recommendations: {...} }
 */
export function validateVerseSystemPatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return { valid: false, errors: ["Patch must be a plain object"] };
  }

  const errors = [];

  for (const [groupKey, groupPatch] of Object.entries(patch)) {
    const groupSchema = VERSE_SYSTEM_SCHEMA[groupKey];
    if (!groupSchema) {
      errors.push(`Unknown verseSystem group: '${groupKey}'`);
      continue;
    }

    if (!groupPatch || typeof groupPatch !== "object" || Array.isArray(groupPatch)) {
      errors.push(`verseSystem.${groupKey}: must be a plain object`);
      continue;
    }

    for (const [key, value] of Object.entries(groupPatch)) {
      const spec = groupSchema[key];
      if (!spec) {
        errors.push(`Unknown key '${key}' in verseSystem.${groupKey}`);
        continue;
      }
      const result = validateValue(`verseSystem.${groupKey}.${key}`, value, spec);
      if (!result.valid) {
        errors.push(result.reason);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate verseOverrides patch.
 * Patch shape: { [verseKey]: { "privacy.allowDMs": true, ... } } or nested object paths.
 * Delete markers:
 * - verseOverrides[verseKey] = null => delete all overrides for verse
 * - verseOverrides[verseKey][path] = null => delete one leaf override
 */
export function validateVerseOverridesPatch(patch) {
  if (!isPlainObject(patch)) {
    return { valid: false, errors: ["verseOverrides must be a plain object"] };
  }

  const errors = [];

  for (const [verseKey, overrides] of Object.entries(patch)) {
    if (!verseKey || typeof verseKey !== "string") {
      errors.push("verseOverrides key must be a non-empty string");
      continue;
    }
    if (overrides === null) {
      // whole-verse delete marker
      continue;
    }
    if (!isPlainObject(overrides)) {
      errors.push(`verseOverrides.${verseKey}: must be a plain object`);
      continue;
    }

    const flattened = flattenOverrideLeafPatch(overrides);
    for (const flattenError of flattened.errors) {
      errors.push(`verseOverrides.${verseKey}.${flattenError}`);
    }

    for (const [path, value] of Object.entries(flattened.flat)) {
      const spec = OVERRIDE_ALLOWED_KEYS[path];
      if (!spec) {
        errors.push(`verseOverrides.${verseKey}: unknown override key '${path}'`);
        continue;
      }
      const result = validateOverrideValue(`verseOverrides.${verseKey}.${path}`, value, spec);
      if (!result.valid) {
        errors.push(result.reason);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a full verse root settings patch.
 * Patch may contain: { verseSystem: {...}, verseOverrides: {...} }
 */
export function validateVerseRootPatch(patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return { valid: false, errors: ["Patch must be a plain object"] };
  }

  const errors = [];
  const allowed = new Set(["verseSystem", "verseOverrides"]);

  for (const key of Object.keys(patch)) {
    if (!allowed.has(key)) {
      errors.push(`Unknown top-level key: '${key}'. Allowed: verseSystem, verseOverrides`);
    }
  }

  if (patch.verseSystem) {
    const result = validateVerseSystemPatch(patch.verseSystem);
    errors.push(...result.errors);
  }

  if (patch.verseOverrides) {
    const result = validateVerseOverridesPatch(patch.verseOverrides);
    errors.push(...result.errors);
  }

  return { valid: errors.length === 0, errors };
}

// ─── Migration ──────────────────────────────────────────────────────

export function migrateVerseRootSettings(settings) {
  const version = settings?.verse_root_version || 0;
  if (version >= VERSE_ROOT_SETTINGS_VERSION) return settings;
  return { ...settings, verse_root_version: VERSE_ROOT_SETTINGS_VERSION };
}

// ─── Schema introspection ───────────────────────────────────────────

export function getVerseSystemSchemaKeys() {
  const keys = {};
  for (const [group, fields] of Object.entries(VERSE_SYSTEM_SCHEMA)) {
    keys[group] = Object.keys(fields);
  }
  return keys;
}

export function getOverrideAllowedKeys() {
  return Object.keys(OVERRIDE_ALLOWED_KEYS);
}
