// Variant Layer — Design Studio DS-R5 — REAL Channel Hub preset catalog.
//
// RECIPE-OWNED PRODUCTION DATA. This is the real v1 Channel Hub theme family:
// the ten owner-accepted visual concepts, reconstructed against the FINAL
// fourteen-coordinate owner ledger.
//
// Relationship to DS-RP
// ---------------------
// `shared/designStudio/recipes/switchboard/switchboardPresetCatalog.mjs` holds
// the DS-RP proof family. Those descriptors are frozen synthetic evidence bound
// to an experimental 29-property ledger and a synthetic recipe identity; they
// are NOT edited, repurposed or reinterpreted here. This file is a distinct
// family with distinct keys (`channelHub.preset.*` vs `switchboard.preset.*`)
// so the two can never collide, and it carries ONLY the fourteen coordinates
// the owner approved for the real contract.
//
// Contents are pure declarative data: stable keys, canonical `#RRGGBB` colours,
// bounded numbers, reviewed font keys and bounded structured paint. No CSS
// string, HTML, JavaScript, selector, URL, module path, callback, image, free
// text, or concrete Verse / room / channel / member ID appears anywhere — paint
// reaches CSS only through `channelHubTokenProjection.mjs`.

import {
  CHANNEL_HUB_DISPLAY_FONT_KEYS,
  CHANNEL_HUB_UI_FONT_KEYS,
} from "./channelHubTokenProjection.mjs";

export { CHANNEL_HUB_DISPLAY_FONT_KEYS, CHANNEL_HUB_UI_FONT_KEYS };

// The bounded channel-card title measure. Derived from the real desktop card:
// a 332px Floor column, an 11px inset, an ellipsing single-line name, and the
// three-row inline stream window beneath it. At 17px the card grows by ~3px and
// nothing clips, collides with the unread marker / policy chip, or reconstructs
// the deterministic card height; below 13px the name stops out-scanning the
// 11.5px topic line under it.
export const CHANNEL_HUB_CARD_TITLE_BOUNDS = Object.freeze({
  kind: "length",
  min: 13,
  max: 17,
  step: 0.5,
  unit: "px",
});

// Background coordinates that accept bounded paint. The owner's rule is exactly
// two opaque stops, so the contract declares `paint` and the catalog never
// authors a third stop. Every other colour coordinate stays a single `color`:
// text and island surfaces must never become gradients.
export const CHANNEL_HUB_PAINT_COORDINATES = Object.freeze([
  "channel_node.cardBackground",
  "floor.floorBackground",
  "stage.stageBackground",
  "verse_shell.hubBackground",
]);

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export function solidPaint(color) {
  return Object.freeze({ mode: "solid", color });
}

// Exactly two stops. A third argument is a programming error, not a value.
export function twoStopPaint(angle, from, to) {
  return deepFreeze({
    mode: "linear_gradient",
    angle,
    stops: [{ position: 0, color: from }, { position: 1, color: to }],
  });
}

// ── Declared coordinates, in contract order ─────────────────────────────────
export const CHANNEL_HUB_SURFACE_PROPERTIES = Object.freeze({
  verse_shell: Object.freeze([
    "compactBackground",
    "hubBackground",
    "interfaceFontFamily",
  ]),
  domain_mast: Object.freeze(["verseTitleColor", "verseTitleFontFamily"]),
  floor: Object.freeze(["floorBackground"]),
  channel_node: Object.freeze([
    "cardBackground",
    "cardTitleColor",
    "cardTitleFontFamily",
    "cardTitleSize",
  ]),
  stage: Object.freeze([
    "channelTitleColor",
    "channelTitleFontFamily",
    "stageBackground",
  ]),
  context_pane: Object.freeze(["islandBackground"]),
});

export const CHANNEL_HUB_THEME_COORDINATES = Object.freeze(
  Object.entries(CHANNEL_HUB_SURFACE_PROPERTIES)
    .flatMap(([surfaceKey, properties]) =>
      properties.map((propertyKey) => `${surfaceKey}.${propertyKey}`))
    .sort(),
);

// Surfaces a Verse theme reaches. `composer` and `profile_overlay` are declared
// by the contract as fixed-text / contrast consumers with zero mutable
// properties, so a theme has nothing to say about them.
export const CHANNEL_HUB_PRESET_SURFACES = Object.freeze(
  Object.keys(CHANNEL_HUB_SURFACE_PROPERTIES).sort(),
);

