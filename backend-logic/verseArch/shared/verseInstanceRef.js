// SELF-VERSE MVP REPAIR — Phase 1 Canonical Instance Reference Layer (backend)
// Owner: shared verse runtime core (boundary-aware between predefined and self verse)
// Policy: Build a single, explicit "which exact Verse instance is this?" object
//   so later phases stop identifying self-verses by their base template key
//   (`aesthetic_club`). This module is PURE — it performs no database reads and
//   has no runtime side effects. Database-backed resolvers are deliberately
//   deferred (see DEFERRED note at the bottom of this file) to keep the pure
//   builders side-effect free and unit-testable without a live connection.
//
//   Core distinctions this layer encodes:
//     template   — the compiler lineage key. Self-verses are `aesthetic_club`.
//                  NOT identity on its own.
//     archetype  — product posture (chat_community, hybrid_club, ...).
//     recipe     — structured overlay (channel_hub now; living_room etc. later).
//     instance   — the actual verseId + slug + owner/member/subaccount context.
//
//   Primary identity rule for self-verses: `verseId` is the primary internal
//   coordinate; `slug` is the preferred public route coordinate; `templateKey`
//   (`aesthetic_club`) is never sufficient identity and must never become a
//   route path (`/verse/aesthetic_club` is forbidden for self-verses).
//
// See: docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md
//      docs/reports/self-verse-mvp-repair/phase-01-instance-reference-contract.md

// ─── Constants ──────────────────────────────────────────────────────────────

/** The single base self-verse template key. NOT a recipe, NOT identity. */
import { effectiveBuilderSurface } from "./verseOwnerSurface.js";

export const SELF_VERSE_TEMPLATE_KEY = "aesthetic_club";

/** Canonical product archetypes (posture), distinct from template and recipe. */
export const ARCHETYPES = Object.freeze([
  "chat_community",
  "hybrid_club",
  "media_social",
  "boards_collections",
  "editorial_journal",
  "gallery_showcase",
]);

/**
 * Surfaces the runtime knows how to land on. Mirrors the frontend
 * `verseEntryPath.js` KNOWN_SURFACES set. Used to flag (never invent) an
 * unknown default surface.
 */
export const KNOWN_SURFACES = Object.freeze([
  "feed",
  "explore",
  "messages",
  "board",
  "profile",
  "chat",
  "lobby",
]);

/** Allowed `source` provenance tags for a canonical reference. */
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

