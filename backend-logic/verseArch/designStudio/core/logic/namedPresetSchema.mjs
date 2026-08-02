// Variant Layer — Design Studio DS-RP — recipe-owned named presets.
//
// This is the smallest strict successor region added by Shape Contract schema
// `1.1.0`. It exists for one reason: DS-R1 `1.0.0` can validate several
// independent property changes together, but it has no normative place to
// prove that a *named group of values* is recipe-owned, reviewed, versioned,
// surface-compatible, and bound into the contract hash. DS-R2 therefore
// returned `preset_schema_unavailable` for every compound preset.
//
// Hard boundaries preserved from DS-R1:
//   - a preset is only ever an ordered set of already-declared, independently
//     mutable property coordinates plus values that pass that property's own
//     value schema; it never widens bounds, scopes, or enum vocabularies;
//   - a preset carries no concrete Verse/room/channel/member ID — the Studio
//     supplies an authority-validated target at expansion time;
//   - a preset carries no CSS, HTML, JavaScript, selector, URL, module path,
//     callback, or free text: every human-facing string is a stable key;
//   - reset stays deletion; a preset never copies inherited fallback values.
//
// Normative-field rule (documented, tested): EVERY descriptor field, including
// `labelKey` and `descriptionKey`, is normative and participates in the Shape
// Contract hash. There is no non-normative preset field. Renaming a label is a
// reviewed contract change, not a cosmetic edit.

import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import { allowedScopeKey, parseAllowedScope } from "./scopeSchema.mjs";
import {
  assertArray,
  assertExactKeys,
  assertSemver,
  assertStableKey,
  uniqueBy,
  utf8Compare,
} from "./schemaUtilities.mjs";
import { parseValueForSchema } from "./valueSchema.mjs";

export const NAMED_PRESET_CAPABILITY_VERSION = "1.1.0";
export const NAMED_PRESET_KINDS = Object.freeze(["verse_theme", "surface_preset"]);
export const NAMED_PRESET_STATUSES = Object.freeze(["draft", "frozen", "deprecated"]);

// A Verse theme coordinates approved properties across several declared
// semantic surfaces. V1.1 deliberately gives it no group/entity coordinate:
// there is no reviewed cross-surface group precedence model, so the ambiguous
// shape is rejected instead of invented.
const VERSE_THEME_SCOPE_KINDS = Object.freeze(["verse", "surface"]);

export const NAMED_PRESET_LIMITS = Object.freeze({
  maxPresets: 64,
  maxEntries: 128,
  maxInherited: 256,
  maxExcluded: 128,
  maxSurfaces: 32,
  maxScopes: 8,
});

function coordinateKey(entry) {
  return `${entry.surfaceKey}:${entry.propertyKey}`;
}

function compareCoordinates(left, right) {
  return utf8Compare(coordinateKey(left), coordinateKey(right));
}

// A property is theme-eligible for a preset when the preset can legally carry
// it: declared on a compatible surface, still mutable after creation, and
// reachable at every scope the preset declares.
function isThemeEligible(property, presetScopeKeys) {
  if (property.availability.postCreation !== "available") return false;
  const propertyScopeKeys = new Set(property.allowedScopes.map(allowedScopeKey));
  return presetScopeKeys.every((key) => propertyScopeKeys.has(key));
}

function parseCoordinate(input, path, { surfaceMap, compatibleSurfaces, code }) {
  assertExactKeys(input, {
    required: ["surfaceKey", "propertyKey"],
    path,
    code,
  });
  const surfaceKey = assertStableKey(input.surfaceKey, `${path}/surfaceKey`, { code });
  if (!compatibleSurfaces.has(surfaceKey)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SURFACE, {
      path: `${path}/surfaceKey`,
    });
  }
  const propertyKey = assertStableKey(input.propertyKey, `${path}/propertyKey`, { code });
  const property = surfaceMap.get(surfaceKey)?.properties
    .find((entry) => entry.propertyKey === propertyKey);
  if (!property) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_PROPERTY, {
      path: `${path}/propertyKey`,
    });
  }
  return { surfaceKey, propertyKey, property };
}

function parseEntry(input, path, context) {
  assertExactKeys(input, {
    required: ["surfaceKey", "propertyKey", "value"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const { surfaceKey, propertyKey, property } = parseCoordinate(
    { surfaceKey: input.surfaceKey, propertyKey: input.propertyKey },
    path,
    { ...context, code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET },
  );
  // Every declared scope of the preset must be independently permitted by the
  // property itself. The preset can never reach a scope the property refuses.
  const propertyScopeKeys = new Set(property.allowedScopes.map(allowedScopeKey));
  if (!context.presetScopeKeys.every((key) => propertyScopeKeys.has(key))) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SCOPE, {
      path: `${path}/propertyKey`,
    });
  }
  if (property.availability.postCreation !== "available") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET, {
      path: `${path}/propertyKey`,
    });
  }
  return {
    surfaceKey,
    propertyKey,
    value: parseValueForSchema(input.value, property.valueSchema, `${path}/value`),
  };
}

