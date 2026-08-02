import { utf8ByteLength } from "./utf8.mjs";
import {
  PRESENTATION_DIAGNOSTIC_CODES,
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
import {
  compareConcreteScopes,
  concreteScopeAllowedKey,
  concreteScopeKey,
  parseConcreteScope,
} from "./scopeSchema.mjs";
import {
  assertArray,
  assertExactKeys,
  assertPlainObject,
  isPlainObject,
  utf8Compare,
} from "./schemaUtilities.mjs";
import { parseValueForSchema } from "./valueSchema.mjs";

export const PRESENTATION_OVERRIDES_SCHEMA_VERSION = 1;
export const PRESENTATION_DRAFT_SCHEMA_VERSION = 1;

export const PRESENTATION_OVERRIDE_LIMITS = Object.freeze({
  maxCanonicalBytes: 64 * 1024,
  maxDeltas: 256,
  maxPropertiesPerDelta: 64,
  maxTotalProperties: 512,
  maxDepth: 12,
  maxNodes: 5000,
  maxObjectKeys: 128,
  maxArrayItems: 256,
  maxKeyLength: 128,
  maxStringLength: 512,
  maxDraftOperations: 128,
});

const VALIDATED_OVERRIDE_DOCUMENTS = new WeakSet();
const VALIDATED_DRAFTS = new WeakSet();

function walkOverrideBounds(
  value,
  depth = 0,
  path = "$",
  state = { nodes: 0, seen: new Set() },
) {
  state.nodes += 1;
  if (
    state.nodes > PRESENTATION_OVERRIDE_LIMITS.maxNodes
    || depth > PRESENTATION_OVERRIDE_LIMITS.maxDepth
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
  }
  if (typeof value === "string") {
    if (
      value.length > PRESENTATION_OVERRIDE_LIMITS.maxStringLength
      || value.includes("\u0000")
    ) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
    }
    return;
  }
  if (Array.isArray(value)) {
    if (state.seen.has(value)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, { path });
    }
    state.seen.add(value);
    if (value.length > PRESENTATION_OVERRIDE_LIMITS.maxArrayItems) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
    }
    value.forEach((entry, index) => walkOverrideBounds(entry, depth + 1, `${path}/${index}`, state));
    state.seen.delete(value);
    return;
  }
  if (isPlainObject(value)) {
    if (state.seen.has(value)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, { path });
    }
    state.seen.add(value);
    const keys = Object.keys(value);
    if (keys.length > PRESENTATION_OVERRIDE_LIMITS.maxObjectKeys) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
    }
    for (const key of keys) {
      if (key.length > PRESENTATION_OVERRIDE_LIMITS.maxKeyLength) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, {
          path: `${path}/${key}`,
        });
      }
      walkOverrideBounds(value[key], depth + 1, `${path}/${key}`, state);
    }
    state.seen.delete(value);
    return;
  }
  if (
    value !== null
    && typeof value !== "boolean"
    && (typeof value !== "number" || !Number.isFinite(value))
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, { path });
  }
}

function validateScopeForSurface(scope, surface, path) {
  if (!surface) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_SURFACE, { path });
  }
  const allowedKey = concreteScopeAllowedKey(scope);
  const surfaceKeys = new Set(surface.targetScopes.map((entry) =>
    entry.kind === "group" || entry.kind === "entity"
      ? `${entry.kind}:${entry.entityKind}`
      : entry.kind));
  if (!surfaceKeys.has(allowedKey)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, { path });
  }
}

function parseValues(input, contract, scope, path) {
  assertPlainObject(input, path, PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING);
  const keys = Object.keys(input);
  if (
    keys.length < 1
    || keys.length > PRESENTATION_OVERRIDE_LIMITS.maxPropertiesPerDelta
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
  }
  const out = {};
  for (const propertyKey of keys.sort(utf8Compare)) {
    const property = getPresentationProperty(contract, scope.surfaceKey, propertyKey);
    if (!property) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_PROPERTY, {
        path: `${path}/${propertyKey}`,
      });
    }
    const scopeKey = concreteScopeAllowedKey(scope);
    const allowed = property.allowedScopes.some((entry) =>
      (entry.kind === "group" || entry.kind === "entity")
        ? `${entry.kind}:${entry.entityKind}` === scopeKey
        : entry.kind === scopeKey);
    if (!allowed) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, {
        path: `${path}/${propertyKey}`,
      });
    }
    out[propertyKey] = parseValueForSchema(
      input[propertyKey],
      property.valueSchema,
      `${path}/${propertyKey}`,
    );
  }
  return out;
}

