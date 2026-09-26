import { assertPersistedRecipeCompatibility } from "../shared/recipeCompatibilityGate.js";
import { createHash } from "node:crypto";
import {
  applyPresentationOverrideOperations,
  parseLocalPresentationDraft,
} from "./core/logic/presentationOverridesSchema.mjs";
import {
  canonicalizeShapeValue,
} from "./core/logic/shapeContractCanonicalize.mjs";
import {
  getPresentationProperty,
} from "./core/logic/presentationCapabilitySchema.mjs";
import {
  resolvePresentation,
} from "./core/logic/presentationResolver.mjs";
import { shapeContractBinding } from "../shapeContracts/compatibility.js";
import { configCoreService } from "../configCore/configCoreService.js";
import { ConfigCoreError } from "../configCore/configCoreErrors.js";
import { RESOLVER_VERSION as CONFIG_CORE_RESOLVER_VERSION } from "../configCore/resolverV1.js";
import { validateConfigL0 } from "../configCore/configCoreSchema.js";
import { canonicalToCompilerInput } from "../configCore/legacyTranslator.js";
import { compilePersistedProjection } from "../configCore/runtimeProjection.js";
import { designStudioModel } from "./designStudioModel.js";
import { DesignStudioError } from "./designStudioErrors.js";
import {
  PRODUCTION_SHAPE_CONTRACT_REGISTRY,
} from "./productionContractRegistry.js";
import {
  decodePresentationConfigRegion,
  encodePresentationConfigRegion,
} from "./presentationConfigRegion.js";
import { productionTargetAuthorities } from "./targetAuthorities.js";
import { createResourceImageAuthority } from "./resourceImageAuthority.js";
import { projectRuntimePresentation } from "./runtimePresentationProjection.js";

import { VERSE_CAPABILITY, can, resolveVerseActor } from "../authority/verseAuthority.js";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function exactKeys(input, allowed) {
  return !!input
    && typeof input === "object"
    && !Array.isArray(input)
    && Object.keys(input).every((key) => allowed.includes(key));
}

function presentationDigest(document) {
  return createHash("sha256")
    .update(canonicalizeShapeValue(document), "utf8")
    .digest("hex");
}

function bindingsEqual(expected, actual) {
  if (!expected || typeof expected !== "object" || Array.isArray(expected)) return false;
  const keys = [
    "archetypeKey",
    "recipeKey",
    "recipeVersion",
    "contractSchemaVersion",
    "presentationCapabilityVersion",
    "contractHash",
  ];
  return Object.keys(expected).length === keys.length
    && keys.every((key) =>
      typeof expected[key] === "string"
      && expected[key] === actual[key]);
}

function unavailable(reason) {
  return Object.freeze({ status: "unavailable", reason });
}

function mapConfigCoreError(error) {
  if (!(error instanceof ConfigCoreError)) return null;
  if (error.code === "stale_revision") return new DesignStudioError("stale_revision");
  if (error.code === "idempotency_conflict") {
    return new DesignStudioError("idempotency_conflict");
  }
  if (error.code === "forbidden") return new DesignStudioError("forbidden");
  if (error.code === "not_found") return new DesignStudioError("not_found");
  if (error.code === "rate_limited") return new DesignStudioError("rate_limited");
  if (
    error.code === "authority_unavailable"
    || error.code === "invalidation_unavailable"
  ) {
    return new DesignStudioError("dependency_unavailable");
  }
  return new DesignStudioError("design_studio_unavailable");
}

