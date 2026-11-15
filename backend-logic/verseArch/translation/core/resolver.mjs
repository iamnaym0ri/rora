// Translation Layer V2 — the deterministic resolver FRAMEWORK (recipe-agnostic).
//
// Takes a VALIDATED plan plus the human's identity fields plus the authenticated
// actor plus ONE RECIPE ADAPTER, and executes existing authorities in order.
// There is no model here and there is no randomness: the same plan, adapter and
// actor produce the same calls. That is the point — the pipeline is proven with
// zero model uncertainty before a model is ever introduced.
//
// The sequence is fixed by DOCTRINE, not by recipe:
//
//     create → presentation → [the adapter's own ordered steps]
//
// `create` and `presentation` are genuinely universal: every creatable recipe is
// born through `createVerseInstance` and dressed through Design Studio, and both
// are driven entirely by the adapter's builder config and its choice space.
// Everything after that is the recipe's own business and lives in its adapter.
//
// This file names NO recipe. `tests/translationCoreIsolation.mjs` greps for one.
//
// Hard rules this file keeps:
//
//   · It never touches the database. Every write goes through the authority
//     that owns it. If an operation had no supported writer, the correct
//     outcome would be to stop and report, not to add one.
//   · V2: it NEVER authors content. No work is published, nothing is featured,
//     no body is ever written.
//   · `builder_config` is assembled FIELD BY FIELD by the adapter from validated
//     plan values and human input. No model-produced object is ever spread. This
//     matters concretely: the builder validator does not reject unknown
//     top-level keys and canonical translation preserves the whole builder input
//     under `builderSurface`, so a spread would persist whatever the model
//     invented.
//   · Model text is treated as untrusted display content the whole way down.
//
// Failure handling (A4): any step fails, we stop, DISCARD the created Verse, and
// return a structured error naming the step. `verseId` stays in the payload —
// an operator still needs to know which Verse the failure produced, and a
// discard that itself fails must be visible rather than swallowed. This is not a
// rollback: nothing unwinds the writes that succeeded before the failing step,
// because a partial rollback that itself fails is worse than an honest terminal
// record.

import { randomUUID } from "node:crypto";

import { designStudioService } from "../../designStudio/designStudioService.js";
import { createVerseInstance } from "../../verseService.js";
import { findPreset } from "./choiceSpace.mjs";
import {
  MAX_REPAIR_ROUNDS,
  repairBlockingDiagnostics,
} from "./presentationRepair.mjs";
import { isValidatedPlan } from "./planValidator.mjs";
import { callHandler } from "./requestBridge.mjs";
import {
  discardVerse as discardVerseAuthority,
  DISCARD_ORIGIN,
} from "../../lifecycle/verseLifecycleService.js";

// The two steps CORE owns. Everything after presentation is declared by the
// adapter, and its step keys are its own.
export const RESOLVER_STEP = Object.freeze({
  CREATE: "create",
  PRESENTATION: "presentation",
});

export const RESOLVER_ERROR = Object.freeze({
  PLAN_NOT_VALIDATED: "plan_not_validated",
  UNKNOWN_RECIPE: "unknown_recipe",
  SLUG_TAKEN: "slug_taken",
  MODERATION_FAILED: "moderation_failed",
  CREATE_FAILED: "create_failed",
  PRESENTATION_BLOCKED: "presentation_blocked",
  PRESENTATION_FAILED: "presentation_failed",
  PRESENTATION_UNAVAILABLE: "presentation_unavailable",
  UNEXPECTED: "unexpected_failure",
});

export class ResolverFailure extends Error {
  constructor(step, code, message, { verseId = null, detail = null } = {}) {
    super(message);
    this.name = "ResolverFailure";
    this.step = step;
    this.code = code;
    this.verseId = verseId;
    this.detail = detail;
  }
}

// ---------------------------------------------------- presentation (shared) --

/**
 * Expand a named preset plus plan overrides into concrete Design Studio
 * operations.
 *
 * The backend does NOT import the frontend's `presetExpansion.mjs`: the data
 * that expander needs — `entries` and `inheritance` — is carried on the
 * backend's own production contract, so this reads the contract directly and
 * the two packages stay independent. Inherited and excluded coordinates emit
 * nothing at all, so a preset never copies a fallback into a durable override.
 *
 * An override REPLACES the preset's operation at the same coordinate rather
 * than being appended beside it, which is what makes "preset plus accents"
 * meaningful instead of ambiguous.
 */
