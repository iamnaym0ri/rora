/**
 * PS-SAFE-API-014 (owner 16-6, 16-7, 16-9): minor mode, enforced on the
 * server for every 16-17 account (and every account whose age is unknown or
 * restricted). One answer per account, read by each consumer:
 *
 *   - direct messages (16-6): a minor-mode account receives direct messages
 *     only from its friends, Rora's mutual connection, so only from accounts it
 *     chose. Its own "everyone" setting cannot widen that
 *     (directMessagePolicy.js; existing direct threads too, messagingService);
 *   - personalisation (16-7): no personalised feed or recommendations. The
 *     Verse "for you" feed serves latest; Verse Hub recommendations rank with
 *     none of the account's activity (clampForOrdering).
 *     Release 2.2.19 (owner, 14 Nov 2026: "allow taste learning for all
 *     accounts"): learning is no longer a minor-mode rule. Taste and
 *     co-occurrence learning follow the person's own Data & Learning switches,
 *     on by default for every age, and a linked parent can turn them off; the
 *     three switches are not limited by minor mode;
 *   - discovery (16-9): not shown to adults in people search, the profile
 *     share recipient search or Verse recommendations, except to its friends.
 *
 * A linked parent (PS-AGE-API-904) may loosen each rule (minorMode.* and the
 * verseSystem.data.* controls); without an active link the defaults apply, and
 * a link's end restores them (migration 13). Reads fail closed: a consumer
 * that cannot read the rules refuses or hides, never widens.
 * Contract: docs/reports/platform-sweep-2026-10/server/contracts/minor-mode-contract.json.
 */
import { supabase } from "../../shared/db.js";
import { AGE_BANDS } from "../contracts/storeAgeSignal.js";
import { readEffectiveAgeStatus, readEffectiveAgeStatuses } from "./accountAgeSignalService.js";
import { parentLocksFor, parentLocksForMany } from "./parentLockReads.js";

/** An adult account: no rule applies; its own settings decide. */
export const ADULT_RULES = Object.freeze({
  minorMode: false, dmsFromFollowedOnly: false, adultDiscovery: true,
  personalization: true, tasteLearning: true, cooccurrenceLearning: true,
});
/**
 * The defaults for a minor-mode account without a parent link. Release 2.2.19: learning is on (as for every account);
 * personalised ordering stays off.
 */
export const MINOR_DEFAULT_RULES = Object.freeze({
  minorMode: true, dmsFromFollowedOnly: true, adultDiscovery: false,
  personalization: false, tasteLearning: true, cooccurrenceLearning: true,
});
/** The answer when the rules cannot be read: minor mode, failing closed (no personalised ordering and no learning). */
export const UNREADABLE_RULES = Object.freeze({
  minorMode: true, dmsFromFollowedOnly: true, adultDiscovery: false,
  personalization: false, tasteLearning: false, cooccurrenceLearning: false,
});

const isAdult = (age) => Boolean(age) && age.minorMode === false && age.restricted !== true;

/** The rules for one account from its effective age status and its parent's values (flat paths). */
export function rulesFrom(age, locks = {}) {
  if (isAdult(age)) return ADULT_RULES;
  const on = (path) => locks?.[path] === true;
  const notOff = (path) => locks?.[path] !== false;
  return Object.freeze({
    minorMode: true,
    dmsFromFollowedOnly: locks?.["minorMode.dmsFromFollowedOnly"] !== false,
    adultDiscovery: on("minorMode.adultDiscovery"),
    // Personalised ordering (the "for you" feed, Verse Hub ranking): off unless a linked parent turned it on.
    personalization: on("verseSystem.data.allowPersonalization"),
    // 2.2.19: learning is allowed unless a linked parent turned it off (the person's own switches still decide).
    tasteLearning: notOff("verseSystem.data.allowTasteLearning"),
    cooccurrenceLearning: notOff("verseSystem.data.allowCooccurrenceLearning"),
  });
}

/** The rules for one account. Throws when they cannot be read (callers fail closed). */
export async function minorModeFor(userId, { db = supabase, now = new Date() } = {}) {
  const age = await readEffectiveAgeStatus(Number(userId), { db, now });
  if (isAdult(age)) return ADULT_RULES;
  return rulesFrom(age, await parentLocksFor(userId, { db }));
}

/** minorModeFor, answering the fail-closed rules when they cannot be read (personalisation and learning paths). */
export async function minorModeOrDefault(userId, options = {}) {
  try { return await minorModeFor(userId, options); } catch { return UNREADABLE_RULES; }
}

/**
 * The settings document a consumer must use (a copy): a direct-message audience of "everyone" narrowed to friends, and
 * a learning switch a linked parent turned off reads off. Release 2.2.19: minor mode no longer switches the Data &
 * Learning settings off; they read as the person set them (on by default for every age). Personalised ordering for
 * minor mode is a rule, applied where things are ordered (feedModeFor, clampForOrdering), not a setting.
 */