function safeObject(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/** Structured, safe warning record. */
function warn(code, message, severity = "warn", extra = null) {
  const record = { code, message, severity };
  return extra && typeof extra === "object" ? { ...record, ...extra } : record;
}

/** Resolve the compiled manifest object from a verse row, schema-tolerant. */
function resolveManifest(verse) {
  if (!verse || typeof verse !== "object") return null;
  const fromPayload = safeObject(safeObject(verse.compiled_payload).manifest);
  if (Object.keys(fromPayload).length > 0) return fromPayload;
  const direct = safeObject(verse.manifest);
  if (Object.keys(direct).length > 0) return direct;
  return null;
}

function encodeSegment(value) {
  return encodeURIComponent(text(value));
}

// ─── Normalizers ────────────────────────────────────────────────────────────

/**
 * Split template identity into the explicit `templateKey` (compiler lineage)
 * and the `legacyVerseKey` (the key legacy/template-keyed paths would route by).
 *
 * They are kept as DISTINCT fields even when their values coincide:
 *   - predefined: templateKey === legacyVerseKey (both safe, e.g. "aesthetics")
 *   - self-verse: templateKey === legacyVerseKey === "aesthetic_club", but the
 *     legacy key is the dangerous collapse value and must NEVER be used as
 *     unique instance identity.
 *
 * @param {object} verse - a `verses` row (schema-tolerant)
 * @returns {{ templateKey: string|null, legacyVerseKey: string|null }}
 */
export function normalizeTemplateIdentity(verse = {}) {
  const templateKey = lower(verse?.template_key) || null;
  const isPredefined = verse?.is_predefined === true;
  let legacyVerseKey;
  if (isPredefined) {
    // Predefined verses legitimately identify by their template/slug key.
    legacyVerseKey = templateKey || lower(verse?.slug) || null;
  } else {
    // Self-verses: legacy paths collapse on the template key (versetype).
    legacyVerseKey = templateKey || null;
  }
  return { templateKey, legacyVerseKey };
}

/**
 * Extract recipe identity from the safest available source.
 *
 * Precedence: recipe instance row > compiled manifest.recipe.key >
 * builder_config.recipe > null. Conflicts between sources produce warnings but
 * never throw.
 *
 * @param {{ verse?: object, recipeInstance?: object|null }} args
 * @returns {{ recipeKey: string|null, recipeInstanceId: string|null,
 *             archetype: string|null, source: string, warnings: object[] }}
 */
export function normalizeRecipeIdentity({ verse = {}, recipeInstance = null } = {}) {
  const warnings = [];
  // A canonical Verse's identity lives in its compiled surface; the row's
  // column is the frozen pre-cutover snapshot. See ./verseOwnerSurface.js.
  const builderConfig = safeObject(effectiveBuilderSurface(verse));
  const manifest = resolveManifest(verse);
  const manifestRecipe = safeObject(manifest?.recipe);
  const runtime = safeObject(manifest?.runtime);

  const instanceKey = lower(recipeInstance?.recipe_key) || null;
  const manifestKey = lower(manifestRecipe.key) || null;
  const builderKey = lower(builderConfig.recipe) || null;

  let recipeKey = null;
  let source = "none";
  if (instanceKey) {
    recipeKey = instanceKey;
    source = "recipe_instance";
  } else if (manifestKey) {
    recipeKey = manifestKey;
    source = "manifest";
  } else if (builderKey) {
    recipeKey = builderKey;
    source = "builder_config";
  }

  if (instanceKey && manifestKey && instanceKey !== manifestKey) {
    warnings.push(warn(
      "RECIPE_SOURCE_CONFLICT",
      `recipe instance '${instanceKey}' != manifest.recipe.key '${manifestKey}' (recipe instance wins)`,
    ));
  }
  if (instanceKey && builderKey && instanceKey !== builderKey) {
    warnings.push(warn(
      "RECIPE_SOURCE_CONFLICT",
      `recipe instance '${instanceKey}' != builder_config.recipe '${builderKey}' (recipe instance wins)`,
    ));
  }
  if (!instanceKey && manifestKey && builderKey && manifestKey !== builderKey) {
    warnings.push(warn(
      "RECIPE_SOURCE_CONFLICT",
      `manifest.recipe.key '${manifestKey}' != builder_config.recipe '${builderKey}' (manifest wins)`,
    ));
  }

  const archetype =
    lower(recipeInstance?.archetype_key)
    || lower(builderConfig.archetype)
    || lower(runtime.archetype)
    || lower(manifestRecipe.archetype)
    || null;

  const recipeInstanceId = recipeInstance?.id != null ? String(recipeInstance.id) : null;

  return { recipeKey, recipeInstanceId, archetype, source, warnings };
}

/**
 * Resolve the default landing surface from existing manifest/row fields. Never
 * invents a surface: returns `null` plus a warning when none is declared.
 *
 * @param {{ verse?: object, manifest?: object|null, recipeKey?: string|null,
 *           archetype?: string|null }} args
 * @returns {{ defaultSurface: string|null, source: string, warnings: object[] }}
 */
export function normalizeDefaultSurface({ verse = {}, manifest = null, recipeKey = null, archetype = null } = {}) {
  const warnings = [];
  const resolvedManifest = manifest || resolveManifest(verse);
  const runtime = safeObject(resolvedManifest?.runtime);

  let defaultSurface = null;
  let source = "none";
  const fromManifest = lower(runtime.defaultSurface);
  const fromRow = lower(verse?.default_surface ?? verse?.defaultSurface);
  if (fromManifest) {
    defaultSurface = fromManifest;
    source = "manifest";
  } else if (fromRow) {
    defaultSurface = fromRow;
    source = "verse_row";
  }

  if (!defaultSurface) {
    warnings.push(warn(
      "UNKNOWN_DEFAULT_SURFACE",
      "no default surface declared on manifest or verse row",
      "info",
      { recipeKey: recipeKey || null, archetype: archetype || null },
    ));
  } else if (!KNOWN_SURFACE_SET.has(defaultSurface)) {
    warnings.push(warn(
      "UNKNOWN_DEFAULT_SURFACE",
      `declared default surface '${defaultSurface}' is not a known surface`,
    ));
  }

  return { defaultSurface, source, warnings };
}

function normalizeViewer(viewer) {
  if (!viewer || typeof viewer !== "object") return null;
  const out = {
    userId: coerceId(viewer.userId ?? viewer.user_id),
    subaccountId: coerceId(viewer.subaccountId ?? viewer.subaccount_id),
    membershipId: coerceId(viewer.membershipId ?? viewer.membership_id ?? viewer.id),
    role: lower(viewer.role) || null,
    membershipStatus: lower(viewer.membershipStatus ?? viewer.status) || null,
  };
  const hasAny = Object.values(out).some((v) => v != null);
  return hasAny ? out : null;
}

/**
 * Detect membership/subaccount invariant violations. Returns structured error
 * warnings; never throws and never silently accepts a mismatch.
 */
function detectMembershipSubaccountMismatch(membership, subaccount) {
  const warnings = [];
  if (!membership || !subaccount) return warnings;

  const mVerse = coerceId(membership.verse_id);
  const sVerse = coerceId(subaccount.verse_id);
  const mUser = coerceId(membership.user_id);
  const sUser = coerceId(subaccount.user_id);
  const mSubId = coerceId(membership.subaccount_id);
  const sId = coerceId(subaccount.id);

  if (mVerse != null && sVerse != null && mVerse !== sVerse) {
    warnings.push(warn(
      "MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH",
      `membership.verse_id ${mVerse} != subaccount.verse_id ${sVerse}`,
      "error",
    ));
  }
  if (mUser != null && sUser != null && mUser !== sUser) {
    warnings.push(warn(
      "MEMBERSHIP_SUBACCOUNT_USER_MISMATCH",
      `membership.user_id ${mUser} != subaccount.user_id ${sUser}`,
      "error",
    ));
  }
  if (mSubId != null && sId != null && mSubId !== sId) {
    warnings.push(warn(
      "MEMBERSHIP_SUBACCOUNT_ID_MISMATCH",
      `membership.subaccount_id ${mSubId} != subaccount.id ${sId}`,
      "error",
    ));
  }
  return warnings;
}

// ─── Type guards ────────────────────────────────────────────────────────────

export function isPredefinedVerseRef(ref) {
  return !!ref && ref.isPredefined === true;
}

export function isSelfVerseRef(ref) {
  return !!ref && ref.isPredefined !== true;
}

// ─── Identity assertion ─────────────────────────────────────────────────────

/**
 * Assert that a self-verse reference carries the identity it needs to be safe.
 *
 * Required for self-verses: `verseId` (always), and `slug` (unless the caller
 * explicitly allows a slug-less fallback). Predefined refs always pass.
 *
 * @param {object} ref - canonical reference
 * @param {{ throwOnFail?: boolean, allowSlugFallback?: boolean }} [options]
 * @returns {{ ok: boolean, errors: object[] }}
 */
export function assertSelfVerseHasInstanceIdentity(ref, options = {}) {
  const { throwOnFail = false, allowSlugFallback = false } = options;
  const errors = [];

  if (isSelfVerseRef(ref)) {
    if (coerceId(ref?.verseId) == null) {
      errors.push(warn("MISSING_VERSE_ID", "self-verse requires verseId (primary internal coordinate)", "error"));
    }
    if (!text(ref?.slug) && !allowSlugFallback) {
      errors.push(warn("MISSING_SLUG", "self-verse requires slug for a safe public route", "error"));
    }
  }

  const ok = errors.length === 0;
  if (!ok && throwOnFail) {
    const err = new Error(`self-verse instance identity assertion failed: ${errors.map((e) => e.code).join(", ")}`);
    err.code = "SELF_VERSE_IDENTITY_INCOMPLETE";
    err.errors = errors;
    throw err;
  }
  return { ok, errors };
}

// ─── Route target ───────────────────────────────────────────────────────────

/**
 * Build a safe route target for a canonical reference.
 *
 * Self-verses prefer `/verse/:slug` (+ defaultSurface), preserve
 * `state.verseId`, and NEVER collapse to `/verse/aesthetic_club`. Predefined
 * verses keep their legacy `/verse/:key` behavior.
 *
 * @param {object} ref - canonical reference
 * @param {{ allowVerseIdFallback?: boolean, fallbackSurface?: string|null }} [options]
 * @returns {{ pathname: string|null, surface: string|null,
 *             state: object|null, safe: boolean, isPredefined: boolean,
 *             warnings: object[] }}
 */
export function buildVerseRouteTarget(ref, options = {}) {
  const { allowVerseIdFallback = false, fallbackSurface = null } = options;
  const warnings = [];

  if (!ref || typeof ref !== "object") {
    return {
      pathname: null,
      surface: null,
      state: null,
      safe: false,
      isPredefined: false,
      warnings: [warn("UNSAFE_SELF_VERSE_ROUTE", "cannot build route from a null reference", "error")],
    };
  }

  if (isPredefinedVerseRef(ref)) {
    const key = text(ref.slug) || text(ref.legacyVerseKey) || text(ref.templateKey);
    if (!key) {
      warnings.push(warn("UNSAFE_SELF_VERSE_ROUTE", "predefined verse is missing a key/slug to route by", "error"));
      return { pathname: null, surface: null, state: null, safe: false, isPredefined: true, warnings };
    }
    return {
      pathname: `/verse/${encodeSegment(key)}`,
      surface: null,
      state: null,
      safe: true,
      isPredefined: true,
      warnings,
    };
  }

  // Self-verse path.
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
      surface,
      state,
      safe: false,
      isPredefined: false,
      warnings,
      fallbackAllowed: !!allowVerseIdFallback && verseId != null,
    };
  }

  const pathname = surface
    ? `/verse/${encodeSegment(slug)}/${encodeSegment(surface)}`
    : `/verse/${encodeSegment(slug)}`;

  return { pathname, surface: surface || null, state, safe: true, isPredefined: false, warnings };
}

