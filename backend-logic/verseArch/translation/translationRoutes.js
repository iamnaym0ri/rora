// Translation Layer V2 — the one route, now recipe-agnostic.
//
// `POST /verses/generate` — a description in, a live, configured Verse out. The
// RECIPE is chosen by the description, not by the caller: which of the three
// creatable kinds a person meant is itself a translation problem.
//
// Authority posture is identical to `/verses/create`: `requireAuth`, and the
// authenticated user is the owner of everything created. There is no service
// actor anywhere in this layer, and this route is the only entry point to it.
// `/verses/create` itself is untouched — this route runs BESIDE it and calls it.
//
// Order matters here and is deliberate. The two cheap gates — slug availability
// and identity-text moderation — run BEFORE the model is called, because a
// generation costs real money and several seconds, and both of those failures
// are certain to recur no matter what the model writes.

import express from "express";

import requireAuth from "../../middlewares/requireAuth.js";
import { uploadVerseGeneration } from "../../middlewares/multer.js";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import { moderateVerseIdentityField } from "../../moderationArch/moderationHooks.js";
import * as verseModel from "../verseModel.js";
import { SELF_VERSE_TEMPLATE_KEY } from "./core/choiceSpace.mjs";
import { DESCRIPTION_INPUT_MAX, IDENTITY_BOUNDS } from "./core/planSchema.mjs";
import { PLANNER_ERROR, generatePlan } from "./core/planner.mjs";
import { ModelProviderError, modelProvider } from "./core/modelProvider.mjs";
import { createLedger, withInvocationObserver } from "../../intelligenceArch/index.mjs";
import { RESOLVER_STEP, resolvePlan } from "./core/resolver.mjs";
import { describeRepair } from "./core/presentationRepair.mjs";
import { adapterFor, recipeIds } from "./core/registry.mjs";
import { declareRoute } from "../configCore/routeCapabilityRegistry.js";
import { discardVerse, DISCARD_ORIGIN } from "../lifecycle/verseLifecycleService.js";
import { ADDRESS_STATE, normalizeVerseAddress, verseAddressService } from "../lifecycle/verseAddressRelease.js";
import * as verseResourceService from "../resources/verseResourceService.js";
import { updateVerseAdminConfig } from "../verseService.js";
import { callHandler } from "./core/requestBridge.mjs";
import { updatePublication as updateProfileVersePublication } from "../../roraArch/services/profileVerseLibraryService.js";
import { isOutreachOperator, outreachDraftsEnabled } from "../outreach/outreachDraftFlags.js";
import {
  OUTREACH_RECIPES,
  previewPath,
  readDraftIdentity,
  requestCarriesFiles,
} from "../outreach/outreachDraftContract.js";
import { outreachDraftService } from "../outreach/outreachDraftServiceInstance.js";
import { checkCreationImages, CREATION_IMAGE_SLOTS } from "./creationImages.js";
import { composeExplanations } from "./assemblyExplanations.js";
import {
  ASSEMBLY_STEP,
  PROGRESS_SENTENCE,
  createAssemblyTracker,
  isAssemblyId,
  readAssemblyProgress,
  stepForCallRole,
} from "./assemblyProgress.js";

export const VERSE_GENERATE_PATH = "/generate";
// Release 2.2.19e (owner brief B2): the form's address check, answering exactly what Gate 1 below will answer.
export const VERSE_ADDRESS_AVAILABILITY_PATH = "/address-availability/:slug";

// Declared like the other newer verse-scoped routers. `auth_only` is the exact
// truth: generation needs an authenticated user and nothing more, because the
// Verse it creates does not exist yet and so has no owner to check against.
// Every authority AFTER creation (Design Studio, Work publication, curator) is
// owner-gated by its own service against the user this route hands it.
declareRoute({ method: "POST", path: VERSE_GENERATE_PATH, classification: "auth_only" });
declareRoute({ method: "GET", path: VERSE_ADDRESS_AVAILABILITY_PATH, classification: "auth_only" });
// Release 2.2.19g (owner brief B3): an assembly's progress, readable only by the account that started it.
export const VERSE_GENERATE_PROGRESS_PATH = "/generate/progress/:assemblyId";
declareRoute({ method: "GET", path: VERSE_GENERATE_PROGRESS_PATH, classification: "auth_only" });

// Release 2.2.19g (owner brief B5.2): never 502 for an application failure. Rora's API sits behind Cloudflare,
// which replaces any 502 or 504 from the origin with its own page, so the app saw "the connection dropped"
// instead of what happened. Failures answer 500 (or a 4xx where the input is at fault) with `userMessage`, the
// sentence the person reads: the app deliberately blanks `error` and `message` on any 5xx.
const USER_MESSAGE = Object.freeze({
  notCreated: "Rora couldn't build your Verse, so nothing was created.",
  removed: "Rora couldn't finish building your Verse, so it removed the unfinished one.",
  leftBehind: "Rora couldn't finish building your Verse, and the unfinished one couldn't be removed automatically.",
  plannerDown: "Rora's Verse planner didn't respond, so nothing was created. Try again in a few minutes.",
  refused: "That description couldn't be used to build a Verse. Try describing it differently.",
  unexpected: "Something went wrong on Rora's side while your Verse was being built.",
});
// The resolver's step names, in the client's vocabulary (VerseGenerateFlow's SERVER_STEP_TO_KEY).
const CLIENT_STEP = Object.freeze({ create: "create", presentation: "compile", seed: "seed" });
const PICTURE_LABEL = Object.freeze(Object.fromEntries(
  CREATION_IMAGE_SLOTS.map(({ slot, label }) => [slot, label.replace(/^The /, "")])));

// Generation is expensive in money and in seconds, and every success provisions
// a real Verse plus recipe resources. The limit is deliberately tight.
const GENERATE_WINDOW_SECONDS = 3600;
const GENERATE_LIMIT_PER_WINDOW = 10;

