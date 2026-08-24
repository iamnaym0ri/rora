import * as settingsModel from "../models/settingsModel.js";
import * as verseHubModel from "../models/verseHubModel.js";
import * as identityModel from "../models/identityModel.js";
import * as blockModel from "../models/blockModel.js";
import { supabase } from "../../shared/db.js";
import {
  MAIN_SETTINGS_VERSION,
  buildDefaults,
  validatePatch,
  validateFullPatch,
  migrateSettings,
  getSectionNames,
} from "../contracts/mainSettingsSchema.js";
import { invalidateSnapshotCache } from "./recommendationService.js";
import { logger } from "../../shared/logger.js";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      out[key] &&
      typeof out[key] === "object" &&
      !Array.isArray(out[key])
    ) {
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function normalizeAccountName(value) {
  const next = String(value ?? "").trim();
  return next || null;
}

// Keys that affect recommendation snapshot and should trigger cache invalidation
const CACHE_INVALIDATING_KEYS = new Set([
  "verses.defaultVerse",
  "verses.favouriteVerses",
  "platform.quickSwitchPinnedVerses",
  "intelligence.recommendVerses",
  "intelligence.explainRecommendations",
  "verseSystem.recommendations.enabled",
  "verseSystem.recommendations.explain",
]);

function patchTouchesCacheKeys(sectionKey, patch) {
  if (!sectionKey) {
    for (const [sec, fields] of Object.entries(patch)) {
      if (typeof fields === "object" && fields !== null) {
        for (const key of Object.keys(fields)) {
          if (CACHE_INVALIDATING_KEYS.has(`${sec}.${key}`)) return true;
        }
      }
    }
    return false;
  }
  for (const key of Object.keys(patch)) {
    if (CACHE_INVALIDATING_KEYS.has(`${sectionKey}.${key}`)) return true;
  }
  return false;
}

// ─── Payload Normalization ─────────────────────────────────────────
// Accepts multiple payload shapes:
//   A) Legacy:  { section: "privacy", updates: {...} }  or  { section, patch }
//   B) New:     { privacy: { friendRequestPolicy: "none" } }  (single-section object)
//   C) Multi:   { updates: { privacy: {...}, notifications: {...} } }
// Returns: { sectionKey: string|null, patch: object, multi: boolean }

function normalizeRequestPayload(body) {
  if (!body || typeof body !== "object") {
    return { sectionKey: null, patch: null, error: "Request body must be a JSON object." };
  }

  // Shape A: explicit section + updates/patch
  if (body.section) {
    const sectionKey = String(body.section);
    const patch = body.updates || body.patch;
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
      return { sectionKey: null, patch: null, error: `Section '${sectionKey}' specified but no valid updates/patch object provided.` };
    }
    return { sectionKey, patch, multi: false };
  }

  const knownSections = new Set(getSectionNames());
  // Also allow verseSystem and verseOverrides for root verse settings stored in main
  knownSections.add("verseSystem");
  knownSections.add("verseOverrides");

  // Shape B: body is { [sectionKey]: patch } with exactly 1 known section key
  const bodyKeys = Object.keys(body);
  const knownBodyKeys = bodyKeys.filter((k) => knownSections.has(k));

  if (knownBodyKeys.length === 1 && bodyKeys.length === 1) {
    const sectionKey = knownBodyKeys[0];
    const patch = body[sectionKey];
    if (patch && typeof patch === "object" && !Array.isArray(patch)) {
      return { sectionKey, patch, multi: false };
    }
  }

  // Shape B variant: multiple known section keys (multi-section patch)
  if (knownBodyKeys.length >= 1 && knownBodyKeys.length === bodyKeys.length) {
    return { sectionKey: null, patch: body, multi: true };
  }

  // Shape C: { updates: { privacy: {...} } }
  if (body.updates && typeof body.updates === "object" && !Array.isArray(body.updates)) {
    const updateKeys = Object.keys(body.updates);
    const knownUpdateKeys = updateKeys.filter((k) => knownSections.has(k));

    if (knownUpdateKeys.length >= 1) {
      if (knownUpdateKeys.length === 1) {
        const sectionKey = knownUpdateKeys[0];
        return { sectionKey, patch: body.updates[sectionKey], multi: false };
      }
      return { sectionKey: null, patch: body.updates, multi: true };
    }
  }

  return {
    sectionKey: null,
    patch: null,
    error: "Unrecognized payload shape. Accepted: { section, updates }, { sectionKey: patch }, or { updates: { sectionKey: patch } }.",
  };
}

// ─── Verse Invariant Validation ────────────────────────────────────
// Enforces that defaultVerse / pinnedVerses / favouriteVerses reference only joined verses.

