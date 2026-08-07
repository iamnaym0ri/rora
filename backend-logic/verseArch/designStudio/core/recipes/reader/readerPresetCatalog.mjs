// Variant Layer — Design Studio — REAL Reader preset catalog.
//
// RECIPE-OWNED PRODUCTION DATA: the canonical base transcribed from what the
// Reader actually ships, plus the six owner-approved v1 preset directions.
//
// Contents are pure declarative data — stable keys, canonical `#RRGGBB`
// colours, one bounded ratio, reviewed font keys and bounded structured paint.
// No CSS string, HTML, JavaScript, selector, URL, module path, callback, image,
// free text, or concrete Verse / work / member ID appears anywhere; paint
// reaches CSS only through `readerTokenProjection.mjs`.

import {
  READER_DISPLAY_FONT_KEYS,
  READER_IDENTITY_FONT_KEYS,
  READER_UI_FONT_KEYS,
} from "./readerTokenProjection.mjs";

export { READER_DISPLAY_FONT_KEYS, READER_IDENTITY_FONT_KEYS, READER_UI_FONT_KEYS };

// ── The archive display-name size coordinate ────────────────────────────────
//
// A bounded RATIO of the official Verse title's own responsive ramp, not a
// second clamp. `max: 1` is the whole reason the rule
//
//     archive display-name rendered size <= official Verse-title rendered size
//
// is structural: at the ceiling the two are equal, and no viewport can invert
// them because both sides read the same ramp. The floor keeps the name a
// heading rather than shrinking it into body copy.
export const READER_DISPLAY_NAME_SCALE_BOUNDS = Object.freeze({
  kind: "number",
  min: 0.55,
  max: 1,
  step: 0.01,
  unit: "ratio",
});

// The single background coordinate that accepts structured paint. The owner
// approved SOLID and LINEAR only — no image, URL, conic gradient, arbitrary CSS
// string or animation. Every other colour coordinate stays a single `color`:
// text, the mast bed, the rail bed and the canvas must never become gradients,
// because each of them is a bed for text the recipe derives.
export const READER_PAINT_COORDINATES = Object.freeze(["curator_card.cardBackground"]);

// The Reader's paint stop bound. The per-property schema constrains the MODE
// set to solid/linear; the stop count is bounded to the smallest the shared
// paint family can express, which is two — so a Reader gradient is always
// exactly a two-stop ramp and the whole-field contrast bound stays tight.
export const READER_PAINT_STOP_BOUNDS = Object.freeze({ min: 2, max: 2 });

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export function solidPaint(color) {
  return Object.freeze({ mode: "solid", color });
}

/** Exactly two stops. A third argument is a programming error, not a value. */
export function twoStopPaint(angle, from, to) {
  return deepFreeze({
    mode: "linear_gradient",
    angle,
    stops: [{ position: 0, color: from }, { position: 1, color: to }],
  });
}

// ── Declared coordinates, in contract order ─────────────────────────────────
export const READER_SURFACE_PROPERTIES = Object.freeze({
  reader_shell: Object.freeze(["interfaceFontFamily", "readerBackground"]),
  top_mast: Object.freeze(["mastBackground", "verseTitleColor"]),
  archive_identity: Object.freeze([
    "displayNameColor",
    "displayNameFontFamily",
    "displayNameScale",
  ]),
  topic_rail: Object.freeze(["railBackground"]),
  curator_card: Object.freeze(["cardBackground", "curatorNameFontFamily"]),
  works: Object.freeze(["workTitleFontFamily"]),
});

export const READER_THEME_COORDINATES = Object.freeze(
  Object.entries(READER_SURFACE_PROPERTIES)
    .flatMap(([surfaceKey, properties]) =>
      properties.map((propertyKey) => `${surfaceKey}.${propertyKey}`))
    .sort(),
);

export const READER_PRESET_SURFACES = Object.freeze(
  Object.keys(READER_SURFACE_PROPERTIES).sort(),
);

