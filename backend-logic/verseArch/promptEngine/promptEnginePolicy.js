// HYBRID CLUB — Phase 2 Prompt Engine Policy (backend, PURE)
// Owner: Prompt Engine validation / permission / moderation-target / analytics
//   shape boundary.
// Policy: One pure module that owns every Prompt-Engine decision that does NOT
//   need a database — response-shape validation, value normalization, the
//   owner/member permission matrix, the prompt + prompt_response moderation
//   target resolvers, the analytics/event key set, and the manifest seed
//   extractor. It performs NO database reads and imports only the Phase 1
//   canonical instance reference layer, so the Phase 2 contract
//   (scripts/audits/hybridClubPromptEngineContract.mjs) can prove all of this
//   under plain `node` with no live connection — exactly the pure-context
//   pattern used by eventInstanceContext.js / analyticsInstanceContext.js.
//
//   Core identity rule (identical to the self-verse repair runway): a prompt /
//   response is identified and scoped by `verseId` (primary), routed by `slug`.
//   The base template key `aesthetic_club` is NEVER identity and must NEVER
//   become a route path. recipeInstanceId is preserved where available.
//
// See: docs/blueprint.md §5.2.1 · docs/parkingLot.md §5
//      docs/reports/self-verse-recipe-construction/phase-02-prompt-engine-report.md

import { SELF_VERSE_TEMPLATE_KEY } from "../shared/verseInstanceRef.js";

import {
  readCustomRoleId,
  BUILT_IN_ROLE_BUNDLES,
  VERSE_CAPABILITY,
  VERSE_ROLE_KEYS,
  can,
  resolveVerseActor,
} from "../authority/verseAuthority.js";

// ─── Vocabulary ──────────────────────────────────────────────────────────────

// Runtime-supported response shapes for Phase 2.
export const RUNTIME_RESPONSE_SHAPES = Object.freeze(["one_tap", "word", "short_text"]);
// All shapes the schema permits (choice/media are allowed future enum values —
// not wired into Phase 2 runtime validation).
export const ALL_RESPONSE_SHAPES = Object.freeze(["one_tap", "word", "short_text", "choice", "media"]);
export const PROMPT_STATUSES = Object.freeze(["draft", "live", "closed", "archived"]);

// Sane value bounds (the schema stores value as jsonb; these are the runtime
// guards the service enforces before writing).
export const RESPONSE_LIMITS = Object.freeze({
  word: 60,         // "one word-ish"
  short_text: 280,  // short answer, not a post
  options: 12,      // max one_tap / choice options on a prompt
  promptText: 400,
});

// ─── Permission matrix (instance-native, role-based) ─────────────────────────
// prompt.create/edit/close/archive = owner or cohost/mod. prompt.respond/react =
// any active member. If a cohost role does not exist in the repo, owner-only
// create is the documented Phase 2 fallback (owner is always in CREATE_ROLES).
// COMMAND PANEL V2 — Phase 1. This was one of five byte-identical copies of the
// same six-role array. `admin`, `cohost` and `co_host` are not roles this
// platform can write to `verse_memberships.role` and do not appear on any live
// membership row; the accepted set is now derived from the shared authority as
// exactly the roles whose bundle carries `verse.recipe.configure`. The export is
// kept because the recipe contracts read it.
export const PROMPT_CREATE_ROLES = Object.freeze(
  VERSE_ROLE_KEYS.filter((role) => BUILT_IN_ROLE_BUNDLES[role].includes(VERSE_CAPABILITY.RECIPE_CONFIGURE)),
);

function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}
function text(value) {
  return String(value == null ? "" : value).trim();
}
function coerceId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/**
 * Can this membership create/edit/close/archive prompts? Requires an active
 * membership in a privileged role. Fails closed on a missing/inactive
 * membership.
 */
export function canManagePrompts(membership, customRoles = null) {
  // PHASE 6 — `customRoles` is the Verse's `governance.roles[]`, supplied by the
  // service (which already holds the verse row). `verse.recipe.configure` is not
  // owner-exclusive, so a custom role may carry it; without the definitions here
  // the holder's grade resolves to `guest` and the panel would offer a control
  // this policy refuses. Omitting the argument is unchanged behaviour.

  if (!membership || typeof membership !== "object") return false;
  if (lower(membership.status) !== "active") return false;
  // Resolved through the shared authority so a spelling variant (`moderator`)
  // still answers, and an unrecognised value still fails closed.
  return can(
    resolveVerseActor({
      membershipRole: membership.role,
      membershipStatus: membership.status,
      customRoleId: readCustomRoleId(membership),
      customRoles,
    }),
    VERSE_CAPABILITY.RECIPE_CONFIGURE,
  );
}