function parseDelta(input, contract, path) {
  assertExactKeys(input, {
    required: ["scope", "values"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING,
  });
  const scope = parseConcreteScope(input.scope, `${path}/scope`);
  const surface = getPresentationSurface(contract, scope.surfaceKey);
  validateScopeForSurface(scope, surface, `${path}/scope`);
  return {
    scope,
    values: parseValues(input.values, contract, scope, `${path}/values`),
  };
}

export function parsePresentationOverrides(input, contract) {
  const expectedBinding = shapeContractBinding(contract);
  walkOverrideBounds(input);
  assertExactKeys(input, {
    required: ["schemaVersion", "binding", "deltas"],
    path: "$",
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING,
  });
  if (input.schemaVersion !== PRESENTATION_OVERRIDES_SCHEMA_VERSION) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, {
      path: "$/schemaVersion",
    });
  }
  assertExactKeys(input.binding, {
    required: [
      "archetypeKey",
      "recipeKey",
      "recipeVersion",
      "contractSchemaVersion",
      "presentationCapabilityVersion",
      "contractHash",
    ],
    path: "$/binding",
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING,
  });
  if (!bindingsMatch(input.binding, expectedBinding)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.CONTRACT_OVERRIDE_IDENTITY_MISMATCH, {
      path: "$/binding",
    });
  }
  assertArray(input.deltas, "$/deltas", {
    max: PRESENTATION_OVERRIDE_LIMITS.maxDeltas,
    code: PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED,
  });
  const deltas = input.deltas
    .map((delta, index) => parseDelta(delta, contract, `$/deltas/${index}`))
    .sort((a, b) => compareConcreteScopes(a.scope, b.scope));
  const seen = new Set();
  let totalProperties = 0;
  for (const delta of deltas) {
    const key = concreteScopeKey(delta.scope);
    if (seen.has(key)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, {
        path: "$/deltas",
      });
    }
    seen.add(key);
    totalProperties += Object.keys(delta.values).length;
  }
  if (totalProperties > PRESENTATION_OVERRIDE_LIMITS.maxTotalProperties) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, {
      path: "$/deltas",
    });
  }
  const normalized = {
    schemaVersion: PRESENTATION_OVERRIDES_SCHEMA_VERSION,
    binding: { ...expectedBinding },
    deltas,
  };
  const bytes = utf8ByteLength(canonicalizeShapeValue(normalized));
  if (bytes > PRESENTATION_OVERRIDE_LIMITS.maxCanonicalBytes) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, {
      path: "$",
    });
  }
  deepFreezeShapeValue(normalized);
  VALIDATED_OVERRIDE_DOCUMENTS.add(normalized);
  return normalized;
}

export function isValidatedPresentationOverrides(value) {
  return isPlainObject(value) && VALIDATED_OVERRIDE_DOCUMENTS.has(value);
}

export function createEmptyPresentationOverrides(contract) {
  return parsePresentationOverrides({
    schemaVersion: PRESENTATION_OVERRIDES_SCHEMA_VERSION,
    binding: shapeContractBinding(contract),
    deltas: [],
  }, contract);
}

