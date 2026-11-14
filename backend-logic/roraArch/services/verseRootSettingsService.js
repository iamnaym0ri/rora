import {applyAgePrivacyDefaults} from "../contracts/agePrivacyDefaults.js";
import {findUserById} from "../models/identityModel.js";
import * as settingsModel from "../models/settingsModel.js";
import * as verseHubModel from "../models/verseHubModel.js";
import {
  VERSE_ROOT_SETTINGS_VERSION,
  buildVerseSystemDefaults,
  flattenOverrideLeafPatch,
  validateVerseRootPatch,
} from "../contracts/verseRootSettingsSchema.js";
import { invalidateSnapshotCache } from "./recommendationService.js";
import { logger } from "../../shared/logger.js";
import { settingsLocksFor, lockRefusal, imposeLocks } from "./parentLockReads.js";
import { minorModeFor, clampSettings, settingLimits, minorModeRefusal } from "./minorModeRules.js";

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value && typeof value === "object" && !Array.isArray(value) &&
      out[key] && typeof out[key] === "object" && !Array.isArray(out[key])
    ) {
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function normalizeVerseType(v) {
  return String(v || "").trim().toLowerCase();
}

function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** The Verse System defaults for this account (the age defaults applied; 2.2.19: the same for every age). */
async function verseSystemDefaultsFor(userId) {
  return applyAgePrivacyDefaults({ privacy: {}, verseSystem: buildVerseSystemDefaults() }, await findUserById(userId)).verseSystem;
}

/**
 * Release 2.2.19 (owner item 19, "true values"): what GET and PATCH both answer, from the same source enforcement
 * reads: the stored document over the account's defaults, as the minor-mode rules and a linked parent leave it (a
 * learning switch a parent turned off reads off), with meta.minorMode. Before, PATCH answered the stored values over
 * the plain schema defaults and no minorMode.
 */
async function effectiveVerseRoot(userId, stored, defaults) {
  let verseSystem = deepMerge(defaults || await verseSystemDefaultsFor(userId), clone(stored?.verseSystem || {}));
  // PS-SAFE-API-014: a 16-17 account sees what the server enforces and which values it may choose (as GET /settings).
  let minorMode;
  try {
    const rules = await minorModeFor(userId);
    verseSystem = clampSettings({ verseSystem }, rules).verseSystem;
    minorMode = { active: rules.minorMode, limits: settingLimits(rules) };
  } catch (rulesError) {
    logger.warn({ code: rulesError?.code, context: "verseRootSettings.minorMode" }, "Minor-mode rules unavailable for the settings read");
    minorMode = { active: null, state: "unavailable" };
  }
  return { verseSystem, verseOverrides: clone(stored?.verseOverrides || {}), minorMode };
}

// ─── Route Handlers ────────────────────────────────────────────────

export async function getVerseRootSettings(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    const row = await settingsModel.getSettingsRow(userId);
    const stored = row?.settings || {};
    const { verseSystem, verseOverrides, minorMode } = await effectiveVerseRoot(userId, stored);

    // 2.2.19: no joinedVerses list any more. The 2.2.19 page reads this alone, and an installed 2.2.18 app reads the
    // joined list from its own fallback when this one is absent.
    return res.status(200).json({
      message: "Verse root settings fetched",
      verseSystem,
      verseOverrides,
      meta: {
        version: stored.verse_root_version || VERSE_ROOT_SETTINGS_VERSION,
        updatedAt: row?.updatedAt || null,
        minorMode,
      },
    });
  } catch (error) {
    logger.error({ err: error, context: "getVerseRootSettings" }, "Failed to fetch verse root settings");
    return res.status(500).json({ message: "Failed to fetch verse root settings" });
  }
}