/**
 * Can this membership respond / react? Requires an active membership with a
 * resolved subaccount seat. Non-members and members without a subaccount fail
 * closed.
 */
export function canRespond(membership) {
  if (!membership || typeof membership !== "object") return false;
  if (lower(membership.status) !== "active") return false;
  return coerceId(membership.subaccount_id ?? membership.subaccountId) != null;
}

// ─── Response shape validation + value normalization ─────────────────────────

export function normalizeResponseShape(shape) {
  const s = lower(shape);
  return ALL_RESPONSE_SHAPES.includes(s) ? s : null;
}

/**
 * Normalize a prompt's response_options into a list of `{ key, label }`. Accepts
 * `["a","b"]`, `[{key,label}]`, or `[{value,label}]`. Returns [] when none.
 */
export function normalizeResponseOptions(options) {
  if (!Array.isArray(options)) return [];
  const out = [];
  const seen = new Set();
  for (const opt of options.slice(0, RESPONSE_LIMITS.options)) {
    if (opt == null) continue;
    let key;
    let label;
    if (typeof opt === "string") {
      key = text(opt);
      label = key;
    } else if (typeof opt === "object") {
      key = text(opt.key ?? opt.value ?? opt.id ?? opt.label);
      label = text(opt.label ?? opt.value ?? opt.key) || key;
    } else {
      continue;
    }
    if (!key || seen.has(key.toLowerCase())) continue;
    seen.add(key.toLowerCase());
    out.push({ key, label });
  }
  return out;
}

/**
 * Validate + normalize a member's response value against the prompt's shape and
 * options. Returns `{ ok, value }` (value is the jsonb to store) or
 * `{ ok:false, code, error }`. Pure — no DB.
 *
 * Stored shapes: one_tap → { option }; word/short_text → { text }.
 */
export function validateResponseValue({ shape, value, options = [] } = {}) {
  const normShape = normalizeResponseShape(shape);
  if (!normShape) return { ok: false, code: "INVALID_SHAPE", error: `unknown response shape` };
  if (!RUNTIME_RESPONSE_SHAPES.includes(normShape)) {
    return { ok: false, code: "SHAPE_NOT_SUPPORTED", error: `response shape '${normShape}' is not supported in Phase 2` };
  }

  // The submitted value can be a bare string or `{ text }` / `{ option }`.
  const raw = value && typeof value === "object" && !Array.isArray(value)
    ? text(value.text ?? value.option ?? value.value ?? value.key)
    : text(value);

  if (normShape === "one_tap") {
    const opts = normalizeResponseOptions(options);
    if (opts.length === 0) {
      return { ok: false, code: "OPTIONS_REQUIRED", error: "one_tap prompt has no response_options" };
    }
    if (!raw) return { ok: false, code: "EMPTY_RESPONSE", error: "a one_tap response must pick an option" };
    const match = opts.find((o) => o.key.toLowerCase() === raw.toLowerCase());
    if (!match) return { ok: false, code: "OPTION_NOT_ALLOWED", error: "response is not an allowed option" };
    return { ok: true, value: { option: match.key } };
  }

  if (!raw) return { ok: false, code: "EMPTY_RESPONSE", error: "response must not be empty" };
  const limit = normShape === "word" ? RESPONSE_LIMITS.word : RESPONSE_LIMITS.short_text;
  if (raw.length > limit) {
    return { ok: false, code: "TOO_LONG", error: `response exceeds ${limit} characters` };
  }
  return { ok: true, value: { text: raw } };
}

/**
 * Validate + normalize an owner-supplied prompt definition (create/edit). Pure.
 */
