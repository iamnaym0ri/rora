/**
 * Per-Verse notification preference — the second gate.
 *
 * Rora Main's notification categories are account-wide: turning off "Likes and
 * comments" turns them off for every Verse you are in. Live, one user holds 37
 * self-verses, so an account-wide switch was the only tool they had for a
 * problem that is almost always about ONE Verse.
 *
 * A member's per-Verse preferences live in their subaccount for that Verse
 * (`verse_sub_accounts.acc_settings.verse_settings.notifications`), declared by
 * `verseArch/contracts/verseSettingsDeclaration.js` and edited on the Verse's
 * own settings surface. This resolves them for the inbox gate.
 *
 * ─── Why this gate fails OPEN ──────────────────────────────────────────────
 *
 * The account-level gate (`inboxService.isNotificationEnabled`) fails CLOSED:
 * if settings cannot be read, the event is suppressed, because delivering to
 * someone who may have opted out is the worse error there.
 *
 * This gate is a REFINEMENT of that decision, and it fails OPEN. Two gates that
 * both fail closed multiply the chance of a silently empty inbox from a
 * transient read error, and at this layer the account-level opt-out has already
 * been honoured. Losing a notification to a hiccup is worse than delivering one
 * the user had muted for a single Verse.
 */
import * as verseHubModel from "../models/verseHubModel.js";
import { VERSE_SCOPED_CATEGORY_KEYS } from "./inboxEventVocabulary.js";
import { logger } from "../../shared/logger.js";

function readVerseNotifications(subAccount) {
  const accSettings = subAccount?.acc_settings;
  if (!accSettings || typeof accSettings !== "object") return null;
  const verseSettings = accSettings.verse_settings;
  if (!verseSettings || typeof verseSettings !== "object") return null;
  const notifications = verseSettings.notifications;
  if (!notifications || typeof notifications !== "object") return null;
  return notifications;
}


/**
 * Aesthetics-Verse notification keys mapped onto the account-level categories
 * they correspond to. `follows` has no verse-scoped category — following is an
 * account-level relationship — so it is deliberately absent rather than forced
 * into a category it does not belong to.
 */
const AESTHETIC_CATEGORY_ALIASES = Object.freeze({
  versePostEngagement: ["likes", "comments"],
  directMessages: ["dms"],
});

/**
 * Decide a per-Verse preference from already-loaded settings. Pure, so the
 * contract test can exercise every branch without a database.
 *
 * @returns {{ allowed: boolean, reason: string|null }}
 */
export function resolveVerseNotificationPreference({ notifications, category }) {
  if (!notifications) return { allowed: true, reason: null };

  if (notifications.muted === true) {
    return { allowed: false, reason: "verse_muted" };
  }

  const verseKey = VERSE_SCOPED_CATEGORY_KEYS[category];
  if (!verseKey) return { allowed: true, reason: null };

  if (notifications[verseKey] === false) {
    return { allowed: false, reason: "verse_category_off" };
  }

  // Two vocabularies describe the same intent, because two settings surfaces grew
  // separately: a self-verse says `postEngagement` / `directMessages`, while the
  // aesthetics Verse says `likes` / `comments` / `dms`. Both are legitimate — each
  // surface names things the way its members think about them — but a member who
  // turned Likes off in the aesthetics Verse still got notified when the same post
  // was liked from the Rora main library, because that path only ever looked at
  // `postEngagement`.
  //
  // So the aesthetic keys are consulted as ALIASES of the same category. Any one
  // of them being false suppresses: an off switch anywhere the member could have
  // flipped it means off, which is the only reading that cannot surprise them.
  const aliases = AESTHETIC_CATEGORY_ALIASES[category] || [];
  for (const key of aliases) {
    if (notifications[key] === false) {
      return { allowed: false, reason: "verse_category_off" };
    }
  }

  return { allowed: true, reason: null };
}

/**
 * Read the recipient's preference for one Verse.
 *
 * @param {{ userId: number, verseId: number|null, category: string|null }} params
 * @returns {Promise<{ allowed: boolean, reason: string|null }>}
 */
export async function isVerseNotificationEnabled({ userId, verseId, category }) {
  const numericVerseId = Number(verseId);
  if (!Number.isInteger(numericVerseId) || numericVerseId <= 0) {
    return { allowed: true, reason: null };
  }
  // A category with no per-Verse counterpart is account-level only; skip the
  // lookup entirely rather than pay for a read we cannot act on.
  if (!category || !VERSE_SCOPED_CATEGORY_KEYS[category]) {
    return { allowed: true, reason: null };
  }

  try {
    // `findSubaccountByVerseId` returns the subaccount row itself. Older
    // callers expected a membership wrapper, which meant this resolver always
    // read `null` and silently allowed notifications from muted Verses.
    // Accept both shapes so the contract remains compatible with either model
    // projection while the direct row is the normal path.
    const result = await verseHubModel.findSubaccountByVerseId(userId, numericVerseId);
    const subAccount = result?.subaccount || result?.subAccount || result || null;
    return resolveVerseNotificationPreference({
      notifications: readVerseNotifications(subAccount),
      category,
    });
  } catch (err) {
    logger.warn(
      { err, userId, verseId: numericVerseId, category, context: "verseNotificationPreference" },
      "Per-Verse notification preference unavailable; delivering (fails open by design)",
    );
    return { allowed: true, reason: null };
  }
}