export function expandPresentationOperations({ plan, choiceSpace }) {
  const preset = findPreset(choiceSpace, plan.presentation.presetKey);
  if (!preset) {
    throw new ResolverFailure(
      RESOLVER_STEP.PRESENTATION,
      RESOLVER_ERROR.PRESENTATION_FAILED,
      "The chosen preset is no longer registered.",
    );
  }

  const byCoordinate = new Map();
  for (const entry of preset.entries) {
    byCoordinate.set(`${entry.surfaceKey}.${entry.propertyKey}`, {
      surfaceKey: entry.surfaceKey,
      propertyKey: entry.propertyKey,
      value: entry.value,
    });
  }
  for (const override of plan.presentation.overrides) {
    byCoordinate.set(`${override.surfaceKey}.${override.propertyKey}`, {
      surfaceKey: override.surfaceKey,
      propertyKey: override.propertyKey,
      value: override.value,
    });
  }

  return [...byCoordinate.values()]
    .sort((a, b) =>
      a.surfaceKey.localeCompare(b.surfaceKey) || a.propertyKey.localeCompare(b.propertyKey))
    .map((entry) => ({
      operation: "set",
      scope: { kind: "verse", surfaceKey: entry.surfaceKey },
      propertyKey: entry.propertyKey,
      value: entry.value,
    }));
}

// Every creatable recipe compiles through one template; the recipe itself is
// carried by `archetype`/`recipe` inside the builder config, not by this key.
// Read off the adapter so core never spells it.
function choiceSpaceTemplateKey(adapter) {
  return adapter.templateKey;
}

// Contrast repair is pure and lives in its own module so the audit harness can
// measure the repair rate without importing anything that writes. Re-exported so
// callers keep a single entry point.
export {
  MAX_REPAIR_ROUNDS,
  REPAIR_OUTCOME,
  describeRepair,
  repairBlockingDiagnostics,
} from "./presentationRepair.mjs";

// ------------------------------------------------------- create + dress -----

async function stepCreate({ plan, identity, actor, adapter }) {
  // The ONLY recipe-specific thing about creation: the builder config, which
  // the adapter assembles field by field from validated plan values.
  const builderConfig = adapter.buildBuilderConfig({
    plan,
    identity,
    catalogDefaults: adapter.catalogDefaults(),
  });

  const { status, body } = await callHandler(createVerseInstance, {
    user: actor,
    body: { template_key: choiceSpaceTemplateKey(adapter), builder_config: builderConfig },
  });

  if (status === 409 || body?.code === "SLUG_TAKEN") {
    throw new ResolverFailure(
      RESOLVER_STEP.CREATE,
      RESOLVER_ERROR.SLUG_TAKEN,
      "That address is already taken. Choose another.",
    );
  }
  if (body?.code === "CONTENT_MODERATION_FAILED") {
    throw new ResolverFailure(
      RESOLVER_STEP.CREATE,
      RESOLVER_ERROR.MODERATION_FAILED,
      "That name or description did not pass our community guidelines.",
      { detail: body?.field || null },
    );
  }
  if (status !== 201 || !body?.verse?.verse_id) {
    // Release 2.2.19e: a creation that failed AFTER its row existed names that row (`verseId`), so the catch below
    // discards it and frees its address. Before, this said `verseId: null` and the row held its address for good.
    const createdVerseId = Number(body?.verseId);
    throw new ResolverFailure(
      RESOLVER_STEP.CREATE,
      RESOLVER_ERROR.CREATE_FAILED,
      body?.error || "The Verse could not be created.",
      {
        detail: body?.code || null,
        ...(Number.isFinite(createdVerseId) && createdVerseId > 0 ? { verseId: createdVerseId } : {}),
      },
    );
  }

  return {
    verseId: Number(body.verse.verse_id),
    slug: body.verse.slug,
    name: body.verse.name,
    defaultSurface: body.verse.defaultSurface || "feed",
    layoutKey: body.verse.layoutKey || null,
  };
}

