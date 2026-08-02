// Variant Layer — Design Studio DS-RP — Channel Hub Switchboard preset catalog.
//
// RECIPE-OWNED, DORMANT, OFFICIAL v1 DATA. Owner-approved as the Channel Hub
// preset family v1 (decision D-034, DS-RP closure), and still NOT production
// activated.
//
// Provenance and authority
// ------------------------
// Every property below is OWNER_APPROVED_MUTABLE under D-034: 29 visual-only
// coordinates, approved for presentation only. The approval grants no
// mutability over structure, layout, responsive recomposition, visibility,
// behaviour, permissions, privacy, membership, moderation, data projection, or
// authority — those stay recipe-fixed and are structurally refused by the
// contract's immutableInvariants and protectedSemanticKeys.
//
// The presets are still authored against a synthetic switchboard-shaped recipe
// identity — never `channel_hub` itself — because the real Channel Hub Shape
// Contract is deliberately not registered or frozen. Values are derived from
// the real canonical Switchboard token vocabulary (`switchboard.tokens.css`).
// Approving mutable coordinates does not freeze that base: the owner may keep
// polishing it.
//
// Contents are pure declarative data: stable keys, canonical hex colours,
// bounded numbers, reviewed font keys, and bounded structured paint values. No
// CSS string, HTML, JavaScript, selector, URL, module path, callback, concrete
// Verse/room/channel/member ID, image, or free text appears anywhere in this
// file — paint is serialized to CSS only by the recipe-owned projection.

// ── Reviewed font vocabulary ────────────────────────────────────────────────
// Every key maps to a family the frontend entry document already loads.
// DS-RP installs nothing and loads nothing new.
export const SWITCHBOARD_FONT_KEYS = Object.freeze([
  "archivo",
  "cormorantGaramond",
  "ibmPlexMono",
  "ibmPlexSans",
  "inter",
  "montserrat",
  "newsreader",
  "spaceGrotesk",
  "spectral",
]);

export const SWITCHBOARD_FONT_WEIGHTS = Object.freeze([400, 500, 600, 700]);
export const SWITCHBOARD_ELEVATIONS = Object.freeze(["flat", "hairline", "lifted"]);

// ── Background paint ────────────────────────────────────────────────────────
// Six background coordinates accept the bounded paint family (solid / linear /
// radial). Every other colour coordinate stays a single `color`: text, icons,
// borders, and focus rings must never become gradients.
export const SWITCHBOARD_PAINT_COORDINATES = Object.freeze([
  "channel_node.nodeSelectedSurface",
  "domain_mast.mastSurface",
  "floor.floorSurface",
  "stage.stageMastSurface",
  "stage.stageSurface",
  "verse_shell.shellBackground",
]);

// Paint values are nested objects, so the shallow `Object.freeze` used for the
// surface maps is not enough on its own: without this, a caller that mutates a
// returned base value would silently corrupt the shared canonical constant.
function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export function solidPaint(color) {
  return Object.freeze({ mode: "solid", color });
}

export function linearPaint(angle, ...stops) {
  return deepFreeze({
    mode: "linear_gradient",
    angle,
    stops: stops.map(([position, color]) => ({ position, color })),
  });
}

export function radialPaint(shape, x, y, ...stops) {
  return deepFreeze({
    mode: "radial_gradient",
    shape,
    focalPoint: { x, y },
    stops: stops.map(([position, color]) => ({ position, color })),
  });
}

// ── Declared property coordinates, in contract order ────────────────────────
export const SWITCHBOARD_SURFACE_PROPERTIES = Object.freeze({
  verse_shell: Object.freeze(["shellBackground", "shellSunkenSurface"]),
  domain_mast: Object.freeze(["mastIdentityColor", "mastIdentityFontFamily", "mastSurface"]),
  floor: Object.freeze(["floorHairline", "floorSurface", "roomHeadingColor"]),
  channel_node: Object.freeze([
    "nodeBackground",
    "nodeBorderColor",
    "nodeElevation",
    "nodeRadius",
    "nodeSelectedEdge",
    "nodeSelectedSurface",
    "titleColor",
    "titleFontFamily",
    "titleSize",
    "titleWeight",
    "topicColor",
    "unreadAccent",
  ]),
  stage: Object.freeze([
    "messageAuthorColor",
    "messageBodyColor",
    "stageMastSurface",
    "stageSurface",
  ]),
  composer: Object.freeze(["composerRadius", "composerSurface"]),
  context_pane: Object.freeze(["contextSurface"]),
  profile_card: Object.freeze(["profileCardRadius", "profileCardSurface"]),
});

