import * as settingsModel from "../models/settingsModel.js";
import { logger } from "../../shared/logger.js";
import {
  ACTIVITY_AUDIENCE,
  resolveProfileActivityPrivacy,
  toProfilePrivacyFields,
} from "../contracts/activityPrivacy.js";

export async function getProfileActivityPrivacy(userId, legacyPrivacy = {}) {
  try {
    const row = await settingsModel.getSettingsRow(userId);
    return resolveProfileActivityPrivacy({
      mainSettings: row?.settings || {},
      legacyPrivacy,
    });
  } catch (error) {
    logger.warn(
      { err: error, userId, context: "profileActivityPrivacy.read" },
      "Activity privacy read failed; restricting profile activity to the owner",
    );
    return {
      verse: { visibility: ACTIVITY_AUDIENCE.SELF, allowedUserIds: [] },
      friends: { visibility: ACTIVITY_AUDIENCE.SELF, allowedUserIds: [] },
    };
  }
}

export async function withEffectiveActivityPrivacy(userId, profile = {}) {
  const legacyPrivacy = profile?.privacy_settings || {};
  const activityPrivacy = await getProfileActivityPrivacy(userId, legacyPrivacy);
  return {
    activityPrivacy,
    profile: {
      ...(profile || {}),
      privacy_settings: {
        ...legacyPrivacy,
        ...toProfilePrivacyFields(activityPrivacy),
      },
    },
  };
}