function parseDraftOperation(input, contract, path) {
  assertExactKeys(input, {
    required: ["operation", "scope", "propertyKey"],
    optional: ["value"],
    path,
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING,
  });
  if (input.operation !== "set" && input.operation !== "delete") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, {
      path: `${path}/operation`,
    });
  }
  const scope = parseConcreteScope(input.scope, `${path}/scope`);
  const surface = getPresentationSurface(contract, scope.surfaceKey);
  validateScopeForSurface(scope, surface, `${path}/scope`);
  const propertyKey = typeof input.propertyKey === "string" ? input.propertyKey : "";
  const property = getPresentationProperty(contract, scope.surfaceKey, propertyKey);
  if (!property) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNKNOWN_PROPERTY, {
      path: `${path}/propertyKey`,
    });
  }
  const allowedKey = concreteScopeAllowedKey(scope);
  if (!property.allowedScopes.some((entry) =>
    (entry.kind === "group" || entry.kind === "entity")
      ? `${entry.kind}:${entry.entityKind}` === allowedKey
      : entry.kind === allowedKey)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, {
      path: `${path}/scope`,
    });
  }
  if (input.operation === "delete") {
    if (Object.prototype.hasOwnProperty.call(input, "value")) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, {
        path: `${path}/value`,
      });
    }
    return { operation: "delete", scope, propertyKey };
  }
  if (!Object.prototype.hasOwnProperty.call(input, "value")) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, {
      path: `${path}/value`,
    });
  }
  return {
    operation: "set",
    scope,
    propertyKey,
    value: parseValueForSchema(input.value, property.valueSchema, `${path}/value`),
  };
}

export function parseLocalPresentationDraft(input, contract) {
  walkOverrideBounds(input);
  assertExactKeys(input, {
    required: ["schemaVersion", "operations"],
    path: "$",
    code: PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING,
  });
  if (input.schemaVersion !== PRESENTATION_DRAFT_SCHEMA_VERSION) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, {
      path: "$/schemaVersion",
    });
  }
  assertArray(input.operations, "$/operations", {
    max: PRESENTATION_OVERRIDE_LIMITS.maxDraftOperations,
    code: PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED,
  });
  const operations = input.operations
    .map((operation, index) => parseDraftOperation(operation, contract, `$/operations/${index}`))
    .sort((a, b) => {
      const scopeDelta = compareConcreteScopes(a.scope, b.scope);
      if (scopeDelta) return scopeDelta;
      return utf8Compare(a.propertyKey, b.propertyKey);
    });
  const seen = new Set();
  for (const operation of operations) {
    const key = `${concreteScopeKey(operation.scope)}:${operation.propertyKey}`;
    if (seen.has(key)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_OVERRIDE_BINDING, {
        path: "$/operations",
      });
    }
    seen.add(key);
  }
  const normalized = {
    schemaVersion: PRESENTATION_DRAFT_SCHEMA_VERSION,
    operations,
  };
  deepFreezeShapeValue(normalized);
  VALIDATED_DRAFTS.add(normalized);
  return normalized;
}

export function isValidatedLocalPresentationDraft(value) {
  return isPlainObject(value) && VALIDATED_DRAFTS.has(value);
}

// Pure authoring helper for future mutation assembly and tests. A reset is a
// delete operation: it removes the selected property delta and deletes an
// empty delta container. It never copies the next lower effective value.
export function applyPresentationOverrideOperations(document, operations, contract) {
  const current = isValidatedPresentationOverrides(document)
    ? document
    : parsePresentationOverrides(document, contract);
  const draft = parseLocalPresentationDraft({
    schemaVersion: PRESENTATION_DRAFT_SCHEMA_VERSION,
    operations,
  }, contract);
  const deltaMap = new Map(current.deltas.map((delta) => [
    concreteScopeKey(delta.scope),
    { scope: { ...delta.scope }, values: { ...delta.values } },
  ]));
  for (const operation of draft.operations) {
    const key = concreteScopeKey(operation.scope);
    const delta = deltaMap.get(key) || { scope: { ...operation.scope }, values: {} };
    if (operation.operation === "set") {
      delta.values[operation.propertyKey] = operation.value;
      deltaMap.set(key, delta);
    } else {
      delete delta.values[operation.propertyKey];
      if (Object.keys(delta.values).length === 0) deltaMap.delete(key);
      else deltaMap.set(key, delta);
    }
  }
  return parsePresentationOverrides({
    schemaVersion: PRESENTATION_OVERRIDES_SCHEMA_VERSION,
    binding: { ...current.binding },
    deltas: [...deltaMap.values()],
  }, contract);
}