// ── Canonical base ──────────────────────────────────────────────────────────
// The CURRENT accepted Switchboard presentation, transcribed from
// `switchboard.tokens.css` and the component sheets. It is NOT a preset and can
// never be applied as an override: it is the recipe base every preset resolves
// against and the reference row of the comparison matrix.
//
// Two entries are documented normalizations the owner ledger forces, both
// within rendering tolerance and both recorded in the DS-R5 report:
//   · `context_pane.islandBackground` — the control island currently paints
//     `linear-gradient(180deg,#181818,#131313)` while the context pane paints
//     `#151516`. The owner requires ONE shared solid; `#151516` sits 1/255 from
//     the island's own mid-tone.
//   · `verse_shell.compactBackground` — the owner requires the compact outer
//     shell and channel bed to be one value, so the compact stage moves from
//     `#101011` to the shared `#0C0C0D`.
export const CHANNEL_HUB_CANONICAL_BASE = Object.freeze({
  verse_shell: Object.freeze({
    // --sbw-runtime-bg, set by the Verse shell.
    hubBackground: solidPaint("#0C0C0D"),
    compactBackground: "#0C0C0D",
    // --sbw-font-body
    interfaceFontFamily: "ibmPlexSans",
  }),
  domain_mast: Object.freeze({
    // --sbw-font-domain on `.sbw-mast-name`
    verseTitleFontFamily: "cormorantGaramond",
    // --sbw-text
    verseTitleColor: "#EAEDF3",
  }),
  floor: Object.freeze({
    // --sbw-wall on `.sbw-wall`
    floorBackground: solidPaint("#0E0E0F"),
  }),
  channel_node: Object.freeze({
    // `.sbw-node` resting bed
    cardBackground: solidPaint("#0E0E0F"),
    // --sbw-font-identity / 15px / --sbw-text on `.sbw-node-name`
    cardTitleFontFamily: "spaceGrotesk",
    cardTitleSize: 15,
    cardTitleColor: "#EAEDF3",
  }),
  stage: Object.freeze({
    // --sbw-stage on `.sbw-stage`
    stageBackground: solidPaint("#101011"),
    // --sbw-font-identity / --sbw-text on `.sbw-stage-mast-name`
    channelTitleFontFamily: "spaceGrotesk",
    channelTitleColor: "#EAEDF3",
  }),
  context_pane: Object.freeze({
    islandBackground: "#151516",
  }),
});
deepFreeze(CHANNEL_HUB_CANONICAL_BASE);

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
  const expected = [...CHANNEL_HUB_THEME_COORDINATES];
  if (
    accounted.length !== expected.length
    || accounted.some((coordinate, index) => coordinate !== expected[index])
  ) {
    const missing = expected.filter((coordinate) => !accounted.includes(coordinate));
    const extra = accounted.filter((coordinate) => !expected.includes(coordinate));
    throw new Error(
      `Channel Hub preset "${presetKey}" accounting is incomplete. `
      + `Missing: [${missing.join(", ")}]. Unexpected/duplicated: [${extra.join(", ")}].`,
    );
  }

  for (const entry of entries) {
    if (entry.propertyKey === "interfaceFontFamily"
      && !CHANNEL_HUB_UI_FONT_KEYS.includes(entry.value)) {
      throw new Error(`Channel Hub preset "${presetKey}" uses a non-UI face for interfaceFontFamily.`);
    }
    if (/FontFamily$/.test(entry.propertyKey)
      && entry.propertyKey !== "interfaceFontFamily"
      && !CHANNEL_HUB_DISPLAY_FONT_KEYS.includes(entry.value)) {
      throw new Error(`Channel Hub preset "${presetKey}" uses an unreviewed display face.`);
    }
  }

  return Object.freeze({
    presetKey,
    version: "1.0.0",
    status: "frozen",
    labelKey,
    descriptionKey,
    kind: "verse_theme",
    surfaceCompatibility: [...CHANNEL_HUB_PRESET_SURFACES],
    // Verse scope only for real v1. No room / group / channel / member preset
    // application is authorized.
    allowedScopes: [{ kind: "verse" }],
    entries,
    inheritance: { inherited, excluded },
    compatibility: { introducedIn: "1.1.0" },
  });
}

