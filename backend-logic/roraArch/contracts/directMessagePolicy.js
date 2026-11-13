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
 * PS-SAFE-API-014 v2 (owner decision 31 Oct 2026, 16-6 and 16-6b): the follow
 * rule. Two parties may have a direct conversation or a call only when every
 * minor-mode party follows the other: both directions, so the teen's own
 * choice decides who it talks with. A linked parent who switched off
 * minorMode.dmsFromFollowedOnly lifts the rule for that teen. Blocks are
 * separate and always win: every caller checks them first.
 *
 * "Follows" depends on where the conversation is:
 *   - in a Verse: the teen's persona follows the other persona (an accepted
 *     follow in acc_settings.following; a pending request does not count);
 *   - in Rora Main: Main has no follow relationship. Its one connection the
 *     teen chooses is the friend connection (sent or accepted by the teen), so
 *     Main reads friends until Main has a follow (minor-mode contract .2,
 *     limits). That is narrower than a follow, never wider.
 *
 * Fails closed: rules or follows that can't be read deny. The refusal toward
 * a teen is the scope's ordinary answer and says nothing about age; the
 * teen's own refusal names its own rule.
 */
const UNAVAILABLE = Object.freeze({ reason: "Unable to verify messaging permissions.", policy: "unavailable" });
const FOLLOW_REFUSALS = Object.freeze({
  main: Object.freeze({
    other: Object.freeze({ reason: "This person only accepts messages from friends.", policy: DIRECT_MESSAGE_POLICY.FRIENDS }),
    self: Object.freeze({ reason: "You can only message your friends.", policy: DIRECT_MESSAGE_POLICY.FRIENDS }),
  }),
  verse: Object.freeze({
    other: Object.freeze({ reason: "This person isn't accepting new messages.", policy: DIRECT_MESSAGE_POLICY.NONE }),
    self: Object.freeze({ reason: "You can only message people you follow.", policy: "following" }),
  }),
});

/** Main: does account `a` follow account `b`? Main has no follow; its friend connection stands in. */
export async function mainFollows(a, b) {
  const friends = await socialModel.myFriends(Number(a));
  return (friends || []).some((f) => Number(f.friend_id) === Number(b));
}

function personaSettings(row) {
  const raw = row?.acc_settings;
  if (raw && typeof raw === "object") return raw;
  if (typeof raw === "string") { try { return JSON.parse(raw) || {}; } catch { return {}; } }
  return {};
}

/** A Verse: does persona row `a` follow persona row `b` (an accepted follow)? */
export function personaFollows(a, b) {
  if (a?.id == null || b?.id == null) throw Object.assign(new Error("Persona unavailable"), { code: "contact_authority_unavailable" });
  const following = personaSettings(a).following;
  return Array.isArray(following) && following.map(String).includes(String(b.id));
}

const asParty = (p) => (p !== null && typeof p === "object" ? { userId: Number(p.userId), ref: p.ref } : { userId: Number(p), ref: Number(p) });
const validAccount = (id) => Number.isSafeInteger(id) && id > 0;
const ruled = (rules) => rules?.dmsFromFollowedOnly !== false;

/**
 * The follow rule between `requester` and `other`. A party is an account id
 * (Main) or { userId, ref } where ref is what `follows` reads (a Verse: the
 * persona row with id, user_id and acc_settings).
 *
 * @returns {Promise<{ allowed: boolean, reason: string|null, policy: string, otherRuled?: boolean }>}
 */
export async function checkMinorFollowRule(requester, other, { scope = "main", follows, rulesFor = minorModeFor } = {}) {
  const refusals = FOLLOW_REFUSALS[scope] || FOLLOW_REFUSALS.main;
  const follow = follows || (scope === "verse" ? personaFollows : mainFollows);
  const a = asParty(requester), b = asParty(other);
  try {
    if (!validAccount(a.userId) || !validAccount(b.userId)) throw Object.assign(new Error("Party unavailable"), { code: "contact_authority_unavailable" });
    if (a.userId === b.userId) return { allowed: true, reason: null, policy: "open", otherRuled: false };
    const [mine, theirs] = await Promise.all([rulesFor(a.userId), rulesFor(b.userId)]);
    // The requester's own rule first: its answer depends only on the requester.
    if (ruled(mine) && !(await follow(a.ref, b.ref))) return { allowed: false, ...refusals.self, otherRuled: ruled(theirs) };
    if (ruled(theirs) && !(await follow(b.ref, a.ref))) return { allowed: false, ...refusals.other, otherRuled: true };
    return { allowed: true, reason: null, policy: "open", otherRuled: ruled(theirs) };
  } catch (err) {
    logger.warn({ code: err?.code, context: "directMessagePolicy.followRule" }, "Minor-mode rules unavailable; denying by policy");
    return { allowed: false, ...UNAVAILABLE };
  }
}

