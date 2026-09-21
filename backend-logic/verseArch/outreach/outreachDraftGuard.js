// =====================================================================
// Outreach drafts — the exclusion guard (Track A / A2a, R3)
// =====================================================================
//
// ONE guard, applied explicitly to every path that lists or surfaces Verses:
// discovery, recommendations and search, joined feeds, hub lists, the profile
// Verse library, Friends Corner, both friend/profile activity streams, the
// public profile Verse count, join requests and referral creation.
//
// WHAT IT HIDES: every draft that is not claimed — active, expired and
// discarded alike. Bound drafts are matched by `verse_id`; an unbound
// reservation is matched by its reserved slug, so a Verse whose request died
// before binding is hidden too. A claimed draft (A2b) is an ordinary Verse
// again and is never hidden.
//
// `invite_only` already keeps drafts out of discovery, recommendations,
// referrals and the slug preview; there the guard is belt-and-braces. It is
// LOAD-BEARING on the friends surfaces: a trigger gives every invite_only
// Verse a profile publication with audience 'friends', so without the guard
// the operator's Rora friends would see their drafts.
//
// FLAG. With RORA_OUTREACH_DRAFTS_ENABLED off the guard is inert: no query, no
// filtering — listings behave exactly as before this module existed.
//
// FAILURE POSTURE. The draft set is cached briefly (30s) and invalidated in-
// process on every create, bind and transition. If it cannot be read, the last
// good set is used. If there has never been a good set, the guard falls back to
// the one structural fact that is always true: only allowlisted operators can
// own drafts. On an owner-aware surface it then hides every Verse an operator
// owns (operator-only impact, never another user's Verse); a surface without
// owner information keeps its rows, where `invite_only` remains the barrier.

import { logger as defaultLogger } from "../../shared/logger.js";

export const GUARD_TTL_MS = 30_000;

export function makeOutreachDraftGuard({
  loadCoordinates,
  findDraft,
  enabled,
  operatorIds,
  ttlMs = GUARD_TTL_MS,
  now = () => Date.now(),
  logger = defaultLogger,
}) {
  let cached = null; // { at, ids:Set<number>, slugs:Set<string> }
  let lastGood = null;

  function build(rows) {
    const ids = new Set();
    const slugs = new Set();
    for (const row of rows || []) {
      const id = Number(row?.verse_id);
      if (Number.isInteger(id) && id > 0) ids.add(id);
      else if (row?.verse_slug) slugs.add(String(row.verse_slug));
    }
    return { at: now(), ids, slugs };
  }

  /**
   * The current exclusion, or `{ available: false, operatorIds }` when the
   * draft set cannot be read and none was ever read in this process.
   * `null` when the feature is off.
   */
  async function exclusion() {
    if (!enabled()) return null;
    if (cached && now() - cached.at < ttlMs) return { available: true, ...cached };
    try {
      cached = build(await loadCoordinates());
      lastGood = cached;
      return { available: true, ...cached };
    } catch (err) {
      logger.error({ err, where: "outreachDraftGuard.load" },
        "Outreach draft exclusion set unavailable; using the last good set or the operator fallback");
      if (lastGood) return { available: true, ...lastGood, stale: true };
      return { available: false, operatorIds: operatorIds() };
    }
  }

  function invalidate() {
    cached = null;
  }

  function hides(ex, { verseId = null, slug = null, ownerId = null } = {}) {
    if (!ex) return false;
    if (ex.available) {
      const id = Number(verseId);
      return (Number.isInteger(id) && ex.ids.has(id)) || (slug != null && ex.slugs.has(String(slug)));
    }
    return ownerId != null && ex.operatorIds.has(Number(ownerId));
  }

  /**
   * Drop draft rows from a list. `idKey`/`slugKey`/`ownerKey` name the row
   * fields (or pass functions). Rows are returned untouched when the feature
   * is off.
   */
  async function filterRows(rows, { idKey = "verse_id", slugKey = "slug", ownerKey = "owner_user_id" } = {}) {
    if (!Array.isArray(rows) || rows.length === 0) return Array.isArray(rows) ? rows : [];
    const ex = await exclusion();
    if (!ex) return rows;
    const read = (row, key) => (typeof key === "function" ? key(row) : (key ? row?.[key] : undefined));
    return rows.filter((row) => !hides(ex, {
      verseId: read(row, idKey),
      slug: read(row, slugKey),
      ownerId: read(row, ownerKey) ?? null,
    }));
  }

  /**
   * For owner-scoped queries (profile library, Friends Corner): the ids to
   * exclude with `.not("verse_id", "in", …)`, or `{ all: true }` when every
   * Verse of this owner must be withheld (operator fallback).
   */
  async function exclusionForOwner(ownerId) {
    const ex = await exclusion();
    if (!ex) return { all: false, ids: [] };
    if (!ex.available) return { all: ex.operatorIds.has(Number(ownerId)), ids: [] };
    return { all: false, ids: [...ex.ids] };
  }

  /**
   * One Verse, uncached and direct — for write-time guards (friend activity
   * at creation) where a just-reserved draft must already count.
   */
  async function isDraftVerse({ verseId = null, slug = null, ownerId = null } = {}) {
    if (!enabled()) return false;
    try {
      return Boolean(await findDraft({ verseId, verseSlug: slug }));
    } catch (err) {
      logger.error({ err, where: "outreachDraftGuard.isDraftVerse" }, "Outreach draft check failed");
      return ownerId != null && operatorIds().has(Number(ownerId));
    }
  }

  /** Cached single-Verse check for read paths. */
  async function hidesVerse({ verseId = null, slug = null, ownerId = null } = {}) {
    return hides(await exclusion(), { verseId, slug, ownerId });
  }

  return { exclusion, invalidate, filterRows, exclusionForOwner, isDraftVerse, hidesVerse };
}

/** PostgREST `in` list literal for `.not("verse_id", "in", …)`. */
export function verseIdInList(ids) {
  const clean = [...new Set((ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  return `(${clean.join(",")})`;
}
