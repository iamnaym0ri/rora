import {
  CONTRAST_RELATIONSHIP_KEYS,
  PRESENTATION_DIAGNOSTIC_CODES,
  createPresentationDiagnostic,
  failPresentation,
} from "./shapeContractErrors.mjs";
import {
  canonicalizeShapeValue,
  deepFreezeShapeValue,
} from "./shapeContractCanonicalize.mjs";
import {
  bindingsMatch,
  shapeContractBinding,
} from "./compatibility.mjs";
import {
  getPresentationProperty,
  getPresentationSurface,
} from "./presentationCapabilitySchema.mjs";
import { contrastPairsForSurface } from "./responsiveApplicabilitySchema.mjs";
import {
  concreteScopeKey,
  recipeScope,
  scopeAppliesToTarget,
} from "./scopeSchema.mjs";
import { paintContrastLowerBound } from "./valueSchema.mjs";
import {
  assertArray,
  assertCanonicalId,
  assertExactKeys,
  assertStableKey,
  isPlainObject,
  uniqueBy,
  utf8Compare,
} from "./schemaUtilities.mjs";
import {
  isValidatedLocalPresentationDraft,
  isValidatedPresentationOverrides,
  parseLocalPresentationDraft,
  parsePresentationOverrides,
} from "./presentationOverridesSchema.mjs";

export const PRESENTATION_RESOLVER_VERSION = "design_presentation_resolver_v1";
export const TARGET_AUTHORITY_INTERFACE_VERSION = "presentation_target_authority_v1";

const SCOPE_RANK = Object.freeze({
  recipe: 0,
  verse: 1,
  surface: 2,
  group: 3,
  entity: 4,
});

export function createPresentationTargetAuthority(validate) {
  if (typeof validate !== "function") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.RESOLVER_UNAVAILABLE, { path: "$" });
  }
  return Object.freeze({
    version: TARGET_AUTHORITY_INTERFACE_VERSION,
    validate(context, contract) {
      const result = validate(context, contract);
      if (!isPlainObject(result) || result.validated !== true || !isPlainObject(result.context)) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.TARGET_NOT_AUTHORITY_VALIDATED, {
          path: "$/targetContext",
        });
      }
      return result.context;
    },
  });
}

function parseTargetItem(input, path) {
  assertExactKeys(input, {
    required: ["kind", "id", "active"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
  });
  return {
    kind: assertStableKey(input.kind, `${path}/kind`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
    }),
    id: assertCanonicalId(
      input.id,
      `${path}/id`,
      PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
    ),
    active: input.active === true,
  };
}

function parseInvalidTarget(input, path) {
  assertExactKeys(input, {
    required: ["kind", "id", "reasonKey"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
  });
  return {
    kind: assertStableKey(input.kind, `${path}/kind`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
    }),
    id: assertCanonicalId(
      input.id,
      `${path}/id`,
      PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
    ),
    reasonKey: assertStableKey(input.reasonKey, `${path}/reasonKey`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
    }),
  };
}

function parseTargetContext(input, contract, { requireAuthorityValidation }) {
  assertExactKeys(input, {
    required: [
      "authorityValidated",
      "recipeKey",
      "surfaceKey",
      "entity",
      "groups",
      "invalidTargets",
    ],
    path: "$/targetContext",
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
  });
  if (requireAuthorityValidation && input.authorityValidated !== true) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.TARGET_NOT_AUTHORITY_VALIDATED, {
      path: "$/targetContext/authorityValidated",
    });
  }
  if (input.recipeKey !== contract.identity.recipeKey) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.CONTRACT_OVERRIDE_IDENTITY_MISMATCH, {
      path: "$/targetContext/recipeKey",
    });
  }
  const surfaceKey = assertStableKey(input.surfaceKey, "$/targetContext/surfaceKey", {
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE,
  });
  const surface = getPresentationSurface(contract, surfaceKey);
  if (!surface) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE, {
      path: "$/targetContext/surfaceKey",
    });
  }

  const entity = input.entity === null
    ? null
    : parseTargetItem(input.entity, "$/targetContext/entity");
  assertArray(input.groups, "$/targetContext/groups", {
    max: 16,
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
  });
  const groups = input.groups
    .map((group, index) => parseTargetItem(group, `$/targetContext/groups/${index}`))
    .sort((a, b) => utf8Compare(`${a.kind}:${a.id}`, `${b.kind}:${b.id}`));
  uniqueBy(
    groups,
    (group) => group.kind,
    "$/targetContext/groups",
    PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
  );
  assertArray(input.invalidTargets, "$/targetContext/invalidTargets", {
    max: 32,
    code: PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET,
  });
  const invalidTargets = input.invalidTargets
    .map((target, index) => parseInvalidTarget(target, `$/targetContext/invalidTargets/${index}`))
    .sort((a, b) => utf8Compare(`${a.kind}:${a.id}`, `${b.kind}:${b.id}`));

  const surfaceTargets = new Set(surface.targetScopes.map((scope) =>
    scope.kind === "group" || scope.kind === "entity"
      ? `${scope.kind}:${scope.entityKind}`
      : scope.kind));
  if (entity && !surfaceTargets.has(`entity:${entity.kind}`)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET, {
      path: "$/targetContext/entity",
    });
  }
  for (const group of groups) {
    if (!surfaceTargets.has(`group:${group.kind}`)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET, {
        path: "$/targetContext/groups",
      });
    }
  }
  const activeTargets = [...(entity ? [entity] : []), ...groups];
  if (activeTargets.some((target) => target.active !== true)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET, {
      path: "$/targetContext",
    });
  }
  if (invalidTargets.some((invalid) =>
    activeTargets.some((target) => target.kind === invalid.kind && target.id === invalid.id))) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_TARGET, {
      path: "$/targetContext/invalidTargets",
    });
  }

  return {
    authorityValidated: input.authorityValidated === true,
    recipeKey: input.recipeKey,
    surfaceKey,
    entity,
    groups,
    invalidTargets,
  };
}