export const GENERATE_ERROR = Object.freeze({
  INVALID_REQUEST: "invalid_request",
  NAME_REQUIRED: "name_required",
  SLUG_INVALID: "slug_invalid",
  SLUG_TAKEN: "slug_taken",
  PRIVACY_INVALID: "privacy_invalid",
  DESCRIPTION_REQUIRED: "description_required",
  DESCRIPTION_TOO_LONG: "description_too_long",
  MODERATION_FAILED: "moderation_failed",
  GENERATION_UNAVAILABLE: "generation_unavailable",
  GENERATION_FAILED: "generation_failed",
  VALIDATION_FAILED: "validation_failed",
  // F — the two honest non-generating answers. Both are 422 and both preserve
  // the description so the user edits rather than retypes.
  DESCRIPTION_NEEDS_DETAIL: "description_needs_detail",
  DESCRIPTION_OUT_OF_SCOPE: "description_out_of_scope",
  CREATE_FAILED: "create_failed",
  APPLY_FAILED: "apply_failed",
  SEEDING_FAILED: "seeding_failed",
  INTERNAL: "internal_error",
  // Track A / A2a — outreach draft mode.
  DRAFTS_FORBIDDEN: "outreach_drafts_forbidden",
  DRAFT_IMAGES_NOT_ALLOWED: "draft_images_not_allowed",
  DRAFT_STORE_UNAVAILABLE: "draft_store_unavailable",
  DRAFT_RECORD_FAILED: "draft_record_failed",
});

// Track A / A2a — the outreach draft mode of this route.
//
// Active only when RORA_OUTREACH_DRAFTS_ENABLED is on AND the body asks for it.
// With the flag off the `mode` field is ignored exactly as any unknown field
// always was, so this route behaves as it did before draft mode existed.
//
// Draft mode is the same orchestration (planner → resolver →
// createVerseInstance → Design Studio → the recipe's own steps) with four
// differences: the caller must be an allowlisted operator; the inputs are the
// community's public name, a picked recipe and a structural description; the
// Verse is always `invite_only` at a neutral generated slug; and no image is
// accepted, so the draft carries recipe-default visuals only (brief rule 5, and
// no operator-owned media to strand at an A2b handover). Around the
// orchestration, the draft record is reserved before any spend and bound after
// creation — see `outreach/outreachDraftService.js` for the partial-failure
// contract.
export const OUTREACH_DRAFT_MODE = "outreach_draft";

function isDraftModeRequest(body) {
  return outreachDraftsEnabled() && body?.mode === OUTREACH_DRAFT_MODE;
}

/**
 * A draft's profile publication is pinned to its owner alone. Defence in
 * depth beside the exclusion guard: invite_only Verses publish to the owner's
 * friends by default, and a pinned `self` audience keeps a draft off every
 * friends surface even if the feature flag is later turned off. Best-effort —
 * the guard is the enforced layer while the flag is on.
 */
async function pinDraftPublicationToOwner({ actor, verseId }) {
  try {
    const result = await callHandler(updateProfileVersePublication, {
      user: actor,
      params: { verseId: String(verseId) },
      body: { audience: "self" },
    });
    return result.status >= 200 && result.status < 300;
  } catch (error) {
    logger.warn({ err: error, verseId, where: "translation.outreachDraft.publication" },
      "Could not pin the outreach draft's profile publication to its owner");
    return false;
  }
}

// Which public error class each resolver step maps to. The blueprint asks these
// to be distinguishable, because they mean different things to the person
// waiting: "pick another name", "try again", and "an operator needs to look".
// Which public error class each resolver step maps to. Core owns only two step
// keys; every other key belongs to an adapter and is a SEEDING failure by
// definition — "something after the Verse was made and dressed did not work".
const STEP_ERROR = Object.freeze({
  [RESOLVER_STEP.CREATE]: GENERATE_ERROR.CREATE_FAILED,
  [RESOLVER_STEP.PRESENTATION]: GENERATE_ERROR.APPLY_FAILED,
});

function errorClassForStep(step) {
  return STEP_ERROR[step] || GENERATE_ERROR.SEEDING_FAILED;
}

// Accounting, opened lazily and exactly the way the Core opens it. Building the
// ledger reaches for the database client, so constructing it at module scope
// would do that at import time — before the process has finished configuring
// itself. One instance per process, shared by every generation.
let sharedLedger = null;
function ledger() {
  if (!sharedLedger) sharedLedger = createLedger();
  return sharedLedger;
}

/**
 * Close the run this request opened, on every terminal path.
 *
 * NON-FATAL BY CONSTRUCTION, like the rest of the accounting path: a run that
 * does not close costs correlation, never the Verse. `completeRun` already
 * swallows its own write failures; the try here covers the ledger CONSTRUCTION,
 * which is the one step that can still throw.
 *
 * The rejected paths are closed too, deliberately. Attempts that failed
 * validation were still paid for, and excluding them is exactly how a
 * cost-per-accepted figure starts lying.
 */
async function completeIntelligenceRun(runId, outcome, planResult, verseId = null) {
  if (!runId) return;
  const telemetry = planResult?.telemetry || null;
  const calls = Array.isArray(telemetry?.calls) ? telemetry.calls : [];
  const wallMs = calls.reduce(
    (sum, entry) => sum + (Number.isFinite(entry?.wallMs) ? entry.wallMs : 0),
    0,
  );
  try {
    await ledger().completeRun(runId, {
      completed_at: new Date().toISOString(),
      outcome,
      // A late coordinate, and null is the honest answer more often than it
      // looks: `telemetry.recipeId` is set only once classification actually
      // resolves an adapter, which is the same rule the column documents — a
      // clarify / out-of-scope / unresolved run names no recipe, because
      // attributing it to one the user never accepted would be false.
      recipe_id: telemetry?.recipeId || null,
      // Only knowable at the end, which is why the run opens without it.
      verse_id: Number.isFinite(verseId) && verseId > 0 ? verseId : null,
      logical_call_count: calls.length,
      // A FLOOR, not a measurement. `physical_attempt_count >= logical_call_count`
      // is a live CHECK, and this route cannot see the retries the Core runs
      // inside a single logical call — the authoritative per-attempt record is
      // `intelligence_calls` under this run_id, which is where cost is computed.
      physical_attempt_count: calls.length,
      aggregate_wall_ms: calls.length ? Math.round(wallMs) : null,
    });
  } catch (error) {
    logger.warn(
      { err: error, runId, where: "translation.accounting" },
      "Could not complete the intelligence run — the Verse is unaffected",
    );
  }
}

