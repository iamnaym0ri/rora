import { shapeContractBinding } from "../shapeContracts/compatibility.js";

export const DESIGN_STUDIO_BINDING_SCHEMA_VERSION = 1;
export const DESIGN_STUDIO_BINDING_LIFECYCLE_SCHEMA_VERSION = 1;
export const DESIGN_STUDIO_BINDING_STATES = Object.freeze({
  TESTING: "testing",
  SEALED: "sealed",
  SUSPENDED: "suspended",
});
export const DESIGN_STUDIO_SUSPENSION_REASON_CATEGORIES = Object.freeze({
  OPERATOR_EMERGENCY: "operator_emergency",
});

const BINDING_KEYS = Object.freeze([
  "archetypeKey",
  "recipeKey",
  "recipeVersion",
  "contractSchemaVersion",
  "presentationCapabilityVersion",
  "contractHash",
]);
const LIFECYCLE_KEYS = Object.freeze([
  "schemaVersion",
  "state",
  "sealedAt",
  "sealedBy",
  "certificationRef",
  "releaseRef",
  "suspendedAt",
  "suspendedBy",
  "suspensionReasonCategory",
]);
const DESCRIPTOR_KEYS = Object.freeze([
  "schemaVersion",
  "shapeContractBinding",
  "bindingLifecycle",
]);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasExactKeys(value, expected) {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value).sort();
  const required = [...expected].sort();
  return keys.length === required.length && required.every((key, index) => keys[index] === key);
}

function boundedString(value, max) {
  return typeof value === "string"
    && value.length >= 1
    && value.length <= max
    && !value.includes("\u0000");
}

function nullableBoundedString(value, max) {
  return value === null || boundedString(value, max);
}

function timestamp(value) {
  return boundedString(value, 64) && Number.isFinite(Date.parse(value));
}

export function persistedShapeContractBinding(contract) {
  const binding = shapeContractBinding(contract);
  const recipeVersion = Number(binding.recipeVersion);
  if (!Number.isSafeInteger(recipeVersion) || recipeVersion <= 0 || String(recipeVersion) !== binding.recipeVersion) {
    return null;
  }
  return Object.freeze({
    ...binding,
    recipeVersion,
  });
}

export function parsePersistedShapeContractBinding(input) {
  if (!hasExactKeys(input, BINDING_KEYS)) return null;
  if (
    !boundedString(input.archetypeKey, 128)
    || !boundedString(input.recipeKey, 128)
    || !Number.isSafeInteger(input.recipeVersion)
    || input.recipeVersion <= 0
    || !boundedString(input.contractSchemaVersion, 64)
    || !boundedString(input.presentationCapabilityVersion, 64)
    || !boundedString(input.contractHash, 128)
  ) {
    return null;
  }
  return Object.freeze(Object.fromEntries(BINDING_KEYS.map((key) => [key, input[key]])));
}

export function normalizedShapeContractBinding(input) {
  const binding = parsePersistedShapeContractBinding(input);
  return binding ? Object.freeze({ ...binding, recipeVersion: String(binding.recipeVersion) }) : null;
}

export function parseBindingLifecycle(input) {
  if (!hasExactKeys(input, LIFECYCLE_KEYS) || input.schemaVersion !== DESIGN_STUDIO_BINDING_LIFECYCLE_SCHEMA_VERSION) {
    return null;
  }
  const commonSealFields = nullableBoundedString(input.certificationRef, 200)
    && nullableBoundedString(input.releaseRef, 200)
    && nullableBoundedString(input.sealedBy, 128);
  if (!commonSealFields) return null;

  if (input.state === DESIGN_STUDIO_BINDING_STATES.TESTING) {
    if (LIFECYCLE_KEYS.slice(2).some((key) => input[key] !== null)) return null;
  } else if (input.state === DESIGN_STUDIO_BINDING_STATES.SEALED) {
    if (
      !timestamp(input.sealedAt)
      || !boundedString(input.sealedBy, 128)
      || !boundedString(input.certificationRef, 200)
      || !boundedString(input.releaseRef, 200)
      || input.suspendedAt !== null
      || input.suspendedBy !== null
      || input.suspensionReasonCategory !== null
    ) {
      return null;
    }
  } else if (input.state === DESIGN_STUDIO_BINDING_STATES.SUSPENDED) {
    if (
      !timestamp(input.sealedAt)
      || !boundedString(input.sealedBy, 128)
      || !boundedString(input.certificationRef, 200)
      || !boundedString(input.releaseRef, 200)
      || !timestamp(input.suspendedAt)
      || !boundedString(input.suspendedBy, 128)
      || input.suspensionReasonCategory !== DESIGN_STUDIO_SUSPENSION_REASON_CATEGORIES.OPERATOR_EMERGENCY
    ) {
      return null;
    }
  } else {
    return null;
  }

  return Object.freeze(Object.fromEntries(LIFECYCLE_KEYS.map((key) => [key, input[key]])));
}

export function parseDesignStudioBindingDescriptor(input) {
  if (
    !hasExactKeys(input, DESCRIPTOR_KEYS)
    || input.schemaVersion !== DESIGN_STUDIO_BINDING_SCHEMA_VERSION
  ) {
    return null;
  }
  const persistedBinding = parsePersistedShapeContractBinding(input.shapeContractBinding);
  const lifecycle = parseBindingLifecycle(input.bindingLifecycle);
  if (!persistedBinding || !lifecycle) return null;
  return Object.freeze({
    persistedBinding,
    binding: normalizedShapeContractBinding(persistedBinding),
    lifecycle,
  });
}

export function designStudioBindingDescriptorForInstance(instance) {
  return parseDesignStudioBindingDescriptor(instance?.runtime_flags?.designStudio);
}

export function testingDesignStudioBindingDescriptor(contract) {
  const binding = persistedShapeContractBinding(contract);
  if (!binding) return null;
  return Object.freeze({
    schemaVersion: DESIGN_STUDIO_BINDING_SCHEMA_VERSION,
    shapeContractBinding: binding,
    bindingLifecycle: Object.freeze({
      schemaVersion: DESIGN_STUDIO_BINDING_LIFECYCLE_SCHEMA_VERSION,
      state: DESIGN_STUDIO_BINDING_STATES.TESTING,
      sealedAt: null,
      sealedBy: null,
      certificationRef: null,
      releaseRef: null,
      suspendedAt: null,
      suspendedBy: null,
      suspensionReasonCategory: null,
    }),
  });
}
