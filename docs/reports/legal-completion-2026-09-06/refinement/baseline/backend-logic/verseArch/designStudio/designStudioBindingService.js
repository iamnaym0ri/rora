import { shapeContractBinding } from "../shapeContracts/compatibility.js";
import {
  DESIGN_STUDIO_BINDING_STATES,
  designStudioBindingDescriptorForInstance,
  persistedShapeContractBinding,
} from "./designStudioBindingLifecycle.js";
import { designStudioBindingModel } from "./designStudioBindingModel.js";
import { DesignStudioBindingError } from "./designStudioBindingErrors.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
} from "./productionContractRegistry.js";
import { decodePresentationConfigRegion } from "./presentationConfigRegion.js";

const ACTIONS = new Set(["bind", "unbind", "seal", "suspend", "resume", "rotate"]);
const HASH_PATTERN = /^sha256:[0-9a-f]{64}$/;

function boundedText(value, max) {
  const normalized = typeof value === "string" ? value.trim() : "";
  if (!normalized || normalized.length > max || normalized.includes("\u0000")) {
    throw new DesignStudioBindingError("invalid_request");
  }
  return normalized;
}

function contractMatchesInstance(contract, instance) {
  return !!contract
    && contract.identity.archetypeKey === instance.archetype_key
    && contract.identity.recipeKey === instance.recipe_key
    && contract.identity.recipeVersion === String(instance.recipe_version || "1");
}

function contractIsProductionEligible(contract) {
  return !!contract
    && contract.identity.status === "frozen"
    && contract.metadata?.testOnly === false
    && contract.metadata?.freezeState?.canonicalEligible === true
    && contract.metadata?.freezeState?.newInstanceEligible === true;
}

function bindingMatchesInstance(binding, instance) {
  return !!binding
    && binding.archetypeKey === instance.archetype_key
    && binding.recipeKey === instance.recipe_key
    && String(binding.recipeVersion) === String(instance.recipe_version || "1");
}

function contractMatchesConfig(contract, config) {
  return !!contract
    && !!config
    && config.config_authority === "canonical"
    && contract.compatibility.configSchemaVersions.includes(Number(config.config?.schemaVersion))
    && contract.compatibility.resolverVersions.includes("design_presentation_resolver_v1")
    && config.config?.identity?.archetypeKey === contract.identity.archetypeKey
    && config.config?.identity?.recipeKey === contract.identity.recipeKey
    && String(config.config?.identity?.recipeVersion || "") === contract.identity.recipeVersion;
}

function samePersistedBinding(left, right) {
  if (!left || !right) return false;
  return [
    "archetypeKey",
    "recipeKey",
    "recipeVersion",
    "contractSchemaVersion",
    "presentationCapabilityVersion",
    "contractHash",
  ].every((key) => left[key] === right[key]);
}

function presentationState(config, contract) {
  const region = config?.config?.presentationOverrides;
  if (region === undefined || region === null) {
    return Object.freeze({ present: false, compatible: true, hasValues: false });
  }
  try {
    const document = decodePresentationConfigRegion(region, contract);
    return Object.freeze({
      present: true,
      compatible: true,
      hasValues: Array.isArray(document.deltas) && document.deltas.length > 0,
    });
  } catch {
    return Object.freeze({ present: true, compatible: false, hasValues: null });
  }
}

function mapPersistenceError(error) {
  if (error instanceof DesignStudioBindingError) return error;
  const code = String(error?.code || "");
  if (code === "DSB02") return new DesignStudioBindingError("not_found");
  if (code === "DSB03") return new DesignStudioBindingError("mutation_conflict");
  if (code === "DSB04") return new DesignStudioBindingError("transition_forbidden");
  if (code === "DSB05") return new DesignStudioBindingError("stale_contract");
  if (code === "DSB01") return new DesignStudioBindingError("invalid_request");
  return new DesignStudioBindingError("dependency_unavailable");
}