export function validatePromptDefinition({ text: promptText, responseShape, responseOptions = [] } = {}) {
  const body = text(promptText);
  if (!body) return { ok: false, code: "EMPTY_PROMPT", error: "prompt text is required" };
  if (body.length > RESPONSE_LIMITS.promptText) {
    return { ok: false, code: "PROMPT_TOO_LONG", error: `prompt exceeds ${RESPONSE_LIMITS.promptText} characters` };
  }
  const shape = normalizeResponseShape(responseShape) || "short_text";
  if (!RUNTIME_RESPONSE_SHAPES.includes(shape)) {
    return { ok: false, code: "SHAPE_NOT_SUPPORTED", error: `response shape '${shape}' is not supported in Phase 2` };
  }
  const options = normalizeResponseOptions(responseOptions);
  if (shape === "one_tap" && options.length === 0) {
    return { ok: false, code: "OPTIONS_REQUIRED", error: "a one_tap prompt needs at least one option" };
  }
  return { ok: true, value: { text: body, responseShape: shape, responseOptions: options } };
}

// ─── Manifest seed extraction ────────────────────────────────────────────────
//
// The seed lives at compiled_payload.manifest.recipe.primitiveBindings.prompt.
// It is INPUT to the live write at instance creation — never a render row.

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

export function extractPromptBinding(compiledPayload) {
  const recipe = asObject(asObject(compiledPayload?.manifest)?.recipe);
  return asObject(recipe?.primitiveBindings?.prompt);
}

/**
 * Resolve the live prompt(s) to seed for a freshly-created verse from its
 * compiled manifest. For Hearth (`alwaysOn:true`) we seed exactly one live
 * always-on prompt from `prompt.seed[0]` (or a safe default). For Open Hours
 * (`alwaysOn:false`) we seed NOTHING here — its first ritual is a Cadence
 * concern (Phase 5); returning [] keeps Open Hours scheduler-free.
 *
 * @returns {Array<{ text, responseShape, responseOptions, status, alwaysOn }>}
 */
export function resolveSeedPrompts(compiledPayload) {
  const binding = extractPromptBinding(compiledPayload);
  if (!binding) return [];
  const alwaysOn = binding.alwaysOn === true;
  if (!alwaysOn) return []; // Open Hours: no live seed before Cadence (Phase 5).

  const seeds = Array.isArray(binding.seed) ? binding.seed : [];
  const first = asObject(seeds[0]) || {};
  const def = validatePromptDefinition({
    text: first.text || "What's the smallest good thing today?",
    responseShape: first.shape || first.responseShape || "short_text",
    responseOptions: first.options || first.responseOptions || [],
  });
  if (!def.ok) return [];
  return [{ ...def.value, status: "live", alwaysOn: true }];
}

// ─── Moderation targets ──────────────────────────────────────────────────────
//
// Prompt response text is member-generated content → it must be a moderation
// target. The resolvers below are pure: they shape the target from already-
// fetched rows. A target that cannot bind a verseId fails closed (ok:false).

function warn(code, message) {
  return { code, message, severity: "error" };
}

/**
 * Resolve a `prompt_response` moderation target. Requires verseId + promptId +
 * responseId; carries subaccountId, recipeInstanceId, navTarget, and the
 * content value for the classifier.
 */
export function resolvePromptResponseModerationTarget({
  verseId = null,
  recipeInstanceId = null,
  prompt = null,
  response = null,
  navTarget = null,
} = {}) {
  const vid = coerceId(verseId) ?? coerceId(response?.verse_id) ?? coerceId(prompt?.verse_id);
  const promptId = text(response?.prompt_id ?? prompt?.id) || null;
  const responseId = text(response?.id) || null;
  const subaccountId = coerceId(response?.subaccount_id);
  const errors = [];
  if (vid == null) errors.push(warn("RESPONSE_VERSE_BINDING_UNAVAILABLE", "prompt_response has no verseId (never templateKey)"));
  if (!promptId) errors.push(warn("RESPONSE_PROMPT_BINDING_UNAVAILABLE", "prompt_response has no promptId"));
  if (!responseId) errors.push(warn("RESPONSE_ID_UNAVAILABLE", "prompt_response has no responseId"));

  const value = asObject(response?.value);
  const content = value ? text(value.text ?? value.option) : text(response?.value);

  return {
    ok: errors.length === 0,
    targetKind: "prompt_response",
    verseId: vid,
    promptId,
    responseId,
    subaccountId: subaccountId ?? null,
    recipeInstanceId: text(recipeInstanceId ?? prompt?.recipe_instance_id) || null,
    content,
    navTarget: navTarget || null,
    usedTemplateKeyIdentity: false,
    errors,
  };
}

