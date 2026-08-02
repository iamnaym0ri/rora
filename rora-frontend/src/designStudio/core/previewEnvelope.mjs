import {
  canonicalRegistryJson,
  DESIGN_PREVIEW_REGISTRY_VERSION,
  deepFreezeRegistryValue,
} from "./registryCatalog.mjs";
import { failRegistry } from "./registryDiagnostics.mjs";

export const SAFE_PREVIEW_ENVELOPE_SCHEMA_VERSION = "1.0.0";
const BINDING_KEYS = Object.freeze([
  "archetypeKey",
  "recipeKey",
  "recipeVersion",
  "contractSchemaVersion",
  "presentationCapabilityVersion",
  "contractHash",
]);
const ROOT_KEYS = Object.freeze([
  "schemaVersion",
  "binding",
  "surfaceKey",
  "target",
  "resolvedPresentation",
  "localDraft",
  "propertySourceDiagnostics",
  "fixture",
  "frameKey",
  "stateKey",
  "provenance",
  "metadata",
]);
const BANNED_KEYS = new Set([
  "actorid",
  "userid",
  "memberid",
  "email",
  "auth",
  "authorization",
  "session",
  "cookie",
  "token",
  "secret",
  "password",
  "signedurl",
  "rawurl",
  "database",
  "databaserow",
  "route",
  "service",
  "supabase",
  "axios",
  "client",
  "commandhandler",
  "mutation",
  "timer",
]);

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function exactKeys(value, keys, code = "invalid_preview_envelope") {
  if (!isPlainObject(value)) failRegistry(code);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    failRegistry(code);
  }
}

function inspectSafeValue(value, path = "$", state = { nodes: 0, seen: new Set() }) {
  state.nodes += 1;
  if (state.nodes > 2_000 || path.split("/").length > 14) {
    failRegistry("invalid_preview_envelope", { reasonKey: "preview.capacity" });
  }
  if (typeof value === "string") {
    if (
      value.length > 1_024
      || /(?:https?|data|file|javascript):/i.test(value)
      || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
    ) {
      failRegistry("fixture_privacy_violation");
    }
    return;
  }
  if (
    value === null
    || typeof value === "boolean"
    || (typeof value === "number" && Number.isFinite(value))
  ) return;
  if (Array.isArray(value)) {
    if (state.seen.has(value) || value.length > 256) failRegistry("invalid_preview_envelope");
    state.seen.add(value);
    value.forEach((entry, index) => inspectSafeValue(entry, `${path}/${index}`, state));
    state.seen.delete(value);
    return;
  }
  if (!isPlainObject(value) || state.seen.has(value)) {
    failRegistry(
      typeof value === "function"
        ? "transport_side_effect_violation"
        : "invalid_preview_envelope",
    );
  }
  state.seen.add(value);
  for (const [key, child] of Object.entries(value)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (BANNED_KEYS.has(normalized)) failRegistry("fixture_privacy_violation");
    inspectSafeValue(child, `${path}/${key}`, state);
  }
  state.seen.delete(value);
}

function bindingsMatch(left, right) {
  return BINDING_KEYS.every((key) => left?.[key] === right?.[key]);
}

function assertSyntheticResolvedTargets(target) {
  if (!target || typeof target !== "object") failRegistry("invalid_preview_envelope");
  const targets = [
    ...(target.entity ? [target.entity] : []),
    ...(Array.isArray(target.groups) ? target.groups : []),
  ];
  if (targets.some((entry) =>
    typeof entry?.id !== "string" || !entry.id.startsWith("synthetic-"))) {
    failRegistry("invalid_preview_envelope");
  }
}

