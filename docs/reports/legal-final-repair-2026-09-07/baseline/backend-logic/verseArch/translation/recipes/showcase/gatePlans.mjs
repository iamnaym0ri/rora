// Translation Layer V2 — the three hand-written Showcase gate plans.
//
// Written BY HAND, not by a model, for the same reason Reader's are: prove the
// pipeline end to end with zero model uncertainty, so a gate failure is known to
// be a pipeline failure.
//
// Maximally separating: three layouts, three presets, three tones and palettes,
// and three override strategies (none / one accent / several).
//
// Every `scaffold` is EMPTY, and that is not laziness. A Showcase series is
// metadata on a Work, and a Showcase Work cannot exist without an image
// (`createShowcaseWork` → `SHOWCASE_MEDIA_REQUIRED`). Generation makes no
// images, so there is no honest container to create — and the validator rejects
// a non-empty scaffold for this recipe outright.

export const SHOWCASE_GATE_PLANS = Object.freeze([
  Object.freeze({
    key: "home-rail-white-cube",
    identity: Object.freeze({
      name: "Kitchen Table",
      slug: "kitchen-table",
      privacy: "invite_only",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "gallery_showcase.showcase_wall", contractHash: null },
      structure: {
        layoutId: "showcase.layout.homeRail.v1",
        tone: "intimate",
        heroPalette: "mono",
      },
      presentation: {
        presetKey: "showcase.preset.whiteCube.v1",
        overrides: [],
      },
      content: {
        tagline: "Ordinary objects, photographed slowly",
        description:
          "Still-life photographs made over four years on one kitchen table, in whatever light the morning gave. Shown as a body of work rather than a feed.",
        identity: {
          displayName: "Kitchen Table",
          bio: "Photographs of ordinary objects, made slowly, in one room. Shown here as a body of work rather than a feed.",
        },
        scaffold: [],
      },
    }),
  }),

  Object.freeze({
    key: "promenade-nocturne",
    identity: Object.freeze({
      name: "Cast and Weld",
      slug: "cast-and-weld",
      privacy: "unlisted",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "gallery_showcase.showcase_wall", contractHash: null },
      structure: {
        layoutId: "showcase.layout.promenade.v1",
        tone: "expressive",
        heroPalette: "none_black",
      },
      presentation: {
        presetKey: "showcase.preset.nocturneGallery.v1",
        overrides: [
          { surfaceKey: "wall_canvas", propertyKey: "wallBackground", value: "#0B0B0D" },
        ],
      },
      content: {
        tagline: "Concrete and steel, in series",
        description:
          "Cast concrete and welded steel sculpture, exhibited in series. Dimensions, materials and provenance travel with each piece.",
        identity: {
          displayName: "Cast and Weld",
          bio: "Sculpture in cast concrete and welded steel. Work is shown in series, with its materials and dimensions.",
        },
        scaffold: [],
      },
    }),
  }),

  Object.freeze({
    key: "cabinet-paper-archive",
    identity: Object.freeze({
      name: "The Civic Survey",
      slug: "the-civic-survey",
      privacy: "invite_only",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "gallery_showcase.showcase_wall", contractHash: null },
      structure: {
        layoutId: "showcase.layout.cabinet.v1",
        tone: "archival",
        heroPalette: "ember",
      },
      presentation: {
        presetKey: "showcase.preset.paperArchive.v1",
        overrides: [
          { surfaceKey: "verse_identity", propertyKey: "verseTitleFontFamily", value: "newsreader" },
          { surfaceKey: "rail_sections", propertyKey: "sectionBackground", value: "#EDE6D6" },
          { surfaceKey: "works_heading", propertyKey: "worksTitleColor", value: "#2B2620" },
        ],
      },
      content: {
        tagline: "Postwar civic buildings, city by city",
        description:
          "An indexed photographic catalogue of postwar civic architecture, organised by city, with the record for each building kept beside the picture.",
        identity: {
          displayName: "The Civic Survey",
          bio: "A photographic catalogue of postwar civic architecture, organised by city and kept with its records.",
        },
        scaffold: [],
      },
    }),
  }),
]);

export default SHOWCASE_GATE_PLANS;