const router = express.Router();

function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec, limit });
    if (!allowed) {
      return res.status(429).json({
        code: "rate_limited",
        error: "You have generated several Verses recently. Try again later.",
      });
    }
    return next();
  };
}

function fail(res, status, code, error, extra = {}) {
  return res.status(status).json({ ok: false, code, error, ...extra });
}

function normalizeImagePosition(value) {
  const match = String(value || "").trim().match(
    /^(\d{1,3}(?:\.\d+)?)%\s+(\d{1,3}(?:\.\d+)?)%$/,
  );
  if (!match) return "50.0% 50.0%";
  const clamp = (entry) => Math.max(0, Math.min(100, Number(entry))).toFixed(1);
  return `${clamp(match[1])}% ${clamp(match[2])}%`;
}

async function applyCreationVisuals({ actor, verseId, files, body }) {
  const heroFile = files?.heroImage?.[0] || null;
  const backgroundFile = files?.backgroundImage?.[0] || null;
  const searchFile = files?.searchImage?.[0] || null;
  if (!heroFile && !backgroundFile && !searchFile) return { ok: true, applied: false };

  const verse = await verseModel.fetchVerseById(verseId);
  if (!verse) return { ok: false, error: "The new Verse could not be prepared for its images." };
  const showcase = {
    ...(verse.builder_config?.showcase && typeof verse.builder_config.showcase === "object"
      ? verse.builder_config.showcase
      : {}),
  };

  for (const [kind, file] of [
    ["hero", heroFile],
    ["background", backgroundFile],
    ["search", searchFile],
  ]) {
    if (!file) continue;
    const created = await verseResourceService.createResource(
      { verseId, userId: actor.id },
      {
        resource_type: "image",
        title: kind === "hero"
          ? "Verse hero image"
          : kind === "background"
            ? "Verse background image"
            : "Verse search image",
        visibility: verse.visibility === "public" ? "public" : "members",
        metadata: { authority: "verse_creation_visual", visualSlot: kind },
      },
      file,
    );
    const publicUrl = created?.resource?.storage?.publicUrl || (created?.resource?.id ? `/verses/${verseId}/resources/${created.resource.id}/content` : null);
    if (!created?.ok || !publicUrl) {
      return { ok: false, slot: kind, error: `The ${kind} image could not be stored.` };
    }
    if (kind === "hero") {
      showcase.heroImageUrl = publicUrl;
      showcase.heroImagePosition = normalizeImagePosition(body?.heroImagePosition);
    } else if (kind === "background") {
      showcase.backgroundImageUrl = publicUrl;
      showcase.backgroundImagePosition = normalizeImagePosition(body?.backgroundImagePosition);
    } else {
      // This is the existing universal Verse discovery/search slot. Despite the
      // historical name it accepts either a still image or an animated GIF.
      showcase.browseAnimationUrl = publicUrl;
    }
  }

  const patched = await callHandler(updateVerseAdminConfig, {
    user: actor,
    params: { id: String(verseId) },
    body: { builder_config: { showcase } },
  });
  if (patched.status < 200 || patched.status >= 300) {
    return { ok: false, error: patched.body?.error || "The Verse images could not be applied." };
  }
  return {
    ok: true,
    applied: true,
    showcase: {
      heroImageUrl: showcase.heroImageUrl || null,
      backgroundImageUrl: showcase.backgroundImageUrl || null,
      browseAnimationUrl: showcase.browseAnimationUrl || null,
      heroImagePosition: showcase.heroImagePosition || null,
      backgroundImagePosition: showcase.backgroundImagePosition || null,
    },
  };
}

/**
 * Validate the four human inputs. These are the ONLY fields a caller supplies,
 * and none of them are ever model-authored.
 */
function readIdentity(body) {
  if (!body || typeof body !== "object") {
    return { error: [400, GENERATE_ERROR.INVALID_REQUEST, "A request body is required."] };
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return { error: [400, GENERATE_ERROR.NAME_REQUIRED, "Give the Verse a name."] };
  }
  if (name.length > IDENTITY_BOUNDS.name) {
    return {
      error: [400, GENERATE_ERROR.NAME_REQUIRED,
        `Keep the name under ${IDENTITY_BOUNDS.name} characters.`],
    };
  }

  // Release 2.2.19e: the one normaliser the availability route uses too (same trim, case, bounds and pattern as
  // before). An address with `--` is reserved: it is the shape a released address takes (migration 57).
  const address = normalizeVerseAddress(body.slug);
  if (address.state === ADDRESS_STATE.INVALID) {
    return {
      error: [400, GENERATE_ERROR.SLUG_INVALID,
        "The address may use lowercase letters, numbers and hyphens only."],
    };
  }
  if (address.state === ADDRESS_STATE.RESERVED) {
    return { error: [400, GENERATE_ERROR.SLUG_INVALID, "That address is reserved. Choose another."] };
  }
  const slug = address.slug;

  // Privacy is a genuine consequential decision and is never inferred, never
  // defaulted from the description, and never model-authored.
  const privacy = body.privacy;
  if (!["invite_only", "unlisted", "public"].includes(privacy)) {
    return { error: [400, GENERATE_ERROR.PRIVACY_INVALID, "Choose who can see this Verse."] };
  }

  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (!description) {
    return {
      error: [400, GENERATE_ERROR.DESCRIPTION_REQUIRED, "Describe the archive you want."],
    };
  }
  if (description.length > DESCRIPTION_INPUT_MAX) {
    return {
      error: [400, GENERATE_ERROR.DESCRIPTION_TOO_LONG,
        `Keep the description under ${DESCRIPTION_INPUT_MAX} characters.`],
    };
  }

  return { identity: { name, slug, privacy }, description };
}

/**
 * What was chosen, in language a person can read. Deliberately a projection
 * rather than the catalog objects themselves: a preset carries its full entry
 * list, which is implementation detail the result screen has no use for.
 */
