// Reader Shape Contract successor preset catalog.
//
// The frozen v1 catalog remains byte-for-byte unchanged. This successor adds
// exactly one owner coordinate: the discussion bed. Every existing preset
// keeps its prior entries/inheritance decisions and explicitly accounts for
// the new coordinate.

import {
  READER_CANONICAL_BASE,
  READER_DISPLAY_FONT_KEYS,
  READER_DISPLAY_NAME_SCALE_BOUNDS,
  READER_IDENTITY_FONT_KEYS,
  READER_PAINT_COORDINATES,
  READER_PAINT_STOP_BOUNDS,
  READER_PRESETS,
  READER_SURFACE_PROPERTIES,
  READER_UI_FONT_KEYS,
  solidPaint,
  twoStopPaint,
} from "./readerPresetCatalog.mjs";

export {
  READER_DISPLAY_FONT_KEYS,
  READER_DISPLAY_NAME_SCALE_BOUNDS,
  READER_IDENTITY_FONT_KEYS,
  READER_PAINT_COORDINATES,
  READER_PAINT_STOP_BOUNDS,
  READER_UI_FONT_KEYS,
  solidPaint,
  twoStopPaint,
};

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

export const READER_SURFACE_PROPERTIES_V2 = deepFreeze({
  ...structuredClone(READER_SURFACE_PROPERTIES),
  discussion: ["discussionBackground"],
});

export const READER_THEME_COORDINATES_V2 = Object.freeze(
  Object.entries(READER_SURFACE_PROPERTIES_V2)
    .flatMap(([surfaceKey, properties]) =>
      properties.map((propertyKey) => `${surfaceKey}.${propertyKey}`))
    .sort(),
);

export const READER_PRESET_SURFACES_V2 = Object.freeze(
  Object.keys(READER_SURFACE_PROPERTIES_V2).sort(),
);

export const READER_CANONICAL_BASE_V2 = deepFreeze({
  ...structuredClone(READER_CANONICAL_BASE),
  discussion: { discussionBackground: "#100E0C" },
});

function discussionBedForPreset(preset) {
  return preset.entries.find((entry) =>
    entry.surfaceKey === "topic_rail" && entry.propertyKey === "railBackground")?.value
    || READER_CANONICAL_BASE_V2.discussion.discussionBackground;
}

function successorPreset(preset) {
  const next = structuredClone(preset);
  next.surfaceCompatibility = [...new Set([
    ...next.surfaceCompatibility,
    "discussion",
  ])].sort();
  next.entries.push({
    surfaceKey: "discussion",
    propertyKey: "discussionBackground",
    value: discussionBedForPreset(preset),
  });
  next.entries.sort((left, right) =>
    `${left.surfaceKey}:${left.propertyKey}`.localeCompare(
      `${right.surfaceKey}:${right.propertyKey}`,
    ));

  const accounted = [
    ...next.entries,
    ...next.inheritance.inherited,
    ...next.inheritance.excluded,
  ].map((entry) => `${entry.surfaceKey}.${entry.propertyKey}`).sort();
  if (
    accounted.length !== READER_THEME_COORDINATES_V2.length
    || accounted.some((coordinate, index) =>
      coordinate !== READER_THEME_COORDINATES_V2[index])
  ) {
    throw new Error(`Reader successor preset ${preset.presetKey} has incomplete accounting.`);
  }
  return deepFreeze(next);
}

export const READER_PRESETS_V2 = Object.freeze(READER_PRESETS.map(successorPreset));
export const READER_PRESET_KEYS_V2 = Object.freeze(
  READER_PRESETS_V2.map((preset) => preset.presetKey),
);

export function getReaderPresetV2(presetKey) {
  return READER_PRESETS_V2.find((preset) => preset.presetKey === presetKey) || null;
}

export function resolveReaderPresentationV2(preset) {
  const resolved = {};
  for (const [surfaceKey, properties] of Object.entries(READER_SURFACE_PROPERTIES_V2)) {
    resolved[surfaceKey] = {};
    for (const propertyKey of properties) {
      const entry = preset?.entries.find((candidate) =>
        candidate.surfaceKey === surfaceKey && candidate.propertyKey === propertyKey);
      resolved[surfaceKey][propertyKey] = entry
        ? entry.value
        : READER_CANONICAL_BASE_V2[surfaceKey][propertyKey];
    }
  }
  return resolved;
}