function parseHexColor(value) {
  if (typeof value !== "string") return null;
  if (!/^#[0-9A-F]{6}(?:[0-9A-F]{2})?$/.test(value)) return null;
  return {
    r: parseInt(value.slice(1, 3), 16),
    g: parseInt(value.slice(3, 5), 16),
    b: parseInt(value.slice(5, 7), 16),
    a: value.length === 9 ? parseInt(value.slice(7, 9), 16) / 255 : 1,
  };
}

function relativeLuminance(color) {
  const channel = (component) => {
    const normalized = component / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

// Which semantic job a relationship performs, read from the constraint keys the
// contract already declares. The threshold belongs to the role; this function
// only NAMES the role that the contract's own threshold was chosen for, so the
// UI can say "large title text" instead of quoting a number with no referent.
export function contrastRelationshipKey(constraintKeys) {
  if (!Array.isArray(constraintKeys)) return "text.readable";
  for (const candidate of CONTRAST_RELATIONSHIP_KEYS) {
    if (constraintKeys.includes(candidate)) return candidate;
  }
  return "text.readable";
}

function backgroundKindOf(background) {
  if (typeof background === "string") return "solid";
  if (!isPlainObject(background)) return "unknown";
  if (background.mode === "solid") return "solid";
  if (background.mode === "linear_gradient" || background.mode === "radial_gradient") {
    return "gradient";
  }
  return "unknown";
}

export function validateOpaqueContrast(
  foreground,
  background,
  minimumRatio,
  {
    surfaceKey = null,
    propertyKey = null,
    scope = null,
    // Semantic context for the owner-facing explanation. None of it changes the
    // verdict — the verdict is the same arithmetic it always was.
    backgroundCoordinate = null,
    relationshipKey = "text.readable",
    classKey = null,
  } = {},
) {
  // A background may be a single colour or a bounded paint. For a gradient the
  // bound covers every interpolation segment, not just the declared stops:
  // testing stops alone would pass a black→white gradient that renders 1:1
  // against mid-grey text somewhere in the middle. Anything not provably
  // opaque returns indeterminate and fails closed.
  const bound = paintContrastLowerBound(foreground, background);
  const backgroundKind = backgroundKindOf(background);
  const baseDetail = {
    kind: "contrast",
    relationshipKey,
    requiredRatio: minimumRatio,
    measuredIsLowerBound: backgroundKind === "gradient",
    backgroundKind,
    background: backgroundCoordinate,
    classKey,
  };
  if (!bound.ok) {
    return createPresentationDiagnostic(
      PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_INDETERMINATE,
      {
        surfaceKey,
        propertyKey,
        scope,
        detail: { ...baseDetail, measuredRatio: null, reasonKey: bound.reason },
      },
    );
  }
  return bound.ratio + 1e-9 < minimumRatio
    ? createPresentationDiagnostic(PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE, {
        surfaceKey,
        propertyKey,
        scope,
        detail: { ...baseDetail, measuredRatio: bound.ratio },
      })
    : null;
}

function candidateForDelta(delta, propertyKey) {
  if (!Object.prototype.hasOwnProperty.call(delta.values, propertyKey)) return null;
  return {
    value: delta.values[propertyKey],
    source: delta.scope.kind,
    scope: delta.scope,
    rank: SCOPE_RANK[delta.scope.kind],
    draftScopeRank: -1,
  };
}

function resolveProperty({
  property,
  surface,
  overrideDocument,
  targetContext,
  draft,
}) {
  let candidates = [];
  if (Object.prototype.hasOwnProperty.call(surface.baseValues, property.propertyKey)) {
    candidates.push({
      value: surface.baseValues[property.propertyKey],
      source: "recipe",
      scope: recipeScope(surface.surfaceKey),
      rank: SCOPE_RANK.recipe,
      draftScopeRank: -1,
    });
  }
  for (const delta of overrideDocument.deltas) {
    if (!scopeAppliesToTarget(delta.scope, targetContext)) continue;
    const candidate = candidateForDelta(delta, property.propertyKey);
    if (candidate) candidates.push(candidate);
  }
  const propertyDiagnostics = [];
  if (draft) {
    for (const operation of draft.operations) {
      if (
        operation.propertyKey !== property.propertyKey
        || !scopeAppliesToTarget(operation.scope, targetContext)
      ) {
        continue;
      }
      if (operation.operation === "delete") {
        const resetKey = concreteScopeKey(operation.scope);
        candidates = candidates.filter((candidate) =>
          candidate.source === "recipe" || concreteScopeKey(candidate.scope) !== resetKey);
      } else {
        candidates.push({
          value: operation.value,
          source: "draft",
          scope: operation.scope,
          rank: 5,
          draftScopeRank: SCOPE_RANK[operation.scope.kind],
        });
      }
    }
  }
  candidates.sort((a, b) =>
    a.rank - b.rank
    || a.draftScopeRank - b.draftScopeRank
    || utf8Compare(concreteScopeKey(a.scope), concreteScopeKey(b.scope)));
  const effective = candidates[candidates.length - 1] || null;
  if (!effective) return { omitted: true, diagnostics: propertyDiagnostics };
  return {
    omitted: false,
    resolved: {
      value: effective.value,
      source: effective.source,
      scope: effective.scope,
      inherited: effective.scope.kind !== "entity",
      diagnostics: propertyDiagnostics,
    },
  };
}

function readEffectiveDependency({
  dependency,
  currentSurfaceKey,
  properties,
  effectiveValueProvider,
  targetContext,
}) {
  const surfaceKey = dependency.surfaceKey || currentSurfaceKey;
  if (surfaceKey === currentSurfaceKey) {
    return properties[dependency.propertyKey]?.value;
  }
  if (typeof effectiveValueProvider !== "function") return undefined;
  return effectiveValueProvider({
    surfaceKey,
    propertyKey: dependency.propertyKey,
    targetContext,
  });
}

function appendDiagnostic(result, diagnostic, allDiagnostics) {
  result.diagnostics.push(diagnostic);
  allDiagnostics.push(diagnostic);
}

export function resolvePresentation({
  contract,
  overrideDocument,
  targetContext,
  localDraft = null,
  targetAuthority = null,
  requireTargetAuthority = true,
  effectiveValueProvider = null,
  dependencyValidator = null,
} = {}) {
  let authorizedContext = targetContext;
  if (targetAuthority !== null) {
    if (
      targetAuthority.version !== TARGET_AUTHORITY_INTERFACE_VERSION
      || typeof targetAuthority.validate !== "function"
    ) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.TARGET_NOT_AUTHORITY_VALIDATED, {
        path: "$/targetAuthority",
      });
    }
    authorizedContext = targetAuthority.validate(targetContext, contract);
    authorizedContext = { ...authorizedContext, authorityValidated: true };
  }
  const target = parseTargetContext(authorizedContext, contract, {
    requireAuthorityValidation: requireTargetAuthority,
  });
  const overrides = isValidatedPresentationOverrides(overrideDocument)
    ? overrideDocument
    : parsePresentationOverrides(overrideDocument, contract);
  const expectedBinding = shapeContractBinding(contract);
  if (!bindingsMatch(overrides.binding, expectedBinding)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.CONTRACT_OVERRIDE_IDENTITY_MISMATCH, {
      path: "$/overrideDocument/binding",
    });
  }
  const draft = localDraft === null
    ? null
    : isValidatedLocalPresentationDraft(localDraft)
      ? localDraft
      : parseLocalPresentationDraft(localDraft, contract);
  const surface = getPresentationSurface(contract, target.surfaceKey);
  if (!surface) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE, {
      path: "$/targetContext/surfaceKey",
    });
  }

  const properties = {};
  const omittedProperties = [];
  const diagnostics = [];
  for (const property of [...surface.properties].sort((a, b) =>
    utf8Compare(a.propertyKey, b.propertyKey))) {
    const outcome = resolveProperty({
      property,
      surface,
      overrideDocument: overrides,
      targetContext: target,
      draft,
    });
    if (outcome.omitted) {
      omittedProperties.push(property.propertyKey);
      continue;
    }
    properties[property.propertyKey] = outcome.resolved;
  }

  for (const property of surface.properties) {
    const result = properties[property.propertyKey];
    if (!result) continue;
    const accessibility = property.accessibility;
    if (accessibility.contrastAgainst) {
      const background = readEffectiveDependency({
        dependency: accessibility.contrastAgainst,
        currentSurfaceKey: surface.surfaceKey,
        properties,
        effectiveValueProvider,
        targetContext: target,
      });
      const contrastDiagnostic = validateOpaqueContrast(
        result.value,
        background,
        accessibility.minimumContrastRatio,
        {
          surfaceKey: surface.surfaceKey,
          propertyKey: property.propertyKey,
          scope: result.scope,
          backgroundCoordinate: {
            surfaceKey: accessibility.contrastAgainst.surfaceKey || surface.surfaceKey,
            propertyKey: accessibility.contrastAgainst.propertyKey,
          },
          relationshipKey: contrastRelationshipKey(accessibility.constraintKeys),
          classKey: null,
        },
      );
      if (contrastDiagnostic) appendDiagnostic(result, contrastDiagnostic, diagnostics);
    }
    if (typeof dependencyValidator === "function") {
      const returned = dependencyValidator({
        contract,
        surface,
        property,
        resolvedProperties: properties,
        targetContext: target,
      });
      if (Array.isArray(returned)) {
        for (const entry of returned) {
          if (!entry || !Object.values(PRESENTATION_DIAGNOSTIC_CODES).includes(entry.code)) continue;
          const diagnostic = createPresentationDiagnostic(entry.code, {
            severity: entry.severity,
            surfaceKey: surface.surfaceKey,
            propertyKey: property.propertyKey,
            scope: result.scope,
          });
          appendDiagnostic(result, diagnostic, diagnostics);
        }
      }
    }
  }

  // DS-R5 — class-specific contrast. `accessibility.contrastAgainst` names one
  // background, which is enough only while a foreground reads on the same bed in
  // every layout. A recipe whose compositions genuinely differ declares the
  // remaining pairs per presentation class, and they are judged here with the
  // same analytic whole-field bound. Pairs are indexed by their FOREGROUND
  // surface so one surface resolution validates exactly its own foregrounds.
  for (const pair of contrastPairsForSurface(contract, surface.surfaceKey)) {
    const result = properties[pair.foreground.propertyKey];
    if (!result) continue;
    const background = readEffectiveDependency({
      dependency: {
        surfaceKey: pair.background.surfaceKey,
        propertyKey: pair.background.propertyKey,
      },
      currentSurfaceKey: surface.surfaceKey,
      properties,
      effectiveValueProvider,
      targetContext: target,
    });
    const foregroundProperty = surface.properties.find((entry) =>
      entry.propertyKey === pair.foreground.propertyKey);
    const diagnostic = validateOpaqueContrast(
      result.value,
      background,
      pair.minimumContrastRatio,
      {
        surfaceKey: surface.surfaceKey,
        propertyKey: pair.foreground.propertyKey,
        scope: result.scope,
        backgroundCoordinate: {
          surfaceKey: pair.background.surfaceKey,
          propertyKey: pair.background.propertyKey,
        },
        // A class pair judges the SAME semantic role as the property's own
        // declaration; the only thing that differs is which bed it lands on.
        relationshipKey: contrastRelationshipKey(
          foregroundProperty?.accessibility?.constraintKeys,
        ),
        classKey: pair.classKey,
      },
    );
    if (diagnostic) appendDiagnostic(result, diagnostic, diagnostics);
  }

  const normalized = {
    resolverVersion: PRESENTATION_RESOLVER_VERSION,
    binding: { ...expectedBinding },
    target,
    properties,
    omittedProperties: omittedProperties.sort(utf8Compare),
    diagnostics,
    ok: diagnostics.every((diagnostic) => diagnostic.severity !== "error"),
  };
  deepFreezeShapeValue(normalized);
  return normalized;
}

export function canonicalResolvedPresentation(result) {
  return canonicalizeShapeValue(result);
}
