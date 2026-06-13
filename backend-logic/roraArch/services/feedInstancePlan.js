// SELF-VERSE MVP REPAIR — Phase 3 Main instance-native feed planning (pure)
// Owner: Main ↔ Verse content boundary (consumed by contentDeliveryService)
// Policy: Turn a viewer's active subaccounts + the verse rows they point at
//   into an instance-native feed query plan. Self-verse content is scoped by
//   the verse instance id (`rora_posts.verse_id`) — NOT by `verse_type =
//   aesthetic_club`, which collapses every self-verse into one bucket, and NOT
//   by the viewer's own seat id (`verse_subaccount_id`), which would surface
//   only the viewer's own posts instead of every member's. This mirrors the
//   verse runtime pool (`all_verse_posts_..._v2` filters by p.verse_id).
//   Predefined verses keep their legacy `verse_type` key scoping (there is
//   exactly one verse per predefined key, so the key is safe identity).
//
//   This module is PURE: it performs no database reads and imports only the
//   Phase 1 canonical instance reference layer. That keeps it unit-testable
//   under plain node (see scripts/audits/mainInstanceNativeContract.mjs) without
//   a live Supabase connection.
//
// See: docs/reports/self-verse-mvp-repair/phase-03-main-instance-native-report.md
//      docs/parkingLot.md §8.1 (Main feed / content delivery)

import {
  buildVerseInstanceRefFromSubaccount,
  SELF_VERSE_TEMPLATE_KEY,
} from "../../verseArch/shared/verseInstanceRef.js";

function coerceId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function lowerKey(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}

/**
 * Is this subaccount a self-verse seat?
 *
 * Prefers the resolved verse row's `is_predefined` flag (authoritative). Falls
 * back — when no verse row is available — to the shared self-verse template key
 * (`aesthetic_club`). A predefined subaccount is never classified as self-verse.
 *
 * @param {object} subaccount - a `verse_sub_accounts` row
 * @param {object|null} verseRow - the resolved `verses` row, if known
 * @returns {boolean}
 */
export function isSelfVerseSubaccount(subaccount, verseRow = null) {
  if (verseRow) return verseRow.is_predefined !== true;
  return lowerKey(subaccount?.versetype) === SELF_VERSE_TEMPLATE_KEY;
}

/**
 * The instance-native scope key for a subaccount.
 *
 * Self-verses key by `v:${verseId}` so two self-verses sharing the
 * `aesthetic_club` template key NEVER overwrite each other in a follow/privacy
 * map. Predefined verses key by their (safe, unique) versetype.
 *
 * @param {object} subaccount - a `verse_sub_accounts` row
 * @param {object|null} verseRow - resolved `verses` row, if known
 * @returns {string|null}
 */
export function selfVerseScopeKey(subaccount, verseRow = null) {
  const verseId = coerceId(subaccount?.verse_id);
  if (isSelfVerseSubaccount(subaccount, verseRow) && verseId != null) {
    return `v:${verseId}`;
  }
  const versetype = lowerKey(subaccount?.versetype);
  return versetype || null;
}

/**
 * Resolve instance-native default/pin/favourite flags for one joined row.
 *
 * A self-verse (non-predefined, carries a verseId) resolves ONLY from the
 * verseId lists — never from the shared `aesthetic_club` versetype key — so
 * pinning/favouriting/defaulting one self-verse cannot bleed onto its siblings.
 * Predefined verses (one verse per key) keep legacy key matching.
 *
 * @param {{ verseId?: number|null, versetype?: string|null, isPredefined?: boolean }} row
 * @param {{
 *   defaultVerse?: string|null, defaultVerseId?: number|null,
 *   pinnedKeys?: string[], pinnedIds?: number[],
 *   favouriteKeys?: string[], favouriteIds?: number[],
 * }} settings
 * @returns {{ isDefault: boolean, isPinned: boolean, isFavourite: boolean }}
 */
