/**
 * READ-PATH ENFORCEMENT — the one place a restricted post stops being in a payload.
 *
 * `enrichFeedItemsSensitivity` in `verseService` already projected an author's
 * warning onto `item.sensitive` so the shared feed card could blur it. Its own
 * comment is careful to say what it is: a DISCLOSURE control, not an access
 * control, and that content a reader may not see must be kept out of the
 * payload upstream. Nothing upstream did that for age, because until now no
 * content read path consulted an account's age at all.
 *
 * This is that missing step, and it is deliberately a different function rather
 * than a flag on the old one, because the two have opposite failure rules.
 *
 * ─── THE FAILURE RULE, WHICH IS THE WHOLE DESIGN ──────────────────────────
 *
 * A classification lookup can fail. What to do then depends entirely on who is
 * asking, and answering it the same way for everyone gets one of the two
 * answers wrong:
 *
 *   - For a viewer who MAY see mature material, classification only decides
 *     blur. A failed read leaves items unblurred — exactly what the existing
 *     projection does — because taking a feed down over a timed-out query
 *     trades a real outage for a theoretical one, and nothing here is
 *     protecting them from anything.
 *
 *   - For a viewer who MAY NOT — a 16- or 17-year-old, an account with no
 *     birthday on file, an anonymous reader — classification decides ACCESS.
 *     A failed read means we cannot tell which items are restricted, so none of
 *     the unknown ones may be served. The brief's rule is that a lookup failure
 *     must not return the affected protected content, and "we could not check"
 *     is not "it was fine".
 *
 * So a partial failure degrades only for the viewers it is actually protecting.
 * An adult's feed is unaffected; a minor's comes back short and says so, rather
 * than coming back complete and unfiltered. That is the honest scoped behaviour
 * the brief asks for, and it is why this returns a `degraded` flag instead of
 * swallowing the error.
 *
 * WHY IT RE-QUERIES. The feed candidate RPC does not return `metadata` — see
 * `verse_feed_candidates_v1`'s RETURNS TABLE — so there is nothing on the item
 * to classify from. Callers that already hold the metadata pass it and no query
 * is made at all.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import {
  classifyContent, mayAccess, restrictedPlaceholder, shouldBlur, viewerEligibility,
} from "../contracts/contentEligibility.js";

const ANONYMOUS = Object.freeze({ anonymous: true, ageKnown: false, isAdult: false, mayViewMature: false, reason: "anonymous" });

/**
 * The viewer's eligibility for this request.
 *
 * `requireAuth` attaches it from the row it already reads. A route behind
 * `optionalAuth`, or any path that never ran the gate, gets the anonymous
 * answer — which refuses mature material and permits everything else, so an
 * unauthenticated public wall keeps working and keeps its restrictions.
 */
export function viewerFor(req) {
  return req?.viewerEligibility || ANONYMOUS;
}

/** Eligibility for a viewer we hold a row for rather than a request. */
export function viewerForAccountRow(row, now = new Date()) {
  return row ? viewerEligibility(row, now) : ANONYMOUS;
}

/**
 * Classifications for a set of post ids, as a Map keyed by String(id).
 *
 * Throws on failure rather than returning an empty map, because an empty map
 * reads as "everything is general" and that is the one answer this must never
 * give by accident.
 */
export async function classifyPostsByIds(ids) {
  const unique = [...new Set((ids || []).filter((value) => value != null).map(String))];
  const byId = new Map();
  if (!unique.length) return byId;
  const { data, error } = await supabase.from("rora_posts").select("id, metadata").in("id", unique);
  if (error) throw error;
  for (const row of data || []) byId.set(String(row.id), classifyContent(row?.metadata));
  return byId;
}

/**
 * Apply access and blur to a list of items.
 *
 * `metadataOf` lets a caller that already holds the row's metadata avoid the
 * query entirely. When it returns `undefined` for an item, that item's
 * classification is fetched.
 *
 * Returns `{ items, removed, degraded }`. `removed` counts what the viewer was
 * refused, so a caller can say something truthful in its response meta rather
 * than silently returning a short page.
 */
export async function applyContentAccess(items, req, {
  idOf = (item) => item?.id,
  metadataOf = () => undefined,
  maturePreferenceOn = false,
  placeholder = true,
} = {}) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return { items: list, removed: 0, degraded: false };
  const viewer = viewerFor(req);

  // Whatever the caller already knows, taken first.
  const known = new Map();
  const needed = [];
  for (const item of list) {
    const id = idOf(item);
    if (id == null) continue;
    const metadata = metadataOf(item);
    if (metadata !== undefined) known.set(String(id), classifyContent(metadata));
    else needed.push(id);
  }

  let degraded = false;
  if (needed.length) {
    try {
      for (const [id, classification] of await classifyPostsByIds(needed)) known.set(id, classification);
    } catch (err) {
      degraded = true;
      logger.warn({ err, context: "applyContentAccess.classify", mayViewMature: viewer.mayViewMature },
        "Content classifications could not be read");
    }
  }

  let removed = 0;
  const out = [];
  for (const item of list) {
    const id = idOf(item);
    const classification = id == null ? null : known.get(String(id));

    if (!classification) {
      // Unknown, either because the lookup failed or because the row was not
      // returned. For a viewer who may see mature material this is immaterial;
      // for one who may not, an unchecked item is withheld.
      if (viewer.mayViewMature) { out.push(item); continue; }
      removed += 1;
      if (placeholder) out.push(restrictedPlaceholder(item, degraded ? "classification_unavailable" : "unclassified"));
      continue;
    }

    const access = mayAccess(classification, viewer);
    if (!access.allowed) {
      removed += 1;
      if (placeholder) out.push(restrictedPlaceholder(item, access.reason));
      continue;
    }
    out.push({ ...item, sensitive: shouldBlur(classification, viewer, maturePreferenceOn) });
  }

  return { items: out, removed, degraded };
}

/**
 * The single-item form. Returns `null` when the viewer may not have it, so a
 * caller answers its own 404/403 in whatever shape that route already uses
 * rather than this inventing one.
 *
 * A failed classification read denies for a restricted viewer. There is no
 * placeholder here: a detail route returning a husk teaches a client that the
 * post exists, which a list already reveals but a direct fetch need not.
 */
export async function guardSingleContent(item, req, { idOf = (row) => row?.id, metadataOf = () => undefined, maturePreferenceOn = false } = {}) {
  if (!item) return { item: null, reason: "not_found" };
  const viewer = viewerFor(req);
  let classification;
  const metadata = metadataOf(item);
  if (metadata !== undefined) classification = classifyContent(metadata);
  else {
    try {
      classification = (await classifyPostsByIds([idOf(item)])).get(String(idOf(item)));
    } catch (err) {
      logger.warn({ err, context: "guardSingleContent.classify" }, "Content classification could not be read");
      if (!viewer.mayViewMature) return { item: null, reason: "classification_unavailable" };
      return { item, reason: null, degraded: true };
    }
  }
  if (!classification) {
    if (!viewer.mayViewMature) return { item: null, reason: "unclassified" };
    return { item, reason: null };
  }
  const access = mayAccess(classification, viewer);
  if (!access.allowed) return { item: null, reason: access.reason };
  return { item: { ...item, sensitive: shouldBlur(classification, viewer, maturePreferenceOn) }, reason: null };
}