export function makeDesignStudioService(deps = {}) {
  const model = deps.model || designStudioModel;
  const registry = deps.contractRegistry || PRODUCTION_SHAPE_CONTRACT_REGISTRY;
  const targets = deps.targetAuthorities || productionTargetAuthorities;
  const core = deps.configCoreService || configCoreService;
  const compileProjection = deps.compileProjection || compilePersistedProjection;
  const resourceAuthority = deps.resourceAuthority || createResourceImageAuthority({
    readResourceById: model.readResourceById,
    readResourcesByIds: model.readResourcesByIds,
  });

  async function resolveEligibility({ verseId, actorUserId, throwOnUnavailable = false }) {
    // The production registry is deliberately empty in DS-R4. Fail before any
    // Verse/recipe/config read so ordinary navigation pays no Studio query
    // cost and an ineligible Verse cannot be probed through this boundary.
    if (registry.list().length === 0) {
      if (throwOnUnavailable) throw new DesignStudioError("design_studio_unavailable");
      return unavailable("no_registered_contract");
    }
    const own = await model.readVerseOwnership(verseId);
    if (!own?.exists) {
      if (throwOnUnavailable) throw new DesignStudioError("not_found");
      return unavailable("not_found");
    }
    if (
      own.isPredefined
      || own.ownerUserId == null
      || Number(own.ownerUserId) !== Number(actorUserId)
    ) {
      if (throwOnUnavailable) throw new DesignStudioError("forbidden");
      return unavailable("actor_ineligible");
    }
    // COMMAND PANEL V2 — Phase 1. The requirement is unchanged and deliberately
    // stricter than canonical ownership: Studio needs an ACTIVE OWNER MEMBERSHIP.
    // What changed is that it is now the SAME answer the panel shows, because
    // `verse.design.manage` declares `requiresActiveMembership` and the panel
    // renders the Studio row disabled — with this reason — for an owner whose
    // membership row drifted, instead of enabled and then refused here.
    const membership = await model.readActiveMembership({ verseId, userId: actorUserId });
    const studioActor = resolveVerseActor({
      viewerUserId: actorUserId,
      ownerUserId: own.ownerUserId,
      membership,
    });
    if (!can(studioActor, VERSE_CAPABILITY.DESIGN_MANAGE)) {
      if (throwOnUnavailable) throw new DesignStudioError("forbidden");
      return unavailable("active_owner_membership_required");
    }

    await assertPersistedRecipeCompatibility(verseId);
    const [instance, config] = await Promise.all([
      model.readActiveRecipeInstance(verseId),
      model.readVerseConfigFull(verseId),
    ]);
    if (!instance || instance.status !== "active") {
      if (throwOnUnavailable) throw new DesignStudioError("design_studio_unavailable");
      return unavailable("active_recipe_instance_required");
    }
    const contract = registry.resolveForRecipeInstance(instance);
    if (!contract) {
      if (throwOnUnavailable) throw new DesignStudioError("design_studio_unavailable");
      return unavailable("no_exact_frozen_contract");
    }
    if (
      !config
      || config.config_authority !== "canonical"
      || !contract.compatibility.configSchemaVersions.includes(Number(config.config?.schemaVersion))
      || !contract.compatibility.resolverVersions.includes("design_presentation_resolver_v1")
      || CONFIG_CORE_RESOLVER_VERSION !== "resolver_v1.0.0"
      || config.config?.identity?.archetypeKey !== contract.identity.archetypeKey
      || config.config?.identity?.recipeKey !== contract.identity.recipeKey
      || String(config.config?.identity?.recipeVersion || "") !== contract.identity.recipeVersion
    ) {
      if (throwOnUnavailable) throw new DesignStudioError("design_studio_unavailable");
      return unavailable("config_contract_incompatible");
    }
    return Object.freeze({
      status: "available",
      contract,
      binding: shapeContractBinding(contract),
      recipeInstance: instance,
      config,
      membership,
    });
  }

  function descriptorForEligibility(verseId, eligibility) {
    return Object.freeze({
      status: "available",
      owner: "design_studio",
      intent: Object.freeze({
        type: "OPEN_DESIGN_STUDIO",
        verseId: Number(verseId),
      }),
      binding: eligibility.binding,
    });
  }

  // DS-R5 — the read-only runtime projection.
  //
  // Applied design is presentation, not privilege: every reader of the Verse
  // sees it, so this path deliberately does NOT require ownership. What it does
  // require is an exact frozen binding — an unbound recipe instance returns
  // null and the recipe renders its accepted base, unchanged.
  //
  // It performs no mutation, issues no command, and emits semantic values only.
  async function runtimePresentation({ verseId }) {
    if (registry.list().length === 0) return null;
    const [instance, config] = await Promise.all([
      model.readActiveRecipeInstance(verseId),
      model.readVerseConfigFull(verseId),
    ]);
    if (!instance || instance.status !== "active") return null;
    const contract = registry.resolveForRecipeInstance(instance);
    if (!contract) return null;
    if (
      !config
      || config.config_authority !== "canonical"
      || !contract.compatibility.configSchemaVersions.includes(Number(config.config?.schemaVersion))
    ) {
      return null;
    }
    let overrideDocument;
    try {
      overrideDocument = decodePresentationConfigRegion(
        config.config.presentationOverrides,
        contract,
      );
    } catch {
      return null;
    }
    const surfaces = {};
    for (const surface of contract.presentation.surfaces) {
      const targetContext = {
        authorityValidated: true,
        recipeKey: contract.identity.recipeKey,
        surfaceKey: surface.surfaceKey,
        entity: null,
        groups: [],
        invalidTargets: [],
      };
      const projected = projectRuntimePresentation({
        eligibility: { status: "available", contract },
        overrideDocument,
        targetContext,
        targetAuthority: targets.resolverAuthority(targetContext),
      });
      // A surface whose resolution carries a blocking diagnostic contributes
      // nothing rather than half a theme.
      if (projected) surfaces[surface.surfaceKey] = projected.properties;
    }
    if (Object.keys(surfaces).length !== contract.presentation.surfaces.length) return null;
    return Object.freeze({
      version: "channel_hub_runtime_presentation_v1",
      binding: shapeContractBinding(contract),
      surfaces: Object.freeze(surfaces),
    });
  }

  async function commandDescriptor({ verseId, actorUserId }) {
    const eligibility = await resolveEligibility({ verseId, actorUserId });
    if (eligibility.status !== "available") return null;
    return descriptorForEligibility(verseId, eligibility);
  }

  async function bootstrap({ verseId, actorUserId }) {
    const eligibility = await resolveEligibility({
      verseId,
      actorUserId,
      throwOnUnavailable: true,
    });
    const overrideDocument = decodePresentationConfigRegion(
      eligibility.config.config.presentationOverrides,
      eligibility.contract,
    );
    return {
      version: "design_studio_bootstrap_v1",
      status: "available",
      verseId: Number(verseId),
      recipeInstanceId: String(eligibility.recipeInstance.id),
      configRevision: Number(eligibility.config.config_revision),
      binding: eligibility.binding,
      contract: eligibility.contract,
      overrideDocument,
      command: descriptorForEligibility(verseId, eligibility),
      registryCompatibility: {
        controlRegistryVersion: eligibility.contract.compatibility.controlRegistryVersion,
        previewRegistryVersion: eligibility.contract.compatibility.previewRegistryVersion,
      },
      targetAuthority: {
        version: "presentation_target_authority_v1",
        pageLimit: 50,
      },
      resourceAuthority: {
        controlKey: "resource.image.v1",
        descriptor: "stable_resource_id_only",
        listPath: `/verses/${Number(verseId)}/resources`,
      },
    };
  }

  async function listTargets({ verseId, actorUserId, surfaceKey, cursor, limit }) {
    const eligibility = await resolveEligibility({
      verseId,
      actorUserId,
      throwOnUnavailable: true,
    });
    return targets.listTargets({
      contract: eligibility.contract,
      verseId,
      actorUserId,
      surfaceKey,
      cursor,
      limit,
    });
  }

  async function validateOperationAuthorities({ verseId, contract, draft }) {
    const scopeInputs = new Map();
    for (const operation of draft.operations) {
      const scopeKey = canonicalizeShapeValue(operation.scope);
      if (!scopeInputs.has(scopeKey)) scopeInputs.set(scopeKey, operation.scope);
    }
    const contexts = new Map();
    const resourceInputs = [];
    const uniqueScopes = [...scopeInputs.values()];
    const resolvedContexts = typeof targets.resolveScopes === "function"
      ? await targets.resolveScopes({
          contract,
          verseId,
          actorUserId: draft.actorUserId,
          scopes: uniqueScopes,
        })
      : await Promise.all(uniqueScopes.map((scope) =>
          targets.resolveScope({
            contract,
            verseId,
            actorUserId: draft.actorUserId,
            scope,
          })));
    uniqueScopes.forEach((scope, index) => {
      contexts.set(canonicalizeShapeValue(scope), resolvedContexts[index]);
    });
    for (const operation of draft.operations) {
      if (operation.operation !== "set") continue;
      const property = getPresentationProperty(
        contract,
        operation.scope.surfaceKey,
        operation.propertyKey,
      );
      if (property?.valueSchema?.kind === "resourceImage") {
        resourceInputs.push(operation.value);
      }
    }
    const resourceDescriptors = typeof resourceAuthority.validateMany === "function"
      ? await resourceAuthority.validateMany({
          verseId,
          actorUserId: draft.actorUserId,
          membership: draft.membership,
          descriptors: resourceInputs,
        })
      : await Promise.all(resourceInputs.map((descriptor) =>
        resourceAuthority.validate({
          verseId,
          actorUserId: draft.actorUserId,
          membership: draft.membership,
          descriptor,
        })));
    return { contexts, resourceDescriptors };
  }

  function resolveCandidateForContext({ contract, candidateDocument, context }) {
    const cache = new Map();
    const active = new Set();
    const resolveContext = (nextContext) => {
      const key = canonicalizeShapeValue(nextContext);
      if (cache.has(key)) return cache.get(key);
      if (active.has(key)) return null;
      active.add(key);
      const resolved = resolvePresentation({
        contract,
        overrideDocument: candidateDocument,
        targetContext: nextContext,
        targetAuthority: targets.resolverAuthority(nextContext),
        requireTargetAuthority: true,
        effectiveValueProvider: ({ surfaceKey, propertyKey }) => {
          const dependencyContext = {
            authorityValidated: true,
            recipeKey: contract.identity.recipeKey,
            surfaceKey,
            entity: null,
            groups: [],
            invalidTargets: [],
          };
          return resolveContext(dependencyContext)?.properties?.[propertyKey]?.value;
        },
      });
      active.delete(key);
      cache.set(key, resolved);
      return resolved;
    };
    return resolveContext(context);
  }

  async function prepare({
    verseId,
    actorUserId,
    binding,
    expectedRevision,
    operations,
    allowHistoricalBase = false,
  }) {
    if (!Number.isSafeInteger(Number(expectedRevision)) || Number(expectedRevision) < 1) {
      throw new DesignStudioError("invalid_request");
    }
    const eligibility = await resolveEligibility({
      verseId,
      actorUserId,
      throwOnUnavailable: true,
    });
    if (!bindingsEqual(binding, eligibility.binding)) {
      throw new DesignStudioError("stale_binding");
    }
    let baseConfig = eligibility.config.config;
    if (Number(eligibility.config.config_revision) !== Number(expectedRevision)) {
      if (!allowHistoricalBase) throw new DesignStudioError("stale_revision");
      const historical = await model.readVerseConfigRevision(verseId, Number(expectedRevision));
      if (!historical?.after_config) throw new DesignStudioError("stale_revision");
      baseConfig = historical.after_config;
    }
    const currentDocument = decodePresentationConfigRegion(
      baseConfig.presentationOverrides,
      eligibility.contract,
    );
    let draft;
    try {
      draft = parseLocalPresentationDraft({
        schemaVersion: 1,
        operations,
      }, eligibility.contract);
    } catch {
      throw new DesignStudioError("invalid_request");
    }
    if (draft.operations.length < 1) throw new DesignStudioError("invalid_request");
    const authority = await validateOperationAuthorities({
      verseId,
      contract: eligibility.contract,
      draft: {
        ...draft,
        actorUserId,
        membership: eligibility.membership,
      },
    });
    const candidateDocument = applyPresentationOverrideOperations(
      currentDocument,
      draft.operations,
      eligibility.contract,
    );

    const diagnostics = [];
    const seenDiagnostics = new Set();
    // The candidate is resolved once per touched scope AND once per declared
    // surface, so the same diagnostic legitimately arrives more than once and
    // has to be collapsed. What identifies a diagnostic, though, is not the
    // coordinate alone: one foreground can fail on TWO different beds — its
    // property-level `contrastAgainst` and a per-class `contrastPairs` entry —
    // and those are two separate facts about two separate compositions.
    //
    // Keying on `code:surface:property` collapsed them into one and kept
    // whichever arrived first, which is a real loss: for a Channel Hub mast
    // title it reported 3.34:1 on the wide bed while suppressing 1.19:1 on the
    // compact bed. Every consumer downstream — the owner-facing issue model in
    // `logic/designIssues.mjs`, which exists precisely to name every failing
    // bed, and the colour-repair suggestions computed from the required and
    // measured ratios — was then reasoning from the friendlier of two real
    // failures, and a repair computed against the wrong bed still fails.
    //
    // The key below is the same identity `designIssues.observationKey` uses:
    // code, coordinate, background coordinate, class. It can only ever ADD
    // diagnostics, never remove one, so no verdict changes — `blocking` is
    // computed from severity and every group already contributed at least one
    // entry.
    const collect = (result) => {
      for (const entry of result?.diagnostics || []) {
        const background = entry.detail?.background;
        const key = [
          entry.code,
          entry.surfaceKey,
          entry.propertyKey,
          background ? `${background.surfaceKey}:${background.propertyKey}` : "-",
          entry.detail?.classKey || "*",
        ].join("|");
        if (seenDiagnostics.has(key)) continue;
        seenDiagnostics.add(key);
        diagnostics.push(entry);
      }
    };
    for (const context of authority.contexts.values()) {
      collect(resolveCandidateForContext({
        contract: eligibility.contract,
        candidateDocument,
        context,
      }));
    }
    // DS-R5 — the FINAL COMBINED CANDIDATE, not just the surfaces the caller
    // happened to touch. A foreground can read on a background that lives on
    // another surface and in another presentation class, so changing one
    // coordinate can invalidate a pair the operation never mentions. Resolving
    // every declared surface at Verse scope is pure and cheap (no I/O), and it
    // is the only way an atomic preset or a cross-surface edit can be judged
    // after resolution rather than property-by-property against stale siblings.
    for (const surface of eligibility.contract.presentation.surfaces) {
      collect(resolveCandidateForContext({
        contract: eligibility.contract,
        candidateDocument,
        context: {
          authorityValidated: true,
          recipeKey: eligibility.contract.identity.recipeKey,
          surfaceKey: surface.surfaceKey,
          entity: null,
          groups: [],
          invalidTargets: [],
        },
      }));
    }
    const blockingDiagnostics = diagnostics.filter((entry) => entry.severity === "error");
    const region = encodePresentationConfigRegion(candidateDocument);
    const afterConfig = {
      ...baseConfig,
      presentationOverrides: region,
    };
    try {
      validateConfigL0(afterConfig);
    } catch {
      throw new DesignStudioError("invalid_request");
    }
    const changedScopes = [...new Set(draft.operations.map((operation) =>
      canonicalizeShapeValue(operation.scope)))].sort();
    const changedProperties = [...new Set(draft.operations.map((operation) =>
      `${canonicalizeShapeValue(operation.scope)}:${operation.propertyKey}`))].sort();
    const affectedSurfaces = [...new Set(draft.operations.map((operation) =>
      operation.scope.surfaceKey))].sort();
    const affectedTargets = [...new Set(draft.operations.map((operation) =>
      canonicalizeShapeValue(operation.scope)))].sort();

    return {
      eligibility,
      currentDocument,
      candidateDocument,
      draft,
      afterConfig,
      impact: {
        concern: "design_studio.presentation",
        expectedRevision: Number(expectedRevision),
        nextRevision: Number(expectedRevision) + 1,
        changedScopeCount: changedScopes.length,
        changedPropertyCount: changedProperties.length,
        resourceReferenceCount: authority.resourceDescriptors.length,
        resourceChecks: {
          checked: authority.resourceDescriptors.length,
          accepted: authority.resourceDescriptors.length,
        },
        diagnostics,
        blocking: blockingDiagnostics.length > 0,
        presentationDigest: presentationDigest(candidateDocument),
        candidateRevisionToken: presentationDigest(candidateDocument),
        affectedSurfaces,
        affectedTargets,
        operationCount: draft.operations.length,
        safeDiff: {
          changedProperties,
        },
      },
    };
  }

  async function dryRun(input) {
    if (!exactKeys(input, [
      "verseId",
      "actorUserId",
      "binding",
      "expectedRevision",
      "operations",
    ])) {
      throw new DesignStudioError("invalid_request");
    }
    const prepared = await prepare({ ...input, allowHistoricalBase: false });
    return {
      status: prepared.impact.blocking ? "blocked" : "ready",
      dryRun: true,
      binding: prepared.eligibility.binding,
      baseRevision: Number(prepared.eligibility.config.config_revision),
      configRevision: Number(prepared.eligibility.config.config_revision),
      ...prepared.impact,
    };
  }

  async function apply(input) {
    if (
      !exactKeys(input, [
        "verseId",
        "actorUserId",
        "binding",
        "expectedRevision",
        "operations",
        "idempotencyKey",
      ])
      || typeof input.idempotencyKey !== "string"
      || !UUID_RE.test(input.idempotencyKey)
    ) {
      throw new DesignStudioError("invalid_idempotency_key");
    }
    const prepared = await prepare({ ...input, allowHistoricalBase: true });
    if (prepared.impact.blocking) throw new DesignStudioError("invalid_request");

    const builder = await model.readVerseBuilderState(input.verseId);
    const compiledPayload = compileProjection({
      templateKey: builder?.templateKey,
      compilerInput: canonicalToCompilerInput(prepared.afterConfig),
      verseId: input.verseId,
    });
    const payloadVersion = Number(builder?.payloadVersion || 1) + 1;
    try {
      const result = await core.applyMutation({
        verseId: input.verseId,
        actorUserId: input.actorUserId,
        expectedRevision: Number(input.expectedRevision),
        mutationClass: "previewed",
        sideEffectClass: "none",
        patch: { presentationOverrides: prepared.afterConfig.presentationOverrides },
        afterConfig: prepared.afterConfig,
        touchedPaths: ["/presentationOverrides"],
        idempotencyKey: input.idempotencyKey,
        compiledPayload,
        payloadVersion,
        impactMetadata: {
          concern: prepared.impact.concern,
          binding: prepared.eligibility.binding,
          operationCount: prepared.impact.operationCount,
          changedScopeCount: prepared.impact.changedScopeCount,
          changedPropertyCount: prepared.impact.changedPropertyCount,
          resourceReferenceCount: prepared.impact.resourceReferenceCount,
          presentationDigest: prepared.impact.presentationDigest,
          affectedSurfaces: prepared.impact.affectedSurfaces,
        },
        events: [{
          eventType: "config.applied",
          subjectType: "verse_presentation",
          subjectId: String(input.verseId),
          privacyClass: "internal",
          payload: { concern: "design_studio.presentation" },
        }],
      });
      return {
        status: result.replayed === true ? "replayed" : "accepted",
        dryRun: false,
        binding: prepared.eligibility.binding,
        configRevision: Number(result.revision),
        replayed: result.replayed === true,
        overrideDocument: prepared.candidateDocument,
        presentationDigest: prepared.impact.presentationDigest,
        effectiveHash: result.effectiveHash,
      };
    } catch (error) {
      const mapped = mapConfigCoreError(error);
      if (mapped) throw mapped;
      throw error;
    }
  }

  return Object.freeze({
    resolveEligibility,
    commandDescriptor,
    runtimePresentation,
    bootstrap,
    listTargets,
    dryRun,
    apply,
  });
}

export const designStudioService = makeDesignStudioService();