function describeChoices(choiceSpace, plan, adapter) {
  const layout = choiceSpace.layouts.find((entry) => entry.id === plan.structure.layoutId);
  const preset = choiceSpace.presets.find(
    (entry) => entry.presetKey === plan.presentation.presetKey,
  );
  return {
    recipe: adapter
      ? {
        id: adapter.id,
        label: adapter.label,
        reason: adapter.classification?.ownerReason || adapter.classification?.summary || "",
      }
      : null,
    layout: layout
      ? { id: layout.id, label: layout.label, summary: layout.summary }
      : null,
    preset: preset
      ? { presetKey: preset.presetKey, label: preset.label, description: preset.description }
      : null,
  };
}

router.post(
  VERSE_GENERATE_PATH,
  requireAuth,
  rateLimit("vgen", GENERATE_WINDOW_SECONDS, GENERATE_LIMIT_PER_WINDOW),
  uploadVerseGeneration.fields([
    { name: "heroImage", maxCount: 1 },
    { name: "backgroundImage", maxCount: 1 },
    { name: "searchImage", maxCount: 1 },
  ]),
  async (req, res) => {
    const actor = req.user;
    if (!actor?.id) {
      return fail(res, 401, "unauthorized", "Authentication required.");
    }

    // Track A / A2a — outreach draft mode. Its own gates, before anything else
    // runs: operator only, no images, no reroll, and its own three inputs.
    const draftMode = isDraftModeRequest(req.body);
    let draftInput = null;
    if (draftMode) {
      if (!isOutreachOperator(actor.id)) {
        return fail(res, 403, GENERATE_ERROR.DRAFTS_FORBIDDEN, "Outreach drafts are available to the operator only.");
      }
      if (requestCarriesFiles(req.files)) {
        return fail(res, 400, GENERATE_ERROR.DRAFT_IMAGES_NOT_ALLOWED,
          "Outreach drafts use recipe-default visuals only; images are not accepted.");
      }
      if (req.body?.replacesVerseId != null && req.body.replacesVerseId !== "") {
        return fail(res, 400, GENERATE_ERROR.INVALID_REQUEST, "An outreach draft cannot replace another Verse.");
      }
      draftInput = readDraftIdentity(req.body);
      if (draftInput.error) return fail(res, ...draftInput.error);
    }

    const parsed = draftMode
      // Every draft is invite_only; its slug is reserved below, never chosen.
      ? {
        identity: { name: draftInput.communityName, slug: null, privacy: "invite_only" },
        description: draftInput.description,
      }
      : readIdentity(req.body);
    if (parsed.error) return fail(res, ...parsed.error);
    const { identity, description } = parsed;

    // Release 2.2.19g (brief B3): this attempt's progress, for GET /verses/generate/progress/:assemblyId. An
    // absent or malformed id gives a tracker that does nothing.
    const assemblyId = typeof req.body?.assemblyId === "string" ? req.body.assemblyId.trim() : "";
    const hasImages = !draftMode && CREATION_IMAGE_SLOTS.some(({ field }) => Boolean(req.files?.[field]?.[0]));
    const progress = createAssemblyTracker({
      userId: actor.id,
      assemblyId: isAssemblyId(assemblyId) ? assemblyId : "",
      hasImages,
    });
    const verseName = identity.name;
    // Set once the Verse row exists, so an unexpected failure after that can still say what became of it.
    let createdVerseId = null;

    // A4 — reroll. The caller names the Verse the previous attempt produced and
    // it is DISCARDED before this generation starts. Owner-gated inside the
    // lifecycle authority, so naming someone else's Verse changes nothing.
    // Failure to discard is logged and never blocks the new generation: the
    // person asked for a new Verse, not for a cleanup.
    const replacesVerseId = draftMode ? NaN : Number(req.body?.replacesVerseId);
    const hasReplacement = Number.isFinite(replacesVerseId) && replacesVerseId > 0;

    // Declared out here so the outer catch can still close the run: a request
    // that dies unexpectedly must not leave an open run behind.
    let intelligenceRun = null;
    // Draft mode: the reservation `{ draft, token }`, once made.
    let reservation = null;
    // Ends the reservation on any failure. `verseDiscarded` says whether a
    // Verse this attempt made is already gone; if not, the service closes it
    // (found by id, or by the reserved slug). Never throws.
    const abandonDraft = async ({ verseId = null, verseDiscarded = false } = {}) => {
      if (!reservation) return null;
      const held = reservation;
      reservation = null;
      try {
        return await outreachDraftService.abandonReservation({ draft: held.draft, verseId, verseDiscarded });
      } catch (error) {
        logger.error({ err: error, draftId: held.draft?.id, where: "translation.outreachDraft.abandon" },
          "Could not end an outreach draft reservation; the expiry job will reconcile it");
        return null;
      }
    };

    try {
      // Gate 0 — is generation configured at all? Answer before doing work.
      if (!modelProvider.isConfigured()) {
        return fail(res, 503, GENERATE_ERROR.GENERATION_UNAVAILABLE,
          "Verse generation is not available right now.");
      }

      // Gate 1 — slug availability. The cheapest certain failure, and the same
      // check `createVerseInstance` performs. Running it first means a taken
      // address costs nothing.
      // Draft mode reserves a free neutral slug of its own below.
      //
      // Release 2.2.19e (owner brief B3): an address held only by the caller's
      // own Verse that will never be finished (discarded, or unfinished for
      // longer than any assembly takes) is discarded and released here, and the
      // assembly continues. Anything else holding it answers taken, as before.
      if (!draftMode) {
        const gate = await verseAddressService.reclaimForAssemble(identity.slug, actor.id);
        if (!gate.ok) {
          if (gate.reclaimFailed) {
            logger.error({ userId: actor.id, verseId: gate.verseId, where: "translation.gate1" },
              "An unfinished Verse's address could not be reclaimed");
          }
          return fail(res, 409, GENERATE_ERROR.SLUG_TAKEN,
            "That address is already taken. Choose another.");
        }
      }

      // Gate 2 — identity-text moderation, through the existing authority.
      // `createVerseInstance` will run this again on the full builder config;
      // running it here on the two human-authored fields avoids paying for a
      // generation that creation would then refuse. In draft mode the name is
      // the only human-authored identity field: the slug is generated, and is
      // moderated anyway by creation.
      const moderationTrace = `${actor.id}:${draftMode ? "outreach-draft" : identity.slug}`;
      const moderatedFields = draftMode
        ? [["name", identity.name]]
        : [["name", identity.name], ["slug", identity.slug]];
      for (const [field, value] of moderatedFields) {
        const verdict = await moderateVerseIdentityField({
          field,
          value,
          ownerUserId: actor.id,
          verseType: SELF_VERSE_TEMPLATE_KEY,
          verseId: null,
          traceKey: moderationTrace,
          metadataSnapshot: { slug: identity.slug, name: identity.name },
        });
        if (verdict?.unavailable) {
          return fail(res, 503, "text_screening_unavailable", "This can't be checked right now. Try again.", { field });
        }
        if (verdict?.blocked) {
          return fail(res, 400, GENERATE_ERROR.MODERATION_FAILED,
            "That name or address did not pass our community guidelines.", { field });
        }
      }

      // Gate 3 — the recipe hint.
      //
      // The recipe is chosen BY THE DESCRIPTION. `recipeHint` is the blueprint's
      // sanctioned fallback (D3) and is the only way a caller can influence it:
      // an unknown value is refused rather than silently ignored, because a
      // silently ignored hint is worse than no hint.
      //
      // THIS IS A CHEAP GATE AND MUST STAY ABOVE THE DISCARD. It used to sit
      // just before generatePlan, below the reroll cleanup — so an unrecognised
      // hint discarded the Verse the person was still looking at and then
      // returned 400 with nothing created, no replacement, and no compensating
      // restore. The gate below already states the rule this broke: a rejected
      // request must never destroy the Verse it was meant to replace.
      const recipeHint = typeof req.body?.recipeHint === "string" ? req.body.recipeHint.trim() : "";
      if (recipeHint && !adapterFor(recipeHint)) {
        return fail(res, 400, GENERATE_ERROR.INVALID_REQUEST,
          "That is not a kind of Verse this platform makes.", { known: recipeIds() });
      }

      // Gate 3b — the pictures (release 2.2.19g, brief B5.1). Checked against the image decoder's own limits
      // BEFORE the reroll discard and before any spend, so a picture that would fail never creates or replaces
      // anything, and the answer names the picture and the limit. The decoder still runs when it is stored.
      if (hasImages) {
        const pictures = await checkCreationImages(req.files);
        if (!pictures.ok) {
          progress.end({ ok: false });
          if (pictures.busy) {
            return fail(res, 503, "image_processing_busy", "Image processing is busy. Please retry.", {
              slot: pictures.slot,
              userMessage: "Rora is busy processing images right now, so nothing was created. Try again in a moment.",
            });
          }
          logger.info(
            { userId: actor.id, slot: pictures.slot, reason: pictures.reason, where: "translation.pictures" },
            "Verse picture refused before creation",
          );
          return fail(res, 422, "image_unusable", pictures.userMessage, {
            slot: pictures.slot,
            reason: pictures.reason,
            userMessage: pictures.userMessage,
          });
        }
      }

      // Gate 4 — reroll cleanup. Runs AFTER the cheap gates so a rejected slug,
      // name or recipe hint never destroys the Verse the person is still
      // looking at, and BEFORE any model spend so a successful reroll never
      // leaves two Verses.
      if (hasReplacement) {
        const discarded = await discardVerse({
          verseId: replacesVerseId,
          actorUserId: actor.id,
          origin: DISCARD_ORIGIN.REROLL,
          detail: `replaced by ${identity.slug}`,
        });
        if (!discarded.ok) {
          logger.warn(
            { userId: actor.id, verseId: replacesVerseId, code: discarded.code, where: "translation.reroll" },
            "Could not discard the Verse being rerolled — continuing with generation",
          );
        }
      }

      // Draft mode — reserve the record BEFORE any spend. From here on, any
      // Verse born at the reserved slug is marked as a draft even if this
      // request dies before it finishes; the expiry job reconciles it.
      if (draftMode) {
        if (!(await outreachDraftService.storeAvailable())) {
          return fail(res, 503, GENERATE_ERROR.DRAFT_STORE_UNAVAILABLE,
            "Outreach drafts are not available right now.");
        }
        const reserved = await outreachDraftService.reserveDraft({
          operatorUserId: actor.id,
          communityName: identity.name,
          recipeKey: draftInput.recipeKey,
        });
        if (!reserved.ok) {
          return fail(res, 503, GENERATE_ERROR.DRAFT_STORE_UNAVAILABLE,
            "The outreach draft could not be reserved. Try again.");
        }
        reservation = reserved;
        identity.slug = reserved.draft.verse_slug;
      }

      // ONE RUN PER GENERATION.
      //
      // Without this every call opened its own implicit run, so a four-call
      // generation landed as four unrelated runs and "cost per accepted Verse"
      // could not be computed at all — the ledger held the attempts but nothing
      // said which ones belonged to the same request.
      //
      // Non-fatal, like everything else in the accounting path: a null run id
      // costs correlation, never the Verse.
      intelligenceRun = await ledger().openRun({
        workload: "translation",
        user_id: actor.id,
        recipe_id: recipeHint || null,
        replaces_verse_id: hasReplacement ? replacesVerseId : null,
        logical_call_count: 0,
        physical_attempt_count: 0,
      });

      let planResult;
      try {
        // The Core reports its own retries of an unbilled provider failure; they show on the step they belong to.
        planResult = await withInvocationObserver(
          { onRetry: ({ callRole }) => { const step = stepForCallRole(callRole); if (step) progress.retrying(step); } },
          () => generatePlan({
            description,
            recipeId: recipeHint || null,
            run: intelligenceRun ? { runId: intelligenceRun } : null,
            progress,
            name: verseName,
          }),
        );
      } catch (error) {
        await completeIntelligenceRun(intelligenceRun, "rejected", planResult);
        await abandonDraft();
        if (error instanceof ModelProviderError) {
          logger.warn(
            { code: error.code, userId: actor.id, where: "translation.generate" },
            "Verse generation provider failed",
          );
          const failedStep = progress.current() || ASSEMBLY_STEP.UNDERSTANDING;
          progress.fail(failedStep);
          // Release 2.2.19g: a provider that will not accept Rora's credential is "not available", never "your
          // description could not be used". Nothing was sent past authentication and nothing was created.
          if (error.code === "model_provider_not_configured") {
            return fail(res, 503, GENERATE_ERROR.GENERATION_UNAVAILABLE, "Verse generation is not available right now.", {
              step: failedStep,
              userMessage: "Verse assembly isn't available right now, so nothing was created. Try again later.",
            });
          }
          return fail(res, error.retryable ? 503 : 400,
            GENERATE_ERROR.GENERATION_FAILED, error.message, {
              step: failedStep,
              userMessage: error.retryable ? USER_MESSAGE.plannerDown : USER_MESSAGE.refused,
            });
        }
        throw error;
      }
      if (!planResult.ok) {
        // Rejected, but the attempts were still paid for — a run that closes as
        // `rejected` is exactly how "cost per ACCEPTED Verse" stays honest.
        await completeIntelligenceRun(intelligenceRun, "rejected", planResult);
        await abandonDraft();
        // A plan that will not validate is a generation failure the caller can
        // act on by rewording — it is not a server fault.
        logger.info(
          {
            userId: actor.id,
            code: planResult.code,
            sufficiency: planResult.telemetry?.sufficiency || null,
            errorCodes: (planResult.errors || []).map((entry) => entry.code),
            where: "translation.generate",
          },
          "Generated plan rejected",
        );
        // F6 — a refusal is not a form-validation error. It says what is
        // missing or what Rora makes, it hands back the description so the user
        // can edit rather than retype, and where it asked a question it names
        // the one thing it needs.
        if (planResult.code === PLANNER_ERROR.DESCRIPTION_NEEDS_DETAIL) {
          return fail(res, 422, GENERATE_ERROR.DESCRIPTION_NEEDS_DETAIL, planResult.message,
            { missing: planResult.detail?.missing || null, description });
        }
        if (planResult.code === PLANNER_ERROR.DESCRIPTION_OUT_OF_SCOPE) {
          return fail(res, 422, GENERATE_ERROR.DESCRIPTION_OUT_OF_SCOPE, planResult.message,
            { needs: planResult.detail?.needs || null, description });
        }
        progress.fail(progress.current() || ASSEMBLY_STEP.DESIGNING);
        return fail(res, 422, GENERATE_ERROR.VALIDATION_FAILED, planResult.message);
      }

      // ---- Resolve -------------------------------------------------------
      // The planner returns the adapter it classified into, along with the
      // choice space the plan was actually validated against. Re-deriving either
      // here would risk resolving a plan against a different world than the one
      // that judged it.
      progress.begin(ASSEMBLY_STEP.BUILDING, PROGRESS_SENTENCE.building(verseName, draftMode ? "" : identity.slug));
      const resolved = await resolvePlan({
        plan: planResult.plan,
        identity,
        actor,
        adapter: planResult.adapter,
        choiceSpace: planResult.choiceSpace,
        // Release 2.2.19e: a person's failed creation gives its address back. An
        // outreach draft's reserved address is the draft service's to manage.
        releaseAddress: draftMode ? null : verseAddressService.releaseAddress,
      });

      if (!resolved.ok) {
        // Draft mode: end the reservation. A Verse the resolver could not
        // discard is closed by the draft service instead, so a failed draft
        // never leaves a community-named Verse behind.
        const draftCleanup = await abandonDraft({
          verseId: resolved.verseId,
          verseDiscarded: resolved.discarded === true,
        });
        if (draftCleanup?.closure?.attempted && draftCleanup.closure.ok) resolved.discarded = true;
        if (resolved.code === "slug_taken") {
          // In draft mode nobody chose the address: the reserved slug was
          // taken in the instant between reservation and creation.
          return fail(res, 409, GENERATE_ERROR.SLUG_TAKEN, draftMode
            ? "The draft's address was taken while it was being built. Try again."
            : "That address is already taken. Choose another.");
        }
        if (resolved.code === "moderation_failed") {
          return fail(res, 400, GENERATE_ERROR.MODERATION_FAILED, resolved.message);
        }
        // A Verse id here means the failure produced a Verse. Since A4 the
        // resolver discards it before returning, so the honest log line depends
        // on whether that cleanup actually worked — "manual cleanup required" is
        // now the exception, not the rule.
        logger.error(
          {
            userId: actor.id,
            step: resolved.step,
            code: resolved.code,
            verseId: resolved.verseId,
            discarded: resolved.discarded === true,
            discardError: resolved.discardError || null,
            where: "translation.resolve",
          },
          !resolved.verseId
            ? "Verse generation failed before creation"
            : resolved.discarded
              ? "Verse generation failed after creation — the created Verse was discarded"
              : "Verse generation failed after creation and could NOT be discarded — manual cleanup required",
        );
        // `abandoned`, not `rejected`: the plan was accepted and paid for, and
        // it was resolution that failed. Either way it is not an accepted Verse.
        await completeIntelligenceRun(intelligenceRun, "abandoned", planResult);
        progress.fail(ASSEMBLY_STEP.BUILDING);
        return fail(
          res,
          500,
          errorClassForStep(resolved.step),
          resolved.message,
          {
            step: CLIENT_STEP[resolved.step] || "create",
            verseId: resolved.verseId,
            discarded: resolved.discarded === true,
            addressReleased: resolved.addressReleased === true,
            userMessage: !resolved.verseId
              ? USER_MESSAGE.notCreated
              : resolved.discarded ? USER_MESSAGE.removed : USER_MESSAGE.leftBehind,
          },
        );
      }
      createdVerseId = resolved.verseId;
      progress.done(ASSEMBLY_STEP.BUILDING, PROGRESS_SENTENCE.built(verseName));

      const placing = CREATION_IMAGE_SLOTS
        .filter(({ field }) => Boolean(req.files?.[field]?.[0]))
        .map(({ slot }) => PICTURE_LABEL[slot]);
      if (hasImages) progress.begin(ASSEMBLY_STEP.ATTACHING, PROGRESS_SENTENCE.attaching(placing));
      const visuals = await applyCreationVisuals({
        actor,
        verseId: resolved.verseId,
        files: req.files,
        body: req.body,
      });
      if (!visuals.ok) {
        const discarded = await discardVerse({
          verseId: resolved.verseId,
          actorUserId: actor.id,
          origin: DISCARD_ORIGIN.GENERATION_FAILURE,
          detail: "creation visual application failed",
        });
        // Release 2.2.19e: the discarded Verse gives its address back (never for an outreach draft).
        const released = discarded.ok === true && !draftMode
          ? await verseAddressService.releaseAddress(resolved.verseId, { actorUserId: actor.id, reason: "creation visual application failed" })
          : null;
        logger.error(
          {
            userId: actor.id,
            verseId: resolved.verseId,
            discarded: discarded.ok === true,
            addressReleased: released?.free === true,
            where: "translation.visuals",
          },
          "Verse generation visual application failed",
        );
        await abandonDraft({ verseId: resolved.verseId, verseDiscarded: discarded.ok === true });
        await completeIntelligenceRun(intelligenceRun, "abandoned", planResult);
        createdVerseId = null;
        progress.fail(ASSEMBLY_STEP.ATTACHING);
        const picture = PICTURE_LABEL[visuals.slot] || "images";
        return fail(res, 500, GENERATE_ERROR.APPLY_FAILED, visuals.error, {
          step: "visuals",
          slot: visuals.slot || null,
          verseId: resolved.verseId,
          discarded: discarded.ok === true,
          addressReleased: released?.free === true,
          userMessage: discarded.ok === true
            ? `Rora couldn't store your ${picture}, so it removed the unfinished Verse.`
            : `Rora couldn't store your ${picture}, and the unfinished Verse couldn't be removed automatically.`,
        });
      }
      if (hasImages) progress.done(ASSEMBLY_STEP.ATTACHING, PROGRESS_SENTENCE.attached(placing));
      progress.begin(ASSEMBLY_STEP.FINISHING, PROGRESS_SENTENCE.finishing(verseName));

      // Draft mode — bind the Verse to its reservation. If the record cannot
      // be bound, the Verse is closed through the lifecycle authority rather
      // than left as an unmarked, operator-owned Verse carrying a community's
      // name.
      let draftProjection = null;
      if (reservation) {
        const held = reservation;
        const bound = await outreachDraftService.bindDraftVerse({
          draft: held.draft,
          verseId: resolved.verseId,
        });
        if (!bound.ok) {
          reservation = null;
          const closed = await outreachDraftService.closeUnboundVerse({
            draft: held.draft,
            verseId: resolved.verseId,
          });
          logger.error(
            {
              userId: actor.id,
              verseId: resolved.verseId,
              draftId: held.draft.id,
              discarded: closed.discarded === true,
              where: "translation.outreachDraft.bind",
            },
            closed.discarded
              ? "Outreach draft built but not recorded — the Verse was closed"
              : "Outreach draft built but not recorded and could NOT be closed — the expiry job will reconcile it",
          );
          await completeIntelligenceRun(intelligenceRun, "abandoned", planResult);
          createdVerseId = null;
          progress.fail(ASSEMBLY_STEP.FINISHING);
          const draftSaid = closed.discarded
            ? "The draft was built but could not be recorded, so it was removed. Try again."
            : "The draft was built but could not be recorded. It will be removed automatically.";
          return fail(res, 500, GENERATE_ERROR.DRAFT_RECORD_FAILED, draftSaid,
            { step: "finalize", verseId: resolved.verseId, discarded: closed.discarded === true, userMessage: draftSaid });
        }
        reservation = null;
        await pinDraftPublicationToOwner({ actor, verseId: resolved.verseId });
        // The raw token leaves the server exactly here, once, in the response
        // body. It is never logged.
        draftProjection = {
          id: Number(bound.draft.id),
          communityName: bound.draft.community_public_name,
          recipeKey: bound.draft.recipe_key,
          recipeLabel: OUTREACH_RECIPES[bound.draft.recipe_key] || planResult.adapter.label,
          createdAt: bound.draft.created_at,
          expiresAt: bound.draft.expires_at,
          status: bound.draft.status,
          tokenTail: bound.draft.preview_token_tail,
          previewPath: previewPath(held.token),
        };
      }

      logger.info(
        {
          userId: actor.id,
          verseId: resolved.verseId,
          outreachDraft: draftProjection ? true : undefined,
          layoutId: planResult.plan.structure.layoutId,
          presetKey: planResult.plan.presentation.presetKey,
          overrideCount: planResult.plan.presentation.overrides.length,
          scaffoldCount: resolved.summary.scaffold.length,
          recipeId: planResult.adapter.id,
          model: planResult.telemetry.model,
          attempts: planResult.telemetry.attempts,
          // A3: a repaired Verse is legible in the log as one. A rising rate
          // here means the model is choosing worse, not that repair is working.
          repairCount: (resolved.summary?.presentation?.repairs || []).length,
          where: "translation.generate",
        },
        "Verse generated",
      );

      // The Verse id is only knowable now, which is why the run carries it as a
      // late backfill rather than opening with it.
      await completeIntelligenceRun(intelligenceRun, "accepted", planResult, resolved.verseId);
      createdVerseId = null;
      // The Verse exists from here on: nothing below may turn this success into a failure. Explanations that
      // cannot be composed are left out (the completion page falls back to the choices) and logged.
      let explanations = null;
      try {
        explanations = composeExplanations({
          adapter: planResult.adapter,
          plan: planResult.plan,
          choiceSpace: planResult.choiceSpace,
          explanation: planResult.explanation,
          name: verseName,
        });
      } catch (error) {
        logger.warn({ err: error, verseId: resolved.verseId, where: "translation.explanations" },
          "Verse explanations could not be composed; the completion page falls back to the choices");
      }
      progress.done(ASSEMBLY_STEP.FINISHING, PROGRESS_SENTENCE.finished(verseName));
      progress.end({ ok: true });

      return res.status(201).json({
        ok: true,
        verseId: resolved.verseId,
        slug: resolved.slug,
        navigateTo: resolved.navigateTo,
        summary: resolved.summary,
        // Returned so the result screen can show what was chosen, in the
        // caller's own words rather than as identifiers.
        plan: planResult.plan,
        recipeId: planResult.adapter.id,
        recipeLabel: planResult.adapter.label,
        choices: describeChoices(planResult.choiceSpace, planResult.plan, planResult.adapter),
        // A3 — never hide the adjustment. Where a colour was moved to keep it
        // readable, say so in one plain line and let the owner change it in
        // Design Studio.
        adjustments: (resolved.summary?.presentation?.repairs || []).map(describeRepair),
        visuals: visuals.showcase || null,
        // Release 2.2.19g (brief B4): why each decision was made, what each section is for, and what they get.
        ...(explanations ? { explanations } : {}),
        ...(draftProjection ? { draft: draftProjection } : {}),
      });
    } catch (error) {
      // Draft mode: an unexpected failure ends the reservation and closes any
      // Verse found at its slug.
      await abandonDraft();
      // `planResult` is block-scoped inside the try and is deliberately not
      // reached for here; an unexpected failure reports no counts rather than
      // guessed ones. The attempts themselves are already ledgered under this
      // run id by the Core.
      await completeIntelligenceRun(intelligenceRun, "abandoned", null);
      logger.error(
        { err: error, userId: actor.id, verseId: createdVerseId, where: "translation.generate" },
        "Verse generation request failed",
      );
      progress.fail(progress.current() || ASSEMBLY_STEP.BUILDING);
      // Release 2.2.19g: a failure after the Verse row exists says what became of it, as every other failure
      // does: the unfinished Verse is discarded through the lifecycle authority and its address freed.
      let discarded = false;
      let addressReleased = false;
      if (createdVerseId) {
        try {
          const outcome = await discardVerse({
            verseId: createdVerseId,
            actorUserId: actor.id,
            origin: DISCARD_ORIGIN.GENERATION_FAILURE,
            detail: "unexpected failure after creation",
          });
          discarded = outcome?.ok === true;
          if (discarded && !draftMode) {
            const released = await verseAddressService.releaseAddress(createdVerseId,
              { actorUserId: actor.id, reason: "unexpected failure after creation" });
            addressReleased = released?.free === true;
          }
        } catch (cleanupError) {
          logger.error({ err: cleanupError, verseId: createdVerseId, where: "translation.generate.cleanup" },
            "Could not discard the unfinished Verse after an unexpected failure");
        }
      }
      return fail(res, 500, GENERATE_ERROR.INTERNAL, "Verse generation failed.", {
        ...(createdVerseId ? { verseId: createdVerseId, discarded, addressReleased } : {}),
        userMessage: !createdVerseId
          ? USER_MESSAGE.unexpected
          : discarded ? USER_MESSAGE.removed : USER_MESSAGE.leftBehind,
      });
    }
  },
);

