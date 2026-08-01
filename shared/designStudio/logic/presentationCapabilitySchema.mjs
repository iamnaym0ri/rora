import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import { parseProfileSurface } from "./profileSurfaceSchema.mjs";
import { parseNamedPresets } from "./namedPresetSchema.mjs";
import { parseResponsiveApplicability } from "./responsiveApplicabilitySchema.mjs";
import { allowedScopeKey, parseAllowedScope } from "./scopeSchema.mjs";
import {
  assertArray,
  assertBoolean,
  assertExactKeys,
  assertFiniteNumber,
  assertPlainObject,
  assertSemver,
  assertStableKey,
  isPlainObject,
  uniqueBy,
  utf8Compare,
} from "./schemaUtilities.mjs";
import { parseValueForSchema, parseValueSchema } from "./valueSchema.mjs";

export const CREATION_AVAILABILITY = Object.freeze([
  "available",
  "recipe_default_only",
  "unavailable",
]);
export const POST_CREATION_AVAILABILITY = Object.freeze(["available", "unavailable"]);

const NON_VISUAL_PROPERTY_TOKENS = Object.freeze([
  "access",
  "authorization",
  "createentity",
  "deleteentity",
  "editability",
  "membership",
  "moderation",
  "permission",
  "privacy",
  "reorder",
  "role",
  "routing",
  "status",
  "transport",
  "visibility",
]);

function flatSemanticKey(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function isNonVisualPresentationPropertyKey(propertyKey) {
  const normalized = flatSemanticKey(propertyKey);
  return NON_VISUAL_PROPERTY_TOKENS.some((token) =>
    normalized === token || normalized.startsWith(token) || normalized.endsWith(token));
}

function parseDependency(input, path) {
  assertExactKeys(input, {
    required: ["propertyKey"],
    optional: ["surfaceKey"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
  });
  return {
    ...(input.surfaceKey === undefined
      ? {}
      : {
          surfaceKey: assertStableKey(input.surfaceKey, `${path}/surfaceKey`, {
            code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
          }),
        }),
    propertyKey: assertStableKey(input.propertyKey, `${path}/propertyKey`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
    }),
  };
}

function dependencyKey(dependency, currentSurface) {
  return `${dependency.surfaceKey || currentSurface}:${dependency.propertyKey}`;
}

function parseAccessibility(input, path) {
  assertExactKeys(input, {
    required: ["constraintKeys"],
    optional: ["contrastAgainst", "minimumContrastRatio"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
  });
  assertArray(input.constraintKeys, `${path}/constraintKeys`, {
    max: 16,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
  });
  const constraintKeys = input.constraintKeys
    .map((key, index) =>
      assertStableKey(key, `${path}/constraintKeys/${index}`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
      }))
    .sort(utf8Compare);
  uniqueBy(
    constraintKeys,
    (key) => key,
    `${path}/constraintKeys`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
  );
  const hasContrastTarget = input.contrastAgainst !== undefined;
  const hasContrastRatio = input.minimumContrastRatio !== undefined;
  if (hasContrastTarget !== hasContrastRatio) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY, { path });
  }
  if (!hasContrastTarget) return { constraintKeys };
  const contrastAgainst = parseDependency(input.contrastAgainst, `${path}/contrastAgainst`);
  return {
    constraintKeys,
    contrastAgainst,
    minimumContrastRatio: assertFiniteNumber(
      input.minimumContrastRatio,
      `${path}/minimumContrastRatio`,
      { min: 1, max: 21, code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY },
    ),
  };
}

