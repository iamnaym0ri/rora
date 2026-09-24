/**
 * WHO MAY SEE WHAT — one server-side answer, derived from the account record.
 *
 * THREE CONCEPTS THAT SHARE ONE STORAGE BLOB AND MUST NOT SHARE ONE MEANING.
 * They are kept apart here deliberately, because conflating them is how a blur
 * becomes an access control by accident, or an access control becomes a blur.
 *
 *   1. THE AUTHOR'S WARNING — `metadata.contentWarning`, a boolean the author
 *      sets. It is a DISCLOSURE. It says "this needs a warning", and the person
 *      saying it is the person who made the thing. See `contentWarning.js`.
 *
 *   2. THE ENFORCED CLASSIFICATION — `metadata.contentClassification`, one of
 *      `general` | `mature` | `prohibited`. It is an ACCESS decision, and only
 *      moderation writes it. An author cannot set it, cannot clear it, and
 *      cannot lower it by editing the post: see `mergeClassification`.
 *
 *   3. THE MODERATION DISPOSITION — `moderation_subject_state.visibility_state`
 *      and `decision_state`. Already exists, already enforced, untouched here.
 *      A quarantined post is withheld from everyone; that is a different axis
 *      from "this is adult material", and they compose rather than override.
 *
 * WHY AN AUTHOR WARNING MAPS TO `mature` HERE, WHICH IS A POLICY CLAIM AND SO
 * IS WRITTEN DOWN RATHER THAN ASSUMED. The brief is explicit that a generic
 * warning for disturbing but non-adult material must not quietly acquire
 * adult-only semantics without a policy basis. The basis is the control itself:
 * both composers label it "Mark as NSFW" (`postCuration.jsx`,
 * `AestheticPhoneComposer.jsx`), which is an adult-content marking and not a
 * general "this is upsetting" flag. Rora has no second, milder warning control
 * today. If one is ever added, it gets its own key and `classifyContent` gains
 * a branch — it must not be folded into `contentWarning`, because then the
 * existing marks would change meaning retroactively.
 *
 * WHAT THIS IS NOT. It enforces a RECORDED age. It is not identity
 * verification, and nothing here uploads an ID, reads a document or calls an
 * age-assurance provider.
 */

import { readAgeStatus } from "./ageRepresentation.js";

/** Ordered weakest to strongest; a merge never moves left. */
export const CONTENT_CLASSIFICATIONS = Object.freeze(["general", "mature", "prohibited"]);

const RANK = Object.freeze({ general: 0, mature: 1, prohibited: 2 });

/** The age at which mature material becomes permissible. Distinct from the 16 minimum to hold an account. */
export const ADULT_AGE = 18;

/**
 * The enforced classification a stored post carries, or `null` if it has never
 * been classified.
 *
 * Strict on purpose. Anything that is not one of the three known values reads
 * as unclassified rather than as `general`, because "I do not recognise this"
 * and "this is fine" are not the same answer and only one of them is safe.
 */
export function readEnforcedClassification(metadata) {
  const value = metadata?.contentClassification;
  return typeof value === "string" && RANK[value] !== undefined ? value : null;
}

/**
 * Combine an author's warning with any enforced classification.
 *
 * `enforced` wins whenever it is stronger. An author who removes their own
 * warning cannot pull a moderator-set `mature` back down to `general`, which is
 * the whole reason the two are stored under different keys.
 *
 * `assessed` reports whether anything has actually looked at this post. A post
 * with no enforced classification and no warning is UNASSESSED, not approved —
 * §4 of the brief, and the distinction the Vision worker currently loses when a
 * missing key marks a job `skipped` and writes no state at all.
 */
export function classifyContent(metadata) {
  const authorWarning = metadata?.contentWarning === true;
  const enforced = readEnforcedClassification(metadata);
  const fromAuthor = authorWarning ? "mature" : "general";
  const effective = enforced && RANK[enforced] >= RANK[fromAuthor] ? enforced : fromAuthor;
  return { authorWarning, enforced, effective, assessed: enforced !== null, adultOnly: RANK[effective] >= RANK.mature };
}

/**
 * The classification to store after a change. Never weakens an enforced value.
 *
 * `next` is what the writer is asking for; `current` is what is already stored.
 * A moderator action passes `{ byModerator: true }` and may set any value,
 * including lowering one — a restore after review is a real thing and has to be
 * expressible.
 */
