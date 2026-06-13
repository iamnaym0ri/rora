// SELF-VERSE MVP REPAIR — Phase 1 Canonical Instance Reference Layer (frontend)
// Owner: shared frontend utility (Main + verse runtime)
// Policy: One normalizer that turns any incoming verse-ish payload — joined
//   list rows, hub rows, share payloads, saved-content nav targets, inbox /
//   action payloads, activity cards, recommendation cards, Look Into summaries,
//   owner-control payloads — into a single canonical instance reference, plus a
//   safe route built from it.
//
//   The self-verse rule this enforces: a self-verse is identified by `verseId`
//   (primary) and routed by `slug` (preferred). Its base template key
//   (`aesthetic_club`) is NOT identity and must NEVER become a route path —
//   `/verse/aesthetic_club` is forbidden for self-verses, because many distinct
//   self-verses share that template key and would collapse into one bucket.
//
//   This module is intentionally dependency-free (no React, no axios) so it is
//   unit-testable under plain node and importable from anywhere. It does NOT
//   refactor any consumer — MainShell, useJoinedVerseList, saved/inbox/Look Into
//   UI are untouched. Phase 3 will adopt this normalizer at those call sites.
//
// See: docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md
//      docs/reports/self-verse-mvp-repair/phase-01-instance-reference-contract.md

// ─── Constants (kept in sync with the backend verseInstanceRef.js) ───────────

/** The single base self-verse template key. NOT a recipe, NOT identity. */
export const SELF_VERSE_TEMPLATE_KEY = "aesthetic_club";

export const KNOWN_SURFACES = Object.freeze([
  "feed",
  "explore",
  "messages",
  "board",
  "profile",
  "chat",
  "lobby",
]);

export const REF_SOURCES = Object.freeze([
  "verse_row",
  "membership_row",
  "subaccount_row",
  "slug",
  "verse_id",
  "nav_target",
  "share_payload",
  "joined_list",
  "saved_content",
  "inbox_payload",
  "activity_payload",
  "owner_control_payload",
  "unknown",
]);

const KNOWN_SURFACE_SET = new Set(KNOWN_SURFACES);

// ─── Small pure helpers ─────────────────────────────────────────────────────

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

function firstDefined(...values) {
  for (const v of values) {
    if (v != null && v !== "") return v;
  }
  return null;
}

function warn(code, message, severity = "warn", extra = null) {
  const record = { code, message, severity };
  return extra && typeof extra === "object" ? { ...record, ...extra } : record;
}

function encodeSegment(value) {
  return encodeURIComponent(text(value));
}

function normalizeViewer(viewer) {
  if (!viewer || typeof viewer !== "object") return null;
  const out = {
    userId: coerceId(viewer.userId ?? viewer.user_id),
    subaccountId: coerceId(viewer.subaccountId ?? viewer.subaccount_id),
    membershipId: coerceId(viewer.membershipId ?? viewer.membership_id),
    role: lower(viewer.role) || null,
    membershipStatus: lower(viewer.membershipStatus ?? viewer.status) || null,
  };
  const hasAny = Object.values(out).some((v) => v != null);
  return hasAny ? out : null;
}

function readNavParams(input) {
  const candidates = [
    input?.navTarget?.params,
    input?.nav_target?.params,
    input?.navTarget,
    input?.nav_target,
    input?.params,
    input?.actionPayload?.params,
    input?.action_payload?.params,
    input?.focusTarget?.params,
    input?.focus_target?.params,
  ];
  for (const c of candidates) {
    if (c && typeof c === "object") return c;
  }
  return {};
}

function inferSource(input) {
  if (input?.navTarget || input?.nav_target) return "saved_content";
  if (input?.verseSlug || input?.verse_slug) return "share_payload";
  if (input?.actionPayload || input?.action_payload || input?.focusTarget || input?.focus_target) return "inbox_payload";
  if (input?.verseKey || input?.verseType || input?.versetype || input?.verse_key) return "joined_list";
  return null;
}

// ─── Type guards ────────────────────────────────────────────────────────────

export function isPredefinedVerseRef(ref) {
  return !!ref && ref.isPredefined === true;
}