export function makeDesignStudioBindingService(deps = {}) {
  const model = deps.model || designStudioBindingModel;
  const registry = deps.contractRegistry || PRODUCTION_SHAPE_CONTRACT_REGISTRY;
  const toPersistedBinding = deps.persistedBindingForContract || persistedShapeContractBinding;
  const toCanonicalBinding = deps.canonicalBindingForContract || shapeContractBinding;

  function registeredContractForInstance(instance, contractHash) {
    if (typeof contractHash !== "string" || !HASH_PATTERN.test(contractHash)) {
      throw new DesignStudioBindingError("unknown_contract");
    }
    const matches = registry.list().filter((contract) =>
      contract.identity.contractHash === contractHash
      && contractMatchesInstance(contract, instance)
      && contractIsProductionEligible(contract));
    if (matches.length !== 1) throw new DesignStudioBindingError("unknown_contract");
    const contract = matches[0];
    const exact = registry.getExact(toCanonicalBinding(contract));
    if (exact !== contract) throw new DesignStudioBindingError("unknown_contract");
    return contract;
  }

  async function loadContext(verseIdInput) {
    const verseId = Number(verseIdInput);
    if (!Number.isSafeInteger(verseId) || verseId <= 0) {
      throw new DesignStudioBindingError("invalid_request");
    }
    const [verse, instances, config] = await Promise.all([
      model.readVerseOwnership(verseId),
      model.readActiveRecipeInstances(verseId),
      model.readCanonicalConfig(verseId),
    ]);
    if (!verse) throw new DesignStudioBindingError("not_found");
    if (Number(verse.verse_id) !== verseId) throw new DesignStudioBindingError("not_found");
    if (verse.is_predefined === true || verse.owner_user_id == null) {
      throw new DesignStudioBindingError("predefined_verse");
    }
    if (verse.status !== "active") throw new DesignStudioBindingError("inactive_verse");
    if (!config || config.config_authority !== "canonical") {
      throw new DesignStudioBindingError("pinned_legacy");
    }
    if (instances.length === 0) throw new DesignStudioBindingError("missing_recipe_instance");
    if (instances.length !== 1) throw new DesignStudioBindingError("ambiguous_recipe_instance");
    const instance = instances[0];
    if (instance.status !== "active" || Number(instance.verse_id) !== verseId) {
      throw new DesignStudioBindingError("missing_recipe_instance");
    }
    const rawDescriptor = instance.runtime_flags?.designStudio;
    const descriptor = designStudioBindingDescriptorForInstance(instance);
    if (rawDescriptor !== undefined && rawDescriptor !== null && !descriptor) {
      throw new DesignStudioBindingError("invalid_binding_state");
    }
    if (descriptor && !bindingMatchesInstance(descriptor.persistedBinding, instance)) {
      throw new DesignStudioBindingError("incompatible_recipe_instance");
    }
    const eligibleContracts = registry.list().filter((contract) =>
      contractMatchesInstance(contract, instance) && contractIsProductionEligible(contract));
    if (!descriptor && eligibleContracts.length === 0) {
      throw new DesignStudioBindingError("incompatible_recipe_instance");
    }
    const contract = descriptor ? registry.getExact(descriptor.binding) : null;
    const inspectionContract = contract || (eligibleContracts.length === 1 ? eligibleContracts[0] : null);
    return Object.freeze({ verseId, verse, instance, config, descriptor, contract, inspectionContract });
  }

  function inspectResult(context) {
    const { verseId, verse, instance, config, descriptor, contract, inspectionContract } = context;
    const presentation = inspectionContract
      ? presentationState(config, inspectionContract)
      : Object.freeze({
          present: config?.config?.presentationOverrides != null,
          compatible: false,
          hasValues: null,
        });
    const registryRecognized = !!descriptor && !!contract && contractMatchesInstance(contract, instance);
    const configCompatible = registryRecognized && contractMatchesConfig(contract, config);
    const resolverRecognized = registry.resolveForRecipeInstance(instance) === contract && !!contract;
    const lifecycle = descriptor?.lifecycle || null;
    return Object.freeze({
      verseId,
      verseLabel: typeof verse.slug === "string" ? verse.slug.slice(0, 160) : null,
      recipeInstanceId: String(instance.id),
      archetypeKey: instance.archetype_key,
      recipeKey: instance.recipe_key,
      recipeVersion: Number(instance.recipe_version),
      instanceStatus: instance.status,
      bound: !!descriptor,
      lifecycleState: lifecycle?.state || "unbound",
      binding: descriptor?.persistedBinding || null,
      registryRecognized,
      ownerCommandEligible: resolverRecognized && configCompatible && presentation.compatible,
      presentationOverridesPresent: presentation.present,
      compatibleDormantPresentationOverrides:
        presentation.present && presentation.compatible && presentation.hasValues === true,
      presentationStateCompatible: presentation.compatible,
      sealedAt: lifecycle?.sealedAt || null,
      certificationRef: lifecycle?.certificationRef || null,
      releaseRef: lifecycle?.releaseRef || null,
      suspensionReasonCategory: lifecycle?.suspensionReasonCategory || null,
    });
  }

  async function inspect({ verseId }) {
    return inspectResult(await loadContext(verseId));
  }

  function requireExpectedHash(value) {
    if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
      throw new DesignStudioBindingError("invalid_request");
    }
    return value;
  }

  function requireCurrentHash(context, expectedContractHash) {
    const expected = requireExpectedHash(expectedContractHash);
    if (context.descriptor?.persistedBinding.contractHash !== expected) {
      throw new DesignStudioBindingError("stale_contract");
    }
    return expected;
  }

  function requireRegisteredCurrentContract(context) {
    if (
      !context.contract
      || !contractMatchesInstance(context.contract, context.instance)
      || !contractIsProductionEligible(context.contract)
    ) {
      throw new DesignStudioBindingError("unknown_contract");
    }
    if (!contractMatchesConfig(context.contract, context.config)) {
      throw new DesignStudioBindingError("incompatible_recipe_instance");
    }
    return context.contract;
  }

  function requireCompatiblePresentation(context, contract) {
    const state = presentationState(context.config, contract);
    if (!state.compatible) throw new DesignStudioBindingError("incompatible_presentation_state");
    return state;
  }

  async function mutate({
    action,
    verseId,
    expectedContractHash = null,
    nextContractHash = null,
    certificationRef = null,
    releaseRef = null,
    reason = null,
    acknowledgeDormantOverrides = false,
    operatorId = null,
    dryRun = true,
  } = {}) {
    if (!ACTIONS.has(action)) throw new DesignStudioBindingError("invalid_request");
    const context = await loadContext(verseId);
    let nextBinding = null;
    let plannedState = null;
    let replayCandidate = false;

    if (action === "bind") {
      const expected = requireExpectedHash(expectedContractHash);
      const target = registeredContractForInstance(context.instance, expected);
      if (!contractMatchesConfig(target, context.config)) {
        throw new DesignStudioBindingError("incompatible_recipe_instance");
      }
      const presentation = requireCompatiblePresentation(context, target);
      if (presentation.hasValues && acknowledgeDormantOverrides !== true) {
        throw new DesignStudioBindingError("dormant_overrides_ack_required");
      }
      nextBinding = toPersistedBinding(target);
      if (!nextBinding) throw new DesignStudioBindingError("unknown_contract");
      if (context.descriptor) {
        replayCandidate = context.descriptor.lifecycle.state === DESIGN_STUDIO_BINDING_STATES.TESTING
          && samePersistedBinding(context.descriptor.persistedBinding, nextBinding);
        if (!replayCandidate) throw new DesignStudioBindingError("transition_forbidden");
      }
      plannedState = DESIGN_STUDIO_BINDING_STATES.TESTING;
    } else if (action === "unbind") {
      requireCurrentHash(context, expectedContractHash);
      boundedText(reason, 500);
      if (context.descriptor.lifecycle.state !== DESIGN_STUDIO_BINDING_STATES.TESTING) {
        throw new DesignStudioBindingError("transition_forbidden");
      }
      plannedState = "unbound";
    } else if (action === "seal") {
      requireCurrentHash(context, expectedContractHash);
      boundedText(certificationRef, 200);
      boundedText(releaseRef, 200);
      const contract = requireRegisteredCurrentContract(context);
      requireCompatiblePresentation(context, contract);
      if (context.descriptor.lifecycle.state === DESIGN_STUDIO_BINDING_STATES.SEALED) {
        replayCandidate = context.descriptor.lifecycle.certificationRef === certificationRef.trim()
          && context.descriptor.lifecycle.releaseRef === releaseRef.trim();
        if (!replayCandidate) throw new DesignStudioBindingError("transition_forbidden");
      } else if (context.descriptor.lifecycle.state !== DESIGN_STUDIO_BINDING_STATES.TESTING) {
        throw new DesignStudioBindingError("transition_forbidden");
      }
      plannedState = DESIGN_STUDIO_BINDING_STATES.SEALED;
    } else if (action === "suspend") {
      boundedText(reason, 500);
      if (context.descriptor?.lifecycle.state === DESIGN_STUDIO_BINDING_STATES.SUSPENDED) {
        replayCandidate = true;
      } else if (context.descriptor?.lifecycle.state !== DESIGN_STUDIO_BINDING_STATES.SEALED) {
        throw new DesignStudioBindingError("transition_forbidden");
      }
      plannedState = DESIGN_STUDIO_BINDING_STATES.SUSPENDED;
    } else if (action === "resume") {
      if (context.descriptor?.lifecycle.state !== DESIGN_STUDIO_BINDING_STATES.SUSPENDED) {
        throw new DesignStudioBindingError("transition_forbidden");
      }
      const contract = requireRegisteredCurrentContract(context);
      requireCompatiblePresentation(context, contract);
      plannedState = DESIGN_STUDIO_BINDING_STATES.SEALED;
    } else if (action === "rotate") {
      requireCurrentHash(context, expectedContractHash);
      boundedText(reason, 500);
      if (
        context.descriptor.lifecycle.state !== DESIGN_STUDIO_BINDING_STATES.SEALED
        && context.descriptor.lifecycle.state !== DESIGN_STUDIO_BINDING_STATES.SUSPENDED
      ) {
        throw new DesignStudioBindingError("transition_forbidden");
      }
      const target = registeredContractForInstance(context.instance, requireExpectedHash(nextContractHash));
      if (target.identity.contractHash === context.descriptor.persistedBinding.contractHash) {
        throw new DesignStudioBindingError("invalid_request");
      }
      if (!contractMatchesConfig(target, context.config)) {
        throw new DesignStudioBindingError("incompatible_recipe_instance");
      }
      requireCompatiblePresentation(context, target);
      nextBinding = toPersistedBinding(target);
      if (!nextBinding) throw new DesignStudioBindingError("unknown_contract");
      plannedState = DESIGN_STUDIO_BINDING_STATES.TESTING;
    }

    if (dryRun) {
      return Object.freeze({
        ok: true,
        action,
        dryRun: true,
        replayCandidate,
        verseId: context.verseId,
        recipeInstanceId: String(context.instance.id),
        currentState: context.descriptor?.lifecycle.state || "unbound",
        plannedState,
        currentContractHash: context.descriptor?.persistedBinding.contractHash || null,
        nextContractHash: nextBinding?.contractHash || null,
        presentationOverridesPreserved: true,
      });
    }

    const safeOperatorId = boundedText(operatorId, 128);
    try {
      const result = await model.applyBindingLifecycle({
        verseId: context.verseId,
        recipeInstanceId: context.instance.id,
        operatorId: safeOperatorId,
        action,
        expectedContractHash,
        nextBinding,
        certificationRef: certificationRef?.trim() || null,
        releaseRef: releaseRef?.trim() || null,
        reason: reason?.trim() || null,
      });
      const after = await loadContext(context.verseId);
      const safeAfter = inspectResult(after);
      if (safeAfter.lifecycleState !== plannedState) {
        throw new DesignStudioBindingError("mutation_conflict");
      }
      if (
        ["bind", "seal", "resume", "rotate"].includes(action)
        && registry.resolveForRecipeInstance(after.instance) !== after.contract
      ) {
        throw new DesignStudioBindingError("mutation_conflict");
      }
      if (
        ["unbind", "suspend"].includes(action)
        && registry.resolveForRecipeInstance(after.instance) !== null
      ) {
        throw new DesignStudioBindingError("mutation_conflict");
      }
      return Object.freeze({
        ok: true,
        action,
        dryRun: false,
        replayed: result?.replayed === true,
        presentationOverridesPreserved: true,
        inspect: safeAfter,
      });
    } catch (error) {
      throw mapPersistenceError(error);
    }
  }

  return Object.freeze({ inspect, mutate });
}

export const designStudioBindingService = makeDesignStudioBindingService();
