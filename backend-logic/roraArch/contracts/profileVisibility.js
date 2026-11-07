/**
 * The one authority for "who may open this profile".
 *
 * ─── Why this file was rewritten (2026-08-26 settings repair) ───────────────
 *
 * `profileVisibility` had TWO stores and no bridge between them:
 *
 *   A. `rora_main_settings.settings.privacy.profileVisibility`
 *      — what the Settings page writes. Live: present on 39 of 39 rows.
 *   B. `user_profiles.privacy_settings.profileVisibility`
 *      — what six enforcement paths read. Live: present on 0 of 40 profiles.
 *
 * So the key those six paths read did not exist on any profile, and each fell
 * back to its own hardcoded default — `"private"` in `mainController`,
 * `"public"` in share, identity, friend activity and content. One real account
 * had chosen `private` in Settings and was still public to share links,
 * identity search, friend activity, and the aggregated profile.
 *
 * The root cause was a comment in `newAccountDefaults.js` asserting that
 * `DEFAULT_PRIVACY` already covered `profileVisibility`. It did not, so the
 * key was never seeded.
 *
 * ─── The rule now ──────────────────────────────────────────────────────────
 *
 * Store A wins; store B is the fallback; `public` is the floor. This is the
 * same precedence `activityPrivacy.js` uses for the activity audiences, and it
 * is deliberately identical so there is one shape to learn.
 *
 * Enforcement paths must never read either store directly. They either
 * (a) call `resolveProfileVisibility` with both, or (b) read
 * `profile.privacy_settings.profileVisibility` from a profile that has been
 * passed through `withEffectiveProfilePrivacy` — which overlays the resolved
 * value onto exactly that key, so pure downstream readers stay correct without
 * knowing any of this.
 *
 * `tests/profileVisibility.contract.mjs` fails if a raw read reappears.
 */
import * as settingsModel from "../models/settingsModel.js";
import * as socialModel from "../models/socialModel.js";
import { isPendingDeletion } from "./pendingDeletionVisibility.js";

/** Visibility reported for an account in a deletion hold (round 2.2.6 S-08). */
export const UNAVAILABLE_VISIBILITY = "unavailable";

export const PROFILE_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  FRIENDS: "friends",
  PRIVATE: "private",
});

export const PROFILE_VISIBILITY_VALUES = Object.freeze(
  Object.values(PROFILE_VISIBILITY),
);

/** The floor. A profile with no stored preference anywhere is public. */
export const DEFAULT_PROFILE_VISIBILITY = PROFILE_VISIBILITY.PUBLIC;

/**
 * Normalize a stored value onto the three-term vocabulary.
 *
 * The Verse runtime speaks a different dialect for the same idea
 * (`everyone` / `followers` / `no_one`, see `verseModel.DEFAULTS_BY_VERSE_TYPE`).
 * A profile row written by a Verse-side path can therefore carry those terms,
 * so they are translated rather than dropped to the fallback — dropping them
 * would silently re-open a profile its owner had closed.
 */
export function normalizeProfileVisibility(value, fallback = DEFAULT_PROFILE_VISIBILITY) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (!normalized) return fallback;

  if (normalized === "everyone") return PROFILE_VISIBILITY.PUBLIC;
  if (normalized === "followers") return PROFILE_VISIBILITY.FRIENDS;
  if (normalized === "no_one" || normalized === "none" || normalized === "self") {
    return PROFILE_VISIBILITY.PRIVATE;
  }

  if (PROFILE_VISIBILITY_VALUES.includes(normalized)) return normalized;
  return fallback;
}

function hasOwn(object, key) {
  return !!object && Object.prototype.hasOwnProperty.call(object, key);
}

/**
 * Pure resolution. Main settings win; the legacy profile JSONB is the
 * fallback; `public` is the floor.
 *
 * @param {{ mainSettings?: object, legacyPrivacy?: object }} params
 * @returns {"public"|"friends"|"private"}
 */
export function resolveProfileVisibility({ mainSettings = {}, legacyPrivacy = {} } = {}) {
  const mainPrivacy = mainSettings?.privacy && typeof mainSettings.privacy === "object"
    ? mainSettings.privacy
    : {};

  const source = hasOwn(mainPrivacy, "profileVisibility")
    ? mainPrivacy.profileVisibility
    : legacyPrivacy?.profileVisibility;

  return normalizeProfileVisibility(source, DEFAULT_PROFILE_VISIBILITY);
}

/**
 * The overlay field. Written onto `privacy_settings` so that pure readers
 * (`buildAggregatedProfile`, `isProfileShareable`, `isTrackerShareable`) need
 * no knowledge of the two stores.
 */
export function toProfileVisibilityField(visibility) {
  return { profileVisibility: normalizeProfileVisibility(visibility) };
}