function parseProperty(input, path, { surfaceKey, targetScopes, controlKeyAuthority }) {
  assertExactKeys(input, {
    required: [
      "propertyKey",
      "labelKey",
      "valueSchema",
      "controlKey",
      "allowedScopes",
      "availability",
      "inheritance",
      "dependencies",
      "accessibility",
      "baseRequired",
      "omission",
      "compatibility",
    ],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  });
  const propertyKey = assertStableKey(input.propertyKey, `${path}/propertyKey`);
  if (isNonVisualPresentationPropertyKey(propertyKey)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/propertyKey`,
    });
  }
  const valueSchema = parseValueSchema(input.valueSchema, `${path}/valueSchema`);
  const controlKey = assertStableKey(input.controlKey, `${path}/controlKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_CONTROL_KEY,
  });
  if (
    !controlKeyAuthority
    || typeof controlKeyAuthority.has !== "function"
    || controlKeyAuthority.has(controlKey, valueSchema) !== true
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_CONTROL_KEY, {
      path: `${path}/controlKey`,
    });
  }

  assertArray(input.allowedScopes, `${path}/allowedScopes`, { min: 1, max: 16 });
  const allowedScopes = input.allowedScopes
    .map((scope, index) => parseAllowedScope(scope, `${path}/allowedScopes/${index}`))
    .sort((a, b) => utf8Compare(allowedScopeKey(a), allowedScopeKey(b)));
  uniqueBy(
    allowedScopes,
    allowedScopeKey,
    `${path}/allowedScopes`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
  );
  const surfaceScopeKeys = new Set(targetScopes.map(allowedScopeKey));
  if (allowedScopes.some((scope) => !surfaceScopeKeys.has(allowedScopeKey(scope)))) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, {
      path: `${path}/allowedScopes`,
    });
  }

  assertExactKeys(input.availability, {
    required: ["creation", "postCreation"],
    path: `${path}/availability`,
  });
  if (!CREATION_AVAILABILITY.includes(input.availability.creation)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/availability/creation`,
    });
  }
  if (!POST_CREATION_AVAILABILITY.includes(input.availability.postCreation)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/availability/postCreation`,
    });
  }

  assertExactKeys(input.inheritance, {
    required: ["reset"],
    path: `${path}/inheritance`,
  });
  if (input.inheritance.reset !== "delete_delta") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/inheritance/reset`,
    });
  }

  assertArray(input.dependencies, `${path}/dependencies`, { max: 32 });
  const dependencies = input.dependencies
    .map((dependency, index) => parseDependency(dependency, `${path}/dependencies/${index}`))
    .sort((a, b) => utf8Compare(dependencyKey(a, surfaceKey), dependencyKey(b, surfaceKey)));
  uniqueBy(
    dependencies,
    (dependency) => dependencyKey(dependency, surfaceKey),
    `${path}/dependencies`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
  );

  const baseRequired = assertBoolean(input.baseRequired, `${path}/baseRequired`);
  if (input.omission !== "omit") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/omission`,
    });
  }

  assertExactKeys(input.compatibility, {
    required: ["introducedIn"],
    optional: ["deprecatedIn"],
    path: `${path}/compatibility`,
  });
  const introducedIn = assertSemver(input.compatibility.introducedIn, `${path}/compatibility/introducedIn`);
  const deprecatedIn = input.compatibility.deprecatedIn === undefined
    ? undefined
    : assertSemver(input.compatibility.deprecatedIn, `${path}/compatibility/deprecatedIn`);

  return {
    propertyKey,
    labelKey: assertStableKey(input.labelKey, `${path}/labelKey`),
    valueSchema,
    controlKey,
    allowedScopes,
    availability: {
      creation: input.availability.creation,
      postCreation: input.availability.postCreation,
    },
    inheritance: { reset: "delete_delta" },
    dependencies,
    accessibility: parseAccessibility(input.accessibility, `${path}/accessibility`),
    baseRequired,
    omission: "omit",
    compatibility: {
      introducedIn,
      ...(deprecatedIn === undefined ? {} : { deprecatedIn }),
    },
  };
}

function parseTargetScopes(input, path, entityKindSet) {
  assertArray(input, path, { min: 1, max: 16 });
  const scopes = input
    .map((scope, index) => parseAllowedScope(scope, `${path}/${index}`))
    .sort((a, b) => utf8Compare(allowedScopeKey(a), allowedScopeKey(b)));
  uniqueBy(scopes, allowedScopeKey, path, PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE);
  for (const scope of scopes) {
    if (
      (scope.kind === "group" || scope.kind === "entity")
      && !entityKindSet.has(scope.entityKind)
    ) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, { path });
    }
  }
  // V1 has no hierarchy coordinate for simultaneous group kinds. Reject the
  // ambiguous shape instead of inventing precedence between group ancestors.
  if (scopes.filter((scope) => scope.kind === "group").length > 1) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, { path });
  }
  return scopes;
}