// ── Canonical base ──────────────────────────────────────────────────────────
//
// The CURRENT accepted Reader presentation, transcribed from `verse-reader.css`
// after the final polish pass. It is NOT a preset and can never be applied as
// an override: it is the recipe base every preset resolves against and the
// reference row of the comparison matrix.
//
// `readerBackground` is the pinned warm Ink Archive canvas; the mast bed is the
// accepted `--rd-panel` step above it, flattened to an opaque hex because the
// contract admits no alpha (a translucent bed cannot be certified for contrast
// without knowing what is behind it). The topic rail's base is the accepted
// `--rd-elev`. The curator card's base is the accepted panel bed as a solid.
export const READER_CANONICAL_BASE = Object.freeze({
  reader_shell: Object.freeze({
    // --rd-bg
    readerBackground: "#0A0908",
    // --rd-ui
    interfaceFontFamily: "inter",
  }),
  top_mast: Object.freeze({
    // --rd-panel, flattened from the accepted 78%-of-panel blur bed
    mastBackground: "#100E0C",
    // --rd-tx on `.rd-chrome .nm`
    verseTitleColor: "#F1ECE0",
  }),
  archive_identity: Object.freeze({
    // --rd-italic on `.rd-mast h1`
    displayNameFontFamily: "cormorantGaramond",
    displayNameColor: "#F1ECE0",
    // the accepted 0.86 multiple of the official Verse-title ramp
    displayNameScale: 0.86,
  }),
  topic_rail: Object.freeze({
    // --rd-elev on `.rd-topics`
    railBackground: "#16130F",
  }),
  curator_card: Object.freeze({
    // --rd-panel on `.rd-author`
    cardBackground: solidPaint("#100E0C"),
    // --rd-italic on `.rd-author .who .nm`
    curatorNameFontFamily: "cormorantGaramond",
  }),
  works: Object.freeze({
    // --rd-italic on `.rd-work-open` / `.rd-featc .ti`
    workTitleFontFamily: "cormorantGaramond",
  }),
});
deepFreeze(READER_CANONICAL_BASE);

function splitCoordinate(coordinate) {
  const separator = coordinate.indexOf(".");
  return {
    surfaceKey: coordinate.slice(0, separator),
    propertyKey: coordinate.slice(separator + 1),
  };
}

