import { utf8ByteLength } from "./utf8.mjs";
import {
  PRESENTATION_DIAGNOSTIC_CODES,
  failPresentation,
} from "./shapeContractErrors.mjs";
import {
  canonicalizeShapeValue,
  deepFreezeShapeValue,
  ShapeCanonicalizationError,
} from "./shapeContractCanonicalize.mjs";
import { CONTRACT_HASH_PATTERN } from "./contractHashInput.mjs";
import { parsePresentationCapability } from "./presentationCapabilitySchema.mjs";
import {
  assertArray,
  assertBoolean,
  assertBoundedString,
  assertExactKeys,
  assertStableKey,
  isPlainObject,
  uniqueBy,
  utf8Compare,
} from "./schemaUtilities.mjs";

export const SHAPE_CONTRACT_SCHEMA_VERSION = "1.0.0";
// DS-RP adds the reviewed successor `1.1.0`. It is additive and exact: the only
// difference is the optional recipe-owned `presentation.namedPresets` region.
// There is no nearest-version fallback — an unlisted version fails closed.
export const NAMED_PRESET_CONTRACT_SCHEMA_VERSION = "1.1.0";
// DS-R4 adds optional, normative presentation.surfaceOrder. Existing 1.0.0 and
// 1.1.0 inputs remain byte-for-byte unchanged and may not carry the field.
export const DISPLAY_ORDER_CONTRACT_SCHEMA_VERSION = "1.2.0";
// DS-R5 adds optional, normative presentation.responsiveApplicability. Existing
// 1.0.0, 1.1.0 and 1.2.0 inputs remain byte-for-byte unchanged and may not carry
// the field — there is still no nearest-version fallback.
export const RESPONSIVE_CONTRACT_SCHEMA_VERSION = "1.3.0";
export const SHAPE_CONTRACT_SCHEMA_VERSIONS = Object.freeze([
  SHAPE_CONTRACT_SCHEMA_VERSION,
  NAMED_PRESET_CONTRACT_SCHEMA_VERSION,
  DISPLAY_ORDER_CONTRACT_SCHEMA_VERSION,
  RESPONSIVE_CONTRACT_SCHEMA_VERSION,
]);
export const SHAPE_CONTRACT_STATUSES = Object.freeze(["draft", "frozen", "deprecated"]);

export const SHAPE_CONTRACT_LIMITS = Object.freeze({
  maxCanonicalBytes: 256 * 1024,
  maxDepth: 24,
  maxNodes: 12_000,
  maxArrayItems: 512,
  maxObjectKeys: 256,
  maxKeyLength: 128,
  maxStringLength: 2048,
});

const VALIDATED_CONTRACTS = new WeakSet();

function assertRecipeVersion(value, path) {
  if (typeof value !== "string" || !/^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,2}$/.test(value)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path });
  }
  return value;
}

function walkContractBounds(
  value,
  depth = 0,
  path = "$",
  state = { nodes: 0, seen: new Set() },
) {
  state.nodes += 1;
  if (state.nodes > SHAPE_CONTRACT_LIMITS.maxNodes || depth > SHAPE_CONTRACT_LIMITS.maxDepth) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
  }
  if (typeof value === "string") {
    if (value.length > SHAPE_CONTRACT_LIMITS.maxStringLength || value.includes("\u0000")) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
    }
    return;
  }
  if (Array.isArray(value)) {
    if (state.seen.has(value)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path });
    }
    state.seen.add(value);
    if (value.length > SHAPE_CONTRACT_LIMITS.maxArrayItems) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
    }
    value.forEach((entry, index) => walkContractBounds(entry, depth + 1, `${path}/${index}`, state));
    state.seen.delete(value);
    return;
  }
  if (isPlainObject(value)) {
    if (state.seen.has(value)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path });
    }
    state.seen.add(value);
    const keys = Object.keys(value);
    if (keys.length > SHAPE_CONTRACT_LIMITS.maxObjectKeys) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path });
    }
    for (const key of keys) {
      if (key.length > SHAPE_CONTRACT_LIMITS.maxKeyLength) {
        failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, {
          path: `${path}/${key}`,
        });
      }
      walkContractBounds(value[key], depth + 1, `${path}/${key}`, state);
    }
    state.seen.delete(value);
    return;
  }
  if (
    value !== null
    && typeof value !== "boolean"
    && (typeof value !== "number" || !Number.isFinite(value))
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path });
  }
}

