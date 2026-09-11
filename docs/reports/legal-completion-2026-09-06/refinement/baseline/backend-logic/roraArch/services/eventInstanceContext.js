// SELF-VERSE MVP REPAIR — Phase 4 Event Instance Context (backend, pure)
// Owner: event/activity/inbox production boundary (predefined ↔ self-verse aware)
// Policy: Build one event-safe canonical instance context for any event/activity/
//   inbox producer, so self-verse events stop being rejected or mis-keyed by the
//   predefined-only `verse_metadata` registry or by the shared base template key
//   `aesthetic_club`.
//
//   This module is PURE: it performs NO database reads and imports only the
//   Phase 1 canonical instance reference layer. The DB resolution (fetch the
//   verse row by verseId/slug) lives in the caller (`verseEventService`), which
//   hands already-fetched rows to `buildEventInstanceContext`. That keeps this
//   module unit-testable under plain node (see
//   scripts/audits/eventInstanceNativeContract.mjs) without a live connection.
//
//   Core rule (identical to Phase 1/3): a self-verse is identified by `verseId`
//   (primary) and routed by `slug` (preferred). Its base template key
//   (`aesthetic_club`) is NEVER identity and must NEVER become a route path —
//   `/verse/aesthetic_club` is forbidden, because every self-verse shares that
//   template key and would collapse into one event/inbox bucket. Legacy
//   `verseType`/`versetype` survive only as compatibility fields, never as the
//   route/identity source.
//
// See: docs/reports/self-verse-mvp-repair/phase-04-events-activity-instance-report.md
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

/**
 * Resolve the canonical instance reference from whatever rows the producer has.
 *
 * Precedence (most context first):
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
  // builder still applies the same self-verse safety rules (never invents a
  // safe identity — a self-verse without a verseId/slug stays unsafe).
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

// ─── Event instance context builder ─────────────────────────────────────────

/**
 * Build the event-safe canonical instance context for an event/activity/inbox
 * producer. Pure: accepts already-fetched rows + options, returns the canonical
 * reference plus an event/inbox-shaped context.
 *
 * @param {{
 *   verse?: object|null,            // a `verses` row (predefined or self)
 *   membership?: object|null,       // a `verse_memberships` row
 *   subaccount?: object|null,       // a `verse_sub_accounts` row
 *   recipeInstance?: object|null,   // a `verse_recipe_instances` row
 *   actor?: object|null,            // { userId, subaccountId } (event actor)
 *   target?: object|null,           // { userId, subaccountId } (event target)
 *   route?: { surface?: string|null, allowVerseIdFallback?: boolean },
 *   legacy?: { verseType?: string|null, versetype?: string|null,
 *              verseKey?: string|null, verseId?: number|null, slug?: string|null,
 *              templateKey?: string|null, isPredefined?: boolean },
 * }} args
 * @returns {{ instanceRef: object, eventVerseContext: object }}
 */
export function buildEventInstanceContext({
  verse = null,
  membership = null,
  subaccount = null,
  recipeInstance = null,
  actor = null,
  target = null,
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
      "legacy verseType is the base template key 'aesthetic_club'; route by verseId/slug, never by this key",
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

  const viewer = ref.viewer || null;
  const actorContext = actor
    ? {
        userId: coerceId(actor.userId ?? actor.user_id),
        subaccountId: coerceId(actor.subaccountId ?? actor.subaccount_id),
      }
    : (viewer
        ? { userId: viewer.userId ?? null, subaccountId: viewer.subaccountId ?? null }
        : null);
  const targetContext = target
    ? {
        userId: coerceId(target.userId ?? target.user_id),
        subaccountId: coerceId(target.subaccountId ?? target.subaccount_id),
      }
    : null;

  const eventVerseContext = {
    verseId: ref.verseId ?? null,
    slug: ref.slug ?? null,
    templateKey: ref.templateKey ?? null,
    legacyVerseKey,
    recipeKey: ref.recipeKey ?? null,
    recipeInstanceId: ref.recipeInstanceId ?? null,
    defaultSurface: ref.defaultSurface ?? null,
    isPredefined,
    viewer,
    actor: actorContext,
    target: targetContext,
    route: {
      pathname: routeTarget.pathname,
      state: navTargetState,
      safe: routeTarget.safe === true,
    },
    navTarget,
    // Compatibility fields — present for legacy consumers, NEVER the route source.
    legacy: {
      verseType: legacyVerseKey,
      versetype: legacyVerseKey,
    },
    warnings,
  };

  return { instanceRef: ref, eventVerseContext };
}

// ─── Validation gate ────────────────────────────────────────────────────────

/**
 * Validate an event instance context before a producer records/routes it.
 *
 * Self-verse: requires verseId, slug, and a safe route; surfaces any
 * error-severity warning (e.g. membership/subaccount mismatch) as a failure —
 * nothing is silently accepted. Predefined: requires a usable key/slug only.
 *
 * @param {{ eventVerseContext: object }} eventContext - output of buildEventInstanceContext
 * @param {{ requireSafeRoute?: boolean }} [options]
 * @returns {{ ok: boolean, errors: object[] }}
 */
export function validateEventInstanceContext(eventContext, options = {}) {
  const { requireSafeRoute = true } = options;
  const c = eventContext?.eventVerseContext || {};
  const errors = [];

  if (c.isPredefined) {
    if (!text(c.legacyVerseKey) && !text(c.slug)) {
      errors.push(warn("MISSING_PREDEFINED_KEY", "predefined event requires a verse key/slug", "error"));
    }
  } else {
    if (coerceId(c.verseId) == null) {
      errors.push(warn("MISSING_VERSE_ID", "self-verse event requires verseId (primary internal coordinate)", "error"));
    }
    if (!text(c.slug)) {
      errors.push(warn("MISSING_SLUG", "self-verse event requires slug for a safe nav target", "error"));
    }
    if (requireSafeRoute && !(c.route && c.route.safe === true)) {
      errors.push(warn("UNSAFE_SELF_VERSE_ROUTE", "self-verse event has no safe route (would collapse to /verse/aesthetic_club)", "error"));
    }
  }

  for (const w of c.warnings || []) {
    if (w && w.severity === "error") errors.push(w);
  }

  return { ok: errors.length === 0, errors };
}

/**
 * True when this producer is dealing with a self-verse (not predefined). A
 * producer can call this on its raw hints to decide whether to take the
 * instance-native path before it has fetched a verse row.
 *
 * @param {{ verseKey?: string|null, templateKey?: string|null,
 *           isPredefined?: boolean, verseId?: number|null }} hints
 * @returns {boolean}
 */
export function looksLikeSelfVerseEvent(hints = {}) {
  if (hints.isPredefined === true) return false;
  if (hints.isPredefined === false) return true;
  const key = lower(hints.verseKey);
  const templateKey = lower(hints.templateKey);
  if (key === SELF_VERSE_TEMPLATE_KEY || templateKey === SELF_VERSE_TEMPLATE_KEY) return true;
  return false;
}

export { SELF_VERSE_TEMPLATE_KEY };
