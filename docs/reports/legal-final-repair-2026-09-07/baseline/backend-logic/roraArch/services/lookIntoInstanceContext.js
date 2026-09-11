// SELF-VERSE MVP REPAIR — Phase 5 Look Into / Capability Instance Context (backend, pure)
// Owner: Look Into / capability / thread identity boundary (predefined ↔ self-verse aware)
// Policy: Build one Look-Into-safe canonical instance context for the Look Into
//   summary / thread-preview / thread-send / capability paths, so a self-verse
//   thread or permission stops being resolved by the shared base template key
//   `aesthetic_club` (or `versetype`/`verseType`). Many distinct self-verses share
//   `aesthetic_club`, so resolving a subaccount by `(user_id, versetype)` can pick
//   the wrong instance — or, with two self-verses, return nothing and 403.
//
//   This module is PURE: it performs NO database reads and imports only the
//   Phase 1 canonical instance reference layer. The DB resolution (fetch the verse
//   row / subaccount / membership) lives in the caller (`lookIntoService`), which
//   hands already-fetched rows to `buildLookIntoInstanceContext`. That keeps this
//   module unit-testable under plain node (see
//   scripts/audits/lookIntoInstanceNativeContract.mjs) without a live connection.
//
//   Core rule (identical to Phase 1/3/4): a self-verse is identified by `verseId`
//   (primary) and routed by `slug` (preferred). Its base template key
//   (`aesthetic_club`) is NEVER identity and must NEVER become a route path —
//   `/verse/aesthetic_club` is forbidden. Legacy `verseType`/`versetype` survive
//   only as compatibility fields, never as the route/identity source.
//
// See: docs/reports/self-verse-mvp-repair/phase-05-look-into-capability-instance-report.md
//      docs/parkingLot.md §8 (backend repair requirements)

import {
  buildVerseInstanceRefFromVerseRow,
  buildVerseInstanceRefFromMembership,
  buildVerseInstanceRefFromSubaccount,
  buildVerseRouteTarget,
  isSelfVerseRef,
  isPredefinedVerseRef,
  SELF_VERSE_TEMPLATE_KEY,
} from "../../verseArch/shared/verseInstanceRef.js";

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

function warn(code, message, severity = "warn", extra = null) {
  const record = { code, message, severity };
  return extra && typeof extra === "object" ? { ...record, ...extra } : record;
}