export function isSelfVerseRef(ref) {
  return !!ref && ref.isPredefined !== true;
}

// ─── Route building ─────────────────────────────────────────────────────────

/**
 * Build a route target from a canonical reference.
 *
 * Self-verses use the slug as the pathname (+ defaultSurface when present),
 * preserve `state.verseId`, and NEVER collapse to `/verse/aesthetic_club`.
 * Predefined verses keep legacy `/verse/:key` routing.
 *
 * @param {object} ref
 * @param {{ allowVerseIdFallback?: boolean, fallbackSurface?: string|null }} [options]
 * @returns {{ pathname: string|null, state: object|null, surface: string|null,
 *             safe: boolean, isPredefined: boolean, warnings: object[] }}
 */
export function buildVerseInstanceRoute(ref, options = {}) {
  const { allowVerseIdFallback = false, fallbackSurface = null } = options;
  const warnings = [];

  if (!ref || typeof ref !== "object") {
    return {
      pathname: null,
      state: null,
      surface: null,
      safe: false,
      isPredefined: false,
      warnings: [warn("UNSAFE_SELF_VERSE_ROUTE", "cannot build route from a null reference", "error")],
    };
  }

  if (isPredefinedVerseRef(ref)) {
    const key = text(ref.slug) || text(ref.legacyVerseKey) || text(ref.templateKey);
    if (!key) {
      warnings.push(warn("UNSAFE_SELF_VERSE_ROUTE", "predefined verse is missing a key/slug to route by", "error"));
      return { pathname: null, state: null, surface: null, safe: false, isPredefined: true, warnings };
    }
    return {
      pathname: `/verse/${encodeSegment(key)}`,
      state: null,
      surface: null,
      safe: true,
      isPredefined: true,
      warnings,
    };
  }

  // Self-verse.
  const slug = text(ref.slug);
  const verseId = coerceId(ref.verseId);
  const surface = lower(ref.defaultSurface) || lower(fallbackSurface) || null;
  const state = verseId != null ? { verseId } : null;

  const slugCollapses = slug && (slug === SELF_VERSE_TEMPLATE_KEY || slug === text(ref.templateKey));
  if (!slug || slugCollapses) {
    if (!slug) {
      warnings.push(warn("MISSING_SLUG", "self-verse has no slug for a safe public route", "warn"));
    }
    warnings.push(warn(
      "UNSAFE_SELF_VERSE_ROUTE",
      "refused to route self-verse by its template key; a distinct slug is required",
      "error",
    ));
    return {
      pathname: null,
      state,
      surface,
      safe: false,
      isPredefined: false,
      warnings,
      fallbackAllowed: !!allowVerseIdFallback && verseId != null,
    };
  }

  const pathname = surface
    ? `/verse/${encodeSegment(slug)}/${encodeSegment(surface)}`
    : `/verse/${encodeSegment(slug)}`;

  return { pathname, state, surface: surface || null, safe: true, isPredefined: false, warnings };
}

/**
 * Lightweight gate: does this self-verse reference have enough to route safely?
 *
 * Returns false when the self-verse has no slug and no verseId, when the only
 * available path identity would collapse to `aesthetic_club`, or when the input
 * is too ambiguous to route. A usable, non-collapsing slug is required for a
 * true result (the `/verse/:slug` route has no slug-less form). Predefined refs
 * are out of scope and return false here — use legacy routing for them.
 *
 * @param {object} ref
 * @returns {boolean}
 */
export function hasSafeSelfVerseRoute(ref) {
  if (!ref || isPredefinedVerseRef(ref)) return false;
  const slug = text(ref.slug);
  const verseId = coerceId(ref.verseId);
  if (!slug && verseId == null) return false;
  if (slug && (slug === SELF_VERSE_TEMPLATE_KEY || slug === text(ref.templateKey))) return false;
  if (!slug) return false;
  return true;
}

/**
 * Assert a self-verse route would be safe. Throws (or warns) when not.
 *
 * @param {object} ref
 * @param {{ throwOnFail?: boolean }} [options]
 * @returns {{ ok: boolean }}
 */