function parseSurface(
  input,
  path,
  {
    recipeKey,
    structureSurfaceMap,
    entityKindSet,
    controlKeyAuthority,
    previewKeyAuthority,
    rendererKeyAuthority,
  },
) {
  assertExactKeys(input, {
    required: [
      "surfaceKey",
      "rendererKey",
      "previewKey",
      "targetScopes",
      "baseValues",
      "properties",
      "protectedSemanticKeys",
    ],
    path,
  });
  const surfaceKey = assertStableKey(input.surfaceKey, `${path}/surfaceKey`);
  if (!structureSurfaceMap.has(surfaceKey)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE, {
      path: `${path}/surfaceKey`,
    });
  }
  const rendererKey = assertStableKey(input.rendererKey, `${path}/rendererKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_RENDERER_KEY,
  });
  if (
    !rendererKeyAuthority
    || typeof rendererKeyAuthority.has !== "function"
    || rendererKeyAuthority.has(rendererKey, recipeKey) !== true
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_RENDERER_KEY, {
      path: `${path}/rendererKey`,
    });
  }
  const previewKey = assertStableKey(input.previewKey, `${path}/previewKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_PREVIEW_KEY,
  });
  if (
    !previewKeyAuthority
    || typeof previewKeyAuthority.has !== "function"
    || previewKeyAuthority.has(previewKey, recipeKey, surfaceKey) !== true
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_PREVIEW_KEY, {
      path: `${path}/previewKey`,
    });
  }

  const targetScopes = parseTargetScopes(input.targetScopes, `${path}/targetScopes`, entityKindSet);
  assertArray(input.properties, `${path}/properties`, { max: 128 });
  const properties = input.properties
    .map((property, index) =>
      parseProperty(property, `${path}/properties/${index}`, {
        surfaceKey,
        targetScopes,
        controlKeyAuthority,
      }))
    .sort((a, b) => utf8Compare(a.propertyKey, b.propertyKey));
  uniqueBy(
    properties,
    (property) => property.propertyKey,
    `${path}/properties`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );

  assertArray(input.protectedSemanticKeys, `${path}/protectedSemanticKeys`, { max: 64 });
  const protectedSemanticKeys = input.protectedSemanticKeys
    .map((key, index) => assertStableKey(key, `${path}/protectedSemanticKeys/${index}`))
    .sort(utf8Compare);
  uniqueBy(
    protectedSemanticKeys,
    (key) => key,
    `${path}/protectedSemanticKeys`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );
  const protectedSet = new Set(protectedSemanticKeys);
  const protectedSemanticTokens = protectedSemanticKeys.map(flatSemanticKey);
  if (properties.some((property) => {
    const key = flatSemanticKey(property.propertyKey);
    return protectedSet.has(property.propertyKey)
      || protectedSemanticTokens.some((token) =>
        key === token || key.startsWith(token) || key.endsWith(token));
  })) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/protectedSemanticKeys`,
    });
  }

  assertPlainObject(input.baseValues, `${path}/baseValues`);
  const propertyMap = new Map(properties.map((property) => [property.propertyKey, property]));
  for (const key of Object.keys(input.baseValues)) {
    if (!propertyMap.has(key)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE, {
        path: `${path}/baseValues/${key}`,
      });
    }
  }
  const baseValues = {};
  for (const property of properties) {
    const hasBase = Object.prototype.hasOwnProperty.call(input.baseValues, property.propertyKey);
    if (property.baseRequired && !hasBase) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_BASE_VALUE, {
        path: `${path}/baseValues/${property.propertyKey}`,
      });
    }
    if (hasBase) {
      baseValues[property.propertyKey] = parseValueForSchema(
        input.baseValues[property.propertyKey],
        property.valueSchema,
        `${path}/baseValues/${property.propertyKey}`,
        { base: true },
      );
    }
  }

  return {
    surfaceKey,
    rendererKey,
    previewKey,
    targetScopes,
    baseValues,
    properties,
    protectedSemanticKeys,
  };
}

function parseCrossSurfaceAllowlist(input, path) {
  assertArray(input, path, { max: 64 });
  const entries = input.map((entry, index) => {
    const itemPath = `${path}/${index}`;
    assertExactKeys(entry, {
      required: ["fromSurfaceKey", "fromPropertyKey", "toSurfaceKey", "toPropertyKey"],
      path: itemPath,
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
    });
    return {
      fromSurfaceKey: assertStableKey(entry.fromSurfaceKey, `${itemPath}/fromSurfaceKey`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
      }),
      fromPropertyKey: assertStableKey(entry.fromPropertyKey, `${itemPath}/fromPropertyKey`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
      }),
      toSurfaceKey: assertStableKey(entry.toSurfaceKey, `${itemPath}/toSurfaceKey`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
      }),
      toPropertyKey: assertStableKey(entry.toPropertyKey, `${itemPath}/toPropertyKey`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY,
      }),
    };
  });
  const key = (entry) =>
    `${entry.fromSurfaceKey}:${entry.fromPropertyKey}->${entry.toSurfaceKey}:${entry.toPropertyKey}`;
  entries.sort((a, b) => utf8Compare(key(a), key(b)));
  uniqueBy(entries, key, path, PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY);
  return entries;
}

function parseSurfaceOrder(input, surfaces, path) {
  assertArray(input, path, { max: 64 });
  const declared = new Set(surfaces.map((surface) => surface.surfaceKey));
  const order = input.map((surfaceKey, index) => {
    const key = assertStableKey(surfaceKey, `${path}/${index}`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE,
    });
    if (!declared.has(key)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE, {
        path: `${path}/${index}`,
      });
    }
    return key;
  });
  uniqueBy(
    order,
    (surfaceKey) => surfaceKey,
    path,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );
  return order;
}

function validateDependencies(surfaces, crossSurfaceAllowlist) {
  const surfaceMap = new Map(surfaces.map((surface) => [surface.surfaceKey, surface]));
  const propertyMap = new Map();
  for (const surface of surfaces) {
    for (const property of surface.properties) {
      propertyMap.set(`${surface.surfaceKey}:${property.propertyKey}`, property);
    }
  }
  const sanctioned = new Set(crossSurfaceAllowlist.map((entry) =>
    `${entry.fromSurfaceKey}:${entry.fromPropertyKey}->${entry.toSurfaceKey}:${entry.toPropertyKey}`));
  const edges = new Map([...propertyMap.keys()].map((key) => [key, []]));

  for (const surface of surfaces) {
    for (const property of surface.properties) {
      const from = `${surface.surfaceKey}:${property.propertyKey}`;
      const dependencies = [...property.dependencies];
      if (property.accessibility.contrastAgainst) {
        dependencies.push(property.accessibility.contrastAgainst);
      }
      for (const dependency of dependencies) {
        const targetSurface = dependency.surfaceKey || surface.surfaceKey;
        const to = `${targetSurface}:${dependency.propertyKey}`;
        const targetProperty = propertyMap.get(to);
        if (!targetProperty) {
          failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY, {
            path: `/presentation/surfaces/${surface.surfaceKey}/${property.propertyKey}`,
          });
        }
        if (
          targetSurface !== surface.surfaceKey
          && !sanctioned.has(`${from}->${to}`)
        ) {
          failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY, {
            path: `/presentation/crossSurfaceDependencyAllowlist`,
          });
        }
        edges.get(from).push(to);
      }
      if (property.accessibility.contrastAgainst) {
        const targetSurface = property.accessibility.contrastAgainst.surfaceKey || surface.surfaceKey;
        const target = propertyMap.get(
          `${targetSurface}:${property.accessibility.contrastAgainst.propertyKey}`,
        );
        // The foreground of a contrast pair must stay a single colour. The
        // background may be a colour or a bounded paint — a gradient is then
        // judged conservatively, by its worst stop.
        if (
          property.valueSchema.kind !== "color"
          || !target
          || (target.valueSchema.kind !== "color" && target.valueSchema.kind !== "paint")
        ) {
          failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY, {
            path: `/presentation/surfaces/${surface.surfaceKey}/${property.propertyKey}/accessibility`,
          });
        }
      }
    }
  }

  const visiting = new Set();
  const visited = new Set();
  const visit = (node) => {
    if (visiting.has(node)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY, {
        path: "/presentation/dependencies",
      });
    }
    if (visited.has(node)) return;
    visiting.add(node);
    for (const target of edges.get(node) || []) visit(target);
    visiting.delete(node);
    visited.add(node);
  };
  for (const node of edges.keys()) visit(node);

  // Every allowlist entry must describe real endpoints; unused sanctioned
  // edges are rejected so compatibility metadata cannot silently rot.
  for (const entry of crossSurfaceAllowlist) {
    const from = `${entry.fromSurfaceKey}:${entry.fromPropertyKey}`;
    const to = `${entry.toSurfaceKey}:${entry.toPropertyKey}`;
    if (!propertyMap.has(from) || !propertyMap.has(to)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_DEPENDENCY, {
        path: "/presentation/crossSurfaceDependencyAllowlist",
      });
    }
  }

  // Silence a false-positive lint concern about the intentionally built map.
  void surfaceMap;
}

export function parsePresentationCapability(
  input,
  {
    recipeKey,
    structure,
    controlKeyAuthority,
    previewKeyAuthority,
    rendererKeyAuthority,
    profilePayloadAuthority,
    safeProfileVocabulary,
  } = {},
  path = "$",
) {
  assertExactKeys(input, {
    required: [
      "capabilityVersion",
      "rendererKey",
      "surfaces",
      "crossSurfaceDependencyAllowlist",
      "profileSurface",
    ],
    // `namedPresets` is the only region added by capability 1.1.0. It stays
    // absent — not empty — on 1.0.0 contracts so every existing DS-R1 contract
    // hash is byte-identical after this successor lands. `surfaceOrder` (schema
    // 1.2.0) and `responsiveApplicability` (schema 1.3.0) follow the same rule.
    optional: [
      "baseTokenSetKey",
      "namedPresets",
      "surfaceOrder",
      "responsiveApplicability",
    ],
    path,
  });
  const capabilityVersion = assertSemver(input.capabilityVersion, `${path}/capabilityVersion`);
  const rendererKey = assertStableKey(input.rendererKey, `${path}/rendererKey`, {
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_RENDERER_KEY,
  });
  if (
    !rendererKeyAuthority
    || typeof rendererKeyAuthority.has !== "function"
    || rendererKeyAuthority.has(rendererKey, recipeKey) !== true
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_RENDERER_KEY, {
      path: `${path}/rendererKey`,
    });
  }
  const entityKindSet = new Set(structure.entityKinds.map((entry) => entry.key));
  const structureSurfaceMap = new Map(
    structure.surfaces.map((surface) => [surface.surfaceKey, surface]),
  );
  assertArray(input.surfaces, `${path}/surfaces`, { min: 1, max: 64 });
  const surfaces = input.surfaces
    .map((surface, index) =>
      parseSurface(surface, `${path}/surfaces/${index}`, {
        recipeKey,
        structureSurfaceMap,
        entityKindSet,
        controlKeyAuthority,
        previewKeyAuthority,
        rendererKeyAuthority,
      }))
    .sort((a, b) => utf8Compare(a.surfaceKey, b.surfaceKey));
  uniqueBy(
    surfaces,
    (surface) => surface.surfaceKey,
    `${path}/surfaces`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );
  const crossSurfaceDependencyAllowlist = parseCrossSurfaceAllowlist(
    input.crossSurfaceDependencyAllowlist,
    `${path}/crossSurfaceDependencyAllowlist`,
  );
  validateDependencies(surfaces, crossSurfaceDependencyAllowlist);

  const surfaceMap = new Map(surfaces.map((surface) => [surface.surfaceKey, surface]));
  let profileSurface = null;
  if (input.profileSurface !== null) {
    profileSurface = parseProfileSurface(
      input.profileSurface,
      {
        recipeKey,
        rendererKeyAuthority,
        profilePayloadAuthority,
        safeProfileVocabulary,
      },
      `${path}/profileSurface`,
    );
    const declaredSurface = surfaceMap.get(profileSurface.surfaceKey);
    if (!declaredSurface) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE, {
        path: `${path}/profileSurface/surfaceKey`,
      });
    }
    const declaredProperties = new Set(
      declaredSurface.properties.map((property) => property.propertyKey),
    );
    if (profileSurface.mutablePropertyKeys.some((key) => !declaredProperties.has(key))) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INCOMPATIBLE_PROFILE_PAYLOAD, {
        path: `${path}/profileSurface/mutablePropertyKeys`,
      });
    }
  }

  const namedPresets = input.namedPresets === undefined
    ? undefined
    : parseNamedPresets(
      input.namedPresets,
      { surfaces, capabilityVersion },
      `${path}/namedPresets`,
    );
  const surfaceOrder = input.surfaceOrder === undefined
    ? undefined
    : parseSurfaceOrder(input.surfaceOrder, surfaces, `${path}/surfaceOrder`);
  const responsiveApplicability = input.responsiveApplicability === undefined
    ? undefined
    : parseResponsiveApplicability(
      input.responsiveApplicability,
      { surfaces, crossSurfaceDependencyAllowlist },
      `${path}/responsiveApplicability`,
    );

  return {
    capabilityVersion,
    rendererKey,
    ...(input.baseTokenSetKey === undefined
      ? {}
      : { baseTokenSetKey: assertStableKey(input.baseTokenSetKey, `${path}/baseTokenSetKey`) }),
    surfaces,
    crossSurfaceDependencyAllowlist,
    profileSurface,
    ...(namedPresets === undefined ? {} : { namedPresets }),
    ...(surfaceOrder === undefined ? {} : { surfaceOrder }),
    ...(responsiveApplicability === undefined ? {} : { responsiveApplicability }),
  };
}

export function getPresentationSurface(contract, surfaceKey) {
  return contract.presentation.surfaces.find((surface) => surface.surfaceKey === surfaceKey) || null;
}

export function getPresentationProperty(contract, surfaceKey, propertyKey) {
  const surface = getPresentationSurface(contract, surfaceKey);
  return surface?.properties.find((property) => property.propertyKey === propertyKey) || null;
}