export async function patchVerseRootSettings(req, res) {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const patch = req.body;

  if (!patch || typeof patch !== "object" || Object.keys(patch).length === 0) {
    return res.status(400).json({ message: "Missing verse root settings patch" });
  }

  // ── Schema validation ──
  const validation = validateVerseRootPatch(patch);
  if (!validation.valid) {
    return res.status(400).json({
      message: "Invalid verse root settings patch",
      errors: validation.errors,
    });
  }

  // ── Verse override invariant: must reference joined verses ──
  if (patch.verseOverrides) {
    try {
      const joinedRows = await verseHubModel.getJoinedVerseSubaccounts(userId);
      const joinedSet = new Set(
        (joinedRows || [])
          .map((r) => normalizeVerseType(r.versetype))
          .filter(Boolean)
      );

      const unjoinedKeys = Object.keys(patch.verseOverrides).filter(
        (k) => !joinedSet.has(normalizeVerseType(k))
      );

      if (unjoinedKeys.length > 0) {
        return res.status(400).json({
          code: "verse_not_joined",
          message: "Verse overrides must reference joined verses only",
          errors: unjoinedKeys.map((k) => `verseOverrides: '${k}' is not a joined verse`),
        });
      }
    } catch (err) {
      logger.error({ err, context: "patchVerseRootSettings.invariant" }, "Verse root invariant check failed");
      return res.status(503).json({
        code: "verse_invariant_check_failed",
        message: "Unable to validate verse settings right now.",
      });
    }
  }

  // ── Persist ──
  try {
    // PS-AGE-API-904 and PS-SAFE-API-014: the personalisation and learning
    // switches a linked parent set are the parent's (409, as PATCH /settings),
    // and a 16-17 account's own patch cannot turn them on. Unreadable: 500.
    const parentLocks = await settingsLocksFor(userId);
    const lockRefused = lockRefusal(patch, parentLocks);
    if (lockRefused) return res.status(409).json(lockRefused);
    const minorRefused = minorModeRefusal(patch, await minorModeFor(userId), parentLocks);
    if (minorRefused) return res.status(409).json(minorRefused);

    const row = await settingsModel.getSettingsRow(userId);
    const existing = clone(row?.settings || {});
    // 2.2.19: the same defaults the read applies (the account's), not the bare schema defaults.
    const defaults = await verseSystemDefaultsFor(userId);

    // Deep-merge verseSystem
    if (patch.verseSystem) {
      existing.verseSystem = deepMerge(
        deepMerge(defaults, existing.verseSystem || {}),
        patch.verseSystem
      );
    }

    // Apply verseOverrides patch with explicit delete semantics.
    // - verseOverrides[verseKey] = null => delete full verse override object
    // - verseOverrides[verseKey][leaf] = null => delete one override leaf
    if (patch.verseOverrides) {
      if (!isPlainObject(existing.verseOverrides)) {
        existing.verseOverrides = {};
      }

      for (const [verseKey, overridePatch] of Object.entries(patch.verseOverrides)) {
        const normalizedKey = normalizeVerseType(verseKey);
        if (!normalizedKey) continue;

        if (overridePatch === null) {
          delete existing.verseOverrides[normalizedKey];
          continue;
        }

        const currentOverride = isPlainObject(existing.verseOverrides[normalizedKey])
          ? { ...existing.verseOverrides[normalizedKey] }
          : {};
        const flattened = flattenOverrideLeafPatch(overridePatch);

        for (const [leafPath, leafValue] of Object.entries(flattened.flat)) {
          if (leafValue === null) {
            delete currentOverride[leafPath];
            continue;
          }
          currentOverride[leafPath] = leafValue;
        }

        if (Object.keys(currentOverride).length === 0) {
          delete existing.verseOverrides[normalizedKey];
        } else {
          existing.verseOverrides[normalizedKey] = currentOverride;
        }
      }
    }

    existing.verse_root_version = VERSE_ROOT_SETTINGS_VERSION;
    imposeLocks(existing, parentLocks);

    const choices = req.get?.('X-Rora-Privacy-Choice') === 'v1'
      ? Object.keys(patch.verseSystem?.data || {}).map(key=>`verseSystem.data.${key}`) : [];
    const saved = await settingsModel.saveSettingsChoices(userId, existing, row?.updatedAt || null, choices);

    // Log
    const changedKeys = [];
    if (patch.verseSystem) {
      for (const [group, fields] of Object.entries(patch.verseSystem)) {
        if (typeof fields === "object" && fields !== null) {
          for (const key of Object.keys(fields)) {
            changedKeys.push(`verseSystem.${group}.${key}`);
          }
        }
      }
    }
    if (patch.verseOverrides) {
      for (const verseKey of Object.keys(patch.verseOverrides)) {
        changedKeys.push(`verseOverrides.${verseKey}`);
      }
    }
    logger.info({ userId, changedKeys }, "Verse root settings updated");

    // Invalidate recommendation cache if recommendation-related toggles changed
    if (patch.verseSystem?.recommendations || patch.verseSystem?.data) {
      invalidateSnapshotCache(userId);
    }

    // 2.2.19: the effective values, exactly as GET answers them, with meta.minorMode.
    const { verseSystem, verseOverrides, minorMode } = await effectiveVerseRoot(userId, saved?.settings || existing, defaults);

    return res.status(200).json({
      message: "Verse root settings updated",
      verseSystem,
      verseOverrides,
      meta: {
        version: VERSE_ROOT_SETTINGS_VERSION,
        updatedAt: saved?.updatedAt || null,
        minorMode,
      },
    });
  } catch (error) {
    if (["40001","42501"].includes(error?.code)) return res.status(409).json({message:"Reload Settings and explicitly choose again."});
    logger.error({ err: error, context: "patchVerseRootSettings" }, "Failed to update verse root settings");
    return res.status(500).json({ message: "Failed to update verse root settings" });
  }
}