function parseInheritEntry(input, path, context) {
  const { surfaceKey, propertyKey } = parseCoordinate(input, path, {
    ...context,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  return { surfaceKey, propertyKey };
}

function parseExcludeEntry(input, path, context) {
  assertExactKeys(input, {
    required: ["surfaceKey", "propertyKey", "reasonKey"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const { surfaceKey, propertyKey } = parseCoordinate(
    { surfaceKey: input.surfaceKey, propertyKey: input.propertyKey },
    path,
    { ...context, code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET },
  );
  return {
    surfaceKey,
    propertyKey,
    reasonKey: assertStableKey(input.reasonKey, `${path}/reasonKey`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
    }),
  };
}

function parseNamedPreset(input, path, { surfaces, surfaceMap }) {
  assertExactKeys(input, {
    required: [
      "presetKey",
      "version",
      "status",
      "labelKey",
      "descriptionKey",
      "kind",
      "surfaceCompatibility",
      "allowedScopes",
      "entries",
      "inheritance",
      "compatibility",
    ],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const presetKey = assertStableKey(input.presetKey, `${path}/presetKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  if (!NAMED_PRESET_KINDS.includes(input.kind)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET, {
      path: `${path}/kind`,
    });
  }
  if (!NAMED_PRESET_STATUSES.includes(input.status)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET, {
      path: `${path}/status`,
    });
  }

  assertArray(input.surfaceCompatibility, `${path}/surfaceCompatibility`, {
    min: 1,
    max: NAMED_PRESET_LIMITS.maxSurfaces,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const surfaceCompatibility = input.surfaceCompatibility
    .map((key, index) =>
      assertStableKey(key, `${path}/surfaceCompatibility/${index}`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
      }))
    .sort(utf8Compare);
  uniqueBy(
    surfaceCompatibility,
    (key) => key,
    `${path}/surfaceCompatibility`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  );
  for (const surfaceKey of surfaceCompatibility) {
    if (!surfaceMap.has(surfaceKey)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SURFACE, {
        path: `${path}/surfaceCompatibility`,
      });
    }
  }
  if (input.kind === "surface_preset" && surfaceCompatibility.length !== 1) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SURFACE, {
      path: `${path}/surfaceCompatibility`,
    });
  }
  const compatibleSurfaces = new Set(surfaceCompatibility);

  assertArray(input.allowedScopes, `${path}/allowedScopes`, {
    min: 1,
    max: NAMED_PRESET_LIMITS.maxScopes,
    code: PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SCOPE,
  });
  const allowedScopes = input.allowedScopes
    .map((scope, index) => parseAllowedScope(scope, `${path}/allowedScopes/${index}`))
    .sort((a, b) => utf8Compare(allowedScopeKey(a), allowedScopeKey(b)));
  uniqueBy(
    allowedScopes,
    allowedScopeKey,
    `${path}/allowedScopes`,
    PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SCOPE,
  );
  if (
    input.kind === "verse_theme"
    && allowedScopes.some((scope) => !VERSE_THEME_SCOPE_KINDS.includes(scope.kind))
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SCOPE, {
      path: `${path}/allowedScopes`,
    });
  }
  const presetScopeKeys = allowedScopes.map(allowedScopeKey);
  const context = { surfaceMap, compatibleSurfaces, presetScopeKeys };

  assertArray(input.entries, `${path}/entries`, {
    min: 1,
    max: NAMED_PRESET_LIMITS.maxEntries,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const entries = input.entries
    .map((entry, index) => parseEntry(entry, `${path}/entries/${index}`, context))
    .sort(compareCoordinates);
  uniqueBy(
    entries,
    coordinateKey,
    `${path}/entries`,
    PRESENTATION_DIAGNOSTIC_CODES.DUPLICATE_PRESET_COORDINATE,
  );

  assertExactKeys(input.inheritance, {
    required: ["inherited", "excluded"],
    path: `${path}/inheritance`,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  assertArray(input.inheritance.inherited, `${path}/inheritance/inherited`, {
    max: NAMED_PRESET_LIMITS.maxInherited,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const inherited = input.inheritance.inherited
    .map((entry, index) =>
      parseInheritEntry(entry, `${path}/inheritance/inherited/${index}`, context))
    .sort(compareCoordinates);
  assertArray(input.inheritance.excluded, `${path}/inheritance/excluded`, {
    max: NAMED_PRESET_LIMITS.maxExcluded,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const excluded = input.inheritance.excluded
    .map((entry, index) =>
      parseExcludeEntry(entry, `${path}/inheritance/excluded/${index}`, context))
    .sort(compareCoordinates);

  // Complete accounting: every theme-eligible property on every compatible
  // surface is set exactly once, deliberately inherited, or excluded with a
  // reason. Omission can never quietly mean "forgotten".
  const accounted = new Map();
  for (const group of [entries, inherited, excluded]) {
    for (const entry of group) {
      const key = coordinateKey(entry);
      if (accounted.has(key)) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DUPLICATE_PRESET_COORDINATE, {
          path: `${path}/inheritance`,
        });
      }
      accounted.set(key, true);
    }
  }
  for (const surfaceKey of surfaceCompatibility) {
    for (const property of surfaceMap.get(surfaceKey).properties) {
      if (!isThemeEligible(property, presetScopeKeys)) continue;
      if (!accounted.has(`${surfaceKey}:${property.propertyKey}`)) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPLETE_PRESET_ACCOUNTING, {
          path: `${path}/inheritance`,
        });
      }
    }
  }
  // The reverse direction: nothing may be accounted for that the preset could
  // not legally carry (wrong scope reach or no longer mutable).
  for (const entry of [...entries, ...inherited, ...excluded]) {
    const property = surfaceMap.get(entry.surfaceKey).properties
      .find((candidate) => candidate.propertyKey === entry.propertyKey);
    if (!isThemeEligible(property, presetScopeKeys)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PRESET_SCOPE, {
        path: `${path}/inheritance`,
      });
    }
  }

  assertExactKeys(input.compatibility, {
    required: ["introducedIn"],
    optional: ["deprecatedIn"],
    path: `${path}/compatibility`,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const introducedIn = assertSemver(
    input.compatibility.introducedIn,
    `${path}/compatibility/introducedIn`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  );
  const deprecatedIn = input.compatibility.deprecatedIn === undefined
    ? undefined
    : assertSemver(
      input.compatibility.deprecatedIn,
      `${path}/compatibility/deprecatedIn`,
      PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
    );
  if (deprecatedIn !== undefined && input.status !== "deprecated") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET, {
      path: `${path}/compatibility/deprecatedIn`,
    });
  }
  if (input.status === "deprecated" && deprecatedIn === undefined) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET, {
      path: `${path}/compatibility`,
    });
  }

  void surfaces;
  return {
    presetKey,
    version: assertSemver(input.version, `${path}/version`, PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET),
    status: input.status,
    labelKey: assertStableKey(input.labelKey, `${path}/labelKey`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
    }),
    descriptionKey: assertStableKey(input.descriptionKey, `${path}/descriptionKey`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
    }),
    kind: input.kind,
    surfaceCompatibility,
    allowedScopes,
    entries,
    inheritance: { inherited, excluded },
    compatibility: {
      introducedIn,
      ...(deprecatedIn === undefined ? {} : { deprecatedIn }),
    },
  };
}

export function parseNamedPresets(input, { surfaces, capabilityVersion }, path = "$") {
  if (capabilityVersion !== NAMED_PRESET_CAPABILITY_VERSION) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_PRESET_CAPABILITY, { path });
  }
  assertArray(input, path, {
    max: NAMED_PRESET_LIMITS.maxPresets,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  });
  const surfaceMap = new Map(surfaces.map((surface) => [surface.surfaceKey, surface]));
  const presets = input
    .map((preset, index) => parseNamedPreset(preset, `${path}/${index}`, { surfaces, surfaceMap }))
    .sort((a, b) => utf8Compare(a.presetKey, b.presetKey));
  uniqueBy(
    presets,
    (preset) => preset.presetKey,
    path,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_NAMED_PRESET,
  );
  return presets;
}

export function getNamedPreset(contract, presetKey) {
  const presets = contract?.presentation?.namedPresets;
  if (!Array.isArray(presets)) return null;
  return presets.find((preset) => preset.presetKey === presetKey) || null;
}

// Lifecycle is exact and fail-closed. There is no nearest-version or
// first-available fallback: `frozen` is the only production-eligible status,
// `draft` is reachable only under explicit draft/test eligibility, and
// `deprecated` can never be applied again.
export function isNamedPresetEligible(preset, eligibility = "production") {
  if (!preset || preset.status === "deprecated") return false;
  if (preset.status === "frozen") return true;
  return preset.status === "draft" && (eligibility === "draft" || eligibility === "test");
}