/**
 * Resolve a `prompt` moderation target (host-authored text). Lighter than a
 * response target but the same shape so all text-bearing objects are targetable.
 */
export function resolvePromptModerationTarget({ verseId = null, recipeInstanceId = null, prompt = null, navTarget = null } = {}) {
  const vid = coerceId(verseId) ?? coerceId(prompt?.verse_id);
  const promptId = text(prompt?.id) || null;
  const errors = [];
  if (vid == null) errors.push(warn("PROMPT_VERSE_BINDING_UNAVAILABLE", "prompt has no verseId (never templateKey)"));
  if (!promptId) errors.push(warn("PROMPT_ID_UNAVAILABLE", "prompt has no id"));
  return {
    ok: errors.length === 0,
    targetKind: "prompt",
    verseId: vid,
    promptId,
    recipeInstanceId: text(recipeInstanceId ?? prompt?.recipe_instance_id) || null,
    content: text(prompt?.text),
    createdBy: coerceId(prompt?.created_by) ?? null,
    navTarget: navTarget || null,
    usedTemplateKeyIdentity: false,
    errors,
  };
}

// ─── Analytics / event keys ──────────────────────────────────────────────────

export const PROMPT_EVENTS = Object.freeze({
  PROMPT_CREATED:           "prompt_created",
  PROMPT_LIVE:              "prompt_live",
  PROMPT_CLOSED:            "prompt_closed",
  PROMPT_ARCHIVED:          "prompt_archived",
  RESPONSE_CREATED:         "prompt_response_created",
  RESPONSE_EDITED:          "prompt_response_edited",
  RESPONSE_REMOVED:         "prompt_response_removed",
  RESPONSE_REACTED:         "prompt_response_reacted",
});

/**
 * Build the instance-native event payload for a Prompt-Engine event. `instance`
 * is the eventVerseContext produced by buildEventInstanceContext (verseId/slug/
 * recipeKey/recipeInstanceId/navTarget). Every event carries instance context —
 * never a predefined-only key, never aesthetic_club identity.
 */
export function buildPromptEventPayload({ event, instance = {}, promptId = null, responseId = null, actorSubaccountId = null, actorUserId = null, extra = {} } = {}) {
  return {
    event,
    verseId: instance.verseId ?? null,
    slug: instance.slug ?? null,
    recipeKey: instance.recipeKey ?? null,
    recipeInstanceId: instance.recipeInstanceId ?? null,
    promptId: promptId != null ? String(promptId) : null,
    responseId: responseId != null ? String(responseId) : null,
    actorSubaccountId: coerceId(actorSubaccountId),
    actorUserId: coerceId(actorUserId),
    navTarget: instance.navTarget ?? null,
    ...extra,
  };
}

/**
 * Compute the Prompt-Engine analytics counters for a verse from already-fetched
 * prompt + response rows. Pure analog of the service's DB counts so the contract
 * can prove them with no live connection.
 */
export function summarizePromptAnalytics({ prompts = [], responses = [], memberCount = null, recentWindowMs = 24 * 60 * 60 * 1000, now = Date.now() } = {}) {
  const promptRows = Array.isArray(prompts) ? prompts : [];
  const responseRows = Array.isArray(responses) ? responses : [];

  const livePromptCount = promptRows.filter((p) => lower(p?.status) === "live").length;
  const promptResponseCount = responseRows.length;
  const responderSet = new Set();
  let recentPromptActivity = 0;
  const cutoff = now - recentWindowMs;
  for (const r of responseRows) {
    const sid = coerceId(r?.subaccount_id);
    if (sid != null) responderSet.add(sid);
    const ts = r?.created_at ? new Date(r.created_at).getTime() : NaN;
    if (Number.isFinite(ts) && ts >= cutoff) recentPromptActivity += 1;
  }
  const promptResponderCount = responderSet.size;
  const denom = coerceId(memberCount);
  const promptResponseRate = denom != null && denom > 0
    ? Number((promptResponderCount / denom).toFixed(4))
    : null;

  return {
    livePromptCount,
    promptCount: promptRows.length,
    promptResponseCount,
    promptResponderCount,
    promptResponseRate,
    recentPromptActivity,
  };
}

export { SELF_VERSE_TEMPLATE_KEY, lower, text, coerceId, asObject };