// Release 2.2.19g (owner brief B3): `GET /verses/generate/progress/:assemblyId`.
// 200 with the steps, health and notice; 404 { code: "assembly_unknown" } before the first step registers, for
// an id this instance has not seen, and for another account's assembly (existence is never revealed). The
// client polls about once a second while an assembly runs; a plain 404 without a code tells an older client
// the route does not exist. Never cached.
const PROGRESS_WINDOW_SECONDS = 60;
const PROGRESS_LIMIT_PER_WINDOW = 240;

router.get(
  VERSE_GENERATE_PROGRESS_PATH,
  requireAuth,
  rateLimitProgress(),
  (req, res) => {
    const actor = req.user;
    if (!actor?.id) return fail(res, 401, "unauthorized", "Authentication required.");
    res.set("Cache-Control", "no-store");
    const report = readAssemblyProgress({ userId: actor.id, assemblyId: String(req.params?.assemblyId || "") });
    if (!report) return res.status(404).json({ code: "assembly_unknown" });
    return res.status(200).json(report);
  },
);

function rateLimitProgress() {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({
      key: `vprog:${userId}`,
      windowSec: PROGRESS_WINDOW_SECONDS,
      limit: PROGRESS_LIMIT_PER_WINDOW,
    });
    if (!allowed) return res.status(429).json({ code: "rate_limited", error: "Too many progress checks." });
    return next();
  };
}

