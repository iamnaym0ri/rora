import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import {
  assertCanonicalId,
  assertExactKeys,
  assertStableKey,
  isPlainObject,
  utf8Compare,
} from "./schemaUtilities.mjs";

export const PRESENTATION_SCOPE_KINDS = Object.freeze(["verse", "surface", "group", "entity"]);
export const PRESENTATION_SOURCE_ORDER = Object.freeze([
  "recipe",
  "verse",
  "surface",
  "group",
  "entity",
  "draft",
]);

export function parseAllowedScope(input, path = "$") {
  if (!isPlainObject(input) || !PRESENTATION_SCOPE_KINDS.includes(input.kind)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, { path });
  }
  if (input.kind === "verse" || input.kind === "surface") {
    assertExactKeys(input, {
      required: ["kind"],
      path,
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
    });
    return { kind: input.kind };
  }
  assertExactKeys(input, {
    required: ["kind", "entityKind"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
  });
  return {
    kind: input.kind,
    entityKind: assertStableKey(input.entityKind, `${path}/entityKind`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
    }),
  };
}

export function allowedScopeKey(scope) {
  return scope.kind === "group" || scope.kind === "entity"
    ? `${scope.kind}:${scope.entityKind}`
    : scope.kind;
}

// A concrete scope binds an allowed scope to a surface and, for group/entity
// layers, to a canonical target ID. It deliberately carries no Verse ID:
// the future server target-authority hook supplies the already-authorized
// Verse context instead of trusting a client-provided Verse coordinate.
export function parseConcreteScope(input, path = "$") {
  if (!isPlainObject(input) || !PRESENTATION_SCOPE_KINDS.includes(input.kind)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, { path });
  }
  if (input.kind === "verse" || input.kind === "surface") {
    assertExactKeys(input, {
      required: ["kind", "surfaceKey"],
      path,
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
    });
    return {
      kind: input.kind,
      surfaceKey: assertStableKey(input.surfaceKey, `${path}/surfaceKey`, {
        code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
      }),
    };
  }
  const kindField = input.kind === "group" ? "groupKind" : "entityKind";
  const idField = input.kind === "group" ? "groupId" : "entityId";
  assertExactKeys(input, {
    required: ["kind", "surfaceKey", kindField, idField],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
  });
  return {
    kind: input.kind,
    surfaceKey: assertStableKey(input.surfaceKey, `${path}/surfaceKey`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
    }),
    [kindField]: assertStableKey(input[kindField], `${path}/${kindField}`, {
      code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE,
    }),
    [idField]: assertCanonicalId(input[idField], `${path}/${idField}`),
  };
}

export function concreteScopeAllowedKey(scope) {
  if (scope.kind === "group") return `group:${scope.groupKind}`;
  if (scope.kind === "entity") return `entity:${scope.entityKind}`;
  return scope.kind;
}

export function concreteScopeKey(scope) {
  if (scope.kind === "group") {
    return `group:${scope.surfaceKey}:${scope.groupKind}:${scope.groupId}`;
  }
  if (scope.kind === "entity") {
    return `entity:${scope.surfaceKey}:${scope.entityKind}:${scope.entityId}`;
  }
  return `${scope.kind}:${scope.surfaceKey}`;
}

export function compareConcreteScopes(a, b) {
  const rank = { verse: 0, surface: 1, group: 2, entity: 3 };
  const rankDelta = rank[a.kind] - rank[b.kind];
  if (rankDelta) return rankDelta;
  return utf8Compare(concreteScopeKey(a), concreteScopeKey(b));
}

export function scopeAppliesToTarget(scope, targetContext) {
  if (scope.surfaceKey !== targetContext.surfaceKey) return false;
  if (scope.kind === "verse" || scope.kind === "surface") return true;
  if (scope.kind === "entity") {
    return targetContext.entity
      && targetContext.entity.kind === scope.entityKind
      && targetContext.entity.id === scope.entityId;
  }
  return Array.isArray(targetContext.groups)
    && targetContext.groups.some((group) =>
      group.kind === scope.groupKind && group.id === scope.groupId);
}

export function recipeScope(surfaceKey) {
  return Object.freeze({ kind: "recipe", surfaceKey });
}