function parseIdentity(input, path, { allowMissingHash }) {
  assertExactKeys(input, {
    required: [
      "archetypeKey",
      "recipeKey",
      "recipeVersion",
      "contractSchemaVersion",
      "presentationCapabilityVersion",
      "rendererKey",
      "status",
      ...(allowMissingHash ? [] : ["contractHash"]),
    ],
    optional: allowMissingHash ? ["contractHash"] : [],
    path,
  });
  if (!SHAPE_CONTRACT_SCHEMA_VERSIONS.includes(input.contractSchemaVersion)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_CONTRACT_SCHEMA_VERSION, {
      path: `${path}/contractSchemaVersion`,
    });
  }
  if (!SHAPE_CONTRACT_STATUSES.includes(input.status)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/status`,
    });
  }
  if (
    input.contractHash !== undefined
    && (typeof input.contractHash !== "string" || !CONTRACT_HASH_PATTERN.test(input.contractHash))
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT_HASH, {
      path: `${path}/contractHash`,
    });
  }
  return {
    archetypeKey: assertStableKey(input.archetypeKey, `${path}/archetypeKey`),
    recipeKey: assertStableKey(input.recipeKey, `${path}/recipeKey`),
    recipeVersion: assertRecipeVersion(input.recipeVersion, `${path}/recipeVersion`),
    contractSchemaVersion: input.contractSchemaVersion,
    presentationCapabilityVersion: assertRecipeVersion(
      input.presentationCapabilityVersion,
      `${path}/presentationCapabilityVersion`,
    ),
    rendererKey: assertStableKey(input.rendererKey, `${path}/rendererKey`),
    status: input.status,
    ...(input.contractHash === undefined ? {} : { contractHash: input.contractHash }),
  };
}

function parseStructure(input, path) {
  assertExactKeys(input, {
    required: [
      "grammarKey",
      "entityKinds",
      "relationships",
      "surfaces",
      "immutableInvariants",
    ],
    path,
  });
  assertArray(input.entityKinds, `${path}/entityKinds`, { max: 64 });
  const entityKinds = input.entityKinds.map((entry, index) => {
    const itemPath = `${path}/entityKinds/${index}`;
    assertExactKeys(entry, { required: ["key"], path: itemPath });
    return { key: assertStableKey(entry.key, `${itemPath}/key`) };
  }).sort((a, b) => utf8Compare(a.key, b.key));
  uniqueBy(
    entityKinds,
    (entry) => entry.key,
    `${path}/entityKinds`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );
  const entityKindSet = new Set(entityKinds.map((entry) => entry.key));

  assertArray(input.relationships, `${path}/relationships`, { max: 128 });
  const relationships = input.relationships.map((entry, index) => {
    const itemPath = `${path}/relationships/${index}`;
    assertExactKeys(entry, { required: ["parentKind", "childKind"], path: itemPath });
    const parentKind = assertStableKey(entry.parentKind, `${itemPath}/parentKind`);
    const childKind = assertStableKey(entry.childKind, `${itemPath}/childKind`);
    if (!entityKindSet.has(parentKind) || !entityKindSet.has(childKind) || parentKind === childKind) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path: itemPath });
    }
    return { parentKind, childKind };
  }).sort((a, b) => utf8Compare(`${a.parentKind}:${a.childKind}`, `${b.parentKind}:${b.childKind}`));
  uniqueBy(
    relationships,
    (entry) => `${entry.parentKind}:${entry.childKind}`,
    `${path}/relationships`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );

  // Structural grammar is a directed acyclic parent→child graph.
  const edges = new Map(entityKinds.map((entry) => [entry.key, []]));
  relationships.forEach((entry) => edges.get(entry.parentKind).push(entry.childKind));
  const visiting = new Set();
  const visited = new Set();
  const visit = (kind) => {
    if (visiting.has(kind)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
        path: `${path}/relationships`,
      });
    }
    if (visited.has(kind)) return;
    visiting.add(kind);
    (edges.get(kind) || []).forEach(visit);
    visiting.delete(kind);
    visited.add(kind);
  };
  entityKinds.forEach((entry) => visit(entry.key));

  assertArray(input.surfaces, `${path}/surfaces`, { min: 1, max: 64 });
  const surfaces = input.surfaces.map((entry, index) => {
    const itemPath = `${path}/surfaces/${index}`;
    assertExactKeys(entry, {
      required: ["surfaceKey", "placementKey"],
      optional: ["entityKind"],
      path: itemPath,
    });
    const entityKind = entry.entityKind === undefined
      ? undefined
      : assertStableKey(entry.entityKind, `${itemPath}/entityKind`);
    if (entityKind !== undefined && !entityKindSet.has(entityKind)) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
        path: `${itemPath}/entityKind`,
      });
    }
    return {
      surfaceKey: assertStableKey(entry.surfaceKey, `${itemPath}/surfaceKey`),
      placementKey: assertStableKey(entry.placementKey, `${itemPath}/placementKey`),
      ...(entityKind === undefined ? {} : { entityKind }),
    };
  }).sort((a, b) => utf8Compare(a.surfaceKey, b.surfaceKey));
  uniqueBy(
    surfaces,
    (entry) => entry.surfaceKey,
    `${path}/surfaces`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );

  assertArray(input.immutableInvariants, `${path}/immutableInvariants`, {
    min: 1,
    max: 64,
  });
  const immutableInvariants = input.immutableInvariants
    .map((key, index) => assertStableKey(key, `${path}/immutableInvariants/${index}`))
    .sort(utf8Compare);
  uniqueBy(
    immutableInvariants,
    (key) => key,
    `${path}/immutableInvariants`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );

  return {
    grammarKey: assertStableKey(input.grammarKey, `${path}/grammarKey`),
    entityKinds,
    relationships,
    surfaces,
    immutableInvariants,
  };
}

function hasRelationshipPath(structure, parentKind, childKind) {
  const edges = new Map(structure.entityKinds.map((entry) => [entry.key, []]));
  structure.relationships.forEach((entry) => edges.get(entry.parentKind).push(entry.childKind));
  const pending = [parentKind];
  const visited = new Set();
  while (pending.length) {
    const current = pending.pop();
    if (current === childKind) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    pending.push(...(edges.get(current) || []));
  }
  return false;
}

function validateSurfaceScopeBindings(structure, presentation) {
  const structureMap = new Map(structure.surfaces.map((surface) => [surface.surfaceKey, surface]));
  for (const surface of presentation.surfaces) {
    const structuralSurface = structureMap.get(surface.surfaceKey);
    for (const targetScope of surface.targetScopes) {
      if (targetScope.kind === "entity") {
        if (
          !structuralSurface.entityKind
          || structuralSurface.entityKind !== targetScope.entityKind
        ) {
          failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, {
            path: `/presentation/surfaces/${surface.surfaceKey}/targetScopes`,
          });
        }
      }
      if (targetScope.kind === "group") {
        if (
          !structuralSurface.entityKind
          || !hasRelationshipPath(structure, targetScope.entityKind, structuralSurface.entityKind)
        ) {
          failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_SCOPE, {
            path: `/presentation/surfaces/${surface.surfaceKey}/targetScopes`,
          });
        }
      }
    }
  }
}

function parseBehavioralMetadata(input, path) {
  assertExactKeys(input, {
    required: [
      "visualOnly",
      "logicalMutationCapabilities",
      "creationBoundaryKey",
      "postCreationBoundaryKey",
      "profileContentAuthorityKey",
    ],
    path,
  });
  if (assertBoolean(input.visualOnly, `${path}/visualOnly`) !== true) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/visualOnly`,
    });
  }
  if (input.logicalMutationCapabilities !== "not_implemented") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/logicalMutationCapabilities`,
    });
  }
  return {
    visualOnly: true,
    logicalMutationCapabilities: "not_implemented",
    creationBoundaryKey: assertStableKey(input.creationBoundaryKey, `${path}/creationBoundaryKey`),
    postCreationBoundaryKey: assertStableKey(
      input.postCreationBoundaryKey,
      `${path}/postCreationBoundaryKey`,
    ),
    profileContentAuthorityKey: assertStableKey(
      input.profileContentAuthorityKey,
      `${path}/profileContentAuthorityKey`,
    ),
  };
}

function parseCompatibility(input, path) {
  assertExactKeys(input, {
    required: [
      "configSchemaVersions",
      "resolverVersions",
      "controlRegistryVersion",
      "previewRegistryVersion",
      "unknownVersionPolicy",
    ],
    optional: ["upgradeKey"],
    path,
  });
  assertArray(input.configSchemaVersions, `${path}/configSchemaVersions`, { min: 1, max: 16 });
  if (input.configSchemaVersions.some((version) => !Number.isInteger(version) || version < 1)) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/configSchemaVersions`,
    });
  }
  uniqueBy(
    input.configSchemaVersions,
    (version) => version,
    `${path}/configSchemaVersions`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );
  const configSchemaVersions = [...input.configSchemaVersions].sort((a, b) => a - b);
  assertArray(input.resolverVersions, `${path}/resolverVersions`, { min: 1, max: 16 });
  const resolverVersions = input.resolverVersions
    .map((key, index) => assertStableKey(key, `${path}/resolverVersions/${index}`))
    .sort(utf8Compare);
  uniqueBy(
    resolverVersions,
    (key) => key,
    `${path}/resolverVersions`,
    PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT,
  );
  if (input.unknownVersionPolicy !== "fail_closed") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/unknownVersionPolicy`,
    });
  }
  return {
    configSchemaVersions,
    resolverVersions,
    controlRegistryVersion: assertRecipeVersion(
      input.controlRegistryVersion,
      `${path}/controlRegistryVersion`,
    ),
    previewRegistryVersion: assertRecipeVersion(
      input.previewRegistryVersion,
      `${path}/previewRegistryVersion`,
    ),
    unknownVersionPolicy: "fail_closed",
    ...(input.upgradeKey === undefined
      ? {}
      : { upgradeKey: assertStableKey(input.upgradeKey, `${path}/upgradeKey`) }),
  };
}

function parseMetadata(input, path, status) {
  assertExactKeys(input, {
    required: ["sourceRevision", "testOnly", "freezeState"],
    path,
  });
  assertExactKeys(input.freezeState, {
    required: ["canonicalEligible", "newInstanceEligible"],
    path: `${path}/freezeState`,
  });
  const expected = status === "frozen"
    ? { canonicalEligible: true, newInstanceEligible: true }
    : { canonicalEligible: false, newInstanceEligible: false };
  const canonicalEligible = assertBoolean(
    input.freezeState.canonicalEligible,
    `${path}/freezeState/canonicalEligible`,
  );
  const newInstanceEligible = assertBoolean(
    input.freezeState.newInstanceEligible,
    `${path}/freezeState/newInstanceEligible`,
  );
  if (
    canonicalEligible !== expected.canonicalEligible
    || newInstanceEligible !== expected.newInstanceEligible
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: `${path}/freezeState`,
    });
  }
  return {
    sourceRevision: assertBoundedString(input.sourceRevision, `${path}/sourceRevision`, {
      min: 1,
      max: 160,
    }),
    testOnly: assertBoolean(input.testOnly, `${path}/testOnly`),
    freezeState: expected,
  };
}

function normalizeShapeContract(input, options, { allowMissingHash }) {
  walkContractBounds(input);
  assertExactKeys(input, {
    required: [
      "identity",
      "structure",
      "presentation",
      "behavioralMetadata",
      "compatibility",
      "metadata",
    ],
    path: "$",
  });
  const identity = parseIdentity(input.identity, "$/identity", { allowMissingHash });
  const structure = parseStructure(input.structure, "$/structure");
  const presentation = parsePresentationCapability(
    input.presentation,
    {
      recipeKey: identity.recipeKey,
      structure,
      controlKeyAuthority: options?.controlKeyAuthority,
      previewKeyAuthority: options?.previewKeyAuthority,
      rendererKeyAuthority: options?.rendererKeyAuthority,
      profilePayloadAuthority: options?.profilePayloadAuthority,
      safeProfileVocabulary: options?.safeProfileVocabulary,
    },
    "$/presentation",
  );
  if (
    presentation.capabilityVersion !== identity.presentationCapabilityVersion
    || presentation.rendererKey !== identity.rendererKey
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: "$/presentation",
    });
  }
  // Named presets are the whole reason `1.1.0` exists: a contract that declares
  // them must say so in its identity, and a `1.0.0` contract can never carry
  // them by accident.
  if (
    presentation.namedPresets !== undefined
    && ![
      NAMED_PRESET_CONTRACT_SCHEMA_VERSION,
      DISPLAY_ORDER_CONTRACT_SCHEMA_VERSION,
      RESPONSIVE_CONTRACT_SCHEMA_VERSION,
    ].includes(identity.contractSchemaVersion)
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_PRESET_CAPABILITY, {
      path: "$/identity/contractSchemaVersion",
    });
  }
  if (
    presentation.surfaceOrder !== undefined
    && ![
      DISPLAY_ORDER_CONTRACT_SCHEMA_VERSION,
      RESPONSIVE_CONTRACT_SCHEMA_VERSION,
    ].includes(identity.contractSchemaVersion)
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, {
      path: "$/identity/contractSchemaVersion",
    });
  }
  if (
    presentation.responsiveApplicability !== undefined
    && identity.contractSchemaVersion !== RESPONSIVE_CONTRACT_SCHEMA_VERSION
  ) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.UNSUPPORTED_RESPONSIVE_CAPABILITY, {
      path: "$/identity/contractSchemaVersion",
    });
  }
  validateSurfaceScopeBindings(structure, presentation);
  const normalized = {
    identity,
    structure,
    presentation,
    behavioralMetadata: parseBehavioralMetadata(input.behavioralMetadata, "$/behavioralMetadata"),
    compatibility: parseCompatibility(input.compatibility, "$/compatibility"),
    metadata: parseMetadata(input.metadata, "$/metadata", identity.status),
  };

  let canonical;
  try {
    canonical = canonicalizeShapeValue(normalized);
  } catch (error) {
    if (error instanceof ShapeCanonicalizationError) {
      failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT, { path: error.path });
    }
    throw error;
  }
  if (utf8ByteLength(canonical) > SHAPE_CONTRACT_LIMITS.maxCanonicalBytes) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.DOCUMENT_CAPACITY_EXCEEDED, { path: "$" });
  }
  return normalized;
}

function finalize(normalized) {
  deepFreezeShapeValue(normalized);
  VALIDATED_CONTRACTS.add(normalized);
  return normalized;
}

// The digest is injected rather than imported so this module stays free of
// `node:crypto`. The server package supplies the real sha256 implementation; the
// dormant browser Studio uses `parseSealedShapeContractSnapshot` instead and
// never hashes anything. Behaviour, ordering, error codes and the validated
// contract registry are shared by both paths — there is one implementation.
export function parseShapeContractWithDigest(input, options = {}, computeHash) {
  const normalized = normalizeShapeContract(input, options, { allowMissingHash: false });
  if (typeof computeHash !== "function") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT_HASH, {
      path: "$/identity/contractHash",
    });
  }
  const expectedHash = computeHash(normalized);
  if (normalized.identity.contractHash !== expectedHash) {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT_HASH, {
      path: "$/identity/contractHash",
    });
  }
  return finalize(normalized);
}

// Test/development authoring helper. It performs the exact same validation
// and authority checks as parseShapeContract, computes the self hash, then
// reparses the sealed result. It does not add timestamps or mutable metadata.
export function sealShapeContractWithDigest(input, options = {}, computeHash) {
  const normalized = normalizeShapeContract(input, options, { allowMissingHash: true });
  if (typeof computeHash !== "function") {
    failPresentation(PRESENTATION_DIAGNOSTIC_CODES.INVALID_CONTRACT_HASH, {
      path: "$/identity/contractHash",
    });
  }
  const sealed = {
    ...normalized,
    identity: {
      ...normalized.identity,
      contractHash: computeHash(normalized),
    },
  };
  return parseShapeContractWithDigest(sealed, options, computeHash);
}

// Browser/dormant-Studio entry point for a contract that was already sealed by
// the authoritative Node path. It runs the identical structural parse — unknown
// fields, bad scopes, foreign registry keys and unsupported versions all still
// fail closed with the same diagnostic codes — and only skips recomputing the
// sha256 self-hash, whose format is still enforced. It grants no authority and
// is never a substitute for `parseShapeContract` on a server boundary.
export function parseSealedShapeContractSnapshot(input, options = {}) {
  const normalized = normalizeShapeContract(input, options, { allowMissingHash: false });
  return finalize(normalized);
}

export function isValidatedShapeContract(value) {
  return isPlainObject(value) && VALIDATED_CONTRACTS.has(value);
}