async function validateVerseInvariants(userId, sectionKey, patch) {
  const errors = [];
  let needsJoinedList = false;

  // Determine which keys to check
  const versePatch = sectionKey === "verses" ? patch : null;
  const platformPatch = sectionKey === "platform" ? patch : null;

  if (versePatch?.defaultVerse !== undefined) needsJoinedList = true;
  if (versePatch?.favouriteVerses !== undefined) needsJoinedList = true;
  if (platformPatch?.quickSwitchPinnedVerses !== undefined) needsJoinedList = true;

  if (!needsJoinedList) return errors;

  const joinedRows = await verseHubModel.getJoinedVerseSubaccounts(userId);
  const joinedSet = new Set(
    (joinedRows || [])
      .map((r) => String(r.versetype || "").trim().toLowerCase())
      .filter(Boolean)
  );

  // defaultVerse must be null or a joined verse
  if (versePatch?.defaultVerse !== undefined) {
    const dv = versePatch.defaultVerse;
    if (dv !== null && dv !== "") {
      const key = String(dv).trim().toLowerCase();
      if (!joinedSet.has(key)) {
        errors.push(`verses.defaultVerse: '${key}' is not a joined verse`);
      }
    }
  }

  // favouriteVerses must be a subset of joined verses
  if (versePatch?.favouriteVerses !== undefined) {
    const favs = Array.isArray(versePatch.favouriteVerses) ? versePatch.favouriteVerses : [];
    for (const fav of favs) {
      const key = String(fav).trim().toLowerCase();
      if (key && !joinedSet.has(key)) {
        errors.push(`verses.favouriteVerses: '${key}' is not a joined verse`);
      }
    }
  }

  // quickSwitchPinnedVerses must be a subset of joined verses
  if (platformPatch?.quickSwitchPinnedVerses !== undefined) {
    const pins = Array.isArray(platformPatch.quickSwitchPinnedVerses) ? platformPatch.quickSwitchPinnedVerses : [];
    for (const pin of pins) {
      const key = String(pin).trim().toLowerCase();
      if (key && !joinedSet.has(key)) {
        errors.push(`platform.quickSwitchPinnedVerses: '${key}' is not a joined verse`);
      }
    }
  }

  return errors;
}

async function validateVerseInvariantsMulti(userId, patch) {
  const errors = [];
  if (patch.verses) {
    errors.push(...(await validateVerseInvariants(userId, "verses", patch.verses)));
  }
  if (patch.platform) {
    errors.push(...(await validateVerseInvariants(userId, "platform", patch.platform)));
  }
  return errors;
}

async function validateActivityAllowlistInvariants(userId, sectionKey, patch) {
  const privacyPatch = sectionKey === "privacy"
    ? patch
    : (!sectionKey && patch?.privacy ? patch.privacy : null);
  if (!privacyPatch) return [];

  const fields = ["verseActivityAllowedUserIds", "friendsActivityAllowedUserIds"];
  const suppliedFields = fields.filter((key) => Object.prototype.hasOwnProperty.call(privacyPatch, key));
  if (suppliedFields.length === 0) return [];

  const ids = [...new Set(suppliedFields.flatMap((key) => privacyPatch[key] || []).map(Number))];
  const errors = [];
  if (ids.includes(Number(userId))) errors.push("privacy activity allowlists cannot include your own account");
  const targetIds = ids.filter((id) => Number.isInteger(id) && id > 0 && id !== Number(userId));
  if (targetIds.length === 0) return errors;

  const [{ data, error }, blockedIds] = await Promise.all([
    supabase.from("rora").select("id").in("id", targetIds),
    blockModel.getBidirectionalBlockedIds(userId),
  ]);
  if (error) throw error;

  const existingIds = new Set((data || []).map((row) => Number(row.id)));
  const missingIds = targetIds.filter((id) => !existingIds.has(id));
  if (missingIds.length > 0) errors.push("privacy activity allowlists contain an account that does not exist");
  const blockedSet = new Set((blockedIds || []).map(Number));
  if (targetIds.some((id) => blockedSet.has(id))) {
    errors.push("privacy activity allowlists cannot include blocked accounts");
  }
  return errors;
}

// ─── Route Handlers ────────────────────────────────────────────────

export async function getSettings(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const defaults = buildDefaults(req.user);
    const row = await settingsModel.getSettingsRow(userId);
    let stored = clone(row?.settings || {});

    // Migrate if needed
    const version = stored.settings_version || 0;
    if (version < MAIN_SETTINGS_VERSION) {
      stored = migrateSettings(stored);
    }

    const settings = deepMerge(defaults, stored);

    return res.status(200).json({
      message: "Settings fetched",
      settings,
      meta: {
        source: row?.source || "defaults",
        updatedAt: row?.updatedAt || null,
        version: settings.settings_version || MAIN_SETTINGS_VERSION,
      },
    });
  } catch (error) {
    logger.error({ err: error, context: 'getSettings' }, 'Failed to fetch settings');
    return res.status(500).json({ message: "Failed to fetch settings" });
  }
}