// ─── Canonical reference builders ───────────────────────────────────────────

/**
 * Build a canonical instance reference from a `verses` row.
 *
 * @param {object} row - a `verses` row (schema-tolerant; predefined or self)
 * @param {{ recipeInstance?: object|null, viewer?: object|null,
 *           source?: string, strict?: boolean }} [options]
 * @returns {object} canonical reference
 */
export function buildVerseInstanceRefFromVerseRow(row = {}, options = {}) {
  const {
    recipeInstance = null,
    viewer = null,
    source = "verse_row",
    strict = false,
  } = options;

  const warnings = [];
  const isPredefined = row?.is_predefined === true;
  const { templateKey, legacyVerseKey } = normalizeTemplateIdentity(row);
  const manifest = resolveManifest(row);
  const recipe = normalizeRecipeIdentity({ verse: row, recipeInstance });
  const surface = normalizeDefaultSurface({
    verse: row,
    manifest,
    recipeKey: recipe.recipeKey,
    archetype: recipe.archetype,
  });
  warnings.push(...recipe.warnings, ...surface.warnings);

  const verseId = coerceId(row?.verse_id ?? row?.verseId);
  const slug = text(row?.slug) || null;
  const ownerUserId = coerceId(row?.owner_user_id ?? row?.ownerUserId);

  const ref = {
    verseId,
    slug,
    templateKey,
    legacyVerseKey,
    archetype: recipe.archetype,
    recipeKey: recipe.recipeKey,
    recipeInstanceId: recipe.recipeInstanceId,
    defaultSurface: surface.defaultSurface,
    isPredefined,
    ownerUserId,
    viewer: normalizeViewer(viewer),
    source: REF_SOURCES.includes(source) ? source : "unknown",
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

  if (strict) assertSelfVerseHasInstanceIdentity(ref, { throwOnFail: true });
  return ref;
}

/**
 * Build a canonical reference with viewer context from a membership path.
 * Detects (and never silently accepts) membership/subaccount mismatches.
 *
 * @param {{ membership?: object, subaccount?: object|null, verse?: object,
 *           recipeInstance?: object|null }} args
 * @param {{ strict?: boolean }} [options]
 * @returns {object} canonical reference
 */
export function buildVerseInstanceRefFromMembership(
  { membership = {}, subaccount = null, verse = {}, recipeInstance = null } = {},
  options = {},
) {
  const { strict = false } = options;
  const mismatchWarnings = detectMembershipSubaccountMismatch(membership, subaccount);

  if (strict && mismatchWarnings.some((w) => w.severity === "error")) {
    const err = new Error(`membership/subaccount invariant violation: ${mismatchWarnings.map((w) => w.code).join(", ")}`);
    err.code = "MEMBERSHIP_SUBACCOUNT_MISMATCH";
    err.warnings = mismatchWarnings;
    throw err;
  }

  const viewer = {
    userId: membership?.user_id ?? subaccount?.user_id,
    subaccountId: subaccount?.id ?? membership?.subaccount_id,
    membershipId: membership?.id,
    role: membership?.role,
    membershipStatus: membership?.status,
  };

  const ref = buildVerseInstanceRefFromVerseRow(verse, {
    recipeInstance,
    viewer,
    source: "membership_row",
    strict: false,
  });
  ref.warnings.push(...mismatchWarnings);

  if (strict) assertSelfVerseHasInstanceIdentity(ref, { throwOnFail: true });
  return ref;
}

/**
 * Build a canonical reference from a subaccount path.
 *
 * @param {{ subaccount?: object, verse?: object, membership?: object|null,
 *           recipeInstance?: object|null }} args
 * @param {{ strict?: boolean }} [options]
 * @returns {object} canonical reference
 */
export function buildVerseInstanceRefFromSubaccount(
  { subaccount = {}, verse = {}, membership = null, recipeInstance = null } = {},
  options = {},
) {
  const { strict = false } = options;
  const mismatchWarnings = membership ? detectMembershipSubaccountMismatch(membership, subaccount) : [];

  const viewer = {
    userId: subaccount?.user_id ?? membership?.user_id,
    subaccountId: subaccount?.id,
    membershipId: membership?.id,
    role: membership?.role,
    membershipStatus: membership?.status,
  };

  const ref = buildVerseInstanceRefFromVerseRow(verse, {
    recipeInstance,
    viewer,
    source: "subaccount_row",
    strict: false,
  });
  ref.warnings.push(...mismatchWarnings);

  if (strict) assertSelfVerseHasInstanceIdentity(ref, { throwOnFail: true });
  return ref;
}

// ─── Deferred resolvers ─────────────────────────────────────────────────────
//
// DEFERRED (documented in the Phase 1 report): database-backed resolvers
//   resolveVerseInstanceById(verseId)
//   resolveVerseInstanceBySlug(slug)
//   resolveVerseInstanceForMembership(userId, verseId)
// are intentionally NOT implemented here. Adding them would couple this module
// to `shared/db.js`, defeat its purity, and require the contract script to hold
// a live connection. Phase 3 (Main instance-native repair) is the right place
// to add a thin, separately-tested resolver layer that calls these pure
// builders with rows it has already fetched.
