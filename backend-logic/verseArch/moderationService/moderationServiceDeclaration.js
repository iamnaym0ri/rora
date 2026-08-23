// COMMAND PANEL V2 — Phase 5b. The first real service declaration.
//
// The production service registry shipped empty in 5a precisely so this would
// be the first entry. Registration is a DECLARATION: it stamps nothing, binds
// nothing, and grants nothing. A Verse gains a binding only when an authorized
// actor attaches it.
//
// ─── WHY `moderation_pipeline` AND NOT `moderation` ────────────────────────
//
// 5a §I3 says to read `roraSupportCatalog` before inventing a second
// description of this service, and the catalog already names it:
// `RORA_SERVICE_KINDS.MODERATION_PIPELINE = "moderation_pipeline"`. Using the
// same key means the platform has ONE name for one thing. The service-key
// isolation grep in `serviceBindingContract.mjs` already guards that token.
//
// ─── WHY `attachmentMode: owner`, AGAINST THE BRIEF'S GUESS ────────────────
//
// The brief calls `platform` plausible — "the platform decides a Verse gets
// moderation" — and argues it should be argued. Repository truth says `owner`,
// for four reasons, and this is the phase's most direct correction:
//
// 1. THE CATALOG ALREADY SAYS SO. `moderation_pipeline` is declared
//    `mode: opt_in`, `ownerInteraction: toggle`,
//    `roraAuthority: owner_mutable_within_bounds`, with an owner-facing
//    governance field `governance.moderation.roraAssist`. Declaring `platform`
//    here would create exactly the second, contradictory description 5a warned
//    against.
//
// 2. IT WOULD TAKE AWAY A CONTROL OWNERS ALREADY HAVE. `isVerseModerationAssistEnabled`
//    is live and owners can turn it off today. A `platform` binding is one an
//    owner may SEE but not detach or pause, and shipping that would silently
//    remove a working owner control under the banner of adding a service.
//
// 3. THE NON-OPTIONAL PART OF MODERATION IS NOT THIS BINDING. Hard-policy
//    takedown at write time (`moderationArch/decisionService`) and the image
//    safety scanner in the embed worker run for every Verse regardless of any
//    binding, are not detachable, and are not reached through the outlet.
//    THAT is what "the platform decides a Verse gets moderation" actually
//    means, and it is already true. This binding is the Verse-LOCAL review
//    queue layered on top, which has always been the owner's to opt into.
//
// 4. THE CONSEQUENCE IS STATED, NOT AVOIDED. `owner` means an actor holding
//    `verse.services.manage` (owner-exclusive) attaches, pauses and detaches
//    it, and an operator may still do all of those through the service-role
//    path. Nothing about the platform floor changes when they detach.
//
// ─── WHAT IT DECLARES IT NEEDS ─────────────────────────────────────────────
//
// `content`, required, and NOTHING ELSE. It does not ask for `activity`: a
// moderation queue has no business holding a per-member request trace, and the
// per-class grant is what makes that a refusal rather than a promise. It does
// not ask for `operations` either — a Verse's health is not its content.

import {
  ATTACHMENT_MODE,
  DATA_CLASS,
  OUTLET_SCHEMA_VERSION,
  RESULT_KIND,
  SERVICE_PANEL_SECTION,
} from "../serviceOutlet/serviceOutletContract.js";

export const MODERATION_SERVICE_KEY = "moderation_pipeline";
export const MODERATION_SERVICE_VERSION = "1.0.0";

// The result keys. The panel renders `label` and `kind` FROM THIS DECLARATION
// and never learns what the service is; the stored row carries only a key and
// a value. Every one of these answers a question an owner would actually ask.
export const MODERATION_RESULT = Object.freeze({
  REVIEWED: "moderation.items_reviewed",
  AWAITING: "moderation.items_awaiting_review",
  FINDINGS: "moderation.findings_filed",
  CLASSIFIER: "moderation.classifier_state",
  LAST_REVIEWED_AT: "moderation.last_reviewed_at",
});

// `classifier_state` is a `state` result, and its whole reason for existing is
// §6.4: with the image classifier unavailable, content is UNREVIEWED, which is
// honest, rather than silently APPROVED, which is not. A panel that renders
// this cannot confuse the two, because they are different tokens.
export const CLASSIFIER_STATE = Object.freeze({
  READY: "ready",
  DEGRADED: "degraded",
  UNAVAILABLE: "unavailable",
});

export const MODERATION_SERVICE_DECLARATION = Object.freeze({
  serviceKey: MODERATION_SERVICE_KEY,
  version: MODERATION_SERVICE_VERSION,
  label: "Moderation pipeline",
  summary: "Reviews content published in this Verse and files findings into the moderation queue for a human to decide.",
  attachmentMode: ATTACHMENT_MODE.OWNER,
  panelSection: SERVICE_PANEL_SECTION.MODERATION,
  requiredClasses: [DATA_CLASS.CONTENT],
  optionalClasses: [],
  outletSchemaVersion: OUTLET_SCHEMA_VERSION,
  results: [
    { resultKey: MODERATION_RESULT.REVIEWED, label: "Items reviewed", kind: RESULT_KIND.COUNTER },
    { resultKey: MODERATION_RESULT.AWAITING, label: "Awaiting review", kind: RESULT_KIND.GAUGE },
    { resultKey: MODERATION_RESULT.FINDINGS, label: "Findings filed", kind: RESULT_KIND.COUNTER },
    { resultKey: MODERATION_RESULT.CLASSIFIER, label: "Content review", kind: RESULT_KIND.STATE },
    { resultKey: MODERATION_RESULT.LAST_REVIEWED_AT, label: "Last reviewed", kind: RESULT_KIND.TIMESTAMP },
  ],
});
