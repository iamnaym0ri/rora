// Reader — the fixed, allowlisted frontend layout registry.
//
// THREE registered presentation roots; EXACTLY ONE is mounted at a time. Every
// entry is a STATIC import: no path, class name or module specifier is ever
// built from a value, so no request-controlled import can exist here.
//
// This registry is presentation only. It holds no authority, reads no storage,
// no cookie, no query parameter and no Config Core value, and it never persists
// a choice. An absent identifier resolves to canonical; an unknown identifier is
// REFUSED before any root is selected and renders the typed layout-unavailable
// surface (never an arbitrary root, never a fallback that hides the fault).
//
// The authoritative layout id is supplied by the server, resolved from the
// created Verse's own recipe instance and projected through the canonical Verse
// bootstrap as `recipeState.layoutKey`. Nothing in this file implements,
// anticipates or stores that authority — it only accepts an already-resolved id
// from its caller.

import {
  READER_CANONICAL_LAYOUT as CATALOG_CANONICAL_LAYOUT,
  READER_LAYOUT as CATALOG_LAYOUT,
  READER_LAYOUT_CATALOG,
} from "./readerLayoutCatalog.js";
import ReaderInkArchiveRoot, {
  INK_ARCHIVE_FOCUS_RECOVERY,
} from "../roots/ReaderInkArchiveRoot.jsx";
import ReaderReadingRoomRoot, {
  READING_ROOM_FOCUS_RECOVERY,
} from "../roots/ReaderReadingRoomRoot.jsx";
import ReaderBroadsheetRoot, {
  BROADSHEET_FOCUS_RECOVERY,
} from "../roots/ReaderBroadsheetRoot.jsx";

export const READER_LAYOUT = CATALOG_LAYOUT;

export const READER_CANONICAL_LAYOUT = CATALOG_CANONICAL_LAYOUT;

// The presentation binding for each catalogued identity. Keyed by the semantic
// id, so a new catalogue entry with no binding fails loudly at module load
// instead of resolving to nothing at runtime.
const LAYOUT_BINDINGS = Object.freeze({
  [CATALOG_LAYOUT.INK_ARCHIVE]: Object.freeze({
    purpose: "The canonical archive: masthead, curator and notes, featured, then the works index.",
    Root: ReaderInkArchiveRoot,
    focusRecovery: INK_ARCHIVE_FOCUS_RECOVERY,
  }),
  [CATALOG_LAYOUT.READING_ROOM]: Object.freeze({
    purpose: "Orientation before consumption — a standing editorial index beside a reading-room spread.",
    Root: ReaderReadingRoomRoot,
    focusRecovery: READING_ROOM_FOCUS_RECOVERY,
  }),
  [CATALOG_LAYOUT.BROADSHEET]: Object.freeze({
    purpose: "The publication leads — one work at editorial scale over a dense catalogue.",
    Root: ReaderBroadsheetRoot,
    focusRecovery: BROADSHEET_FOCUS_RECOVERY,
  }),
});

export const READER_LAYOUT_ENTRIES = Object.freeze(
  READER_LAYOUT_CATALOG.map((entry) => {
    const binding = LAYOUT_BINDINGS[entry.id];
    if (!binding) {
      throw new Error("Reader layout has no presentation binding: " + entry.id);
    }
    return Object.freeze({
      id: entry.id,
      label: entry.label,
      summary: entry.summary,
      canonical: entry.canonical,
      purpose: binding.purpose,
      Root: binding.Root,
      focusRecovery: binding.focusRecovery,
    });
  }),
);

const BY_ID = new Map(READER_LAYOUT_ENTRIES.map((entry) => [entry.id, entry]));

export function readerLayoutIds() {
  return READER_LAYOUT_ENTRIES.map((entry) => entry.id);
}

/**
 * Fail-closed layout resolution.
 *
 * @param {string|null|undefined} layoutId
 * @returns {{ entry: object|null, diagnostic: string|null }}
 *   `entry` is the single root to mount; `diagnostic` is non-null only when the
 *   caller must render the typed unavailable surface instead.
 */
export function resolveReaderLayout(layoutId) {
  if (layoutId == null || layoutId === "") {
    return Object.freeze({ entry: BY_ID.get(READER_CANONICAL_LAYOUT), diagnostic: null });
  }
  if (typeof layoutId !== "string") {
    return Object.freeze({ entry: null, diagnostic: "reader_layout_value_invalid" });
  }
  const entry = BY_ID.get(layoutId);
  if (!entry) {
    return Object.freeze({ entry: null, diagnostic: "reader_layout_value_invalid" });
  }
  return Object.freeze({ entry, diagnostic: null });
}