export const CHANNEL_HUB_PRESETS = Object.freeze([
  // 1 — Midnight. Near-black expressive identity: a shell approaching pitch
  // black, a distinguishably lighter Floor, charcoal cards, white primary text,
  // and an expressive serif carrying every title role.
  buildPreset({
    presetKey: "channelHub.preset.midnight.v1",
    labelKey: "channelHub.preset.midnight.label",
    descriptionKey: "channelHub.preset.midnight.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#050507"),
      "verse_shell.compactBackground": "#050507",
      "verse_shell.interfaceFontFamily": "inter",
      "domain_mast.verseTitleFontFamily": "cormorantGaramond",
      "domain_mast.verseTitleColor": "#FFFFFF",
      "floor.floorBackground": solidPaint("#0B0B10"),
      "channel_node.cardBackground": solidPaint("#16161C"),
      "channel_node.cardTitleFontFamily": "cormorantGaramond",
      "channel_node.cardTitleSize": 16.5,
      "channel_node.cardTitleColor": "#FFFFFF",
      "stage.stageBackground": solidPaint("#08080C"),
      "stage.channelTitleFontFamily": "cormorantGaramond",
      "stage.channelTitleColor": "#FFFFFF",
      "context_pane.islandBackground": "#111116",
    },
    inherit: [],
  }),

  // 2 — Foundry. Warm industrial dark. Hierarchy is border-led rather than
  // shadow-led, and a heavy grotesque carries the titles at the canonical
  // measure so a busy Floor keeps its scan density.
  buildPreset({
    presetKey: "channelHub.preset.foundry.v1",
    labelKey: "channelHub.preset.foundry.label",
    descriptionKey: "channelHub.preset.foundry.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#14120F"),
      "verse_shell.compactBackground": "#14120F",
      "verse_shell.interfaceFontFamily": "archivo",
      "domain_mast.verseTitleFontFamily": "archivo",
      "domain_mast.verseTitleColor": "#F7F2EA",
      "floor.floorBackground": solidPaint("#1A1713"),
      "channel_node.cardBackground": solidPaint("#221E19"),
      "channel_node.cardTitleFontFamily": "archivo",
      "channel_node.cardTitleColor": "#F7F2EA",
      "stage.stageBackground": solidPaint("#151310"),
      "stage.channelTitleFontFamily": "archivo",
      "stage.channelTitleColor": "#F7F2EA",
      "context_pane.islandBackground": "#1E1A16",
    },
    // A heavy grotesque already carries the emphasis; enlarging the title would
    // cost scan density on a busy Floor.
    inherit: ["channel_node.cardTitleSize"],
  }),

  // 3 — Porcelain. Cool light neutral: near-white layered surfaces and ink
  // text. The most legible pairing on a white card is the canonical measure in
  // a neutral grotesque, so the measure is deliberately inherited.
  buildPreset({
    presetKey: "channelHub.preset.porcelain.v1",
    labelKey: "channelHub.preset.porcelain.label",
    descriptionKey: "channelHub.preset.porcelain.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#F2F2EF"),
      "verse_shell.compactBackground": "#F2F2EF",
      "verse_shell.interfaceFontFamily": "inter",
      "domain_mast.verseTitleFontFamily": "inter",
      "domain_mast.verseTitleColor": "#14161A",
      "floor.floorBackground": solidPaint("#FBFBF9"),
      "channel_node.cardBackground": solidPaint("#FFFFFF"),
      "channel_node.cardTitleFontFamily": "inter",
      "channel_node.cardTitleColor": "#14161A",
      "stage.stageBackground": solidPaint("#FFFFFF"),
      "stage.channelTitleFontFamily": "inter",
      "stage.channelTitleColor": "#14161A",
      "context_pane.islandBackground": "#F4F4F0",
    },
    inherit: ["channel_node.cardTitleSize"],
  }),

  // 4 — Terrace. Warm light clay and sand with a serif title voice. Human and
  // unhurried rather than editorial; the serif reads a half-step larger than a
  // grotesque, so the measure moves only slightly.
  buildPreset({
    presetKey: "channelHub.preset.terrace.v1",
    labelKey: "channelHub.preset.terrace.label",
    descriptionKey: "channelHub.preset.terrace.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#EFE7DB"),
      "verse_shell.compactBackground": "#EFE7DB",
      "verse_shell.interfaceFontFamily": "inter",
      "domain_mast.verseTitleFontFamily": "spectral",
      "domain_mast.verseTitleColor": "#2A2118",
      "floor.floorBackground": solidPaint("#F7F2EA"),
      "channel_node.cardBackground": solidPaint("#FDFAF5"),
      "channel_node.cardTitleFontFamily": "spectral",
      "channel_node.cardTitleSize": 15.5,
      "channel_node.cardTitleColor": "#2A2118",
      "stage.stageBackground": solidPaint("#FDFAF5"),
      "stage.channelTitleFontFamily": "spectral",
      "stage.channelTitleColor": "#2A2118",
      "context_pane.islandBackground": "#F5EDE2",
    },
    inherit: [],
  }),

  // 5 — Signal. Cool technical dark for dense communities: monospace channel
  // and card titles, a console-grade interface face, and a deep instrument
  // ground. The Verse identity deliberately keeps the canonical serif so the
  // technical character stays inside the working surface.
  buildPreset({
    presetKey: "channelHub.preset.signal.v1",
    labelKey: "channelHub.preset.signal.label",
    descriptionKey: "channelHub.preset.signal.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#080D12"),
      "verse_shell.compactBackground": "#080D12",
      "verse_shell.interfaceFontFamily": "ibmPlexMono",
      "domain_mast.verseTitleColor": "#E6F1F5",
      "floor.floorBackground": solidPaint("#0D141B"),
      "channel_node.cardBackground": solidPaint("#121C25"),
      "channel_node.cardTitleFontFamily": "ibmPlexMono",
      "channel_node.cardTitleColor": "#E6F1F5",
      "stage.stageBackground": solidPaint("#0A1116"),
      "stage.channelTitleFontFamily": "ibmPlexMono",
      "stage.channelTitleColor": "#E6F1F5",
      "context_pane.islandBackground": "#0E171F",
    },
    // Monospace stays at the canonical measure so long channel names do not
    // lose characters, and Verse identity stays in the canonical serif.
    inherit: ["channel_node.cardTitleSize", "domain_mast.verseTitleFontFamily"],
  }),

  // 6 — Vellum. Warm paper light with an editorial serif. Reading-first: the
  // stage is the brightest plane and the serif carries the voice through size.
  buildPreset({
    presetKey: "channelHub.preset.vellum.v1",
    labelKey: "channelHub.preset.vellum.label",
    descriptionKey: "channelHub.preset.vellum.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#EFE9DB"),
      "verse_shell.compactBackground": "#EFE9DB",
      "verse_shell.interfaceFontFamily": "ibmPlexSans",
      "domain_mast.verseTitleFontFamily": "newsreader",
      "domain_mast.verseTitleColor": "#221F1A",
      "floor.floorBackground": solidPaint("#F4EFE4"),
      "channel_node.cardBackground": solidPaint("#FFFDF8"),
      "channel_node.cardTitleFontFamily": "newsreader",
      "channel_node.cardTitleSize": 16,
      "channel_node.cardTitleColor": "#221F1A",
      "stage.stageBackground": solidPaint("#FFFDF8"),
      "stage.channelTitleFontFamily": "newsreader",
      "stage.channelTitleColor": "#221F1A",
      "context_pane.islandBackground": "#F6F1E7",
    },
    inherit: [],
  }),

  // 7 — Basalt. Calm cool stone: a low-saturation mid-dark system where
  // separation comes from layered luminance rather than colour contrast.
  buildPreset({
    presetKey: "channelHub.preset.basalt.v1",
    labelKey: "channelHub.preset.basalt.label",
    descriptionKey: "channelHub.preset.basalt.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#101216"),
      "verse_shell.compactBackground": "#101216",
      "verse_shell.interfaceFontFamily": "montserrat",
      "domain_mast.verseTitleFontFamily": "montserrat",
      "domain_mast.verseTitleColor": "#EDF0F5",
      "floor.floorBackground": solidPaint("#171A20"),
      "channel_node.cardBackground": solidPaint("#1E222A"),
      "channel_node.cardTitleFontFamily": "montserrat",
      "channel_node.cardTitleColor": "#EDF0F5",
      "stage.stageBackground": solidPaint("#13161B"),
      "stage.channelTitleFontFamily": "montserrat",
      "stage.channelTitleColor": "#EDF0F5",
      "context_pane.islandBackground": "#1A1E25",
    },
    // Softness is expressed through luminance, not measure.
    inherit: ["channel_node.cardTitleSize"],
  }),

  // 8 — Ember Court. Regal warmth, and the one place a restrained two-stop
  // gradient earns its keep: warm light falling across the outer Hub. Its
  // character is material, not typography — every face is inherited, proving a
  // preset need not touch type to feel completely different.
  buildPreset({
    presetKey: "channelHub.preset.emberCourt.v1",
    labelKey: "channelHub.preset.emberCourt.label",
    descriptionKey: "channelHub.preset.emberCourt.description",
    set: {
      "verse_shell.hubBackground": twoStopPaint(180, "#1A140E", "#0B0806"),
      "verse_shell.compactBackground": "#0B0806",
      "domain_mast.verseTitleColor": "#F6EDDE",
      "floor.floorBackground": solidPaint("#14100C"),
      "channel_node.cardBackground": solidPaint("#1D1712"),
      "channel_node.cardTitleSize": 15.5,
      "channel_node.cardTitleColor": "#F6EDDE",
      "stage.stageBackground": solidPaint("#0F0C09"),
      "stage.channelTitleColor": "#F6EDDE",
      "context_pane.islandBackground": "#171209",
    },
    inherit: [
      "verse_shell.interfaceFontFamily",
      "domain_mast.verseTitleFontFamily",
      "channel_node.cardTitleFontFamily",
      "stage.channelTitleFontFamily",
    ],
  }),

  // 9 — Meridian. An airy dim middle ground for people who find near-black
  // crushing and white glaring.
  buildPreset({
    presetKey: "channelHub.preset.meridian.v1",
    labelKey: "channelHub.preset.meridian.label",
    descriptionKey: "channelHub.preset.meridian.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#1B2027"),
      "verse_shell.compactBackground": "#1B2027",
      "verse_shell.interfaceFontFamily": "ibmPlexSans",
      "domain_mast.verseTitleFontFamily": "ibmPlexSans",
      "domain_mast.verseTitleColor": "#F0F4F8",
      "floor.floorBackground": solidPaint("#222831"),
      "channel_node.cardBackground": solidPaint("#2B323C"),
      "channel_node.cardTitleFontFamily": "ibmPlexSans",
      "channel_node.cardTitleColor": "#F0F4F8",
      "stage.stageBackground": solidPaint("#1E242B"),
      "stage.channelTitleFontFamily": "ibmPlexSans",
      "stage.channelTitleColor": "#F0F4F8",
      "context_pane.islandBackground": "#252C35",
    },
    inherit: ["channel_node.cardTitleSize"],
  }),

  // 10 — Kiosk. Utilitarian maximum legibility for shared screens and low-vision
  // readers: pure neutral steps, white titles, and the largest sanctioned card
  // measure.
  buildPreset({
    presetKey: "channelHub.preset.kiosk.v1",
    labelKey: "channelHub.preset.kiosk.label",
    descriptionKey: "channelHub.preset.kiosk.description",
    set: {
      "verse_shell.hubBackground": solidPaint("#0C0C0C"),
      "verse_shell.compactBackground": "#0C0C0C",
      "verse_shell.interfaceFontFamily": "inter",
      "domain_mast.verseTitleFontFamily": "inter",
      "domain_mast.verseTitleColor": "#FFFFFF",
      "floor.floorBackground": solidPaint("#141414"),
      "channel_node.cardBackground": solidPaint("#242424"),
      "channel_node.cardTitleFontFamily": "inter",
      "channel_node.cardTitleSize": 17,
      "channel_node.cardTitleColor": "#FFFFFF",
      "stage.stageBackground": solidPaint("#141414"),
      "stage.channelTitleFontFamily": "inter",
      "stage.channelTitleColor": "#FFFFFF",
      "context_pane.islandBackground": "#1F1F1F",
    },
    inherit: [],
  }),
]);

export const CHANNEL_HUB_PRESET_KEYS = Object.freeze(
  CHANNEL_HUB_PRESETS.map((preset) => preset.presetKey),
);

export function getChannelHubPreset(presetKey) {
  return CHANNEL_HUB_PRESETS.find((preset) => preset.presetKey === presetKey) || null;
}

/**
 * Resolves every declared coordinate for one preset in the DS-R1 precedence
 * order the Studio uses: explicit preset value, then recipe base. A `null`
 * preset yields the canonical base itself — the reference row.
 */
export function resolveChannelHubPresentation(preset) {
  const resolved = {};
  for (const [surfaceKey, properties] of Object.entries(CHANNEL_HUB_SURFACE_PROPERTIES)) {
    resolved[surfaceKey] = {};
    for (const propertyKey of properties) {
      const entry = preset?.entries.find((candidate) =>
        candidate.surfaceKey === surfaceKey && candidate.propertyKey === propertyKey);
      resolved[surfaceKey][propertyKey] = entry
        ? entry.value
        : CHANNEL_HUB_CANONICAL_BASE[surfaceKey][propertyKey];
    }
  }
  return resolved;
}