export const SWITCHBOARD_THEME_COORDINATES = Object.freeze(
  Object.entries(SWITCHBOARD_SURFACE_PROPERTIES)
    .flatMap(([surfaceKey, properties]) =>
      properties.map((propertyKey) => `${surfaceKey}.${propertyKey}`))
    .sort(),
);

// ── Canonical base reference ────────────────────────────────────────────────
// This is the CURRENT recorded Switchboard base state, transcribed from
// `switchboard.tokens.css` and the component CSS. It is NOT a preset and must
// never be applied as a user override: it is the recipe base every preset
// resolves against, and the reference row for the comparison matrix.
//
// DS-RP closure: the three production gradients are now recorded as structured
// paint values instead of flat approximations, so the base reproduces the real
// canonical appearance and participates in hashing and resolution like any
// other value.
export const SWITCHBOARD_CANONICAL_BASE = Object.freeze({
  verse_shell: Object.freeze({
    shellBackground: solidPaint("#0A0B0E"),
    shellSunkenSurface: "#08090C",
  }),
  domain_mast: Object.freeze({
    // Production: linear-gradient(180deg, #101319, #0b0d12)
    mastSurface: linearPaint(180, [0, "#101319"], [1, "#0B0D12"]),
    mastIdentityFontFamily: "spaceGrotesk",
    mastIdentityColor: "#EAEDF3",
  }),
  floor: Object.freeze({
    floorSurface: solidPaint("#0C0D12"),
    floorHairline: "#20242E",
    roomHeadingColor: "#A3ABBA",
  }),
  channel_node: Object.freeze({
    nodeBackground: "#0C0D12",
    nodeBorderColor: "#20242E",
    nodeElevation: "flat",
    nodeRadius: 11,
    nodeSelectedEdge: "#7A4433",
    // Production: linear-gradient(180deg, #15130f, #121216)
    nodeSelectedSurface: linearPaint(180, [0, "#15130F"], [1, "#121216"]),
    titleColor: "#EAEDF3",
    titleFontFamily: "spaceGrotesk",
    titleSize: 13.5,
    titleWeight: 600,
    topicColor: "#9298AB",
    unreadAccent: "#F07A4B",
  }),
  stage: Object.freeze({
    stageSurface: solidPaint("#0E1014"),
    // Production: linear-gradient(180deg, #101319, var(--sbw-stage))
    stageMastSurface: linearPaint(180, [0, "#101319"], [1, "#0E1014"]),
    messageBodyColor: "#A3ABBA",
    messageAuthorColor: "#EAEDF3",
  }),
  composer: Object.freeze({
    composerSurface: "#13161C",
    composerRadius: 11,
  }),
  context_pane: Object.freeze({
    contextSurface: "#13161C",
  }),
  profile_card: Object.freeze({
    profileCardSurface: "#13161C",
    profileCardRadius: 11,
  }),
});
deepFreeze(SWITCHBOARD_CANONICAL_BASE);

function splitCoordinate(coordinate) {
  const separator = coordinate.indexOf(".");
  return {
    surfaceKey: coordinate.slice(0, separator),
    propertyKey: coordinate.slice(separator + 1),
  };
}

