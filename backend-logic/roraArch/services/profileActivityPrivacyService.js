/**
 * Effective profile privacy — the read-time overlay.
 *
 * A profile row's `privacy_settings` JSONB is the vocabulary every pure
 * profile reader speaks (`buildAggregatedProfile`, `isProfileShareable`,
 * `isTrackerShareable`). But it is NOT the authority: the Settings page writes
 * to `rora_main_settings`, and the profile row is written once at registration
 * and never again.
 *
 * Rather than teach every reader about two stores, this service resolves the
 * authority once and overlays the answer onto the keys those readers already
 * use. A profile that has been through here is safe to hand to any pure reader.
 *
 * Three families are overlaid:
 *   - the activity audiences (`verse_activity_*`, `friends_activity_*`)
 *   - `profileVisibility`      ← added by the 2026-08-26 settings repair
 *   - the profile field rules  ← added by the same repair; nine of them were
 *     enforced with no control anywhere. See contracts/profileFieldPrivacy.js.
 *
 * Both fail CLOSED. A settings read that throws restricts the profile to its
 * owner rather than exposing it.
 */
import * as settingsModel from "../models/settingsModel.js";
import { logger } from "../../shared/logger.js";
import {
  ACTIVITY_AUDIENCE,
  resolveProfileActivityPrivacy,
  toProfilePrivacyFields,
} from "../contracts/activityPrivacy.js";
import {
  PROFILE_VISIBILITY,
  resolveProfileVisibility,
  toProfileVisibilityField,
} from "../contracts/profileVisibility.js";
import { resolveProfileFieldPrivacy } from "../contracts/profileFieldPrivacy.js";

const CLOSED_ACTIVITY_PRIVACY = {
  verse: { visibility: ACTIVITY_AUDIENCE.SELF, allowedUserIds: [] },
  friends: { visibility: ACTIVITY_AUDIENCE.SELF, allowedUserIds: [] },
};

/**
 * Resolve every privacy family for one user in a single settings read.
 *
 * @returns {Promise<{ activityPrivacy: object, profileVisibility: string }>}
 */
export async function getEffectiveProfilePrivacy(userId, legacyPrivacy = {}) {
  try {
    const row = await settingsModel.getSettingsRow(userId);
    const mainSettings = row?.settings || {};
    return {
      activityPrivacy: resolveProfileActivityPrivacy({ mainSettings, legacyPrivacy }),
      profileVisibility: resolveProfileVisibility({ mainSettings, legacyPrivacy }),
      fieldPrivacy: resolveProfileFieldPrivacy({ mainSettings, legacyPrivacy }),
    };
  } catch (error) {
    logger.warn(
      { err: error, userId, context: "profilePrivacy.read" },
      "Profile privacy read failed; restricting profile to the owner",
    );
    return {
      activityPrivacy: CLOSED_ACTIVITY_PRIVACY,
      profileVisibility: PROFILE_VISIBILITY.PRIVATE,
      // Fail closed: every field rule restricts to the owner.
      fieldPrivacy: resolveProfileFieldPrivacy({
        mainSettings: { privacy: {
          savedContentVisibility: "self",
          friendListVisibility: "self",
          linkedAccountsVisibility: "self",
          connectorActivityVisibility: "self",
          joinedVerseCountVisibility: "self",
          subaccountCountVisibility: "self",
          contentCountVisibility: "self",
          bannerVisibility: "self",
          backgroundVisibility: "self",
          showOnlineStatus: false,
        } },
      }),
    };
  }
}

/**
 * Kept for callers that only need the activity families.
 */
export async function getProfileActivityPrivacy(userId, legacyPrivacy = {}) {
  const { activityPrivacy } = await getEffectiveProfilePrivacy(userId, legacyPrivacy);
  return activityPrivacy;
}

/**
 * Overlay the resolved privacy onto a profile row.
 *
 * The returned `profile.privacy_settings` is what every pure reader should be
 * given. `activityPrivacy` and `profileVisibility` are returned alongside for
 * callers that need the resolved values directly.
 */
export async function withEffectiveProfilePrivacy(userId, profile = {}) {
  const legacyPrivacy = profile?.privacy_settings || {};
  const { activityPrivacy, profileVisibility, fieldPrivacy } = await getEffectiveProfilePrivacy(
    userId,
    legacyPrivacy,
  );

  return {
    activityPrivacy,
    profileVisibility,
    fieldPrivacy,
    profile: {
      ...(profile || {}),
      privacy_settings: {
        ...legacyPrivacy,
        ...fieldPrivacy,
        ...toProfilePrivacyFields(activityPrivacy),
        ...toProfileVisibilityField(profileVisibility),
      },
    },
  };
}

/**
 * Previous name. Retained so existing call sites keep working — it now also
 * overlays `profileVisibility`, which is the point of the repair.
 */
export const withEffectiveActivityPrivacy = withEffectiveProfilePrivacy;