function dedupeWarnings(warnings) {
  const seen = new Set();
  const out = [];
  for (const w of warnings || []) {
    if (!w || !w.code) continue;
    const key = `${w.code}|${w.message || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
  }
  return out;
}

function encodeSegment(value) {
  return encodeURIComponent(text(value));
}

function normalizeParty(party) {
  if (!party || typeof party !== "object") return null;
  const out = {
    userId: coerceId(party.userId ?? party.user_id),
    subaccountId: coerceId(party.subaccountId ?? party.subaccount_id ?? party.id),
    membershipId: coerceId(party.membershipId ?? party.membership_id),
    role: lower(party.role) || null,
  };
  const hasAny = Object.values(out).some((v) => v != null);
  return hasAny ? out : null;
}

/**
 * Resolve the canonical instance reference from whatever rows the Look Into
 * producer has, with the same precedence as the Phase 4 event helper:
 *   membership (+ verse)  — carries viewer + membership/subaccount mismatch check
 *   subaccount (+ verse)  — carries viewer subaccount identity
 *   verse row only        — instance identity, no viewer
 *   legacy hints only     — last resort; produces an incomplete self-verse ref
 *                           (or a valid predefined ref) flagged with warnings
 */
function resolveRef({ verse, membership, subaccount, recipeInstance, legacy }) {
  if (verse && membership) {
    return buildVerseInstanceRefFromMembership(
      { membership, subaccount: subaccount || null, verse, recipeInstance: recipeInstance || null },
      { strict: false },
    );
  }
  if (verse && subaccount) {
    return buildVerseInstanceRefFromSubaccount(
      { subaccount, verse, membership: membership || null, recipeInstance: recipeInstance || null },
      { strict: false },
    );
  }
  if (verse) {
    return buildVerseInstanceRefFromVerseRow(verse, {
      recipeInstance: recipeInstance || null,
      source: "verse_row",
      strict: false,
    });
  }

  // No verse row: synthesize a minimal row from legacy hints so the canonical
  // builder still applies the same self-verse safety rules. A self-verse without
  // a verseId/slug stays unsafe (never invents a safe identity).
  const legacyKey = lower(legacy?.verseType ?? legacy?.versetype ?? legacy?.verseKey);
  const isPredefined = legacy?.isPredefined === true
    || (!!legacyKey && legacyKey !== SELF_VERSE_TEMPLATE_KEY && legacy?.isPredefined !== false);
  const syntheticRow = {
    verse_id: legacy?.verseId ?? null,
    slug: legacy?.slug ?? (isPredefined ? legacyKey : null),
    template_key: legacy?.templateKey ?? legacyKey ?? null,
    is_predefined: isPredefined,
  };
  return buildVerseInstanceRefFromVerseRow(syntheticRow, { source: "unknown", strict: false });
}

// ─── Look Into instance context builder ─────────────────────────────────────

/**
 * Build the Look-Into-safe canonical instance context for a Look Into summary /
 * thread / capability producer. Pure: accepts already-fetched rows + options,
 * returns the canonical reference plus a Look-Into-shaped context.
 *
 * @param {{
 *   verse?: object|null,            // a `verses` row (predefined or self)
 *   membership?: object|null,       // a `verse_memberships` row
 *   subaccount?: object|null,       // a `verse_sub_accounts` row
 *   recipeInstance?: object|null,   // a `verse_recipe_instances` row
 *   participant?: object|null,      // { userId, subaccountId, membershipId, role } (actor)
 *   target?: object|null,           // { userId, subaccountId, membershipId, role } (recipient)
 *   thread?: object|null,           // a `dm_threads` row (for threadId provenance)
 *   route?: { surface?: string|null, allowVerseIdFallback?: boolean },
 *   legacy?: { verseType?, versetype?, verseKey?, verseId?, slug?, templateKey?, isPredefined? },
 * }} args
 * @returns {{ instanceRef: object, lookIntoContext: object }}
 */
export function buildLookIntoInstanceContext({
  verse = null,
  membership = null,
  subaccount = null,
  recipeInstance = null,
  participant = null,
  target = null,
  thread = null,
  route = {},
  legacy = {},
} = {}) {
  const ref = resolveRef({ verse, membership, subaccount, recipeInstance, legacy });

  const routeTarget = buildVerseRouteTarget(ref, {
    fallbackSurface: route?.surface ?? null,
    allowVerseIdFallback: route?.allowVerseIdFallback === true,
  });

  const isPredefined = isPredefinedVerseRef(ref);
  const legacyVerseKey = ref.legacyVerseKey
    || lower(legacy?.verseType ?? legacy?.versetype ?? legacy?.verseKey)
    || null;

  const warnings = dedupeWarnings([...(ref.warnings || []), ...(routeTarget.warnings || [])]);
  if (!isPredefined && (ref.templateKey === SELF_VERSE_TEMPLATE_KEY) && (legacyVerseKey === SELF_VERSE_TEMPLATE_KEY)) {
    warnings.push(warn(
      "SELF_VERSE_LEGACY_KEY_IS_TEMPLATE",
      "legacy verseType is the base template key 'aesthetic_club'; resolve by verseId/subaccountId, never by this key",
      "info",
    ));
  }

  const navTargetState = routeTarget.state || (ref.verseId != null ? { verseId: ref.verseId } : null);
  const navTarget = routeTarget.safe
    ? {
        type: isPredefined ? "predefined_verse" : "self_verse",
        verseId: ref.verseId ?? null,
        slug: ref.slug ?? null,
        templateKey: ref.templateKey ?? null,
        recipeKey: ref.recipeKey ?? null,
        recipeInstanceId: ref.recipeInstanceId ?? null,
        defaultSurface: ref.defaultSurface ?? null,
        path: routeTarget.pathname,
        state: navTargetState,
      }
    : null;

  // Participant defaults to the viewer carried on the ref when not explicit.
  const viewer = ref.viewer || null;
  const participantContext = normalizeParty(participant)
    || (viewer
        ? {
            userId: viewer.userId ?? null,
            subaccountId: viewer.subaccountId ?? null,
            membershipId: viewer.membershipId ?? null,
            role: viewer.role ?? null,
          }
        : null);
  const targetContext = normalizeParty(target);

  const lookIntoContext = {
    verseId: ref.verseId ?? null,
    slug: ref.slug ?? null,
    templateKey: ref.templateKey ?? null,
    legacyVerseKey,
    recipeKey: ref.recipeKey ?? null,
    recipeInstanceId: ref.recipeInstanceId ?? null,
    defaultSurface: ref.defaultSurface ?? null,
    isPredefined,
    route: {
      pathname: routeTarget.pathname,
      state: navTargetState,
      safe: routeTarget.safe === true,
    },
    navTarget,
    threadId: thread?.id != null ? String(thread.id) : null,
    participant: participantContext,
    target: targetContext,
    // Compatibility fields — present for legacy consumers, NEVER the route source.
    legacy: {
      verseType: legacyVerseKey,
      versetype: legacyVerseKey,
    },
    warnings,
  };

  return { instanceRef: ref, lookIntoContext };
}

// ─── Validation gate ────────────────────────────────────────────────────────

/**
 * Validate a Look Into instance context before a producer routes/sends with it.
 *
 * Self-verse: requires verseId (and, when requireSafeRoute, a slug + safe route);
 * surfaces any error-severity warning (e.g. membership/subaccount mismatch) as a
 * failure — nothing is silently accepted. Predefined: requires a usable key/slug.
 *
 * @param {{ lookIntoContext: object }} context - output of buildLookIntoInstanceContext
 * @param {{ requireSafeRoute?: boolean }} [options]
 * @returns {{ ok: boolean, errors: object[] }}
 */
export function validateLookIntoInstanceContext(context, options = {}) {
  const { requireSafeRoute = true } = options;
  const c = context?.lookIntoContext || {};
  const errors = [];

  if (c.isPredefined) {
    if (!text(c.legacyVerseKey) && !text(c.slug)) {
      errors.push(warn("MISSING_PREDEFINED_KEY", "predefined Look Into requires a verse key/slug", "error"));
    }
  } else {
    if (coerceId(c.verseId) == null) {
      errors.push(warn("MISSING_VERSE_ID", "self-verse Look Into requires verseId (primary internal coordinate)", "error"));
    }
    if (requireSafeRoute) {
      if (!text(c.slug)) {
        errors.push(warn("MISSING_SLUG", "self-verse Look Into requires slug for a safe nav target", "error"));
      }
      if (!(c.route && c.route.safe === true)) {
        errors.push(warn("UNSAFE_SELF_VERSE_ROUTE", "self-verse Look Into has no safe route (would collapse to /verse/aesthetic_club)", "error"));
      }
    }
  }

  for (const w of c.warnings || []) {
    if (w && w.severity === "error") errors.push(w);
  }

  return { ok: errors.length === 0, errors };
}

// ─── Pure subaccount selection (the DB resolution's testable core) ───────────

/**
 * Pure analog of the service's instance-native subaccount resolution.
 *
 * Given the candidate active subaccounts a viewer holds (already fetched), select
 * the one for the requested verse:
 *   - self-verse + requestedVerseId present → exactly the subaccount whose
 *     `verse_id` matches; never the shared `aesthetic_club` key, never the first
 *     row. No match → `not_found`.
 *   - self-verse + NO requestedVerseId → FAIL CLOSED as `ambiguous` when more than
 *     one self-verse subaccount exists (never first-row); `verse_id_required` when
 *     exactly one but the caller still omitted it (instance must be explicit).
 *   - predefined key → legacy `(versetype)` selection remains valid (one verse owns
 *     each predefined key, so the key is safe identity).
 *
 * @param {{
 *   requestedVerseId?: number|null,
 *   verseKey?: string|null,            // versetype the request carried
 *   isPredefined?: boolean,
 *   candidates?: Array<{ id:number, verse_id?:number|null, versetype?:string|null }>,
 * }} args
 * @returns {{ ok: boolean, subaccount: object|null, reason: string, errors: object[] }}
 */
export function resolveSelfVerseSubaccountSelection({
  requestedVerseId = null,
  verseKey = null,
  isPredefined = false,
  candidates = [],
} = {}) {
  const rows = Array.isArray(candidates) ? candidates : [];
  const key = lower(verseKey);
  const selfVerse = isPredefined !== true && (key === SELF_VERSE_TEMPLATE_KEY || requestedVerseId != null);

  // Predefined: legacy versetype selection (safe — one verse per key).
  if (!selfVerse) {
    const match = rows.find((r) => lower(r?.versetype) === key) || null;
    if (!match) {
      return { ok: false, subaccount: null, reason: "not_found", errors: [warn("NO_SUBACCOUNT", `no active subaccount for predefined key '${key}'`, "error")] };
    }
    return { ok: true, subaccount: match, reason: "predefined_key", errors: [] };
  }

  const vid = coerceId(requestedVerseId);

  if (vid == null) {
    const activeSelf = rows.filter((r) => lower(r?.versetype) === SELF_VERSE_TEMPLATE_KEY);
    if (activeSelf.length > 1) {
      return {
        ok: false,
        subaccount: null,
        reason: "ambiguous",
        errors: [warn("AMBIGUOUS_SELF_VERSE", `verseId required: ${activeSelf.length} self-verse subaccounts share '${SELF_VERSE_TEMPLATE_KEY}'`, "error")],
      };
    }
    return {
      ok: false,
      subaccount: null,
      reason: "verse_id_required",
      errors: [warn("MISSING_VERSE_ID", "self-verse Look Into requires verseId to resolve a subaccount", "error")],
    };
  }

  const match = rows.find((r) => coerceId(r?.verse_id) === vid) || null;
  if (!match) {
    return { ok: false, subaccount: null, reason: "not_found", errors: [warn("NO_SUBACCOUNT", `no active subaccount for verseId ${vid}`, "error")] };
  }
  return { ok: true, subaccount: match, reason: "verse_id", errors: [] };
}

// ─── Safe enter-verse URL (never /verse/aesthetic_club) ──────────────────────

/**
 * Build the canonical "enter verse" deep link for a Look Into row from a
 * resolved ref. Self-verses route by `/verse/:slug[/:surface]`; predefined keep
 * legacy `/verse/:key`. Returns `null` (never `/verse/aesthetic_club`) when a
 * self-verse cannot route safely.
 *
 * @param {object} ref - canonical instance reference
 * @param {{ threadId?: string|number|null, surface?: string|null, querySurface?: string }} [opts]
 * @returns {string|null}
 */
export function buildLookIntoEnterUrl(ref, { threadId = null, surface = null, querySurface = "messaging" } = {}) {
  if (!ref || typeof ref !== "object") return null;
  const params = new URLSearchParams();
  if (querySurface) params.set("surface", querySurface);
  if (threadId != null && text(threadId)) params.set("threadId", String(threadId));
  const query = params.toString();

  if (isPredefinedVerseRef(ref)) {
    const key = text(ref.slug) || text(ref.legacyVerseKey) || text(ref.templateKey);
    if (!key) return null;
    return `/verse/${encodeSegment(key)}${query ? `?${query}` : ""}`;
  }

  // Self-verse: never route by the template key.
  const slug = text(ref.slug);
  const slugCollapses = !slug || slug === SELF_VERSE_TEMPLATE_KEY || slug === text(ref.templateKey);
  if (slugCollapses) return null;
  const land = lower(surface) || lower(ref.defaultSurface) || "messages";
  return `/verse/${encodeSegment(slug)}/${encodeSegment(land)}${query ? `?${query}` : ""}`;
}

// ─── Instance-aware capability resolution ────────────────────────────────────

/**
 * The instance scope key a Look Into capability is keyed by. Self-verses key by
 * `v:${verseId}` so two self-verses sharing `aesthetic_club` are evaluated
 * independently (no capability bleed). Predefined verses key by their (unique)
 * versetype.
 *
 * @param {object} ref - canonical instance reference
 * @returns {string|null}
 */
export function selfVerseCapabilityScopeKey(ref) {
  if (!ref || typeof ref !== "object") return null;
  if (isPredefinedVerseRef(ref)) return lower(ref.legacyVerseKey) || lower(ref.templateKey) || null;
  const verseId = coerceId(ref.verseId);
  if (verseId != null) return `v:${verseId}`;
  return null; // self-verse with no verseId is unscopable — fail closed upstream
}

/**
 * Resolve Look Into capabilities in the context of a resolved instance.
 *
 * The capability TIER (canReply / canPreview / canSendMedia) comes from the
 * provided base resolver (the existing template/recipe DM tier — unchanged). The
 * REPAIR is that for self-verses the grant is bound to the resolved instance:
 * the viewer must actually hold an active subaccount/membership for that exact
 * `verseId` (`isMember`), and the scope key is the instance, never the shared
 * `aesthetic_club` template key. A self-verse with no instance identity, or a
 * non-member, gets everything denied (fail closed).
 *
 * @param {{
 *   ref: object,
 *   isMember?: boolean,
 *   baseCapabilities?: { canReply?: boolean, canPreview?: boolean, canSendMedia?: boolean },
 * }} args
 * @returns {{ canReply: boolean, canPreview: boolean, canSendMedia: boolean,
 *             canEnterVerse: boolean, scopeKey: string|null, isPredefined: boolean }}
 */
export function resolveLookIntoCapabilities({ ref, isMember = true, baseCapabilities = {} } = {}) {
  const isPredefined = isPredefinedVerseRef(ref);
  const scopeKey = selfVerseCapabilityScopeKey(ref);
  const base = {
    canReply: baseCapabilities.canReply !== false,
    canPreview: baseCapabilities.canPreview !== false,
    canSendMedia: baseCapabilities.canSendMedia !== false,
  };

  // Self-verse must be a real instance the viewer belongs to.
  const selfVerseSafe = isPredefined || (scopeKey != null && isMember === true);
  if (!selfVerseSafe) {
    return {
      canReply: false,
      canPreview: false,
      canSendMedia: false,
      canEnterVerse: false,
      scopeKey,
      isPredefined,
    };
  }

  return {
    canReply: base.canReply,
    canPreview: base.canPreview,
    canSendMedia: base.canSendMedia,
    canEnterVerse: true,
    scopeKey,
    isPredefined,
  };
}

/**
 * True when this Look Into request is dealing with a self-verse (not predefined).
 * A producer can call this on its raw hints (the `verseKey` the request carried)
 * to decide whether to take the instance-native resolution path.
 *
 * @param {{ verseKey?: string|null, templateKey?: string|null,
 *           isPredefined?: boolean, verseId?: number|null }} hints
 * @returns {boolean}
 */
export function looksLikeSelfVerseLookInto(hints = {}) {
  if (hints.isPredefined === true) return false;
  if (hints.isPredefined === false) return true;
  const key = lower(hints.verseKey);
  const templateKey = lower(hints.templateKey);
  if (key === SELF_VERSE_TEMPLATE_KEY || templateKey === SELF_VERSE_TEMPLATE_KEY) return true;
  return false;
}

export { SELF_VERSE_TEMPLATE_KEY };