export function resolveInstanceSettingFlags(row = {}, settings = {}) {
  const verseId = coerceId(row.verseId);
  const versetype = lowerKey(row.versetype);
  const isSelf = row.isPredefined !== true && verseId != null;

  const defaultVerse = lowerKey(settings.defaultVerse);
  const defaultVerseId = coerceId(settings.defaultVerseId);
  const pinnedKeys = Array.isArray(settings.pinnedKeys) ? settings.pinnedKeys : [];
  const pinnedIds = Array.isArray(settings.pinnedIds) ? settings.pinnedIds : [];
  const favouriteKeys = Array.isArray(settings.favouriteKeys) ? settings.favouriteKeys : [];
  const favouriteIds = Array.isArray(settings.favouriteIds) ? settings.favouriteIds : [];

  return {
    isDefault: isSelf
      ? (defaultVerseId != null && verseId === defaultVerseId)
      : (!!versetype && versetype === defaultVerse),
    isPinned: isSelf
      ? pinnedIds.includes(verseId)
      : (!!versetype && pinnedKeys.includes(versetype)),
    isFavourite: isSelf
      ? favouriteIds.includes(verseId)
      : (!!versetype && favouriteKeys.includes(versetype)),
  };
}

/**
 * Plan the joined-verse feed query from a viewer's active subaccounts.
 *
 * @param {Array<object>} subaccounts - active `verse_sub_accounts` rows for the
 *   viewer: `{ id, versetype, verse_id, ... }`
 * @param {Map<number, object>} verseRowsById - verseId → `verses` row (with
 *   `is_predefined`, `slug`, `template_key`, `compiled_payload`)
 * @returns {{
 *   selfVerseIds: number[],               // scope self-verse posts by these (verse_id)
 *   selfVerseSubaccountIds: number[],     // the viewer's own seats (nav/diagnostics)
 *   predefinedVerseKeys: string[],        // scope predefined posts by these
 *   selfVerseSubaccountById: Map<string, {
 *     subaccountId: number, verseId: number|null, verseRow: object|null,
 *     ref: object|null
 *   }>,
 * }}
 */
export function planJoinedVerseFeedQuery(subaccounts, verseRowsById = new Map()) {
  const selfVerseIds = [];
  const selfVerseSubaccountIds = [];
  const predefinedVerseKeys = new Set();
  const selfVerseSubaccountById = new Map();

  for (const sa of Array.isArray(subaccounts) ? subaccounts : []) {
    const subId = coerceId(sa?.id);
    const verseId = coerceId(sa?.verse_id);
    const verseRow = verseId != null && verseRowsById ? verseRowsById.get(verseId) || null : null;
    const versetype = lowerKey(sa?.versetype);

    if (isSelfVerseSubaccount(sa, verseRow)) {
      if (subId == null) continue; // cannot describe a self-verse seat without its id
      selfVerseSubaccountIds.push(subId);
      // Instance scope: self-verse posts are matched by `rora_posts.verse_id`
      // (the verse instance every member posts into) — NOT by the viewer's own
      // seat id, which would surface only the viewer's own posts. Mirrors the
      // verse runtime pool (`all_verse_posts_..._v2` filters by p.verse_id).
      if (verseId != null) selfVerseIds.push(verseId);
      const ref = verseRow
        ? buildVerseInstanceRefFromSubaccount({ subaccount: sa, verse: verseRow })
        : null;
      selfVerseSubaccountById.set(String(subId), { subaccountId: subId, verseId, verseRow, ref });
    } else if (versetype && versetype !== SELF_VERSE_TEMPLATE_KEY) {
      // Legacy predefined scope — safe because one verse owns each key.
      predefinedVerseKeys.add(versetype);
    }
  }

  return {
    selfVerseIds: [...new Set(selfVerseIds)],
    selfVerseSubaccountIds: [...new Set(selfVerseSubaccountIds)],
    predefinedVerseKeys: [...predefinedVerseKeys],
    selfVerseSubaccountById,
  };
}