export async function updateSettings(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  // ── Normalize payload shape ──
  const { sectionKey, patch, multi, error: parseError } = normalizeRequestPayload(req.body);

  if (parseError) {
    return res.status(400).json({ message: parseError });
  }

  if (!patch || (typeof patch === "object" && Object.keys(patch).length === 0)) {
    return res.status(400).json({ message: "Missing settings updates" });
  }

  // ── Schema validation ──
  let validation;
  if (multi) {
    // Multi-section: validate each section
    validation = validateFullPatch(patch);
  } else if (sectionKey) {
    // Single section
    validation = validatePatch(sectionKey, patch);
  } else {
    validation = validateFullPatch(patch);
  }

  if (!validation.valid) {
    logger.warn({ userId, errors: validation.errors, context: 'updateSettings' }, 'Settings validation failed');
    return res.status(400).json({
      message: "Invalid settings patch",
      errors: validation.errors,
    });
  }

  // ── Verse invariant validation ──
  try {
    let invariantErrors;
    if (sectionKey) {
      invariantErrors = await validateVerseInvariants(userId, sectionKey, patch);
    } else {
      invariantErrors = await validateVerseInvariantsMulti(userId, patch);
    }
    if (invariantErrors.length > 0) {
      return res.status(400).json({
        code: "verse_not_joined",
        message: "Verse settings must reference joined verses only",
        errors: invariantErrors,
      });
    }
  } catch (err) {
    logger.error({ err, context: 'updateSettings' }, 'Verse invariant check failed');
    return res.status(503).json({
      code: "verse_invariant_check_failed",
      message: "Unable to validate verse settings right now.",
    });
  }

  try {
    const allowlistErrors = await validateActivityAllowlistInvariants(userId, sectionKey, patch);
    if (allowlistErrors.length > 0) {
      return res.status(400).json({
        code: "activity_allowlist_invalid",
        message: "Activity visibility contains an invalid person",
        errors: allowlistErrors,
      });
    }
  } catch (err) {
    logger.error({ err, context: "updateSettings.activityAllowlist" }, "Activity privacy allowlist check failed");
    return res.status(503).json({
      code: "activity_allowlist_check_failed",
      message: "Unable to verify activity visibility right now.",
    });
  }

  // ── Persist ──
  try {
    const defaults = buildDefaults(req.user);
    const row = await settingsModel.getSettingsRow(userId);
    const existing = deepMerge(defaults, clone(row?.settings || {}));

    const fullPatch = sectionKey ? { [sectionKey]: patch } : patch;
    const merged = deepMerge(existing, fullPatch);
    merged.settings_version = MAIN_SETTINGS_VERSION;
    merged.account = {
      ...(merged.account || {}),
      username: req.session?.user?.username || req.user?.username || null,
      email: req.session?.user?.email || req.user?.email || null,
    };

    const nextAccountName = normalizeAccountName(merged.account?.name);
    const currentAccountName = normalizeAccountName(req.session?.user?.name ?? req.user?.name);
    if (nextAccountName !== currentAccountName) {
      const updatedUser = await identityModel.updateDisplayName(userId, nextAccountName);
      merged.account.name = normalizeAccountName(updatedUser?.name);
      if (req.session?.user) {
        req.session.user = { ...req.session.user, name: merged.account.name };
      }
      if (req.user && typeof req.user === "object") {
        req.user = { ...req.user, name: merged.account.name };
      }
    } else {
      merged.account.name = currentAccountName;
    }

    const saved = await settingsModel.upsertSettingsRow(userId, merged);

    // Log structured update info
    const changedKeys = sectionKey
      ? Object.keys(patch).map((k) => `${sectionKey}.${k}`)
      : Object.entries(patch).flatMap(([sec, fields]) =>
          typeof fields === "object" && fields !== null
            ? Object.keys(fields).map((k) => `${sec}.${k}`)
            : []
        );
    logger.info({ userId, changedKeys, context: 'updateSettings' }, 'Settings updated');

    // Invalidate recommendation cache if relevant keys changed
    if (patchTouchesCacheKeys(sectionKey, patch)) {
      invalidateSnapshotCache(userId);
    }

    return res.status(200).json({
      message: "Settings updated",
      settings: saved?.settings || merged,
      meta: {
        source: saved?.source || row?.source || "unknown",
        updatedAt: saved?.updatedAt || null,
        version: MAIN_SETTINGS_VERSION,
      },
    });
  } catch (error) {
    logger.error({ err: error, context: 'updateSettings' }, 'Failed to update settings');
    return res.status(500).json({ message: "Failed to update settings" });
  }
}
