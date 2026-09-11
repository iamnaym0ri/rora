// Variant Reachability Audit — the Design Studio verdict probe.
//
// Answers one question with no database, no request and no write: *would the
// Design Studio dry-run block this presentation?* It exists because the thing
// that actually kills a generated Verse is `designStudioService.dryRun`
// returning `status: "blocked"`, and reproducing that verdict offline is the
// only way to sweep thousands of candidate values without creating anything.
//
// FIDELITY IS THE WHOLE POINT. This mirrors `designStudioService.prepare()`'s
// resolution loop exactly — the same recursive `effectiveValueProvider`, the
// same "resolve EVERY declared surface at Verse scope" sweep, the same
// diagnostic collection. What it deliberately omits is everything upstream of
// the verdict: eligibility, ownership, membership, revision, resource
// authorities and the config write. Those are I/O and they cannot change a
// contrast result.
//
// It returns BOTH the raw diagnostics the resolver emitted and the deduplicated
// set the service actually returns to a caller, because the difference between
// those two is itself a finding.

import {
  applyPresentationOverrideOperations,
  createEmptyPresentationOverrides,
  parseLocalPresentationDraft,
} from "../../verseArch/designStudio/core/logic/presentationOverridesSchema.mjs";
import { resolvePresentation } from "../../verseArch/designStudio/core/logic/presentationResolver.mjs";
import { canonicalizeShapeValue } from "../../verseArch/designStudio/core/logic/shapeContractCanonicalize.mjs";
import { buildDesignIssues } from "../../verseArch/designStudio/core/logic/designIssues.mjs";
import { productionTargetAuthorities } from "../../verseArch/designStudio/targetAuthorities.js";
import { PRODUCTION_SHAPE_CONTRACT_REGISTRY } from "../../verseArch/designStudio/productionContractRegistry.js";
import { repairBlockingDiagnostics } from "../../verseArch/translation/core/presentationRepair.mjs";

/** The production contract a choice space was actually built from. */
export function contractForChoiceSpace(choiceSpace) {
  const contract = PRODUCTION_SHAPE_CONTRACT_REGISTRY.list().find((entry) =>
    entry.identity.contractHash === choiceSpace.contract.contractHash);
  if (!contract) {
    throw new Error(`no registered contract for ${choiceSpace.contract.contractHash}`);
  }
  return contract;
}

// Byte-for-byte the service's own candidate resolution, including the cycle
// guard: a cross-surface dependency can point back at the surface that asked.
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
      targetAuthority: productionTargetAuthorities.resolverAuthority(nextContext),
      requireTargetAuthority: true,
      effectiveValueProvider: ({ surfaceKey, propertyKey }) => resolveContext({
        authorityValidated: true,
        recipeKey: contract.identity.recipeKey,
        surfaceKey,
        entity: null,
        groups: [],
        invalidTargets: [],
      })?.properties?.[propertyKey]?.value,
    });
    active.delete(key);
    cache.set(key, resolved);
    return resolved;
  };
  return resolveContext(context);
}

/**
 * @param {object} input
 * @param {object} input.contract    a production Shape Contract
 * @param {Array}  input.operations  Design Studio `set` operations
 * @returns {{ blocking: boolean, diagnostics: Array, rawDiagnostics: Array, issues: Array }}
 */
export function judgePresentation({ contract, operations }) {
  const current = createEmptyPresentationOverrides(contract);
  const draft = parseLocalPresentationDraft({ schemaVersion: 1, operations }, contract);
  const candidate = applyPresentationOverrideOperations(current, draft.operations, contract);

  const rawDiagnostics = [];
  const diagnostics = [];
  const seen = new Set();
  for (const surface of contract.presentation.surfaces) {
    const resolved = resolveCandidateForContext({
      contract,
      candidateDocument: candidate,
      context: {
        authorityValidated: true,
        recipeKey: contract.identity.recipeKey,
        surfaceKey: surface.surfaceKey,
        entity: null,
        groups: [],
        invalidTargets: [],
      },
    });
    for (const entry of resolved?.diagnostics || []) {
      rawDiagnostics.push(entry);
      // The service's dedupe key, restated here so a change to it shows up as a
      // change in this probe's output rather than silently diverging. It keys
      // on the full observation identity — coordinate AND bed AND class —
      // because one foreground can fail on two different beds and those are two
      // facts, not one repeated.
      const background = entry.detail?.background;
      const key = [
        entry.code,
        entry.surfaceKey,
        entry.propertyKey,
        background ? `${background.surfaceKey}:${background.propertyKey}` : "-",
        entry.detail?.classKey || "*",
      ].join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      diagnostics.push(entry);
    }
  }
  const { issues } = buildDesignIssues(rawDiagnostics, {
    surfaceOrder: contract.presentation.surfaces.map((surface) => surface.surfaceKey),
  });
  return {
    blocking: diagnostics.some((entry) => entry.severity === "error"),
    diagnostics,
    rawDiagnostics,
    issues,
  };
}

/**
 * The verdict a generated plan actually receives, including the resolver's
 * repair rounds.
 *
 * Two numbers matter and they are different questions. `blocking` is whether the
 * model's own choice cleared the floor — a rising raw rate means the model is
 * choosing worse, and repair must never be allowed to hide that. `blockingAfterRepair`
 * is whether the Verse survives, which is what an owner experiences.
 *
 * Runs the real `repairBlockingDiagnostics` against the real verdict, so it
 * cannot drift from what the resolver would do.
 */
export function judgeGeneratedPlan({ contract, choiceSpace, preset, overrides = [], maxRounds = 3 }) {
  let operations = operationsForPlan({ preset, overrides });
  let verdict = judgePresentation({ contract, operations });
  const blocking = verdict.blocking;
  const repairs = [];
  let unrepaired = [];
  const plan = { presentation: { presetKey: preset.presetKey, overrides } };
  for (let round = 1; verdict.blocking && round <= maxRounds; round += 1) {
    const attempt = repairBlockingDiagnostics({
      diagnostics: verdict.diagnostics, operations, choiceSpace, plan,
    });
    unrepaired = attempt.blocked;
    if (attempt.repairs.length === 0) break;
    operations = attempt.operations;
    repairs.push(...attempt.repairs.map((entry) => ({ ...entry, round })));
    verdict = judgePresentation({ contract, operations });
  }
  return {
    blocking,
    blockingAfterRepair: verdict.blocking,
    repairs,
    unrepaired,
    diagnostics: verdict.diagnostics,
  };
}

/** Choice-space preset entries and plan overrides -> Design Studio operations. */
export function operationsFor(entries) {
  return entries.map((entry) => ({
    operation: "set",
    scope: { kind: "verse", surfaceKey: entry.surfaceKey },
    propertyKey: entry.propertyKey,
    value: entry.value,
  }));
}

/**
 * The operations a generated plan actually produces: the preset, with any
 * override REPLACING the preset's entry at the same coordinate. Mirrors
 * `resolver.expandPresentationOperations`, which is the thing under test.
 */
export function operationsForPlan({ preset, overrides = [] }) {
  const byCoordinate = new Map();
  for (const entry of preset.entries) {
    byCoordinate.set(`${entry.surfaceKey}.${entry.propertyKey}`, entry);
  }
  for (const override of overrides) {
    byCoordinate.set(`${override.surfaceKey}.${override.propertyKey}`, override);
  }
  return operationsFor([...byCoordinate.values()]);
}
