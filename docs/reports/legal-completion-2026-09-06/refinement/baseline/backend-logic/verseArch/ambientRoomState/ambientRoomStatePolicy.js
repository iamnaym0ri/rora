// HYBRID CLUB — Phase 3 Ambient Room State Policy (backend, PURE)
// Owner: every Ambient-Room-State decision that does NOT need a database —
//   mood/theme validation, the owner permission gate, the BOUNDED
//   ambient→Design-Primitive token resolver (§6.2 of the blueprint), the
//   manifest seed extractor, the moderation-target resolver, and the
//   analytics/event key set.
//
// This module performs NO database reads and imports only the Phase 1
// canonical instance reference layer, so the Phase 3 contract
// (scripts/audits/hybridClubHearthCoreContract.mjs) can prove all of it under
// plain `node` with no live connection — the same pure-context pattern as
// promptEnginePolicy.js / eventInstanceContext.js.
//
// Core identity rule (identical to the self-verse repair runway): ambient
// state is identified and scoped by `verseId` (primary). The base template key
// `aesthetic_club` is NEVER identity and must NEVER become a route. A mood can
// NEVER change navigationSkin, recipe structure, or break legibility — the
// token resolver is bounded by `maxTokenDelta` with a contrast guard.
//
// See: docs/blueprint.md §5.2.2 + §6.2 · docs/parkingLot.md §7 + §8
//      docs/RECIPE_ERA_ARCHIVE.md (manifest maps the historical Hearth report)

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

export const AMBIENT_KINDS = Object.freeze(["mood", "theme"]);

export const AMBIENT_LIMITS = Object.freeze({
  labelMax: 60,       // "slow & golden" — a word or short phrase, not a sentence
  warmthMin: 0,
  warmthMax: 100,
  warmthNeutral: 50,
});

// The two color tokens the runtime layers ambient overrides ONTO. Blocks read
// these CSS variables; ambient never emits raw literals into components.
export const AMBIENT_TOKEN_KEYS = Object.freeze([
  "--hc-ambient-accent",   // the warmth/accent-shifted accent
  "--hc-ambient-surface",  // a bounded warm/cool surface tint
  "--hc-ambient-glow",     // a soft low-alpha glow derived from the accent
]);

// Bounded mood resolver constants. maxAccentMix caps how far a mood can pull
// the accent toward a warm/cool anchor so the accent stays recognizably itself
// and contrast is preserved; the runtime caller may pass a tighter
// allowedDesignControls.ambientBinding.maxTokenDelta which we honor.
const RESOLVER = Object.freeze({
  maxAccentMix: 0.22,            // hard ceiling on the accent lerp factor
  warmAnchor: [255, 176, 92],   // toward ember / golden hour
  coolAnchor: [122, 168, 255],  // toward twilight / heads-down
  surfaceAlphaMax: 0.14,        // surface tint never exceeds this alpha
  glowAlpha: 0.30,              // accent glow alpha (fixed, soft)
  // Relative-luminance floor for the resolved accent on the room's dark
  // canvas. If a tint pushes the accent below this, the contrast guard lerps
  // it back toward white so UI text/affordances stay legible.
  minAccentLuminance: 0.18,
});

// ─── small helpers ───────────────────────────────────────────────────────────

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
function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

// ─── Permission gate ─────────────────────────────────────────────────────────
// mood.set / theme.set = owner or cohost/moderator. Members may READ ambient
// state but never set the global room atmosphere (blueprint §7.3 host control).
// COMMAND PANEL V2 — Phase 1. This was one of five byte-identical copies of the
// same six-role array. `admin`, `cohost` and `co_host` are not roles this
// platform can write to `verse_memberships.role` and do not appear on any live
// membership row; the accepted set is now derived from the shared authority as
// exactly the roles whose bundle carries `verse.recipe.configure`. The export is
// kept because the recipe contracts read it.
export const MOOD_SET_ROLES = Object.freeze(
  VERSE_ROLE_KEYS.filter((role) => BUILT_IN_ROLE_BUNDLES[role].includes(VERSE_CAPABILITY.RECIPE_CONFIGURE)),
);

