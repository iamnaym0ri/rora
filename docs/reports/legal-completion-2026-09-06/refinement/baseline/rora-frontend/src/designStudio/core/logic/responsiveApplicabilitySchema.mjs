// Variant Layer — Design Studio DS-R5 — responsive applicability.
//
// This is the smallest strict successor region added by Shape Contract schema
// `1.3.0`. It exists for one reason: schema 1.2.0 can declare that a property is
// mutable, but it has no normative place to say *where* that property applies.
// A recipe whose desktop composition and compact composition genuinely differ
// therefore had to hide inapplicable values in CSS while the contract kept
// claiming they applied everywhere — which is exactly the lie DS-R5 forbids.
//
// Hard boundaries:
//   - the region constrains ONLY already-declared, already-mutable visual
//     properties; it can never widen bounds, scopes, or vocabularies;
//   - it contains no media query, breakpoint number, selector, CSS, class name,
//     module path, URL, or client path. A presentation class is a stable key,
//     and the mapping from that key to a real layout rule is recipe-owned
//     renderer knowledge, named here only by `authorityKey`;
//   - every declared property is listed exactly ONCE. Omission can never
//     silently mean "applies everywhere";
//   - a preview frame belongs to exactly one class, so a frame can never
//     resolve two ways;
//   - unknown class / frame / surface / property fails closed.
//
// `contrastPairs` exists because a single `accessibility.contrastAgainst` can
// only name one background. A foreground that reads on one bed when wide and a
// different bed when compact needs both pairs stated, per class, or one of the
// two responsive classes ships unvalidated.
//
// Every field is normative and participates in the Shape Contract hash.

import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import {
  assertArray,
  assertExactKeys,
  assertFiniteNumber,
  assertStableKey,
  uniqueBy,
  utf8Compare,
} from "./schemaUtilities.mjs";

export const RESPONSIVE_APPLICABILITY_CAPABILITY_VERSION = "1.1.0";

export const RESPONSIVE_APPLICABILITY_LIMITS = Object.freeze({
  maxClasses: 8,
  maxFramesPerClass: 16,
  maxProperties: 256,
  maxClassKeysPerProperty: 8,
  maxContrastPairs: 64,
});

const CODE = PRESENTATION_DIAGNOSTIC_CODES.INVALID_RESPONSIVE_APPLICABILITY;

function coordinateKey(entry) {
  return `${entry.surfaceKey}:${entry.propertyKey}`;
}

function parseCoordinate(input, path, { propertyMap }) {
  assertExactKeys(input, {
    required: ["surfaceKey", "propertyKey"],
    path,
    code: CODE,
  });
  const surfaceKey = assertStableKey(input.surfaceKey, `${path}/surfaceKey`, { code: CODE });
  const propertyKey = assertStableKey(input.propertyKey, `${path}/propertyKey`, { code: CODE });
  if (!propertyMap.has(`${surfaceKey}:${propertyKey}`)) {
    failPresentation(CODE, { path });
  }
  return { surfaceKey, propertyKey };
}

function parseClass(input, path) {
  assertExactKeys(input, {
    required: ["classKey", "frames"],
    path,
    code: CODE,
  });
  assertArray(input.frames, `${path}/frames`, {
    min: 1,
    max: RESPONSIVE_APPLICABILITY_LIMITS.maxFramesPerClass,
    code: CODE,
  });
  const frames = input.frames
    .map((frame, index) => assertStableKey(frame, `${path}/frames/${index}`, { code: CODE }))
    .sort(utf8Compare);
  uniqueBy(frames, (frame) => frame, `${path}/frames`, CODE);
  return {
    classKey: assertStableKey(input.classKey, `${path}/classKey`, { code: CODE }),
    frames,
  };
}