/**
 * Is a profile at this visibility openable by this viewer?
 *
 * Public profiles are open to anyone, Friends profiles require an accepted
 * Rora friendship, and Private profiles are owner-only. Keeping this as a pure
 * policy function lets profile pages, search, and profile-post surfaces share
 * the same three-way contract.
 */
export function canViewAtVisibility({ visibility, isSelf = false, isFriend = false }) {
  if (isSelf) return true;
  const level = normalizeProfileVisibility(visibility);
  if (level === PROFILE_VISIBILITY.PUBLIC) return true;
  if (level === PROFILE_VISIBILITY.FRIENDS) return isFriend === true;
  return false;
}

/**
 * Read the effective visibility for one user.
 *
 * Fails CLOSED: a settings read that throws returns `private`, because the
 * alternative is exposing a profile whose owner may have closed it.
 */
export async function getEffectiveProfileVisibility(userId, legacyPrivacy = {}) {
  try {
    const row = await settingsModel.getSettingsRow(userId);
    return resolveProfileVisibility({
      mainSettings: row?.settings || {},
      legacyPrivacy,
    });
  } catch {
    return PROFILE_VISIBILITY.PRIVATE;
  }
}

/**
 * Batch read for list surfaces (content authors, friend-activity actors).
 *
 * Takes an optional pre-loaded settings map so callers that already selected
 * `rora_main_settings` — `friendActivityService` does — pay for one query, not
 * two. Fails closed per-user for the same reason as above.
 *
 * @param {number[]} userIds
 * @param {{ settingsByUserId?: Map<number, object>, legacyByUserId?: Map<number, object> }} [preloaded]
 * @returns {Promise<Map<number, string>>}
 */
export async function getEffectiveProfileVisibilityMany(userIds, preloaded = {}) {
  const ids = [...new Set(
    (Array.isArray(userIds) ? userIds : [])
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0),
  )];
  const out = new Map();
  if (ids.length === 0) return out;

  const legacyByUserId = preloaded.legacyByUserId instanceof Map
    ? preloaded.legacyByUserId
    : new Map();

  let settingsByUserId = preloaded.settingsByUserId instanceof Map
    ? preloaded.settingsByUserId
    : null;

  if (!settingsByUserId) {
    settingsByUserId = new Map();
    try {
      const { supabase } = await import("../../shared/db.js");
      const { data, error } = await supabase
        .from("rora_main_settings")
        .select("user_id, settings")
        .in("user_id", ids);
      if (error) throw error;
      for (const row of data || []) {
        settingsByUserId.set(Number(row.user_id), row.settings || {});
      }
    } catch {
      // Fail closed for every id we could not resolve.
      for (const id of ids) out.set(id, PROFILE_VISIBILITY.PRIVATE);
      return out;
    }
  }

  for (const id of ids) {
    out.set(id, resolveProfileVisibility({
      mainSettings: settingsByUserId.get(id) || {},
      legacyPrivacy: legacyByUserId.get(id) || {},
    }));
  }
  return out;
}

/**
 * Check if `viewerUserId` can open `targetUserId`'s profile.
 *
 * @returns {{ allowed: boolean, visibility: string }}
 */
export async function canViewUserProfile(viewerUserId, targetUserId, legacyPrivacy = {}, { strict = false } = {}) {
  if (Number(viewerUserId) === Number(targetUserId)) {
    return { allowed: true, visibility: "self" };
  }

  // Round 2.2.6 S-08: an account in a deletion hold is hidden from everyone else, whatever its visibility setting
  // (the request's promise and Terms t16). An unreadable hold hides it too.
  try {
    if (await isPendingDeletion(targetUserId)) return { allowed: false, visibility: UNAVAILABLE_VISIBILITY };
  } catch (error) {
    if (strict) throw error;
    return { allowed: false, visibility: "unknown" };
  }

  let visibility;
  try {
    const row = await settingsModel.getSettingsRow(targetUserId);
    visibility = resolveProfileVisibility({
      mainSettings: row?.settings || {},
      legacyPrivacy,
    });
  } catch (error) {
    if (strict) throw error;
    return { allowed: false, visibility: "unknown" };
  }

  if (visibility === PROFILE_VISIBILITY.PUBLIC) {
    return { allowed: true, visibility };
  }
  if (visibility === PROFILE_VISIBILITY.PRIVATE) {
    return { allowed: false, visibility };
  }

  try {
    const friends = await socialModel.myFriends(targetUserId);
    const isFriend = (friends || []).some(
      (f) => Number(f.friend_id) === Number(viewerUserId),
    );
    return { allowed: isFriend, visibility };
  } catch (error) {
    if (strict) throw error;
    return { allowed: false, visibility };
  }
}

/**
 * Build a redacted profile shape for when access is denied.
 */
export function buildRedactedProfile(targetUserId) {
  return {
    id: targetUserId,
    username: null,
    name: null,
    bio: null,
    profilePicture: null,
    bannerPicture: null,
    redacted: true,
    reason: "This profile is not available",
  };
}
