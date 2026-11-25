import * as settingsModel from "../models/settingsModel.js";
import { withoutAiSetupConsent } from "../contracts/aiSetupConsent.js";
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
import { settingsLocksFor, lockRefusal, imposeLocks } from "./parentLockReads.js";
import { minorModeFor, clampSettings, settingLimits, minorModeRefusal } from "./minorModeRules.js";
import { logger } from "../../shared/logger.js";
import { displayNameRefusal } from "../../moderationArch/textSafety/identityText.js";
import { resolveEmail } from "../contracts/protectedFields.js";

// ─── The account address in settings ─────────────────────────────────
// The address belongs to the account row, where it is sealed. The settings
// document used to carry a second, readable copy at `account.email`; it is no
// longer written, and every response fills it from the account at read time.
// `withoutAccountEmail` guards each write, so a copy cannot return through a
// migrated document or a client payload.
function withAccountEmail(settings, userRow) {
  if (!settings || typeof settings !== "object") return settings;
  return { ...settings, account: { ...(settings.account || {}), email: resolveEmail({ row: userRow }) } };
}

function withoutAccountEmail(settings) {
  if (!settings || typeof settings !== "object" || !settings.account || typeof settings.account !== "object") return settings;
  return { ...settings, account: { ...settings.account, email: null } };
}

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
  "verses.defaultVerseId",
  "verses.favouriteVerses",
  "verses.favouriteVerseIds",
  "verses.favouriteVerseOrder",
  "verses.favouriteVerseTimestamps",
  "platform.quickSwitchPinnedVerses",
  "platform.quickSwitchPinnedVerseIds",
  "intelligence.recommendVerses",
  "intelligence.explainRecommendations",
  "verseSystem.recommendations.enabled",
  "verseSystem.recommendations.explain",
  "verseSystem.recommendations.useTaste",
  "verseSystem.recommendations.useSimilarity",
  "verseSystem.recommendations.useFriendSignals",
  "verseSystem.recommendations.useMomentum",
  "verseSystem.data.allowPersonalization",
  "verseSystem.data.allowTasteLearning",
  "verseSystem.data.allowCooccurrenceLearning",
]);

function nestedPatchPaths(value, prefix = "") {
  if (!value || typeof value !== "object" || Array.isArray(value)) return prefix ? [prefix] : [];
  const paths = [];
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) paths.push(...nestedPatchPaths(child, path));
    else paths.push(path);
  }
  return paths;
}

function patchTouchesCacheKeys(sectionKey, patch) {
  const paths = sectionKey ? nestedPatchPaths(patch, sectionKey) : nestedPatchPaths(patch);
  return paths.some((path) => CACHE_INVALIDATING_KEYS.has(path));
}

