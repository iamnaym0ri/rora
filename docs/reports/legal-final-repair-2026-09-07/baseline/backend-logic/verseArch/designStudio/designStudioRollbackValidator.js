import {
  canonicalizeShapeValue,
} from "./core/logic/shapeContractCanonicalize.mjs";
import {
  getPresentationProperty,
} from "./core/logic/presentationCapabilitySchema.mjs";
import { ConfigCoreValidationError } from "../configCore/configCoreSchema.js";
import { shapeContractBinding } from "../shapeContracts/compatibility.js";
import { designStudioModel } from "./designStudioModel.js";
import {
  decodePresentationConfigRegion,
} from "./presentationConfigRegion.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
} from "./productionContractRegistry.js";
import { createResourceImageAuthority } from "./resourceImageAuthority.js";
import {
  projectRuntimePresentation,
} from "./runtimePresentationProjection.js";
import { productionTargetAuthorities } from "./targetAuthorities.js";

function fail() {
  throw new ConfigCoreValidationError(
    "invalid_config",
    "The historical Design Studio state is not valid under current authority.",
  );
}

export function makeDesignStudioRollbackValidator(deps = {}) {
  const model = deps.model || designStudioModel;
  const registry = deps.contractRegistry || PRODUCTION_SHAPE_CONTRACT_REGISTRY;
  const targets = deps.targetAuthorities || productionTargetAuthorities;
  const resources = deps.resourceAuthority || createResourceImageAuthority({
    readResourceById: model.readResourceById,
    readResourcesByIds: model.readResourcesByIds,
  });

  return async function validateDesignStudioRollback({
    verseId,
    actorUserId,
    targetConfig,
    currentConfig,
  }) {
    const targetRegion = targetConfig?.presentationOverrides;
    const currentRegion = currentConfig?.presentationOverrides;
    if (targetRegion === undefined && currentRegion === undefined) return null;

    const [instance, membership] = await Promise.all([
      model.readActiveRecipeInstance(verseId),
      model.readActiveMembership({ verseId, userId: actorUserId }),
    ]);
    const contract = registry.resolveForRecipeInstance(instance);
    if (
      !contract
      || !membership
      || membership.status !== "active"
      || String(membership.role || "").toLowerCase() !== "owner"
      || targetConfig?.identity?.archetypeKey !== contract.identity.archetypeKey
      || targetConfig?.identity?.recipeKey !== contract.identity.recipeKey
      || String(targetConfig?.identity?.recipeVersion || "") !== contract.identity.recipeVersion
    ) {
      fail();
    }

    let document;
    try {
      document = decodePresentationConfigRegion(targetRegion, contract);
    } catch {
      fail();
    }
    const scopes = document.deltas.map((delta) => delta.scope);
    let contexts;
    try {
      contexts = await targets.resolveScopes({
        contract,
        verseId,
        actorUserId,
        scopes,
      });
    } catch {
      fail();
    }
    if (!Array.isArray(contexts) || contexts.length !== scopes.length) fail();

    const resourceDescriptors = [];
    for (const delta of document.deltas) {
      for (const [propertyKey, value] of Object.entries(delta.values)) {
        const property = getPresentationProperty(
          contract,
          delta.scope.surfaceKey,
          propertyKey,
        );
        if (property?.valueSchema?.kind === "resourceImage") {
          resourceDescriptors.push(value);
        }
      }
    }
    try {
      await resources.validateMany({
        verseId,
        actorUserId,
        membership,
        descriptors: resourceDescriptors,
      });
    } catch {
      fail();
    }

    const eligibility = { status: "available", contract };
    for (let index = 0; index < contexts.length; index += 1) {
      const context = contexts[index];
      const projected = projectRuntimePresentation({
        eligibility,
        overrideDocument: document,
        targetContext: context,
        targetAuthority: targets.resolverAuthority(context),
      });
      if (!projected) fail();
    }

    // A rollback restores a complete historical document. Validate that whole
    // composition, not only the scopes that happen to have stored deltas: a
    // value on one surface can participate in a contrast pair rendered on a
    // different surface. This mirrors the dry-run gate's all-surface check and
    // keeps rollback from accepting a document Apply would reject today.
    for (const surface of contract.presentation.surfaces) {
      const context = {
        authorityValidated: true,
        recipeKey: contract.identity.recipeKey,
        surfaceKey: surface.surfaceKey,
        entity: null,
        groups: [],
        invalidTargets: [],
      };
      const projected = projectRuntimePresentation({
        eligibility,
        overrideDocument: document,
        targetContext: context,
        targetAuthority: targets.resolverAuthority(context),
      });
      if (!projected) fail();
    }

    return Object.freeze({
      concern: "design_studio.presentation",
      binding: shapeContractBinding(contract),
      validatedScopeCount: new Set(scopes.map(canonicalizeShapeValue)).size,
      validatedResourceCount: resourceDescriptors.length,
    });
  };
}

export const validateDesignStudioRollback =
  makeDesignStudioRollbackValidator();