export function canSetMood(membership, customRoles = null) {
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

// ─── Validation ──────────────────────────────────────────────────────────────

export function normalizeAmbientKind(kind) {
  const k = lower(kind);
  return AMBIENT_KINDS.includes(k) ? k : null;
}

/** Accept `#rgb` / `#rrggbb`. Returns the normalized lowercased hex or null. */
export function normalizeAccentHex(accent) {
  if (accent == null) return null;
  const s = text(accent).toLowerCase();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(s)) {
    if (s.length === 4) {
      return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
    }
    return s;
  }
  return null;
}

/**
 * Validate + normalize an ambient mood/theme set. Pure. Returns
 * `{ ok, value:{ kind, label, warmth, accent } }` or `{ ok:false, code, error }`.
 * accent is OPTIONAL; an invalid accent is rejected (never silently dropped) so
 * a typo can't leak an unbounded literal into the token system.
 */
export function validateAmbientState({ kind, label, warmth, accent } = {}) {
  const k = normalizeAmbientKind(kind) || "mood";
  const body = text(label);
  if (!body) return { ok: false, code: "EMPTY_LABEL", error: "a mood label is required" };
  if (body.length > AMBIENT_LIMITS.labelMax) {
    return { ok: false, code: "LABEL_TOO_LONG", error: `label exceeds ${AMBIENT_LIMITS.labelMax} characters` };
  }
  let warmthOut = null;
  if (warmth != null && warmth !== "") {
    const w = Number(warmth);
    if (!Number.isFinite(w) || !Number.isInteger(w)) {
      return { ok: false, code: "INVALID_WARMTH", error: "warmth must be an integer 0..100" };
    }
    if (w < AMBIENT_LIMITS.warmthMin || w > AMBIENT_LIMITS.warmthMax) {
      return { ok: false, code: "WARMTH_OUT_OF_RANGE", error: "warmth must be between 0 and 100" };
    }
    warmthOut = w;
  }
  let accentOut = null;
  if (accent != null && accent !== "") {
    accentOut = normalizeAccentHex(accent);
    if (!accentOut) return { ok: false, code: "INVALID_ACCENT", error: "accent must be a hex color (#rgb or #rrggbb)" };
  }
  return { ok: true, value: { kind: k, label: body, warmth: warmthOut, accent: accentOut } };
}

// ─── color math (pure) ───────────────────────────────────────────────────────