// Authoring guard. A preset must state every theme-eligible coordinate exactly
// once as set / inherit / exclude. A forgotten coordinate throws here, at
// module load, instead of quietly becoming an implicit inherit.
function buildPreset({ presetKey, labelKey, descriptionKey, set, inherit, exclude = [] }) {
  const entries = Object.entries(set)
    .map(([coordinate, value]) => ({ ...splitCoordinate(coordinate), value }))
    .sort((a, b) =>
      `${a.surfaceKey}:${a.propertyKey}`.localeCompare(`${b.surfaceKey}:${b.propertyKey}`));
  const inherited = inherit
    .map(splitCoordinate)
    .sort((a, b) =>
      `${a.surfaceKey}:${a.propertyKey}`.localeCompare(`${b.surfaceKey}:${b.propertyKey}`));

  const excluded = exclude
    .map(({ coordinate, reasonKey }) => ({ ...splitCoordinate(coordinate), reasonKey }))
    .sort((a, b) =>
      `${a.surfaceKey}:${a.propertyKey}`.localeCompare(`${b.surfaceKey}:${b.propertyKey}`));

  const accounted = [
    ...entries.map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`),
    ...inherited.map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`),
    ...excluded.map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`),
  ].sort();
  const expected = [...SWITCHBOARD_THEME_COORDINATES];
  if (accounted.length !== expected.length
    || accounted.some((coordinate, index) => coordinate !== expected[index])) {
    const missing = expected.filter((coordinate) => !accounted.includes(coordinate));
    const extra = accounted.filter((coordinate) => !expected.includes(coordinate));
    throw new Error(
      `Switchboard preset "${presetKey}" accounting is incomplete. `
      + `Missing: [${missing.join(", ")}]. Unexpected/duplicated: [${extra.join(", ")}].`,
    );
  }

  return Object.freeze({
    presetKey,
    version: "1.0.0",
    // DS-RP closure: the owner approved the mutable-property ledger and
    // accepted this family, so the ten definitions are the frozen official v1
    // set. "Frozen" is preset-identity lifecycle only — the containing contract
    // stays draft/test-only, so nothing here is production-applicable.
    status: "frozen",
    labelKey,
    descriptionKey,
    kind: "verse_theme",
    surfaceCompatibility: Object.keys(SWITCHBOARD_SURFACE_PROPERTIES).sort(),
    allowedScopes: [{ kind: "surface" }, { kind: "verse" }],
    entries,
    inheritance: { inherited, excluded },
    compatibility: { introducedIn: "1.1.0" },
  });
}

export const SWITCHBOARD_PRESETS = Object.freeze([
  // 1 — Midnight. Owner-directed: shell approaching pitch black, a
  // distinguishably lighter Floor, charcoal channel cards, white primary text,
  // restrained readable secondary text, expressive channel-title typography,
  // and a calm nocturnal accent that never turns the interface colourful.
  buildPreset({
    presetKey: "switchboard.preset.midnight.v1",
    labelKey: "switchboard.preset.midnight.label",
    descriptionKey: "switchboard.preset.midnight.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#050507"),
      "verse_shell.shellSunkenSurface": "#020203",
      "domain_mast.mastSurface": solidPaint("#0A0A0E"),
      "domain_mast.mastIdentityFontFamily": "cormorantGaramond",
      "domain_mast.mastIdentityColor": "#FFFFFF",
      "floor.floorSurface": solidPaint("#0B0B10"),
      "floor.floorHairline": "#22222C",
      "floor.roomHeadingColor": "#A7ACBD",
      "channel_node.nodeBackground": "#16161C",
      "channel_node.nodeBorderColor": "#2E2E39",
      "channel_node.nodeElevation": "lifted",
      "channel_node.nodeRadius": 12,
      "channel_node.nodeSelectedEdge": "#9FB3D9",
      "channel_node.nodeSelectedSurface": solidPaint("#23232C"),
      "channel_node.titleColor": "#FFFFFF",
      "channel_node.titleFontFamily": "cormorantGaramond",
      "channel_node.titleSize": 16,
      "channel_node.titleWeight": 600,
      "channel_node.topicColor": "#A0A5B6",
      "channel_node.unreadAccent": "#9FB3D9",
      "stage.stageSurface": solidPaint("#08080C"),
      "stage.stageMastSurface": solidPaint("#0D0D12"),
      "stage.messageBodyColor": "#C3C8D6",
      "stage.messageAuthorColor": "#FFFFFF",
      "composer.composerSurface": "#141419",
      "composer.composerRadius": 12,
      "context_pane.contextSurface": "#111116",
      "profile_card.profileCardSurface": "#16161C",
      "profile_card.profileCardRadius": 12,
    },
    inherit: [],
  }),

  // 2 — Foundry. Warm industrial dark: squared corners, strong hairlines, a
  // heavy grotesque title, and an ember accent carried over from the canonical
  // identity. Hierarchy is border-led rather than shadow-led.
  buildPreset({
    presetKey: "switchboard.preset.foundry.v1",
    labelKey: "switchboard.preset.foundry.label",
    descriptionKey: "switchboard.preset.foundry.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#14120F"),
      "verse_shell.shellSunkenSurface": "#0D0C0A",
      "domain_mast.mastSurface": solidPaint("#1B1814"),
      "domain_mast.mastIdentityFontFamily": "archivo",
      "domain_mast.mastIdentityColor": "#F5EFE7",
      "floor.floorSurface": solidPaint("#1A1713"),
      "floor.floorHairline": "#3E362C",
      "floor.roomHeadingColor": "#B9AE9E",
      "channel_node.nodeBackground": "#221E19",
      "channel_node.nodeBorderColor": "#453B2F",
      "channel_node.nodeElevation": "flat",
      "channel_node.nodeRadius": 2,
      "channel_node.nodeSelectedEdge": "#E8763F",
      "channel_node.nodeSelectedSurface": solidPaint("#2E2820"),
      "channel_node.titleColor": "#F7F2EA",
      "channel_node.titleFontFamily": "archivo",
      "channel_node.titleWeight": 700,
      "channel_node.topicColor": "#AEA495",
      "channel_node.unreadAccent": "#F2915F",
      "stage.stageSurface": solidPaint("#151310"),
      "stage.stageMastSurface": solidPaint("#1E1A16"),
      "stage.messageBodyColor": "#C6BCAE",
      "stage.messageAuthorColor": "#F7F2EA",
      "composer.composerSurface": "#221E19",
      "composer.composerRadius": 2,
      "context_pane.contextSurface": "#1E1A16",
      "profile_card.profileCardSurface": "#221E19",
      "profile_card.profileCardRadius": 2,
    },
    // A heavy grotesque at 700 already carries the emphasis; enlarging the
    // title would cost scan density on a busy Floor.
    inherit: ["channel_node.titleSize"],
  }),

  // 3 — Porcelain. Cool light neutral: near-white layered surfaces, ink text,
  // a deep teal accent, and hairline separation instead of elevation.
  buildPreset({
    presetKey: "switchboard.preset.porcelain.v1",
    labelKey: "switchboard.preset.porcelain.label",
    descriptionKey: "switchboard.preset.porcelain.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#F2F2EF"),
      "verse_shell.shellSunkenSurface": "#E6E6E1",
      "domain_mast.mastSurface": solidPaint("#FFFFFF"),
      "domain_mast.mastIdentityFontFamily": "inter",
      "domain_mast.mastIdentityColor": "#14161A",
      "floor.floorSurface": solidPaint("#FBFBF9"),
      "floor.floorHairline": "#DCDCD5",
      "floor.roomHeadingColor": "#5C6067",
      "channel_node.nodeBackground": "#FFFFFF",
      "channel_node.nodeBorderColor": "#E2E2DB",
      "channel_node.nodeElevation": "hairline",
      "channel_node.nodeRadius": 10,
      "channel_node.nodeSelectedEdge": "#0F6E6B",
      "channel_node.nodeSelectedSurface": solidPaint("#E8F0EF"),
      "channel_node.titleColor": "#14161A",
      "channel_node.titleFontFamily": "inter",
      "channel_node.topicColor": "#5C6067",
      "channel_node.unreadAccent": "#0B5D5A",
      "stage.stageSurface": solidPaint("#FFFFFF"),
      "stage.stageMastSurface": solidPaint("#F7F7F4"),
      "stage.messageBodyColor": "#33373D",
      "stage.messageAuthorColor": "#14161A",
      "composer.composerSurface": "#F4F4F0",
      "composer.composerRadius": 10,
      "context_pane.contextSurface": "#F7F7F4",
      "profile_card.profileCardSurface": "#FFFFFF",
      "profile_card.profileCardRadius": 10,
    },
    // Inter at the canonical weight and size is already the most legible
    // pairing on a white card; changing either would only add noise.
    inherit: ["channel_node.titleSize", "channel_node.titleWeight"],
  }),

  // 4 — Terrace. Warm light clay and sand with a serif title, generous radius,
  // and a burnt-sienna accent. Human and unhurried rather than editorial.
  buildPreset({
    presetKey: "switchboard.preset.terrace.v1",
    labelKey: "switchboard.preset.terrace.label",
    descriptionKey: "switchboard.preset.terrace.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#EFE7DB"),
      "verse_shell.shellSunkenSurface": "#E2D8C8",
      "domain_mast.mastSurface": solidPaint("#F7F2EA"),
      "domain_mast.mastIdentityFontFamily": "spectral",
      "domain_mast.mastIdentityColor": "#2A2118",
      "floor.floorSurface": solidPaint("#F7F2EA"),
      "floor.floorHairline": "#DBCDB8",
      "floor.roomHeadingColor": "#6B5A46",
      "channel_node.nodeBackground": "#FDFAF5",
      "channel_node.nodeBorderColor": "#E4D6C2",
      "channel_node.nodeElevation": "hairline",
      "channel_node.nodeRadius": 14,
      "channel_node.nodeSelectedEdge": "#A8471F",
      "channel_node.nodeSelectedSurface": solidPaint("#F0DFCE"),
      "channel_node.titleColor": "#2A2118",
      "channel_node.titleFontFamily": "spectral",
      "channel_node.titleWeight": 500,
      "channel_node.topicColor": "#6B5A46",
      "channel_node.unreadAccent": "#9C3F19",
      "stage.stageSurface": solidPaint("#FDFAF5"),
      "stage.stageMastSurface": solidPaint("#F3EADD"),
      "stage.messageBodyColor": "#453729",
      "stage.messageAuthorColor": "#2A2118",
      "composer.composerSurface": "#F3EADD",
      "composer.composerRadius": 14,
      "context_pane.contextSurface": "#F5EDE2",
      "profile_card.profileCardSurface": "#FDFAF5",
      "profile_card.profileCardRadius": 14,
    },
    // Spectral already reads a half-step larger than a grotesque at the same
    // size, so the canonical measure is kept.
    inherit: ["channel_node.titleSize"],
  }),

  // 5 — Signal. Cool technical dark for dense communities: monospace channel
  // titles, tight radius, flat cards, strong hairlines, and a cyan accent.
  buildPreset({
    presetKey: "switchboard.preset.signal.v1",
    labelKey: "switchboard.preset.signal.label",
    descriptionKey: "switchboard.preset.signal.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#080D12"),
      "verse_shell.shellSunkenSurface": "#05080B",
      "domain_mast.mastSurface": solidPaint("#0C131A"),
      "domain_mast.mastIdentityColor": "#E6F1F5",
      "floor.floorSurface": solidPaint("#0D141B"),
      "floor.floorHairline": "#24323E",
      "floor.roomHeadingColor": "#93A6B4",
      "channel_node.nodeBackground": "#121C25",
      "channel_node.nodeBorderColor": "#2A3A47",
      "channel_node.nodeElevation": "flat",
      "channel_node.nodeRadius": 4,
      "channel_node.nodeSelectedEdge": "#35C2D6",
      "channel_node.nodeSelectedSurface": solidPaint("#102A31"),
      "channel_node.titleColor": "#E6F1F5",
      "channel_node.titleFontFamily": "ibmPlexMono",
      "channel_node.titleWeight": 500,
      "channel_node.topicColor": "#93A6B4",
      "channel_node.unreadAccent": "#3FC9DC",
      "stage.stageSurface": solidPaint("#0A1116"),
      "stage.stageMastSurface": solidPaint("#0E171F"),
      "stage.messageBodyColor": "#B4C4D0",
      "stage.messageAuthorColor": "#E6F1F5",
      "composer.composerSurface": "#121C25",
      "composer.composerRadius": 4,
      "context_pane.contextSurface": "#0E171F",
      "profile_card.profileCardSurface": "#121C25",
      "profile_card.profileCardRadius": 4,
    },
    // The technical character belongs to the Floor. Verse identity stays in the
    // canonical identity face, and monospace stays at the canonical measure so
    // long channel names do not lose characters.
    inherit: ["channel_node.titleSize", "domain_mast.mastIdentityFontFamily"],
  }),

  // 6 — Vellum. Warm paper light with an editorial serif, small radius, and an
  // ink-blue accent. Reading-first: the stage is the brightest plane.
  buildPreset({
    presetKey: "switchboard.preset.vellum.v1",
    labelKey: "switchboard.preset.vellum.label",
    descriptionKey: "switchboard.preset.vellum.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#EFE9DB"),
      "verse_shell.shellSunkenSurface": "#E3DBC9",
      "domain_mast.mastSurface": solidPaint("#F8F4EB"),
      "domain_mast.mastIdentityFontFamily": "newsreader",
      "domain_mast.mastIdentityColor": "#221F1A",
      "floor.floorSurface": solidPaint("#F4EFE4"),
      "floor.floorHairline": "#DCD3BF",
      "floor.roomHeadingColor": "#615B4E",
      "channel_node.nodeBackground": "#FFFDF8",
      "channel_node.nodeBorderColor": "#E0D8C6",
      "channel_node.nodeElevation": "hairline",
      "channel_node.nodeRadius": 6,
      "channel_node.nodeSelectedEdge": "#2E4E8F",
      "channel_node.nodeSelectedSurface": solidPaint("#E4E8F2"),
      "channel_node.titleColor": "#221F1A",
      "channel_node.titleFontFamily": "newsreader",
      "channel_node.titleSize": 14.5,
      "channel_node.topicColor": "#615B4E",
      "channel_node.unreadAccent": "#2A4780",
      "stage.stageSurface": solidPaint("#FFFDF8"),
      "stage.stageMastSurface": solidPaint("#F6F1E7"),
      "stage.messageBodyColor": "#3B372F",
      "stage.messageAuthorColor": "#221F1A",
      "composer.composerSurface": "#F6F1E7",
      "composer.composerRadius": 6,
      "context_pane.contextSurface": "#F4EFE4",
      "profile_card.profileCardSurface": "#FFFDF8",
      "profile_card.profileCardRadius": 6,
    },
    // Newsreader carries the editorial voice through size, not weight.
    inherit: ["channel_node.titleWeight"],
  }),

  // 7 — Basalt. Cool low-saturation mid-dark where separation comes from
  // elevation and generous radius rather than colour contrast.
  buildPreset({
    presetKey: "switchboard.preset.basalt.v1",
    labelKey: "switchboard.preset.basalt.label",
    descriptionKey: "switchboard.preset.basalt.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#101216"),
      "verse_shell.shellSunkenSurface": "#0B0D10",
      "domain_mast.mastSurface": solidPaint("#171A20"),
      "domain_mast.mastIdentityFontFamily": "montserrat",
      "domain_mast.mastIdentityColor": "#EDF0F5",
      "floor.floorSurface": solidPaint("#171A20"),
      "floor.floorHairline": "#2E333C",
      "floor.roomHeadingColor": "#A5ADBC",
      "channel_node.nodeBackground": "#1E222A",
      "channel_node.nodeBorderColor": "#333944",
      "channel_node.nodeElevation": "lifted",
      "channel_node.nodeRadius": 16,
      "channel_node.nodeSelectedEdge": "#9AA7BF",
      "channel_node.nodeSelectedSurface": solidPaint("#2A303A"),
      "channel_node.titleColor": "#EDF0F5",
      "channel_node.titleFontFamily": "montserrat",
      "channel_node.titleWeight": 600,
      "channel_node.topicColor": "#A0A8B7",
      "channel_node.unreadAccent": "#9AA7BF",
      "stage.stageSurface": solidPaint("#13161B"),
      "stage.stageMastSurface": solidPaint("#1A1E25"),
      "stage.messageBodyColor": "#BEC5D2",
      "stage.messageAuthorColor": "#EDF0F5",
      "composer.composerSurface": "#1E222A",
      "composer.composerRadius": 16,
      "context_pane.contextSurface": "#1A1E25",
      "profile_card.profileCardSurface": "#1E222A",
      "profile_card.profileCardRadius": 16,
    },
    // Softness is expressed through radius and elevation; the title measure
    // stays canonical so density is unchanged.
    inherit: ["channel_node.titleSize"],
  }),

  // 8 — Ember Court. Deep warm brown-black with a gold accent. Its character
  // is material and light, not typography: the canonical identity face is kept
  // deliberately, proving a preset need not touch type to feel different.
  buildPreset({
    presetKey: "switchboard.preset.emberCourt.v1",
    labelKey: "switchboard.preset.emberCourt.label",
    descriptionKey: "switchboard.preset.emberCourt.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#0B0806"),
      "verse_shell.shellSunkenSurface": "#070504",
      // The only gradient in the family, and the one place it earns its keep:
      // Ember Court's character is warm light falling across the mast. Every
      // other preset keeps a solid paint so the accepted visual character is
      // preserved and gradients are never gratuitous.
      "domain_mast.mastSurface": linearPaint(180, [0, "#1A140E"], [1, "#14100C"]),
      "domain_mast.mastIdentityColor": "#F6EDDE",
      "floor.floorSurface": solidPaint("#14100C"),
      "floor.floorHairline": "#372C1F",
      "floor.roomHeadingColor": "#BCAC91",
      "channel_node.nodeBackground": "#1D1712",
      "channel_node.nodeBorderColor": "#3D3123",
      "channel_node.nodeElevation": "hairline",
      "channel_node.nodeRadius": 8,
      "channel_node.nodeSelectedEdge": "#D6A84E",
      "channel_node.nodeSelectedSurface": solidPaint("#2A2015"),
      "channel_node.titleColor": "#F6EDDE",
      "channel_node.titleSize": 14,
      "channel_node.titleWeight": 700,
      "channel_node.topicColor": "#B3A489",
      "channel_node.unreadAccent": "#DDB05A",
      "stage.stageSurface": solidPaint("#0F0C09"),
      "stage.stageMastSurface": solidPaint("#171209"),
      "stage.messageBodyColor": "#CBBCA1",
      "stage.messageAuthorColor": "#F6EDDE",
      "composer.composerSurface": "#1D1712",
      "composer.composerRadius": 8,
      "context_pane.contextSurface": "#171209",
      "profile_card.profileCardSurface": "#1D1712",
      "profile_card.profileCardRadius": 8,
    },
    inherit: ["channel_node.titleFontFamily", "domain_mast.mastIdentityFontFamily"],
  }),

  // 9 — Meridian. A dim slate mid-luminance system for people who find
  // near-black crushing and white glaring, with a mint accent.
  buildPreset({
    presetKey: "switchboard.preset.meridian.v1",
    labelKey: "switchboard.preset.meridian.label",
    descriptionKey: "switchboard.preset.meridian.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#1B2027"),
      "verse_shell.shellSunkenSurface": "#151A20",
      "domain_mast.mastSurface": solidPaint("#222831"),
      "domain_mast.mastIdentityFontFamily": "ibmPlexSans",
      "domain_mast.mastIdentityColor": "#F0F4F8",
      "floor.floorSurface": solidPaint("#222831"),
      "floor.floorHairline": "#3B434F",
      "floor.roomHeadingColor": "#AAB6C4",
      "channel_node.nodeBackground": "#2B323C",
      "channel_node.nodeBorderColor": "#414A56",
      "channel_node.nodeElevation": "lifted",
      "channel_node.nodeRadius": 10,
      "channel_node.nodeSelectedEdge": "#7FD1B9",
      "channel_node.nodeSelectedSurface": solidPaint("#33414A"),
      "channel_node.titleColor": "#F0F4F8",
      "channel_node.titleFontFamily": "ibmPlexSans",
      "channel_node.titleWeight": 600,
      "channel_node.topicColor": "#A7B3C1",
      "channel_node.unreadAccent": "#7FD1B9",
      "stage.stageSurface": solidPaint("#1E242B"),
      "stage.stageMastSurface": solidPaint("#252C35"),
      "stage.messageBodyColor": "#C3CCD8",
      "stage.messageAuthorColor": "#F0F4F8",
      "composer.composerSurface": "#2B323C",
      "composer.composerRadius": 12,
      "context_pane.contextSurface": "#252C35",
      "profile_card.profileCardSurface": "#2B323C",
      "profile_card.profileCardRadius": 10,
    },
    inherit: ["channel_node.titleSize"],
  }),

  // 10 — Kiosk. Utilitarian maximum-legibility dark: squared corners, heavy
  // borders, larger heavier titles, amber accent, and no shadow language.
  // Intended for shared screens and low-vision readers.
  buildPreset({
    presetKey: "switchboard.preset.kiosk.v1",
    labelKey: "switchboard.preset.kiosk.label",
    descriptionKey: "switchboard.preset.kiosk.description",
    set: {
      "verse_shell.shellBackground": solidPaint("#0C0C0C"),
      "verse_shell.shellSunkenSurface": "#000000",
      "domain_mast.mastSurface": solidPaint("#1A1A1A"),
      "domain_mast.mastIdentityFontFamily": "inter",
      "domain_mast.mastIdentityColor": "#FFFFFF",
      "floor.floorSurface": solidPaint("#141414"),
      "floor.floorHairline": "#4D4D4D",
      "floor.roomHeadingColor": "#C9C9C9",
      "channel_node.nodeBackground": "#242424",
      "channel_node.nodeBorderColor": "#5A5A5A",
      "channel_node.nodeElevation": "flat",
      "channel_node.nodeRadius": 0,
      "channel_node.nodeSelectedEdge": "#FFB020",
      "channel_node.nodeSelectedSurface": solidPaint("#3A2E10"),
      "channel_node.titleColor": "#FFFFFF",
      "channel_node.titleFontFamily": "inter",
      "channel_node.titleSize": 15,
      "channel_node.titleWeight": 700,
      "channel_node.topicColor": "#C4C4C4",
      "channel_node.unreadAccent": "#FFB020",
      "stage.stageSurface": solidPaint("#141414"),
      "stage.stageMastSurface": solidPaint("#1F1F1F"),
      "stage.messageBodyColor": "#DCDCDC",
      "stage.messageAuthorColor": "#FFFFFF",
      "composer.composerSurface": "#242424",
      "composer.composerRadius": 0,
      "context_pane.contextSurface": "#1F1F1F",
      "profile_card.profileCardSurface": "#242424",
      "profile_card.profileCardRadius": 0,
    },
    inherit: [],
  }),
]);

export const SWITCHBOARD_PRESET_KEYS = Object.freeze(
  SWITCHBOARD_PRESETS.map((preset) => preset.presetKey),
);

export function getSwitchboardPreset(presetKey) {
  return SWITCHBOARD_PRESETS.find((preset) => preset.presetKey === presetKey) || null;
}

// Resolves every declared coordinate for one preset, in the DS-R1 precedence
// order the future Studio will use: explicit preset value, then recipe base.
// A `null` preset yields the canonical base itself — the reference row.
export function resolveSwitchboardPresentation(preset) {
  const resolved = {};
  for (const [surfaceKey, properties] of Object.entries(SWITCHBOARD_SURFACE_PROPERTIES)) {
    resolved[surfaceKey] = {};
    for (const propertyKey of properties) {
      const entry = preset?.entries.find((candidate) =>
        candidate.surfaceKey === surfaceKey && candidate.propertyKey === propertyKey);
      resolved[surfaceKey][propertyKey] = entry
        ? entry.value
        : SWITCHBOARD_CANONICAL_BASE[surfaceKey][propertyKey];
    }
  }
  return resolved;
}

// Resolves a preset coordinate the way the future Studio will read it:
// explicit preset value first, canonical base second. Used by tests and by the
// deterministic preview projection. It never writes anything.
export function resolveSwitchboardPresetValue(preset, surfaceKey, propertyKey) {
  const entry = preset?.entries.find((candidate) =>
    candidate.surfaceKey === surfaceKey && candidate.propertyKey === propertyKey);
  if (entry) return { value: entry.value, source: "preset" };
  return {
    value: SWITCHBOARD_CANONICAL_BASE[surfaceKey]?.[propertyKey],
    source: "recipe_base",
  };
}
