/**
 * Who may open a conversation with you in Rora Main.
 *
 * Before this, Rora Main had NO such control. `messagingService` gated a new
 * thread on blocks alone, so the only way to stop an unwanted first message was
 * to block the person after they had already sent one. Meanwhile the legacy
 * `aesthetics` Verse has had a working `privacy.allowDMs` enum the whole time —
 * the surface people actually message on was the one without the setting.
 *
 * Deliberately mirrors `socialService.checkFriendRequestPolicy`: same three
 * audiences, same fail-closed posture, same shape. Two adjacent "who can reach
 * me" decisions should not have two different spellings.
 *
 * Checked for new contact and direct sends. Current account settings also
 * constrain Verse personas; a missing settings row is not an adult default.
 */
import * as settingsModel from "../models/settingsModel.js";
import * as socialModel from "../models/socialModel.js";
import { logger } from "../../shared/logger.js";
import { minorModeFor } from "../services/minorModeRules.js";

export const DIRECT_MESSAGE_POLICY = Object.freeze({
  EVERYONE: "everyone",
  FRIENDS: "friends",
  NONE: "none",
});

export const DIRECT_MESSAGE_POLICY_VALUES = Object.freeze(
  Object.values(DIRECT_MESSAGE_POLICY),
);

export const DEFAULT_DIRECT_MESSAGE_POLICY = DIRECT_MESSAGE_POLICY.EVERYONE;

export function normalizeDirectMessagePolicy(value, fallback = DEFAULT_DIRECT_MESSAGE_POLICY) {
  const normalized = String(value ?? "").trim().toLowerCase();
  if (DIRECT_MESSAGE_POLICY_VALUES.includes(normalized)) return normalized;
  // The Verse runtime spells the same idea differently.
  if (normalized === "no_one") return DIRECT_MESSAGE_POLICY.NONE;
  if (normalized === "followers") return DIRECT_MESSAGE_POLICY.FRIENDS;
  return fallback;
}

/**
 * Pure decision, so every branch is testable without a database.
 *
 * @returns {{ allowed: boolean, reason: string|null, policy: string }}
 */
export function resolveDirectMessagePolicy({ policy, isFriend = false }) {
  const level = normalizeDirectMessagePolicy(policy);

  if (level === DIRECT_MESSAGE_POLICY.NONE) {
    return { allowed: false, reason: "This person isn't accepting new messages.", policy: level };
  }
  if (level === DIRECT_MESSAGE_POLICY.FRIENDS && !isFriend) {
    return { allowed: false, reason: "This person only accepts messages from friends.", policy: level };
  }
  return { allowed: true, reason: null, policy: level };
}

/**
 * May `senderId` start a new thread with `recipientId`?
 *
 * Fails CLOSED — a settings read that throws denies, matching the friend
 * request policy. Opening a channel we could not verify is the worse error.
 */
export async function checkDirectMessagePolicy(recipientId, senderId) {
  let policy;
  try {
    const row = await settingsModel.getSettingsRow(recipientId);
    policy = row?.settings?.privacy?.directMessagePolicy ?? DIRECT_MESSAGE_POLICY.FRIENDS;
  } catch (err) {
    logger.warn(
      { err, recipientId, context: "directMessagePolicy" },
      "Messaging policy read failed; denying by policy",
    );
    return { allowed: false, reason: "Unable to verify messaging permissions.", policy: "unavailable" };
  }

  let level = normalizeDirectMessagePolicy(policy);
  // PS-SAFE-API-014 (16-6): a minor-mode recipient receives direct messages
  // only from its friends, whatever its own setting says, unless a linked
  // parent allowed more. The sender sees the ordinary friends-only answer,
  // which says nothing about the recipient's age. Unreadable rules deny.
  if (level === DIRECT_MESSAGE_POLICY.EVERYONE) {
    try {
      if ((await minorModeFor(recipientId)).dmsFromFollowedOnly) level = DIRECT_MESSAGE_POLICY.FRIENDS;
    } catch (err) {
      logger.warn({ code: err?.code, context: "directMessagePolicy.minorMode" }, "Minor-mode rules unavailable; denying by policy");
      return { allowed: false, reason: "Unable to verify messaging permissions.", policy: "unavailable" };
    }
  }
  if (level !== DIRECT_MESSAGE_POLICY.FRIENDS) {
    return resolveDirectMessagePolicy({ policy: level, isFriend: false });
  }

  try {
    const friends = await socialModel.myFriends(recipientId);
    const isFriend = (friends || []).some((f) => Number(f.friend_id) === Number(senderId));
    return resolveDirectMessagePolicy({ policy: level, isFriend });
  } catch (err) {
    logger.warn(
      { err, recipientId, context: "directMessagePolicy.friends" },
      "Friend lookup failed while checking messaging policy; denying",
    );
    return { allowed: false, reason: "Unable to verify messaging permissions.", policy: level };
  }
}

/**
 * PS-SAFE-API-014 (16-6): may `senderId` keep writing in an EXISTING direct
 * thread with `recipientId`? New contact is checkDirectMessagePolicy; an
 * existing thread is open to anyone, except toward a minor-mode recipient,
 * who receives direct messages only from its friends unless a linked parent
 * allowed more. Same shape and wording as the policy answer; fails closed.
 */
export async function checkMinorDirectThread(recipientId, senderId) {
  try {
    if (!(await minorModeFor(recipientId)).dmsFromFollowedOnly) return { allowed: true, reason: null, policy: "open" };
    const friends = await socialModel.myFriends(recipientId);
    const isFriend = (friends || []).some((f) => Number(f.friend_id) === Number(senderId));
    return resolveDirectMessagePolicy({ policy: DIRECT_MESSAGE_POLICY.FRIENDS, isFriend });
  } catch (err) {
    logger.warn({ code: err?.code, context: "directMessagePolicy.minorThread" }, "Minor-mode rules unavailable; denying by policy");
    return { allowed: false, reason: "Unable to verify messaging permissions.", policy: "unavailable" };
  }
}
