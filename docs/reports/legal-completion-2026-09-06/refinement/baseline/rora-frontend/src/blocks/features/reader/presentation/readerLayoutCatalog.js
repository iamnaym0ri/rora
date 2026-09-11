// Reader — the DATA-ONLY layout vocabulary.
//
// Exactly one thing lives here: the semantic identity of each registered Reader
// layout, plus the user-facing copy a selection UI needs. There is no React
// import, no component reference, no stylesheet, no network call and no
// persistence, so the Creator can read it without pulling a single presentation
// module into its chunk.
//
// Two consumers bind to it:
//   · `readerLayoutRegistry.js` attaches the static component imports and the
//     focus-recovery selectors (presentation concerns);
//   · `VerseCreatorFlow.jsx` renders the selector and the review summary.
//
// The server owns the same vocabulary in
// `backend-logic/verseArch/reader/layoutSelection.js`. The duplication is
// deliberate — the client must not treat a value as valid merely because the
// server sent it — and `backend-logic/tests/readerLayoutSelectionContract.mjs`
// asserts the two lists cannot silently diverge.
//
// Layout is a STRUCTURAL creation choice, not appearance. Every entry consumes
// the identical frozen Reader Design Studio contract (8 surfaces, 12 editable
// coordinates), the identical runtime, permissions, routes and capabilities.

export const READER_LAYOUT = Object.freeze({
  INK_ARCHIVE: "reader.layout.ink_archive.v1",
  READING_ROOM: "reader.layout.reading_room.v1",
  BROADSHEET: "reader.layout.broadsheet.v1",
});

export const READER_CANONICAL_LAYOUT = READER_LAYOUT.INK_ARCHIVE;

// The recipe this vocabulary belongs to. A selection is offered for nothing else.
export const READER_LAYOUT_RECIPE_KEY = "reader";

export const READER_LAYOUT_CATALOG = Object.freeze([
  Object.freeze({
    id: READER_LAYOUT.INK_ARCHIVE,
    label: "Ink Archive",
    summary: "The published archive as it reads today: masthead, curator, featured, then the works index.",
    canonical: true,
    responsive: Object.freeze({
      desktop: "Wide masthead over the full-width works index",
      tablet: "Two-row masthead, single column",
      phone: "Stacked archive with a scrolling section rail",
    }),
    highlights: Object.freeze([
      "Familiar top navigation",
      "Curator and notes above the index",
      "Proven at every certified frame",
    ]),
  }),
  Object.freeze({
    id: READER_LAYOUT.READING_ROOM,
    label: "Reading Room",
    summary: "A standing index keeps the whole archive — rooms, topics, curator, sources — beside the reading canvas.",
    canonical: false,
    responsive: Object.freeze({
      desktop: "Standing index beside a two-column spread",
      tablet: "Index beside a single column, context below",
      phone: "Title row with a bottom dock and a summoned index",
    }),
    highlights: Object.freeze([
      "Persistent editorial index and topic list",
      "Featured and Works as parallel shelves",
      "Curator, notes and sources always in view",
    ]),
  }),
  Object.freeze({
    id: READER_LAYOUT.BROADSHEET,
    label: "Broadsheet",
    summary: "The current publication leads the page, with the catalogue, curator and sources following like a printed sheet.",
    canonical: false,
    responsive: Object.freeze({
      desktop: "Slim ribbon, lead stage, three-column catalogue",
      tablet: "Lead stage over a two-column catalogue",
      phone: "Lead first, one-column catalogue, index on request",
    }),
    highlights: Object.freeze([
      "One work at full editorial scale with Begin reading",
      "Dense multi-column catalogue",
      "Index summoned, never in the way",
    ]),
  }),
]);

const CATALOG_BY_ID = new Map(READER_LAYOUT_CATALOG.map((entry) => [entry.id, entry]));

export function readerLayoutCatalogIds() {
  return READER_LAYOUT_CATALOG.map((entry) => entry.id);
}

export function isRegisteredReaderLayoutId(value) {
  return typeof value === "string" && CATALOG_BY_ID.has(value);
}

// The label a selection UI shows for an id. Never falls back to the raw id — an
// unknown id has no user-facing name, and the caller must not invent one.
export function readerLayoutLabel(id) {
  return CATALOG_BY_ID.get(id)?.label || null;
}

/**
 * Normalize the value the server projected on the canonical Verse bootstrap
 * into the id the presentation host is given.
 *
 * ABSENT (undefined / null / "") is the only case that resolves to the canonical
 * Ink Archive — that is what keeps every Reader Verse created before this
 * coordinate existed rendering exactly as it does today. Anything else is passed
 * through UNCHANGED so the fixed registry, and only the fixed registry, decides
 * whether it names a real root. A value this function does not understand must
 * reach the typed unavailable surface, never a silent canonical fallback that
 * hides the fault and never a root chosen from an unvalidated string.
 */
export function readerLayoutIdFromProjection(projected) {
  if (projected === undefined || projected === null || projected === "") {
    return READER_CANONICAL_LAYOUT;
  }
  return projected;
}