export function mergeClassification(current, next, { byModerator = false } = {}) {
  const existing = readEnforcedClassification(current);
  const proposed = readEnforcedClassification(next);
  if (byModerator) return proposed;
  if (existing === null) return proposed;
  if (proposed === null) return existing;
  return RANK[proposed] > RANK[existing] ? proposed : existing;
}

/**
 * What an account may be shown, from its own record. Nothing here trusts a
 * client: no header, no session claim, no stored preference decides age.
 *
 * `row` is the account row carrying `AGE_STATUS_COLUMNS`. Pass `null` for an
 * anonymous reader.
 *
 * UNKNOWN IS NOT ADULT. A row with no birthday, an unparseable one, or a
 * failed lookup all resolve to "may not see mature material" while ordinary
 * content keeps working — the brief's rule, and the reason `ageKnown` is
 * reported separately from `isAdult` so a caller can route someone to the
 * existing birthday-completion flow instead of simply refusing them.
 */
export function viewerEligibility(row, now = new Date()) {
  if (!row) return { anonymous: true, ageKnown: false, isAdult: false, mayViewMature: false, reason: "anonymous" };
  const status = readAgeStatus(row, now);
  if (!status.known) return { anonymous: false, ageKnown: false, isAdult: false, mayViewMature: false, reason: "age_unknown" };
  if (!status.valid) return { anonymous: false, ageKnown: true, isAdult: false, mayViewMature: false, reason: status.code || "age_invalid" };
  // `isMinor` is under-18, which is exactly the adult boundary. It is derived
  // from the date on every read rather than taken from the stored `is_minor`
  // column, because `ageDerivativeRecheck` does not run while protected fields
  // are off, so that column can be stale for an account that has not written
  // since its eighteenth birthday.
  const isAdult = status.isMinor === false;
  return { anonymous: false, ageKnown: true, isAdult, mayViewMature: isAdult, reason: isAdult ? null : "under_18" };
}

/**
 * May this viewer receive this content at all?
 *
 * ACCESS, not display. A `false` here means the body and every media reference
 * must be left out of the payload before it is serialised — not blurred, not
 * marked, absent. Blurring is what `display` below decides, and it only ever
 * applies to content the viewer is already allowed to have.
 *
 * `prohibited` is denied to everyone including adults who have opted in,
 * because an adult opt-in authorises mature material and never authorises
 * material that is not permitted at all.
 */
export function mayAccess(classification, eligibility) {
  const { effective } = classification;
  if (effective === "prohibited") return { allowed: false, reason: "prohibited_content" };
  if (effective === "mature" && !eligibility.mayViewMature) {
    return { allowed: false, reason: eligibility.reason || "mature_content_restricted" };
  }
  return { allowed: true, reason: null };
}

/**
 * Given the viewer may have it, should it arrive blurred?
 *
 * The preference defaults to hiding, and an account that may not view mature
 * material can never turn it off — the toggle is not the authority, the age is.
 */
export function shouldBlur(classification, eligibility, maturePreferenceOn) {
  if (!classification.adultOnly) return false;
  if (!eligibility.mayViewMature) return true;
  return maturePreferenceOn !== true;
}

/**
 * Whether an account may turn the mature-content preference on at all.
 *
 * Called by the settings writer so a 16-year-old cannot set the flag and then
 * have a later read honour it. Refusing at the write is belt and braces: every
 * read already re-derives eligibility, so a flag set before a birthday
 * correction still cannot grant access.
 */
export function mayEnableMaturePreference(eligibility) {
  return eligibility.mayViewMature === true;
}

/**
 * The safe stand-in for a post the viewer may not have.
 *
 * Carries the id and the fact of the restriction, and nothing else — no body,
 * no caption, no author, no media, no signed URL. Pagination still works
 * because the item keeps its place and its cursor; that is the whole reason a
 * placeholder exists rather than dropping the row.
 */
export function restrictedPlaceholder(item, reason) {
  const id = item?.id ?? null;
  const cursor = item?.cursor ?? null;
  return { id, cursor, restricted: true, restrictedReason: reason, sensitive: true, contentUnavailable: true };
}
