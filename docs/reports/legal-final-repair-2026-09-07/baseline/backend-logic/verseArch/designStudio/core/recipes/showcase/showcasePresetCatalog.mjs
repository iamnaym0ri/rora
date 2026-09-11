import {
  SHOWCASE_HEADING_FONT_KEYS,
  SHOWCASE_UI_FONT_KEYS,
} from "./showcaseTokenProjection.mjs";

export { SHOWCASE_HEADING_FONT_KEYS, SHOWCASE_UI_FONT_KEYS };

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export const SHOWCASE_RECIPE_SWATCHES = Object.freeze([
  "#0D0D10", "#111115", "#17171C", "#ECEBE6", "#FFFFFF", "#000000",
  "#F2E9D7", "#241E16", "#541719", "#162B55", "#1C3527", "#3A2D4E",
]);

export const SHOWCASE_SURFACE_PROPERTIES = Object.freeze({
  showcase_shell: Object.freeze(["interfaceFontFamily"]),
  home_rail: Object.freeze(["railBackground", "railTitleFontFamily"]),
  rail_sections: Object.freeze(["sectionBackground", "sectionTitleColor", "sectionTitleFontFamily"]),
  wall_canvas: Object.freeze(["wallBackground"]),
  verse_identity: Object.freeze(["verseTitleColor", "verseTitleFontFamily"]),
  works_heading: Object.freeze(["worksTitleColor", "worksTitleFontFamily"]),
  featuring_heading: Object.freeze(["featuringTitleColor", "featuringTitleFontFamily"]),
});

export const SHOWCASE_THEME_COORDINATES = Object.freeze(
  Object.entries(SHOWCASE_SURFACE_PROPERTIES)
    .flatMap(([surfaceKey, properties]) => properties.map((propertyKey) => `${surfaceKey}.${propertyKey}`))
    .sort(),
);

export const SHOWCASE_CANONICAL_BASE = deepFreeze({
  showcase_shell: { interfaceFontFamily: "inter" },
  home_rail: { railBackground: "#111115", railTitleFontFamily: "cormorantGaramond" },
  rail_sections: {
    sectionBackground: "#17171C",
    sectionTitleColor: "#ECEBE6",
    sectionTitleFontFamily: "ibmPlexSans",
  },
  wall_canvas: { wallBackground: "#0D0D10" },
  verse_identity: { verseTitleColor: "#ECEBE6", verseTitleFontFamily: "cormorantGaramond" },
  works_heading: { worksTitleColor: "#ECEBE6", worksTitleFontFamily: "cormorantGaramond" },
  featuring_heading: { featuringTitleColor: "#ECEBE6", featuringTitleFontFamily: "cormorantGaramond" },
});

function split(coordinate) {
  const at = coordinate.indexOf(".");
  return { surfaceKey: coordinate.slice(0, at), propertyKey: coordinate.slice(at + 1) };
}

function buildPreset(presetKey, labelKey, descriptionKey, set) {
  const entries = Object.entries(set).map(([coordinate, value]) => ({ ...split(coordinate), value }))
    .sort((a, b) => `${a.surfaceKey}.${a.propertyKey}`.localeCompare(`${b.surfaceKey}.${b.propertyKey}`));
  const accounted = entries.map(({ surfaceKey, propertyKey }) => `${surfaceKey}.${propertyKey}`).sort();
  if (JSON.stringify(accounted) !== JSON.stringify(SHOWCASE_THEME_COORDINATES)) {
    throw new Error(`Showcase preset ${presetKey} must state every Showcase appearance choice.`);
  }
  for (const entry of entries) {
    if (entry.propertyKey === "interfaceFontFamily" && !SHOWCASE_UI_FONT_KEYS.includes(entry.value)) {
      throw new Error(`Showcase preset ${presetKey} uses an unapproved interface font.`);
    }
    if (entry.propertyKey.endsWith("FontFamily") && entry.propertyKey !== "interfaceFontFamily"
      && !SHOWCASE_HEADING_FONT_KEYS.includes(entry.value)) {
      throw new Error(`Showcase preset ${presetKey} uses an unapproved heading font.`);
    }
  }
  return deepFreeze({
    presetKey,
    version: "1.0.0",
    status: "frozen",
    labelKey,
    descriptionKey,
    kind: "verse_theme",
    surfaceCompatibility: Object.keys(SHOWCASE_SURFACE_PROPERTIES).sort(),
    allowedScopes: [{ kind: "verse" }],
    entries,
    inheritance: { inherited: [], excluded: [] },
    compatibility: { introducedIn: "1.1.0" },
  });
}