export function parseSafePreviewEnvelope(input, previewDefinition) {
  exactKeys(input, ROOT_KEYS);
  if (input.schemaVersion !== SAFE_PREVIEW_ENVELOPE_SCHEMA_VERSION) {
    failRegistry("invalid_preview_envelope");
  }
  exactKeys(input.binding, BINDING_KEYS);
  exactKeys(input.target, ["kind", "identity", "synthetic"]);
  exactKeys(input.provenance, ["fixtureOnly", "fixtureKey", "seed"]);
  exactKeys(input.metadata, ["previewKey", "previewVersion", "registryVersion"]);
  exactKeys(input.fixture, [
    "fixtureOnly",
    "fixtureSchemaVersion",
    "fixtureKey",
    "seed",
    "stateKey",
    "frameKey",
    "targetKind",
    "syntheticIdentity",
    "content",
  ]);
  exactKeys(input.resolvedPresentation, [
    "resolverVersion",
    "binding",
    "target",
    "properties",
    "omittedProperties",
    "diagnostics",
    "ok",
  ]);
  exactKeys(input.localDraft, ["schemaVersion", "operations"]);
  assertSyntheticResolvedTargets(input.resolvedPresentation.target);
  if (
    !previewDefinition
    || input.metadata.previewKey !== previewDefinition.key
    || input.metadata.previewVersion !== previewDefinition.version
    || input.metadata.registryVersion !== DESIGN_PREVIEW_REGISTRY_VERSION
    || input.surfaceKey !== input.resolvedPresentation?.target?.surfaceKey
    || input.surfaceKey !== input.fixture?.contentSurfaceKey && input.fixture?.contentSurfaceKey !== undefined
    || !previewDefinition.recipeCompatibility.includes(input.binding.recipeKey)
    || !previewDefinition.surfaceCompatibility.includes(input.surfaceKey)
    || !previewDefinition.supportedFrames.includes(input.frameKey)
    || !previewDefinition.supportedStates.includes(input.stateKey)
    || !previewDefinition.supportedTargetKinds.includes(input.target.kind)
    || input.target.synthetic !== true
    || typeof input.target.identity !== "string"
    || !input.target.identity.startsWith("synthetic-")
    || input.fixture?.fixtureOnly !== true
    || input.fixture?.fixtureSchemaVersion !== "1.0.0"
    || input.fixture?.fixtureKey !== previewDefinition.fixtureKey
    || input.fixture?.stateKey !== input.stateKey
    || input.fixture?.frameKey !== input.frameKey
    || input.fixture?.targetKind !== input.target.kind
    || input.provenance.fixtureOnly !== true
    || input.provenance.fixtureKey !== previewDefinition.fixtureKey
    || input.provenance.seed !== input.fixture?.seed
    || !bindingsMatch(input.binding, input.resolvedPresentation?.binding)
  ) {
    failRegistry("invalid_preview_envelope", { entryKey: previewDefinition?.key || null });
  }
  inspectSafeValue(input);
  const normalized = JSON.parse(canonicalRegistryJson(input));
  if (new TextEncoder().encode(canonicalRegistryJson(normalized)).byteLength > 64 * 1024) {
    failRegistry("invalid_preview_envelope", { reasonKey: "preview.capacity" });
  }
  return deepFreezeRegistryValue(normalized);
}

export function createSafePreviewEnvelope({
  binding,
  surfaceKey,
  target,
  resolvedPresentation,
  localDraft,
  propertySourceDiagnostics = [],
  fixture,
  frameKey,
  stateKey,
  previewDefinition,
  registryVersion,
} = {}) {
  return parseSafePreviewEnvelope({
    schemaVersion: SAFE_PREVIEW_ENVELOPE_SCHEMA_VERSION,
    binding,
    surfaceKey,
    target,
    resolvedPresentation,
    localDraft,
    propertySourceDiagnostics,
    fixture,
    frameKey,
    stateKey,
    provenance: {
      fixtureOnly: true,
      fixtureKey: fixture?.fixtureKey,
      seed: fixture?.seed,
    },
    metadata: {
      previewKey: previewDefinition?.key,
      previewVersion: previewDefinition?.version,
      registryVersion,
    },
  }, previewDefinition);
}