async function stepPresentation({ plan, choiceSpace, actor, verseId }) {
  // Read the LIVE binding and revision rather than assuming the ones the choice
  // space described. Creation stamps the binding; between then and now is the
  // only honest place to learn what it actually is.
  let bootstrap;
  try {
    bootstrap = await designStudioService.bootstrap({ verseId, actorUserId: actor.id });
  } catch (error) {
    // `design_studio_unavailable` here almost always means the Verse was
    // created WITHOUT a canonical config row, which happens when the Config
    // Core rollout flags are off in the environment running this code:
    // `createVerseInstance` then takes the legacy lane and canonicalizes
    // nothing, and Design Studio requires canonical authority. Say that,
    // rather than reporting an opaque 409 the caller cannot act on.
    throw new ResolverFailure(
      RESOLVER_STEP.PRESENTATION,
      RESOLVER_ERROR.PRESENTATION_UNAVAILABLE,
      error?.code === "design_studio_unavailable"
        ? "The new Verse has no canonical configuration, so its appearance cannot be applied. "
          + "This environment is not running the Config Core writers "
          + "(VARIANT_ID_FIRST_ENABLED / VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED)."
        : (error?.message || "The Verse's appearance could not be prepared."),
      { verseId, detail: error?.code || null },
    );
  }
  const binding = bootstrap.binding;
  const expectedRevision = Number(bootstrap.configRevision);

  if (binding.contractHash !== plan.contractBinding.contractHash) {
    throw new ResolverFailure(
      RESOLVER_STEP.PRESENTATION,
      RESOLVER_ERROR.PRESENTATION_FAILED,
      "The Verse was created against a different presentation contract than the plan was built for.",
      { verseId, detail: binding.contractHash },
    );
  }

  let operations = expandPresentationOperations({ plan, choiceSpace });

  // Zero-write preflight. Server-side contrast validation lives here, so an
  // unreadable colour pairing is caught BEFORE anything durable is written.
  const runDryRun = async () => {
    try {
      return await designStudioService.dryRun({
        verseId,
        actorUserId: actor.id,
        binding,
        expectedRevision,
        operations,
      });
    } catch (error) {
      throw new ResolverFailure(
        RESOLVER_STEP.PRESENTATION,
        RESOLVER_ERROR.PRESENTATION_FAILED,
        error?.message || "The chosen appearance could not be checked.",
        { verseId, detail: error?.code || null },
      );
    }
  };

  let dry = await runDryRun();

  // A1 — repair, don't discard. Each round walks the failing FOREGROUNDS to the
  // floor the contract already demands and re-runs the preflight. The bed is
  // never touched: it is likelier to be the thing the description asked for.
  const repairs = [];
  let unrepaired = [];
  for (let round = 1; dry.status === "blocked" && round <= MAX_REPAIR_ROUNDS; round += 1) {
    const attempt = repairBlockingDiagnostics({
      diagnostics: dry.diagnostics || [],
      operations,
      choiceSpace,
      plan,
    });
    unrepaired = attempt.blocked;
    // Nothing moved — another round would send the identical operations and get
    // the identical verdict.
    if (attempt.repairs.length === 0) break;
    operations = attempt.operations;
    repairs.push(...attempt.repairs.map((entry) => ({ ...entry, round })));
    dry = await runDryRun();
  }

  if (dry.status === "blocked") {
    throw new ResolverFailure(
      RESOLVER_STEP.PRESENTATION,
      RESOLVER_ERROR.PRESENTATION_BLOCKED,
      "The chosen appearance did not pass validation.",
      {
        verseId,
        // `unrepaired` names which outcome class defeated the repair, so an
        // operator can tell a shipped-preset defect from a colour that simply
        // cannot be walked to its floor.
        detail: {
          diagnostics: dry.diagnostics || null,
          repairAttempts: repairs,
          unrepaired,
        },
      },
    );
  }

  let applied;
  try {
    applied = await designStudioService.apply({
      verseId,
      actorUserId: actor.id,
      binding,
      expectedRevision,
      operations,
      idempotencyKey: randomUUID(),
    });
  } catch (error) {
    throw new ResolverFailure(
      RESOLVER_STEP.PRESENTATION,
      RESOLVER_ERROR.PRESENTATION_FAILED,
      error?.message || "The chosen appearance could not be applied.",
      { verseId, detail: error?.code || null },
    );
  }

  return {
    operationCount: operations.length,
    configRevision: applied.configRevision,
    presentationDigest: applied.presentationDigest,
    affectedSurfaces: dry.affectedSurfaces || [],
    // A3 — a silently repaired Verse is a Verse whose owner does not know their
    // colour moved. This travels all the way to the result screen.
    repairs,
  };
}

// ------------------------------------------------------------------ cleanup --

/**
 * Discard a Verse a failed generation created, and report honestly whether the
 * discard worked. Never throws and never replaces the original failure: a
 * generation that failed at the presentation step must still be reported as
 * having failed at the presentation step, even if the cleanup also fails.
 */
export async function discardOnFailure({ verseId, actor, discard, detail }) {
  if (!Number.isFinite(Number(verseId)) || Number(verseId) <= 0) return { attempted: false, ok: false };
  try {
    const result = await discard({
      verseId: Number(verseId),
      actorUserId: actor?.id,
      origin: DISCARD_ORIGIN.GENERATION_FAILURE,
      detail,
    });
    return { attempted: true, ok: result?.ok === true, code: result?.ok ? null : result?.code || null };
  } catch (error) {
    return { attempted: true, ok: false, code: error?.code || "discard_threw" };
  }
}