// Release 2.2.19e (owner brief B2): `GET /verses/address-availability/:slug`.
// `200 { slug, available }`, where `available` is what Gate 1 above would
// answer for this caller: an address held by any Verse row (finished or not)
// is taken, except one held only by the caller's own Verse that will never be
// finished, which Assemble reclaims. Reserved and invalid addresses are not
// available. Read-only. The form debounces each keystroke by 400 ms, and a
// reroll checks up to 25 candidates, so the limit is per person and generous.
const ADDRESS_CHECK_WINDOW_SECONDS = 60;
const ADDRESS_CHECK_LIMIT_PER_WINDOW = 120;

router.get(
  VERSE_ADDRESS_AVAILABILITY_PATH,
  requireAuth,
  rateLimitAddressCheck(),
  async (req, res) => {
    const actor = req.user;
    if (!actor?.id) return fail(res, 401, "unauthorized", "Authentication required.");
    try {
      const answer = await verseAddressService.availability(req.params?.slug, actor.id);
      return res.status(200).json({ slug: answer.slug, available: answer.available === true });
    } catch (error) {
      logger.error({ err: error, where: "translation.addressAvailability" }, "Verse address check failed");
      return fail(res, 503, "address_check_unavailable", "The address can't be checked right now.");
    }
  },
);

function rateLimitAddressCheck() {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({
      key: `vaddr:${userId}`,
      windowSec: ADDRESS_CHECK_WINDOW_SECONDS,
      limit: ADDRESS_CHECK_LIMIT_PER_WINDOW,
    });
    if (!allowed) {
      return res.status(429).json({ code: "rate_limited", error: "Too many address checks. Try again in a moment." });
    }
    return next();
  };
}

export default router;