function values({ ui, rail, section, wall, ink, railTitle, sectionTitle, verse, works, featuring }) {
  return {
    "showcase_shell.interfaceFontFamily": ui,
    "home_rail.railBackground": rail,
    "home_rail.railTitleFontFamily": railTitle,
    "rail_sections.sectionBackground": section,
    "rail_sections.sectionTitleColor": ink,
    "rail_sections.sectionTitleFontFamily": sectionTitle,
    "wall_canvas.wallBackground": wall,
    "verse_identity.verseTitleColor": ink,
    "verse_identity.verseTitleFontFamily": verse,
    "works_heading.worksTitleColor": ink,
    "works_heading.worksTitleFontFamily": works,
    "featuring_heading.featuringTitleColor": ink,
    "featuring_heading.featuringTitleFontFamily": featuring,
  };
}

export const SHOWCASE_PRESETS = Object.freeze([
  buildPreset("showcase.preset.nocturneGallery.v1", "showcase.preset.nocturneGallery.label", "showcase.preset.nocturneGallery.description", values({
    ui: "inter", rail: "#101014", section: "#1A1A22", wall: "#09090C", ink: "#F2F0E8",
    railTitle: "cormorantGaramond", sectionTitle: "ibmPlexSans", verse: "cormorantGaramond", works: "cormorantGaramond", featuring: "spectral",
  })),
  buildPreset("showcase.preset.whiteCube.v1", "showcase.preset.whiteCube.label", "showcase.preset.whiteCube.description", values({
    ui: "archivo", rail: "#F3F5F7", section: "#FFFFFF", wall: "#EAEEF2", ink: "#17191D",
    railTitle: "spaceGrotesk", sectionTitle: "archivo", verse: "spaceGrotesk", works: "archivo", featuring: "ibmPlexSans",
  })),
  buildPreset("showcase.preset.vermilionSalon.v1", "showcase.preset.vermilionSalon.label", "showcase.preset.vermilionSalon.description", values({
    ui: "montserrat", rail: "#3B1012", section: "#541719", wall: "#23090B", ink: "#FFF4ED",
    railTitle: "spectral", sectionTitle: "montserrat", verse: "spectral", works: "newsreader", featuring: "cormorantGaramond",
  })),
  buildPreset("showcase.preset.cobaltRoom.v1", "showcase.preset.cobaltRoom.label", "showcase.preset.cobaltRoom.description", values({
    ui: "ibmPlexSans", rail: "#101C38", section: "#162B55", wall: "#091225", ink: "#F2F6FF",
    railTitle: "spaceGrotesk", sectionTitle: "ibmPlexSans", verse: "spaceGrotesk", works: "montserrat", featuring: "newsreader",
  })),
  buildPreset("showcase.preset.paperArchive.v1", "showcase.preset.paperArchive.label", "showcase.preset.paperArchive.description", values({
    ui: "ibmPlexSans", rail: "#E9DFC9", section: "#F7F0E2", wall: "#F2E9D7", ink: "#241E16",
    railTitle: "newsreader", sectionTitle: "spectral", verse: "newsreader", works: "spectral", featuring: "cormorantGaramond",
  })),
  buildPreset("showcase.preset.mossAtelier.v1", "showcase.preset.mossAtelier.label", "showcase.preset.mossAtelier.description", values({
    ui: "archivo", rail: "#14251C", section: "#1C3527", wall: "#0C1811", ink: "#EDF6EE",
    railTitle: "spectral", sectionTitle: "archivo", verse: "spectral", works: "newsreader", featuring: "spaceGrotesk",
  })),
  buildPreset("showcase.preset.inkMonochrome.v1", "showcase.preset.inkMonochrome.label", "showcase.preset.inkMonochrome.description", values({
    ui: "spaceGrotesk", rail: "#090909", section: "#161616", wall: "#000000", ink: "#FFFFFF",
    railTitle: "spaceGrotesk", sectionTitle: "spaceGrotesk", verse: "spaceGrotesk", works: "spaceGrotesk", featuring: "spaceGrotesk",
  })),
  buildPreset("showcase.preset.lilacExhibition.v1", "showcase.preset.lilacExhibition.label", "showcase.preset.lilacExhibition.description", values({
    ui: "montserrat", rail: "#2A2138", section: "#3A2D4E", wall: "#181220", ink: "#F8F0FF",
    railTitle: "cormorantGaramond", sectionTitle: "montserrat", verse: "cormorantGaramond", works: "spectral", featuring: "newsreader",
  })),
]);