function parsePropertyApplicability(input, path, { propertyMap, classKeys }) {
  assertExactKeys(input, {
    required: ["surfaceKey", "propertyKey", "classKeys"],
    path,
    code: CODE,
  });
  const coordinate = parseCoordinate(
    { surfaceKey: input.surfaceKey, propertyKey: input.propertyKey },
    path,
    { propertyMap },
  );
  assertArray(input.classKeys, `${path}/classKeys`, {
    min: 1,
    max: RESPONSIVE_APPLICABILITY_LIMITS.maxClassKeysPerProperty,
    code: CODE,
  });
  const declared = input.classKeys
    .map((key, index) => assertStableKey(key, `${path}/classKeys/${index}`, { code: CODE }))
    .sort(utf8Compare);
  uniqueBy(declared, (key) => key, `${path}/classKeys`, CODE);
  if (declared.some((key) => !classKeys.has(key))) {
    failPresentation(CODE, { path: `${path}/classKeys` });
  }
  return { ...coordinate, classKeys: declared };
}

function parseContrastPair(input, path, { propertyMap, classKeys }) {
  assertExactKeys(input, {
    required: ["classKey", "foreground", "background", "minimumContrastRatio"],
    path,
    code: CODE,
  });
  const classKey = assertStableKey(input.classKey, `${path}/classKey`, { code: CODE });
  if (!classKeys.has(classKey)) failPresentation(CODE, { path: `${path}/classKey` });
  const foreground = parseCoordinate(input.foreground, `${path}/foreground`, { propertyMap });
  const background = parseCoordinate(input.background, `${path}/background`, { propertyMap });
  // The foreground of a contrast pair must stay a single colour; the background
  // may be a colour or a bounded paint, judged by the whole-field lower bound.
  if (propertyMap.get(coordinateKey(foreground)).valueSchema.kind !== "color") {
    failPresentation(CODE, { path: `${path}/foreground` });
  }
  const backgroundKind = propertyMap.get(coordinateKey(background)).valueSchema.kind;
  if (backgroundKind !== "color" && backgroundKind !== "paint") {
    failPresentation(CODE, { path: `${path}/background` });
  }
  if (coordinateKey(foreground) === coordinateKey(background)) {
    failPresentation(CODE, { path });
  }
  return {
    classKey,
    foreground,
    background,
    minimumContrastRatio: assertFiniteNumber(
      input.minimumContrastRatio,
      `${path}/minimumContrastRatio`,
      { min: 1, max: 21, code: CODE },
    ),
  };
}

function contrastPairKey(pair) {
  return `${pair.classKey}:${coordinateKey(pair.foreground)}->${coordinateKey(pair.background)}`;
}

/**
 * @param {object} input raw `presentation.responsiveApplicability`
 * @param {object} context `{ surfaces, crossSurfaceDependencyAllowlist }`, already normalized
 */