function hexToRgb(hex) {
  const h = normalizeAccentHex(hex);
  if (!h) return null;
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
function rgbToHex([r, g, b]) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}
function lerpRgb(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
// WCAG relative luminance (0..1) of an sRGB color.
function relLuminance([r, g, b]) {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function rgba([r, g, b], a) {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Number(a.toFixed(3))})`;
}

// ─── THE bounded ambient → token resolver (blueprint §6.2) ────────────────────
//
//   runtimeTokens = mergeBounded(variant.paletteTokens,
//                                designProfile.ownerOverrides,
//                                ambientState.resolveTokens())
//
// resolveAmbientTokenOverrides computes ONLY the bounded `ambientState
// .resolveTokens()` slice: a small set of `--hc-ambient-*` CSS-variable
// overrides. It never returns navigationSkin, structure, or a raw user literal,
// and a too-dark result is pulled back by the contrast guard.

/**
 * @param {object|null} ambientState  { kind, label, warmth, accent } or null
 * @param {object} allowedDesignControls  recipe slice; may carry
 *        `ambientBinding.maxTokenDelta` (0..1) to tighten the accent mix ceiling
 * @param {object} baseTokens  { accent } — the variant/owner-resolved base accent
 * @returns {{
 *   ok:boolean, fellBack:boolean, contrastGuarded:boolean,
 *   warmthApplied:number|null, tokens:Object<string,string>, notes:string[]
 * }}
 */
export function resolveAmbientTokenOverrides(ambientState, allowedDesignControls = {}, baseTokens = {}) {
  const notes = [];
  const baseAccentHex = normalizeAccentHex(baseTokens?.accent) || "#e8a24a";
  const state = asObject(ambientState);

  // Missing ambient → no overrides; blocks fall back to the variant tokens.
  if (!state) {
    return { ok: true, fellBack: true, contrastGuarded: false, warmthApplied: null, tokens: {}, notes: ["no_ambient_state"] };
  }

  // A theme accent (or a valid mood accent override) swaps the accent base.
  // An invalid accent is dropped here (validateAmbientState rejects it before
  // write, but resolve must also be defensive against legacy/bad rows).
  let accentBaseHex = baseAccentHex;
  if (state.accent != null && state.accent !== "") {
    const fromState = normalizeAccentHex(state.accent);
    if (fromState) accentBaseHex = fromState;
    else notes.push("invalid_accent_ignored");
  }

  const accentRgb = hexToRgb(accentBaseHex) || hexToRgb(baseAccentHex);

  // maxTokenDelta clamp (blueprint: a mood can never break contrast).
  const maxDelta = Number(allowedDesignControls?.ambientBinding?.maxTokenDelta);
  const mixCeiling = Number.isFinite(maxDelta) && maxDelta > 0
    ? Math.min(RESOLVER.maxAccentMix, maxDelta)
    : RESOLVER.maxAccentMix;

  // warmth → bounded temperature shift. 50 = neutral (no shift); <50 cools;
  // >50 warms. t ∈ [-1, 1]; mix factor = |t| * mixCeiling.
  const hasWarmth = Number.isFinite(Number(state.warmth));
  const warmth = hasWarmth ? clamp(Number(state.warmth), 0, 100) : AMBIENT_LIMITS.warmthNeutral;
  const t = (warmth - AMBIENT_LIMITS.warmthNeutral) / AMBIENT_LIMITS.warmthNeutral; // [-1, 1]
  const mix = Math.abs(t) * mixCeiling;
  const anchor = t >= 0 ? RESOLVER.warmAnchor : RESOLVER.coolAnchor;

  let accentRgbOut = mix > 0 ? lerpRgb(accentRgb, anchor, mix) : accentRgb.slice();

  // Contrast guard: keep the accent legible on the dark canvas. If the tint
  // dropped luminance below the floor, lerp back toward white until it clears.
  let contrastGuarded = false;
  if (relLuminance(accentRgbOut) < RESOLVER.minAccentLuminance) {
    contrastGuarded = true;
    let guard = 0;
    while (relLuminance(accentRgbOut) < RESOLVER.minAccentLuminance && guard < 8) {
      accentRgbOut = lerpRgb(accentRgbOut, [255, 255, 255], 0.18);
      guard += 1;
    }
    notes.push("contrast_guard_applied");
  }

  const surfaceTintRgb = anchor;
  const surfaceAlpha = Math.abs(t) * RESOLVER.surfaceAlphaMax;

  const tokens = {
    "--hc-ambient-accent": rgbToHex(accentRgbOut),
    "--hc-ambient-surface": rgba(surfaceTintRgb, surfaceAlpha),
    "--hc-ambient-glow": rgba(accentRgbOut, RESOLVER.glowAlpha),
  };

  return {
    ok: true,
    fellBack: false,
    contrastGuarded,
    warmthApplied: warmth,
    tokens,
    notes,
  };
}

/**
 * Service-facing wrapper matching the blueprint op name. Produces the full
 * bounded merge result the lounge consumes: the base accent, the resolved
 * `--hc-ambient-*` overrides, and metadata. It NEVER emits navigationSkin or a
 * structural control — only the three color tokens.
 */
export function resolveAmbientTokens({ ambientState = null, variantTokens = {}, ownerOverrides = {}, allowedDesignControls = {} } = {}) {
  // mergeBounded: variant base ← owner overrides (validated) ← ambient tint.
  const baseAccent = normalizeAccentHex(ownerOverrides?.accent) || normalizeAccentHex(variantTokens?.accent) || "#e8a24a";
  const resolved = resolveAmbientTokenOverrides(ambientState, allowedDesignControls, { accent: baseAccent });
  return {
    ok: resolved.ok,
    baseAccent,
    fellBack: resolved.fellBack,
    contrastGuarded: resolved.contrastGuarded,
    warmthApplied: resolved.warmthApplied,
    tokens: resolved.tokens,
    // Explicit guarantee for the contract: ambient never touches these.
    immutableControls: { navigationSkin: true, structure: true },
    notes: resolved.notes,
  };
}

// ─── Manifest seed extraction ────────────────────────────────────────────────
// The seed lives at compiled_payload.manifest.recipe.primitiveBindings.ambient.
// It is INPUT to the live ambient write at instance creation — never a render
// row. Hearth seeds kind=mood; Open Hours' theme seed is structurally supported
// but its Theme UI is out of scope here.

export function extractAmbientBinding(compiledPayload) {
  const recipe = asObject(asObject(compiledPayload?.manifest)?.recipe);
  return asObject(recipe?.primitiveBindings?.ambient);
}

/**
 * Resolve the ambient row to seed for a freshly-created verse. Returns
 * `{ kind, label, warmth, accent }` (validated) or null. The label defaults to
 * the variant starter mood ("slow & golden") only when the binding omits it.
 */
export function resolveSeedAmbient(compiledPayload) {
  const binding = extractAmbientBinding(compiledPayload);
  if (!binding) return null;
  const seed = asObject(binding.seed) || {};
  const kind = normalizeAmbientKind(binding.kind) || "mood";
  const valid = validateAmbientState({
    kind,
    label: seed.label || (kind === "theme" ? "this week we are…" : "slow & golden"),
    warmth: seed.warmth,
    accent: seed.accent,
  });
  if (!valid.ok) return null;
  return valid.value;
}

// ─── Moderation target (host-authored mood label) ────────────────────────────
function warn(code, message) {
  return { code, message, severity: "error" };
}

export function resolveAmbientModerationTarget({ verseId = null, recipeInstanceId = null, ambient = null, navTarget = null } = {}) {
  const vid = coerceId(verseId) ?? coerceId(ambient?.verse_id);
  const errors = [];
  if (vid == null) errors.push(warn("AMBIENT_VERSE_BINDING_UNAVAILABLE", "ambient state has no verseId (never templateKey)"));
  return {
    ok: errors.length === 0,
    targetKind: "ambient_state",
    verseId: vid,
    kind: lower(ambient?.kind) || null,
    content: text(ambient?.label),
    setBy: coerceId(ambient?.set_by) ?? null,
    recipeInstanceId: text(recipeInstanceId ?? ambient?.recipe_instance_id) || null,
    navTarget: navTarget || null,
    usedTemplateKeyIdentity: false,
    errors,
  };
}

// ─── Analytics / event keys ──────────────────────────────────────────────────

export const AMBIENT_EVENTS = Object.freeze({
  MOOD_SET:     "ambient_mood_set",
  MOOD_UPDATED: "ambient_mood_updated",
});

export function buildAmbientEventPayload({ event, instance = {}, kind = null, label = null, warmth = null, actorSubaccountId = null, actorUserId = null, extra = {} } = {}) {
  return {
    event,
    verseId: instance.verseId ?? null,
    slug: instance.slug ?? null,
    recipeKey: instance.recipeKey ?? null,
    recipeInstanceId: instance.recipeInstanceId ?? null,
    ambientKind: kind || null,
    label: label != null ? String(label) : null,
    warmth: warmth != null ? Number(warmth) : null,
    actorSubaccountId: coerceId(actorSubaccountId),
    actorUserId: coerceId(actorUserId),
    navTarget: instance.navTarget ?? null,
    ...extra,
  };
}

export { SELF_VERSE_TEMPLATE_KEY, lower, text, coerceId, asObject, relLuminance, hexToRgb };