// Authoring guard. A preset must state every theme-eligible coordinate exactly
// once as set / inherit / exclude. A forgotten coordinate throws here, at module
// load, instead of quietly becoming an implicit inherit.
function buildPreset({ presetKey, labelKey, descriptionKey, set, inherit, exclude = [] }) {
  const order = (a, b) =>
    `${a.surfaceKey}:${a.propertyKey}`.localeCompare(`${b.surfaceKey}:${b.propertyKey}`);
  const entries = Object.entries(set)
    .map(([coordinate, value]) => ({ ...splitCoordinate(coordinate), value }))
    .sort(order);
  const inherited = inherit.map(splitCoordinate).sort(order);
  const excluded = exclude
    .map(({ coordinate, reasonKey }) => ({ ...splitCoordinate(coordinate), reasonKey }))
    .sort(order);

  const accounted = [...entries, ...inherited, ...excluded]
    .map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`)
    .sort();
  const expected = [...READER_THEME_COORDINATES];
  if (
    accounted.length !== expected.length
    || accounted.some((coordinate, index) => coordinate !== expected[index])
  ) {
    const missing = expected.filter((coordinate) => !accounted.includes(coordinate));
    const extra = accounted.filter((coordinate) => !expected.includes(coordinate));
    throw new Error(
      `Reader preset "${presetKey}" accounting is incomplete. `
      + `Missing: [${missing.join(", ")}]. Unexpected/duplicated: [${extra.join(", ")}].`,
    );
  }

  for (const entry of entries) {
    if (entry.propertyKey === "interfaceFontFamily" && !READER_UI_FONT_KEYS.includes(entry.value)) {
      throw new Error(`Reader preset "${presetKey}" uses a non-UI face for interfaceFontFamily.`);
    }
    if (entry.propertyKey === "workTitleFontFamily" && !READER_DISPLAY_FONT_KEYS.includes(entry.value)) {
      throw new Error(`Reader preset "${presetKey}" uses an unreviewed face for a work title.`);
    }
    if ((entry.propertyKey === "displayNameFontFamily" || entry.propertyKey === "curatorNameFontFamily")
      && !READER_IDENTITY_FONT_KEYS.includes(entry.value)) {
      throw new Error(`Reader preset "${presetKey}" uses an unreviewed identity face.`);
    }
    if (entry.propertyKey === "displayNameScale"
      && (entry.value < READER_DISPLAY_NAME_SCALE_BOUNDS.min
        || entry.value > READER_DISPLAY_NAME_SCALE_BOUNDS.max)) {
      throw new Error(`Reader preset "${presetKey}" states an out-of-bound display-name scale.`);
    }
  }

  return Object.freeze({
    presetKey,
    version: "1.0.0",
    status: "frozen",
    labelKey,
    descriptionKey,
    kind: "verse_theme",
    surfaceCompatibility: [...READER_PRESET_SURFACES],
    // Verse scope only for real v1. No per-work / per-topic / per-member preset
    // application is authorized.
    allowedScopes: [{ kind: "verse" }],
    entries,
    inheritance: { inherited, excluded },
    compatibility: { introducedIn: "1.1.0" },
  });
}

// ── The six official v1 Reader presets ──────────────────────────────────────
//
// Every preset moves at least TWO of {canvas, display face, curator bed, rail
// bed}, so no two are shades of one another, and each has to read coherently in
// the archive AND against the fixed Spectral reading body — which is why none of
// them touches reading typography. Four dark, two light: the Reader's identity
// is archival-dark, and a paper-light option is genuinely wanted (the Paper
// reading mode already proves it) without becoming the majority.
export const READER_PRESETS = Object.freeze([
  // 1 — Ivory Dossier. The paper-light archive that matches the existing Paper
  // reading mode, so an owner can make the whole archive read the way the
  // focused reading surface already does.
  buildPreset({
    presetKey: "reader.preset.ivoryDossier.v1",
    labelKey: "reader.preset.ivoryDossier.label",
    descriptionKey: "reader.preset.ivoryDossier.description",
    set: {
      "reader_shell.readerBackground": "#EFE9DC",
      "reader_shell.interfaceFontFamily": "ibmPlexSans",
      "top_mast.mastBackground": "#E6DDCB",
      "top_mast.verseTitleColor": "#221F18",
      "archive_identity.displayNameFontFamily": "spectral",
      "archive_identity.displayNameColor": "#221F18",
      "topic_rail.railBackground": "#E0D6C2",
      "curator_card.cardBackground": solidPaint("#E6DDCB"),
      "curator_card.curatorNameFontFamily": "spectral",
      "works.workTitleFontFamily": "spectral",
    },
    // The canonical 0.86 relationship is already the right hierarchy on paper.
    inherit: ["archive_identity.displayNameScale"],
  }),

  // 2 — Scholarly Slate. Cool graphite with a restrained technical voice: the
  // interface face turns mono, the display faces turn grotesque, and the
  // curator card carries the one place a gradient earns its keep in this
  // family — a quiet depth step under the identity.
  buildPreset({
    presetKey: "reader.preset.scholarlySlate.v1",
    labelKey: "reader.preset.scholarlySlate.label",
    descriptionKey: "reader.preset.scholarlySlate.description",
    set: {
      "reader_shell.readerBackground": "#0D1014",
      "reader_shell.interfaceFontFamily": "ibmPlexMono",
      "top_mast.mastBackground": "#131820",
      "top_mast.verseTitleColor": "#E7EDF5",
      "archive_identity.displayNameFontFamily": "spaceGrotesk",
      "archive_identity.displayNameColor": "#E7EDF5",
      "archive_identity.displayNameScale": 0.8,
      "topic_rail.railBackground": "#161C25",
      "curator_card.cardBackground": twoStopPaint(180, "#1A222D", "#111820"),
      "curator_card.curatorNameFontFamily": "spaceGrotesk",
      "works.workTitleFontFamily": "spaceGrotesk",
    },
    inherit: [],
  }),

  // 3 — Independent Press. High-contrast editorial: a near-black canvas, an
  // expressive swash identity face at the archive's own name, and a plain
  // grotesque everywhere a reader has to scan. This is the preset that proves
  // the identity vocabulary is genuinely wider than the scanning vocabulary.
  buildPreset({
    presetKey: "reader.preset.independentPress.v1",
    labelKey: "reader.preset.independentPress.label",
    descriptionKey: "reader.preset.independentPress.description",
    set: {
      "reader_shell.readerBackground": "#08070A",
      "reader_shell.interfaceFontFamily": "archivo",
      "top_mast.mastBackground": "#0F0E13",
      "top_mast.verseTitleColor": "#FFFFFF",
      "archive_identity.displayNameFontFamily": "deliusSwashCaps",
      "archive_identity.displayNameColor": "#FFFFFF",
      "archive_identity.displayNameScale": 0.94,
      "topic_rail.railBackground": "#15141B",
      "curator_card.cardBackground": solidPaint("#16151C"),
      "curator_card.curatorNameFontFamily": "deliusSwashCaps",
      "works.workTitleFontFamily": "archivo",
    },
    inherit: [],
  }),

  // 4 — Field Notes. Low-chroma olive and ochre, reference-forward: the topic
  // rail is deliberately the most distinct plane in the composition because
  // this is the archive shape where filing matters most.
  buildPreset({
    presetKey: "reader.preset.fieldNotes.v1",
    labelKey: "reader.preset.fieldNotes.label",
    descriptionKey: "reader.preset.fieldNotes.description",
    set: {
      "reader_shell.readerBackground": "#12130D",
      "reader_shell.interfaceFontFamily": "spaceMono",
      "top_mast.mastBackground": "#191B12",
      "top_mast.verseTitleColor": "#EDEEDC",
      "archive_identity.displayNameFontFamily": "newsreader",
      "archive_identity.displayNameColor": "#EDEEDC",
      "topic_rail.railBackground": "#232617",
      "curator_card.cardBackground": solidPaint("#1B1D13"),
      "curator_card.curatorNameFontFamily": "newsreader",
      "works.workTitleFontFamily": "newsreader",
    },
    // The canonical hierarchy suits a notes archive: the works, not the
    // archive's own name, are what a reader came for.
    inherit: ["archive_identity.displayNameScale"],
  }),

  // 5 — High Legibility. The accessibility preset: maximum separation between
  // every plane, pure neutral steps, the plainest faces, and the largest
  // sanctioned display-name relationship. It must clear the text floor on every
  // coordinate with room to spare, so it deliberately spends none of its budget
  // on character.
  buildPreset({
    presetKey: "reader.preset.highLegibility.v1",
    labelKey: "reader.preset.highLegibility.label",
    descriptionKey: "reader.preset.highLegibility.description",
    set: {
      "reader_shell.readerBackground": "#FFFFFF",
      "reader_shell.interfaceFontFamily": "inter",
      "top_mast.mastBackground": "#F2F2F2",
      "top_mast.verseTitleColor": "#101010",
      "archive_identity.displayNameFontFamily": "inter",
      "archive_identity.displayNameColor": "#101010",
      "archive_identity.displayNameScale": 1,
      "topic_rail.railBackground": "#ECECEC",
      "curator_card.cardBackground": solidPaint("#F7F7F7"),
      "curator_card.curatorNameFontFamily": "inter",
      "works.workTitleFontFamily": "inter",
    },
    inherit: [],
  }),

  // 6 — Ember Study. Warm dark with a genuine two-stop gradient on the curator
  // card — the one coordinate that admits paint, used where it adds character
  // rather than everywhere it is permitted. Its character is material rather
  // than typographic: every face is inherited from the canonical Reader, which
  // proves a preset need not touch type to feel completely different.
  buildPreset({
    presetKey: "reader.preset.emberStudy.v1",
    labelKey: "reader.preset.emberStudy.label",
    descriptionKey: "reader.preset.emberStudy.description",
    set: {
      "reader_shell.readerBackground": "#0F0B08",
      "top_mast.mastBackground": "#1A130C",
      "top_mast.verseTitleColor": "#F7EBDA",
      "archive_identity.displayNameColor": "#F7EBDA",
      "topic_rail.railBackground": "#231A11",
      "curator_card.cardBackground": twoStopPaint(160, "#2A1D11", "#150F0A"),
    },
    inherit: [
      "reader_shell.interfaceFontFamily",
      "archive_identity.displayNameFontFamily",
      "archive_identity.displayNameScale",
      "curator_card.curatorNameFontFamily",
      "works.workTitleFontFamily",
    ],
  }),
]);

export const READER_PRESET_KEYS = Object.freeze(
  READER_PRESETS.map((preset) => preset.presetKey),
);

export function getReaderPreset(presetKey) {
  return READER_PRESETS.find((preset) => preset.presetKey === presetKey) || null;
}

/**
 * Resolves every declared coordinate for one preset in the precedence order the
 * Studio uses: explicit preset value, then recipe base. A `null` preset yields
 * the canonical base itself — the reference row of the comparison matrix.
 */
export function resolveReaderPresentation(preset) {
  const resolved = {};
  for (const [surfaceKey, properties] of Object.entries(READER_SURFACE_PROPERTIES)) {
    resolved[surfaceKey] = {};
    for (const propertyKey of properties) {
      const entry = preset?.entries.find((candidate) =>
        candidate.surfaceKey === surfaceKey && candidate.propertyKey === propertyKey);
      resolved[surfaceKey][propertyKey] = entry
        ? entry.value
        : READER_CANONICAL_BASE[surfaceKey][propertyKey];
    }
  }
  return resolved;
}