/** One rules read per account for a request that checks many pairs (share search, a group's members). */
export function cachedMinorModeFor(rulesFor = minorModeFor) {
  const seen = new Map();
  return (userId) => {
    const key = Number(userId);
    if (!seen.has(key)) seen.set(key, Promise.resolve().then(() => rulesFor(key)).catch((err) => { seen.delete(key); throw err; }));
    return seen.get(key);
  };
}

const answer = ({ allowed, reason, policy }) => ({ allowed, reason, policy });

/**
 * May `senderId` start a new thread with `recipientId`?
 *
 * The recipient's own setting, then the follow rule (both directions). A
 * minor-mode recipient's 'friends' is its 16-6 audience (its only other choice
 * is 'none'), which the follow rule settles; in a Verse that means the teen's
 * persona follows the sender's persona, not a Main friendship.
 *
 * Fails CLOSED — a settings read that throws denies, matching the friend
 * request policy. Opening a channel we could not verify is the worse error.
 *
 * Options (Verse DMs, contactBoundary): scope 'verse', requester and other as
 * persona parties; rulesFor to share one rules read across many checks.
 */
export async function checkDirectMessagePolicy(recipientId, senderId, { scope = "main", requester = senderId, other = recipientId, follows, rulesFor } = {}) {
  let policy;
  try {
    const row = await settingsModel.getSettingsRow(recipientId);
    policy = row?.settings?.privacy?.directMessagePolicy ?? DIRECT_MESSAGE_POLICY.FRIENDS;
  } catch (err) {
    logger.warn(
      { err, recipientId, context: "directMessagePolicy" },
      "Messaging policy read failed; denying by policy",
    );
    return { allowed: false, ...UNAVAILABLE };
  }

  const level = normalizeDirectMessagePolicy(policy);
  if (level === DIRECT_MESSAGE_POLICY.NONE) return resolveDirectMessagePolicy({ policy: level });

  // PS-SAFE-API-014 v2 (16-6): the follow rule, both directions.
  const rule = await checkMinorFollowRule(requester, other, { scope, follows, ...(rulesFor ? { rulesFor } : {}) });
  if (!rule.allowed) return answer(rule);
  if (rule.otherRuled || level !== DIRECT_MESSAGE_POLICY.FRIENDS) return { allowed: true, reason: null, policy: level };

  // Release 2.2.17 (owner item 7): in a Verse, the recipient's "friends" audience (also the answer when it has no
  // settings row) is met by the Verse's own connection: either persona follows the other (an accepted follow). Main
  // friendship still counts. Unchanged around it: blocks are checked first by every caller, "no one" refuses above,
  // the minor-mode follow rule (16-6) settled every minor-mode party above (so this never opens a minor to an adult it
  // isn't connected to), and the Verse's own privacy.allowDMs is applied by the Verse after this.
  if (scope === "verse") {
    try {
      const follow = follows || personaFollows;
      const a = asParty(requester), b = asParty(other);
      if (await follow(a.ref, b.ref) || await follow(b.ref, a.ref)) return { allowed: true, reason: null, policy: level };
    } catch (err) {
      logger.warn({ code: err?.code, context: "directMessagePolicy.verseFollow" }, "Verse follows unavailable; denying by policy");
      return { allowed: false, reason: UNAVAILABLE.reason, policy: level };
    }
  }

  try {
    const friends = await socialModel.myFriends(recipientId);
    const isFriend = (friends || []).some((f) => Number(f.friend_id) === Number(senderId));
    if (scope === "verse" && !isFriend) {
      return { allowed: false, reason: "This person only accepts messages from people they follow, people who follow them, or friends.", policy: level };
    }
    return resolveDirectMessagePolicy({ policy: level, isFriend });
  } catch (err) {
    logger.warn(
      { err, recipientId, context: "directMessagePolicy.friends" },
      "Friend lookup failed while checking messaging policy; denying",
    );
    return { allowed: false, reason: UNAVAILABLE.reason, policy: level };
  }
}

/**
 * PS-SAFE-API-014 v2 (16-6): may `senderId` keep writing in an EXISTING Main
 * direct thread with `recipientId`? New contact is checkDirectMessagePolicy;
 * an existing thread is open to anyone except where the follow rule applies,
 * in either direction (toward a minor-mode account, and a minor-mode account
 * writing). Same shape and wording as the policy answer; fails closed.
 */
export async function checkMinorDirectThread(recipientId, senderId, options = {}) {
  return answer(await checkMinorFollowRule(senderId, recipientId, options));
}
