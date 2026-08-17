// Showcase data-only structural layout vocabulary. Presentation components are
// attached by showcaseLayoutRegistry.js; Creator imports this file without
// pulling any Showcase root into its chunk.

export const SHOWCASE_LAYOUT = Object.freeze({
  HOME_RAIL: "showcase.layout.homeRail.v1",
  PROMENADE: "showcase.layout.promenade.v1",
  CABINET: "showcase.layout.cabinet.v1",
});

export const SHOWCASE_CANONICAL_LAYOUT = SHOWCASE_LAYOUT.HOME_RAIL;
export const SHOWCASE_LAYOUT_RECIPE_KEY = "showcase_wall";

export const SHOWCASE_LAYOUT_CATALOG = Object.freeze([
  Object.freeze({
    id: SHOWCASE_LAYOUT.HOME_RAIL,
    label: "Home Rail",
    summary: "A standing index beside a featured stage — the balanced default.",
    canonical: true,
    responsive: Object.freeze({
      desktop: "Standing rail, featured stage, and horizontal works shelves",
      tablet: "Compact icon rail beside the same stage",
      phone: "Featured stage with five bottom destinations",
    }),
    highlights: Object.freeze([
      "The familiar polished Showcase",
      "Featured work and collection share the first view",
      "Persistent destination navigation",
    ]),
  }),
  Object.freeze({
    id: SHOWCASE_LAYOUT.PROMENADE,
    label: "Exhibition Promenade",
    summary: "Your work opens like a room and the collection is a walk, not a grid.",
    canonical: false,
    responsive: Object.freeze({
      desktop: "Bleeding featured room above an aspect-honest promenade",
      tablet: "Art and wall text stack into one vertical canvas",
      phone: "One art promise, a bounded promenade, and a Rooms bar",
    }),
    highlights: Object.freeze([
      "Art is the first spatial anchor",
      "Aspect-honest panels preserve each work's shape",
      "Navigation appears in a labelled Rooms sheet",
    ]),
  }),
  Object.freeze({
    id: SHOWCASE_LAYOUT.CABINET,
    label: "Catalogue Cabinet",
    summary: "Breadth first: an indexed catalogue with provenance on every record.",
    canonical: false,
    responsive: Object.freeze({
      desktop: "Standing archive index beside a structured record catalogue",
      tablet: "Compact index beside a single catalogue canvas",
      phone: "Provenance mast, filter bar, and one-column records",
    }),
    highlights: Object.freeze([
      "Archive front matter establishes provenance",
      "Series, medium, year, materials, and artist stay indexed",
      "Every record carries structured label information",
    ]),
  }),
]);

const CATALOG_BY_ID = new Map(SHOWCASE_LAYOUT_CATALOG.map((entry) => [entry.id, entry]));

export function showcaseLayoutCatalogIds() {
  return SHOWCASE_LAYOUT_CATALOG.map((entry) => entry.id);
}

export function isRegisteredShowcaseLayoutId(value) {
  return typeof value === "string" && CATALOG_BY_ID.has(value);
}

export function showcaseLayoutLabel(id) {
  return CATALOG_BY_ID.get(id)?.label || null;
}

// Only absence is compatibility-defaulted. A present unknown value reaches the
// closed registry and its typed unavailable surface unchanged.
export function showcaseLayoutIdFromProjection(projected) {
  if (projected === undefined || projected === null || projected === "") {
    return SHOWCASE_CANONICAL_LAYOUT;
  }
  return projected;
}