// ------------------------------------------------------------------- entry ---

/**
 * Execute a validated plan through one recipe adapter.
 *
 * @param {object}   input
 * @param {object}   input.plan        A plan returned by `validatePlan`. Refused otherwise.
 * @param {object}   input.identity    `{ name, slug, privacy }` — the human's, never the model's.
 * @param {object}   input.actor       The authenticated user (`req.user`).
 * @param {object}   input.adapter     The recipe adapter.
 * @param {object}   input.choiceSpace The adapter's choice space, already built.
 * @param {Function} [input.discard]   Injected for tests; defaults to the real authority.
 *
 * @returns {Promise<{ ok:true, verseId, slug, navigateTo, summary }
 *                  | { ok:false, step, code, message, verseId, detail, discarded }>}
 */
export async function resolvePlan({
  plan,
  identity,
  actor,
  adapter,
  choiceSpace,
  discard = discardVerseAuthority,
  // Release 2.2.19e: frees a discarded Verse's address (`verseAddressService.releaseAddress`). The route passes it for
  // a person's own creation and null for an outreach draft, whose reserved address the draft service manages.
  releaseAddress = null,
}) {
  // A plan that did not come out of `validatePlan` is refused by identity, not
  // by shape — an attacker-shaped object cannot claim validation.
  if (!isValidatedPlan(plan)) {
    return {
      ok: false,
      step: RESOLVER_STEP.CREATE,
      code: RESOLVER_ERROR.PLAN_NOT_VALIDATED,
      message: "This plan was not produced by the plan validator.",
      verseId: null,
      detail: null,
    };
  }
  if (!adapter || typeof adapter.buildBuilderConfig !== "function" || !Array.isArray(adapter.steps)) {
    return {
      ok: false,
      step: RESOLVER_STEP.CREATE,
      code: RESOLVER_ERROR.UNKNOWN_RECIPE,
      message: "No adapter is registered for this recipe.",
      verseId: null,
      detail: null,
    };
  }

  let created = null;
  try {
    created = await stepCreate({ plan, identity, actor, adapter });
    const presentation = await stepPresentation({
      plan,
      choiceSpace,
      actor,
      verseId: created.verseId,
    });

    // The adapter's own ordered steps, each against its own writers. Core does
    // not know what they are, only that they run in the order declared.
    const stepResults = {};
    for (const step of adapter.steps) {
      stepResults[step.key] = await step.run({
        plan,
        actor,
        verseId: created.verseId,
        choiceSpace,
        created,
        // Handed in so an adapter raises failures core already understands
        // instead of inventing a parallel error type.
        ResolverFailure,
      });
    }

    return {
      ok: true,
      verseId: created.verseId,
      slug: created.slug,
      navigateTo: created.defaultSurface
        ? `/verse/${created.slug}/${created.defaultSurface}`
        : `/verse/${created.slug}`,
      summary: adapter.summarize({ plan, created, presentation, stepResults }),
    };
  } catch (error) {
    const isKnown = error instanceof ResolverFailure;
    const step = isKnown
      ? error.step
      : (created ? RESOLVER_STEP.PRESENTATION : RESOLVER_STEP.CREATE);
    const code = isKnown ? error.code : RESOLVER_ERROR.UNEXPECTED;
    const verseId = (isKnown ? error.verseId : null) ?? created?.verseId ?? null;

    // A4: any post-creation failure discards the Verse it created.
    const cleanup = await discardOnFailure({
      verseId,
      actor,
      discard,
      detail: `${step}:${code}`,
    });
    // Release 2.2.19e: and gives its address back, so trying again with the same address works.
    let addressReleased = false;
    if (cleanup.ok && typeof releaseAddress === "function") {
      try {
        const released = await releaseAddress(Number(verseId), { actorUserId: actor?.id ?? null, reason: `${step}:${code}` });
        addressReleased = released?.free === true;
      } catch {
        addressReleased = false;
      }
    }

    return {
      ok: false,
      step,
      code,
      message: isKnown ? error.message : (error?.message || "Verse generation failed unexpectedly."),
      // Returned even on failure so an operator can inspect the Verse the
      // failure produced, whether or not the discard succeeded.
      verseId,
      detail: isKnown ? error.detail : (error?.code || null),
      discarded: cleanup.ok,
      addressReleased,
      discardAttempted: cleanup.attempted,
      ...(cleanup.attempted && !cleanup.ok ? { discardError: cleanup.code } : {}),
    };
  }
}