export function parseResponsiveApplicability(
  input,
  { surfaces, crossSurfaceDependencyAllowlist = [] } = {},
  path = "$",
) {
  assertExactKeys(input, {
    required: ["authorityKey", "classes", "properties"],
    optional: ["contrastPairs"],
    path,
    code: CODE,
  });
  const authorityKey = assertStableKey(input.authorityKey, `${path}/authorityKey`, { code: CODE });

  assertArray(input.classes, `${path}/classes`, {
    min: 1,
    max: RESPONSIVE_APPLICABILITY_LIMITS.maxClasses,
    code: CODE,
  });
  const classes = input.classes
    .map((entry, index) => parseClass(entry, `${path}/classes/${index}`))
    .sort((left, right) => utf8Compare(left.classKey, right.classKey));
  uniqueBy(classes, (entry) => entry.classKey, `${path}/classes`, CODE);
  // A preview frame that belonged to two classes would resolve two ways.
  const seenFrames = new Set();
  for (const entry of classes) {
    for (const frame of entry.frames) {
      if (seenFrames.has(frame)) failPresentation(CODE, { path: `${path}/classes` });
      seenFrames.add(frame);
    }
  }
  const classKeys = new Set(classes.map((entry) => entry.classKey));

  const propertyMap = new Map();
  for (const surface of surfaces) {
    for (const property of surface.properties) {
      propertyMap.set(`${surface.surfaceKey}:${property.propertyKey}`, property);
    }
  }

  assertArray(input.properties, `${path}/properties`, {
    min: 1,
    max: RESPONSIVE_APPLICABILITY_LIMITS.maxProperties,
    code: CODE,
  });
  const properties = input.properties
    .map((entry, index) =>
      parsePropertyApplicability(entry, `${path}/properties/${index}`, { propertyMap, classKeys }))
    .sort((left, right) => utf8Compare(coordinateKey(left), coordinateKey(right)));
  uniqueBy(properties, coordinateKey, `${path}/properties`, CODE);
  // Complete accounting: omission can never mean "applies everywhere".
  if (properties.length !== propertyMap.size) {
    failPresentation(CODE, { path: `${path}/properties` });
  }

  const rawPairs = input.contrastPairs === undefined ? [] : input.contrastPairs;
  assertArray(rawPairs, `${path}/contrastPairs`, {
    max: RESPONSIVE_APPLICABILITY_LIMITS.maxContrastPairs,
    code: CODE,
  });
  const contrastPairs = rawPairs
    .map((entry, index) =>
      parseContrastPair(entry, `${path}/contrastPairs/${index}`, { propertyMap, classKeys }))
    .sort((left, right) => utf8Compare(contrastPairKey(left), contrastPairKey(right)));
  uniqueBy(contrastPairs, contrastPairKey, `${path}/contrastPairs`, CODE);

  // A cross-surface responsive pair is held to the same sanctioned-edge rule as
  // an ordinary cross-surface accessibility dependency.
  const sanctioned = new Set(crossSurfaceDependencyAllowlist.map((entry) =>
    `${entry.fromSurfaceKey}:${entry.fromPropertyKey}->${entry.toSurfaceKey}:${entry.toPropertyKey}`));
  const applicability = new Map(properties.map((entry) => [coordinateKey(entry), entry.classKeys]));
  for (const pair of contrastPairs) {
    const from = coordinateKey(pair.foreground);
    const to = coordinateKey(pair.background);
    if (
      pair.foreground.surfaceKey !== pair.background.surfaceKey
      && !sanctioned.has(`${from}->${to}`)
    ) {
      failPresentation(CODE, { path: `${path}/contrastPairs` });
    }
    // Both ends must actually be live in the class the pair judges, or the pair
    // certifies a composition that can never render.
    if (
      !applicability.get(from).includes(pair.classKey)
      || !applicability.get(to).includes(pair.classKey)
    ) {
      failPresentation(CODE, { path: `${path}/contrastPairs` });
    }
  }

  return {
    authorityKey,
    classes,
    properties,
    ...(input.contrastPairs === undefined ? {} : { contrastPairs }),
  };
}

// ── Read models ─────────────────────────────────────────────────────────────

export function responsiveApplicabilityOf(contract) {
  return contract?.presentation?.responsiveApplicability || null;
}

export function presentationClassForFrame(contract, frameKey) {
  const region = responsiveApplicabilityOf(contract);
  if (!region || typeof frameKey !== "string") return null;
  const match = region.classes.find((entry) => entry.frames.includes(frameKey));
  return match ? match.classKey : null;
}

/**
 * Whether one declared property applies in one presentation class.
 *
 * A contract that declares no applicability region has no responsive
 * constraint at all, so every property applies everywhere — that is the exact
 * 1.0.0–1.2.0 behaviour and it stays byte-for-byte unchanged.
 */
export function propertyAppliesInClass(contract, surfaceKey, propertyKey, classKey) {
  const region = responsiveApplicabilityOf(contract);
  if (!region) return true;
  if (typeof classKey !== "string") return true;
  const entry = region.properties.find((candidate) =>
    candidate.surfaceKey === surfaceKey && candidate.propertyKey === propertyKey);
  // Unknown coordinates fail closed: the parser guarantees complete accounting,
  // so a miss here means the caller asked about something undeclared.
  return entry ? entry.classKeys.includes(classKey) : false;
}

export function propertyAppliesInFrame(contract, surfaceKey, propertyKey, frameKey) {
  const region = responsiveApplicabilityOf(contract);
  if (!region) return true;
  const classKey = presentationClassForFrame(contract, frameKey);
  // An unmapped frame is not a licence to apply everything.
  if (classKey === null) return false;
  return propertyAppliesInClass(contract, surfaceKey, propertyKey, classKey);
}

export function contrastPairsForSurface(contract, surfaceKey) {
  const region = responsiveApplicabilityOf(contract);
  if (!region || !Array.isArray(region.contrastPairs)) return [];
  return region.contrastPairs.filter((pair) => pair.foreground.surfaceKey === surfaceKey);
}