export function clampSettings(settings, rules) {
  if (!rules?.minorMode) return settings;
  const out = { ...(settings || {}) };
  const privacy = { ...(out.privacy || {}) };
  if (rules.dmsFromFollowedOnly && String(privacy.directMessagePolicy || "").toLowerCase() === "everyone") privacy.directMessagePolicy = "friends";
  out.privacy = privacy;
  const verseSystem = { ...(out.verseSystem || {}) };
  const data = { ...(verseSystem.data || {}) };
  if (!rules.tasteLearning) data.allowTasteLearning = false;
  if (!rules.cooccurrenceLearning) data.allowCooccurrenceLearning = false;
  verseSystem.data = data;
  out.verseSystem = verseSystem;
  return out;
}

/**
 * The settings a personalised-ORDERING consumer (Verse Hub recommendations) must use: without the minor-mode
 * personalisation rule, ranking uses none of the account's activity (personalisation, taste and similarity signals
 * off), whatever the person's Data & Learning switches say. Those govern learning; this governs ordering.
 */
export function clampForOrdering(settings, rules) {
  const out = clampSettings(settings, rules);
  if (!rules?.minorMode || rules.personalization) return out;
  const verseSystem = { ...(out?.verseSystem || {}) };
  verseSystem.data = { ...(verseSystem.data || {}), allowPersonalization: false, allowTasteLearning: false, allowCooccurrenceLearning: false };
  return { ...(out || {}), verseSystem };
}

/** The values a minor-mode account may choose for each limited setting path (absent = no limit). */
export function settingLimits(rules) {
  if (!rules?.minorMode) return {};
  const limits = {};
  if (rules.dmsFromFollowedOnly) limits["privacy.directMessagePolicy"] = ["friends", "none"];
  return limits;
}

const valueAt = (doc, path) => path.split(".").reduce((v, k) => (v && typeof v === "object" && Object.prototype.hasOwnProperty.call(v, k) ? v[k] : undefined), doc);

/** 409 body when a minor-mode account's own patch sets a limited path beyond its limit; null otherwise. Parent-set paths are the parent's (lockRefusal). */
export function minorModeRefusal(patch, rules, parentLocks = {}) {
  for (const [path, allowed] of Object.entries(settingLimits(rules))) {
    if (Object.prototype.hasOwnProperty.call(parentLocks || {}, path)) continue;
    const sent = valueAt(patch, path);
    if (sent !== undefined && !allowed.includes(typeof sent === "string" ? sent.toLowerCase() : sent)) {
      return { ok: false, code: "setting_limited_by_minor_mode", key: path, allowed, message: "This setting stays limited on accounts under 18." };
    }
  }
  return null;
}

/** The Verse feed mode a viewer gets: "for_you" ranks by the viewer's taste, so without personalisation it serves "latest". */
export function feedModeFor(mode, rules) {
  return mode === "for_you" && !rules?.personalization ? { mode: "latest", personalizationOff: true } : { mode, personalizationOff: false };
}

/** The viewer's friends (Rora's mutual connection), as a Set of ids. */
async function friendSet(viewerId, db) {
  const { data, error } = await db.from("friends").select("friend_id").eq("user_id", Number(viewerId)).limit(500);
  if (error) throw error;
  return new Set((data || []).map((row) => Number(row.friend_id)));
}

/**
 * Which of `candidateIds` this viewer may not be shown (16-9). Only a viewer
 * whose age is known to be 16-17 sees minor-mode accounts unfiltered; any
 * other viewer (adult, unknown, still to be verified) does not see a
 * minor-mode account unless it is the viewer's friend or its parent allowed
 * adult discovery. An account without a readable status is hidden.
 * Throws when the rules cannot be read (callers hide everything or answer 503).
 */
export async function hiddenFromViewer(viewerId, candidateIds, { db = supabase, friendIds = null, now = new Date() } = {}) {
  const viewer = Number(viewerId);
  const ids = [...new Set((candidateIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0 && id !== viewer))];
  if (!ids.length) return new Set();
  const viewerAge = await readEffectiveAgeStatus(viewer, { db, now });
  if (viewerAge.band === AGE_BANDS.MINOR && viewerAge.restricted !== true) return new Set();
  const statuses = await readEffectiveAgeStatuses(ids, { db, now });
  const minors = ids.filter((id) => !isAdult(statuses.get(id)));
  if (!minors.length) return new Set();
  const [locks, friends] = await Promise.all([
    parentLocksForMany(minors, { db }),
    friendIds ? Promise.resolve(new Set([...friendIds].map(Number))) : friendSet(viewer, db),
  ]);
  return new Set(minors.filter((id) => !friends.has(id) && !rulesFrom(statuses.get(id), locks.get(id) || {}).adultDiscovery));
}