export function assertSafeSelfVerseRoute(ref, options = {}) {
  const { throwOnFail = false } = options;
  const ok = isPredefinedVerseRef(ref) ? true : hasSafeSelfVerseRoute(ref);
  if (!ok && throwOnFail) {
    const err = new Error("unsafe self-verse route: would collapse or lacks a usable slug");
    err.code = "UNSAFE_SELF_VERSE_ROUTE";
    throw err;
  }
  return { ok };
}

// ─── Canonical normalizer ───────────────────────────────────────────────────

/**
 * Normalize any incoming verse-ish payload into a canonical instance reference.
 *
 * @param {object} input - a row/payload from any Main or verse data source
 * @param {{ source?: string, route?: object }} [options]
 * @returns {object} canonical reference (includes a built `route`)
 */
export function normalizeVerseInstanceRef(input = {}, options = {}) {
  const src = input && typeof input === "object" ? input : {};
  const navParams = readNavParams(src);
  const warnings = [];

  const verseId = coerceId(firstDefined(
    src.verseId, src.verse_id, navParams.verseId, navParams.verse_id,
  ));
  const slug = text(firstDefined(
    src.slug, src.verseSlug, src.verse_slug, navParams.slug, navParams.verseSlug,
  )) || null;
  const legacyVerseKey = lower(firstDefined(
    src.legacyVerseKey, src.verseKey, src.verseType, src.versetype, src.verse_key,
    src.verse_type, navParams.verseType, navParams.verseKey,
  )) || null;
  const templateKey = lower(firstDefined(src.templateKey, src.template_key)) || legacyVerseKey || null;
  const isPredefined = src.isPredefined === true
    || src.is_predefined === true
    || lower(firstDefined(src.verseKind, src.verse_kind)) === "predefined";
  const defaultSurface = lower(firstDefined(src.defaultSurface, src.default_surface)) || null;
  const archetype = lower(firstDefined(src.archetype, src.archetype_key)) || null;
  const recipeKey = lower(firstDefined(src.recipeKey, src.recipe_key, src.recipe)) || null;
  const recipeInstanceId = firstDefined(src.recipeInstanceId, src.recipe_instance_id);
  const ownerUserId = coerceId(firstDefined(src.ownerUserId, src.owner_user_id));

  const viewer = normalizeViewer({
    userId: firstDefined(src.viewerUserId, src.userId, src.user_id),
    subaccountId: firstDefined(src.subaccountId, src.subaccount_id, src.source_subaccount_id, navParams.subaccountId),
    membershipId: firstDefined(src.membershipId, src.membership_id),
    role: src.role,
    membershipStatus: firstDefined(src.membershipStatus, src.membership_status, src.status),
  });

  const requestedSource = lower(options.source);
  const source = REF_SOURCES.includes(requestedSource)
    ? requestedSource
    : (inferSource(src) || "unknown");

  const ref = {
    verseId,
    slug,
    templateKey,
    legacyVerseKey,
    archetype,
    recipeKey,
    recipeInstanceId: recipeInstanceId != null ? String(recipeInstanceId) : null,
    defaultSurface,
    isPredefined,
    ownerUserId,
    viewer,
    route: null,
    source,
    warnings,
  };

  if (!isPredefined) {
    if (verseId == null) {
      warnings.push(warn("MISSING_VERSE_ID", "self-verse reference is missing verseId (primary internal coordinate)", "error"));
    }
    if (!slug) {
      warnings.push(warn("MISSING_SLUG", "self-verse reference is missing slug (preferred public route coordinate)", "warn"));
    }
    if (templateKey === SELF_VERSE_TEMPLATE_KEY) {
      warnings.push(warn(
        "SELF_VERSE_TEMPLATE_KEY_NOT_IDENTITY",
        "templateKey 'aesthetic_club' is the base template, not instance identity; route by verseId/slug",
        "info",
      ));
    }
  }

  ref.route = buildVerseInstanceRoute(ref, options.route || {});
  for (const rw of ref.route.warnings) {
    if (!warnings.some((existing) => existing.code === rw.code)) warnings.push(rw);
  }

  return ref;
}