function tasteLearningAllowed(settings) {
  const data = settings?.verseSystem?.data || {};
  return data.allowPersonalization !== false && data.allowTasteLearning !== false;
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

const VERSE_KEY_FIELDS = ["defaultVerse", "favouriteVerses"];
const VERSE_ID_FIELDS = ["defaultVerseId", "favouriteVerseIds"];
const PLATFORM_KEY_FIELDS = ["quickSwitchPinnedVerses"];
const PLATFORM_ID_FIELDS = ["quickSwitchPinnedVerseIds"];

function supplies(patch, fields) {
  return fields.some((key) => patch?.[key] !== undefined);
}

async function validateVerseInvariants(userId, sectionKey, patch) {
  const errors = [];

  // Determine which keys to check
  const versePatch = sectionKey === "verses" ? patch : null;
  const platformPatch = sectionKey === "platform" ? patch : null;

  const needsKeys = supplies(versePatch, VERSE_KEY_FIELDS)
    || supplies(platformPatch, PLATFORM_KEY_FIELDS);
  // Self-verses are addressed by verse id, and a versetype-keyed lookup cannot
  // tell two instances of the same archetype apart — live, one user holds 37
  // subaccounts under `aesthetic_club`. Ids are therefore checked against the
  // instance-level membership list, not the subaccount list.
  const needsIds = supplies(versePatch, VERSE_ID_FIELDS)
    || supplies(platformPatch, PLATFORM_ID_FIELDS);

  if (!needsKeys && !needsIds) return errors;

  const [joinedRows, memberships] = await Promise.all([
    needsKeys ? verseHubModel.getJoinedVerseSubaccounts(userId) : Promise.resolve([]),
    needsIds ? verseHubModel.getJoinedMemberships(userId) : Promise.resolve([]),
  ]);

  const joinedSet = new Set(
    (joinedRows || [])
      .map((r) => String(r.versetype || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const joinedIdSet = new Set(
    (memberships || [])
      .map((m) => Number(m.verseId ?? m.verse_id))
      .filter((id) => Number.isInteger(id) && id > 0)
  );

  // The membership read has a degraded fallback that returns rows with a null
  // verseId. Silently treating that as "no joined verses" would reject a
  // legitimate save with a 400 that blames the user. Throw instead, so the
  // caller answers 503 "unable to validate right now".
  if (needsIds && (memberships || []).length > 0 && joinedIdSet.size === 0) {
    throw new Error("verse membership ids unavailable; cannot validate instance-native verse settings");
  }

  const ownedIdSet = new Set(versePatch?.favouriteVerseIds !== undefined
    ? await verseHubModel.getOwnedActiveVerseIds(userId) : []);
  const checkIds = (values, label, allowOwned = false) => {
    for (const value of Array.isArray(values) ? values : [values]) {
      if (value === null || value === undefined) continue;
      const id = Number(value);
      if (!Number.isInteger(id) || id <= 0) {
        errors.push(`${label}: '${value}' is not a valid verse id`);
        continue;
      }
      if (!joinedIdSet.has(id) && !(allowOwned && ownedIdSet.has(id))) {
        errors.push(`${label}: verse ${id} is not one of your joined verses`);
      }
    }
  };

  if (versePatch?.defaultVerseId !== undefined) {
    checkIds(versePatch.defaultVerseId, "verses.defaultVerseId");
  }
  if (versePatch?.favouriteVerseIds !== undefined) {
    checkIds(versePatch.favouriteVerseIds, "verses.favouriteVerseIds", true);
  }
  if (platformPatch?.quickSwitchPinnedVerseIds !== undefined) {
    checkIds(platformPatch.quickSwitchPinnedVerseIds, "platform.quickSwitchPinnedVerseIds");
  }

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
    const userRow = await identityModel.findUserById(userId);
    const defaults = buildDefaults(userRow);
    const row = await settingsModel.getSettingsRow(userId);
    let stored = clone(row?.settings || {});

    // ── Migrate, and PERSIST the result ──
    //
    // This used to migrate into the response only. Every read re-migrated in
    // memory and the row stayed at its old version forever: all 39 live rows
    // sat at v1 while the code was at v2, so the v2 activity-audience keys were
    // present in NO stored document. Writing the migrated doc back is what
    // makes a version bump actually land.
    //
    // A migration write failure must not fail the read — the caller still gets
    // the correctly migrated payload, and the next read retries the write.
    const version = Number(stored.settings_version) || 0;
    const needsMigration = row && version < MAIN_SETTINGS_VERSION;
    let updatedAt = row?.updatedAt || null;

    if (needsMigration) {
      stored = migrateSettings(stored);
      try {
        // Migrates the document as it stands at save time: a save that lands
        // between this read and the write is kept, not rolled back to v1/v2.
        const saved = await settingsModel.updateSettingsDocument(userId, (current) => (
          (Number(current.settings_version) || 0) < MAIN_SETTINGS_VERSION
            ? withoutAccountEmail(migrateSettings(current))
            : null
        ));
        updatedAt = saved?.updatedAt || updatedAt;
        logger.info(
          { userId, from: version, to: MAIN_SETTINGS_VERSION, context: "getSettings.migrate" },
          "Main settings migrated and persisted",
        );
      } catch (migrateError) {
        logger.warn(
          { err: migrateError, userId, context: "getSettings.migrate" },
          "Settings migration could not be persisted; serving migrated payload and retrying next read",
        );
      }
    }

    // The AI setup consent (#2679) lives in this row but has its own routes: the settings answer stays as before.
    let settings = withAccountEmail(deepMerge(defaults, withoutAiSetupConsent(stored)), userRow);
    // PS-SAFE-API-014: a 16-17 account sees the values the server enforces
    // (a direct-message audience of everyone reads friends; personalisation
    // and learning read off) and which values it may choose. Unreadable rules
    // are reported as such, never as an adult account.
    let minorMode;
    try {
      const rules = await minorModeFor(userId);
      settings = clampSettings(settings, rules);
      minorMode = { active: rules.minorMode, limits: settingLimits(rules), adultDiscovery: rules.adultDiscovery };
    } catch (rulesError) {
      logger.warn({ code: rulesError?.code, context: "getSettings.minorMode" }, "Minor-mode rules unavailable for the settings read");
      minorMode = { active: null, state: "unavailable" };
    }

    return res.status(200).json({
      message: "Settings fetched",
      settings,
      meta: {
        source: row?.source || "defaults",
        updatedAt,
        version: settings.settings_version || MAIN_SETTINGS_VERSION,
        minorMode,
      },
    });
  } catch (error) {
    logger.error({ err: error, context: 'getSettings' }, 'Failed to fetch settings');
    return res.status(500).json({ message: "Failed to fetch settings" });
  }
}

export async function mirrorDefaultVerseChoice(userId, fullPatch, savedSettings) {
  const versePatch = fullPatch?.verses;
  if (!versePatch || typeof versePatch !== "object") return;
  if (versePatch.defaultVerse === undefined && versePatch.defaultVerseId === undefined) return;
  try {
    const key = String(savedSettings?.verses?.defaultVerse || "").trim().toLowerCase();
    const id = Number(savedSettings?.verses?.defaultVerseId);
    if (!key) await verseHubModel.clearDefaultVerseFlags(userId);
    else await verseHubModel.mirrorDefaultVerseFlag(userId, key, Number.isSafeInteger(id) && id > 0 ? id : null);
  } catch (err) {
    logger.warn({ err, context: "updateSettings.defaultVerseFlags" }, "Default verse flags were not mirrored");
  }
}

/**
 * 2.2.19z (#2695): `notifications.push.setByUser` is true once the person's own
 * save carried the push switch (`enabled`), and never comes from the client:
 * a value sent without `enabled` keeps what was stored. While it is not true,
 * a phone's permission grant turns the switch on (followPhoneGrant).
 */
export function markPushSetByUser(merged, existing, fullPatch) {
  const sent = fullPatch?.notifications?.push;
  const touched = Boolean(sent && typeof sent === "object" && Object.prototype.hasOwnProperty.call(sent, "enabled"));
  const before = existing?.notifications?.push?.setByUser === true;
  const push = merged?.notifications?.push;
  if (!push || typeof push !== "object") return merged;
  if (touched || before) push.setByUser = true;
  else delete push.setByUser;
  return merged;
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
    const userRow = await identityModel.findUserById(userId);
    const defaults = buildDefaults(userRow);
    const row = await settingsModel.getSettingsRow(userId);
    // Migrate BEFORE merging. Stamping the new version onto an unmigrated
    // document would mark it done while its old-shape keys survived — e.g. a
    // retired `notifications.verseActivity` that then fails validation as an
    // unknown key on the next save. A save can arrive before any read, so the
    // read path's migration cannot be relied on to have run.
    const stored = migrateSettings(clone(row?.settings || {}));
    const existing = deepMerge(defaults, stored);

    const fullPatch = sectionKey ? { [sectionKey]: patch } : patch;
    // PS-AGE-API-904: a linked parent's settings. A change to one is refused;
    // every saved document carries the parent's values.
    const parentLocks = await settingsLocksFor(userId);
    const lockRefused = lockRefusal(fullPatch, parentLocks);
    if (lockRefused) return res.status(409).json(lockRefused);
    // PS-SAFE-API-014: a 16-17 account's own patch cannot loosen a minor-mode
    // rule (only a linked parent can). Unreadable rules fail the save.
    const minorRefused = minorModeRefusal(fullPatch, await minorModeFor(userId), parentLocks);
    if (minorRefused) return res.status(409).json(minorRefused);
    const merged = deepMerge(existing, fullPatch);
    markPushSetByUser(merged, existing, fullPatch);
    imposeLocks(merged, parentLocks);
    merged.settings_version = MAIN_SETTINGS_VERSION;
    merged.account = {
      ...(merged.account || {}),
      username: req.session?.user?.username || req.user?.username || null,
      email: null, // never stored; see withAccountEmail
    };

    const nextAccountName = normalizeAccountName(merged.account?.name);
    const currentAccountName = normalizeAccountName(req.session?.user?.name ?? req.user?.name);
    if (nextAccountName && nextAccountName !== currentAccountName) {
      // #2840 (owner, 25 Nov): a Main display name is public identity text:
      // the extreme list and level 2 (no density for a name). Refused before
      // anything in this save is written.
      const refusal = displayNameRefusal(nextAccountName, "main_display_name");
      if (refusal) {
        logger.info({ context: "settings.displayName", userId, refusal: refusal.hit?.refusal ?? null, rule: refusal.hit?.rule ?? null,
          status: refusal.status }, "Display name refused before saving");
        return res.status(refusal.status).json(refusal.body);
      }
    }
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

    const explicitPaths = req.get?.('X-Rora-Privacy-Choice') === 'v1'
      ? nestedPatchPaths(patch, sectionKey || '') : [];
    const saved = await settingsModel.saveSettingsChoices(userId, merged, row?.updatedAt || null, explicitPaths);

    // The settings transaction durably queues withdrawal cleanup. The scheduler
    // retries it; a transient deletion failure cannot undo the saved preference.
    // Log structured update info
    const changedKeys = sectionKey
      ? Object.keys(patch).map((k) => `${sectionKey}.${k}`)
      : Object.entries(patch).flatMap(([sec, fields]) =>
          typeof fields === "object" && fields !== null
            ? Object.keys(fields).map((k) => `${sec}.${k}`)
            : []
        );
    logger.info({ userId, changedKeys, context: 'updateSettings' }, 'Settings updated');

    // Release 2.2.18 (owner item 10): a Settings change of the default Verse moves the joined list's is_default
    // flags too (as POST/DELETE /verses/subaccounts/default do), so "None" clears the same state. Best-effort: the
    // settings are saved; a failed mirror is logged.
    await mirrorDefaultVerseChoice(userId, sectionKey ? { [sectionKey]: patch } : patch, saved?.settings || merged);

    // Invalidate recommendation cache if relevant keys changed
    if (patchTouchesCacheKeys(sectionKey, patch)) {
      invalidateSnapshotCache(userId);
    }

    return res.status(200).json({
      message: "Settings updated",
      settings: withAccountEmail(withoutAiSetupConsent(saved?.settings || merged), userRow),
      learningCleanup: tasteLearningAllowed(merged) ? undefined : "queued",
      meta: {
        source: saved?.source || row?.source || "unknown",
        updatedAt: saved?.updatedAt || null,
        version: MAIN_SETTINGS_VERSION,
      },
    });
  } catch (error) {
    if (error?.code === '40001') return res.status(409).json({code:'settings_changed_reload',message:'Settings changed in another tab. Reload and choose again.'});
    if (error?.code === '42501') return res.status(409).json({code:'privacy_choice_required',message:'Reload Settings and explicitly choose your audience before saving.'});
    logger.error({ err: error, context: 'updateSettings' }, 'Failed to update settings');
    return res.status(500).json({ message: "Failed to update settings" });
  }
}
