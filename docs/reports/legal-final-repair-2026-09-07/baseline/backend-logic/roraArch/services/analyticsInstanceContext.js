// SELF-VERSE MVP REPAIR — Phase 6 Analytics / Support / Telemetry Instance Context (backend, pure)
// Owner: analytics / support / moderation / activity-aggregate truth boundary
//   (predefined ↔ self-verse aware).
// Policy: Build one analytics/support-safe canonical instance context so
//   telemetry, owner/support overview, moderation target resolution, and
//   profile-activity aggregate grouping stop counting self-verses by a
//   nonexistent `verse_chat_messages.verse_id` column or by the shared base
//   template key `aesthetic_club`.
//
//   This module is PURE: it performs NO database reads and imports only the
//   Phase 1 canonical instance reference layer. The DB resolution (fetch the
//   verse row / recipe instance / room+channel rows / message rows) lives in
//   the callers (`verseAnalyticsService`, `verseModerationService`,
//   `controlOverviewService`, `verseActivityService`), which hand
//   already-fetched rows to these pure functions. That keeps this module
//   unit-testable under plain node (see
//   scripts/audits/telemetrySupportTruthContract.mjs) without a live connection.
//
//   Core storage-shape truths (confirmed live in Phase 2 + Phase 6):
//     - `verse_chat_messages` has NO `verse_id` column. It carries `room_id`,
//       `channel_id`, `recipe_instance_id`, `sender_subaccount_id`,
//       `created_at`. Message metrics MUST be counted through room/channel/
//       recipe-instance joins, never `verse_chat_messages.verse_id`.
//     - `verse_chat_rooms` and `verse_chat_channels` carry `verse_id` AND
//       `recipe_instance_id`. They are the join bridge to a verse instance.
//
//   Core identity rule (identical to Phase 1/3/4/5): a self-verse is identified
//   by `verseId` (primary) and routed by `slug` (preferred). Its base template
//   key (`aesthetic_club`) is NEVER identity and must NEVER become a route path
//   — `/verse/aesthetic_club` is forbidden, because every self-verse shares that
//   template key and would collapse into one analytics/support/activity bucket.
//   Legacy `verseType`/`versetype` survive only as compatibility fields, never
//   as the route/identity/metric-scope source.
//
// See: docs/reports/self-verse-mvp-repair/phase-06-telemetry-support-truth-report.md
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

function asObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value;
}

function uniqueIds(values) {
  const seen = new Set();
  const out = [];
  for (const v of values || []) {
    const n = coerceId(v);
    if (n == null || seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out;
}

/**
 * Resolve the canonical instance reference from whatever rows the caller has,
 * with the same precedence as the Phase 4/5 helpers:
 *   membership (+ verse)  — carries viewer + membership/subaccount mismatch check
 *   subaccount (+ verse)  — carries viewer subaccount identity
 *   verse row only        — instance identity, no viewer
 *   legacy hints only     — last resort; an incomplete self-verse ref (or a valid
 *                           predefined ref) flagged with warnings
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
  return buildVerseInstanceRefFromVerseRow(syntheticRow, { source: "owner_control_payload", strict: false });
}

// ─── Metric scope (the room/channel/recipe-instance join bridge) ─────────────

/**
 * The instance scope key an analytics/support metric is keyed by. Self-verses
 * key by `v:${verseId}` so two self-verses sharing `aesthetic_club` are counted
 * independently (no metric bleed). Predefined verses key by their (unique)
 * versetype/template key.
 *
 * @param {object} ref - canonical instance reference
 * @returns {string|null}
 */
export function selfVerseMetricScopeKey(ref) {
  if (!ref || typeof ref !== "object") return null;
  if (isPredefinedVerseRef(ref)) return lower(ref.legacyVerseKey) || lower(ref.templateKey) || null;
  const verseId = coerceId(ref.verseId);
  if (verseId != null) return `v:${verseId}`;
  return null; // self-verse with no verseId is unscopable — fail closed upstream
}

/**
 * Derive the message-metric scope for a verse from its already-fetched
 * `verse_chat_rooms` and `verse_chat_channels` rows. This is the heart of the
 * Phase 6 repair: message counts join through room_id / channel_id /
 * recipe_instance_id, NEVER `verse_chat_messages.verse_id`.
 *
 * @param {{
 *   ref?: object,                  // canonical reference (for verseId/scopeKey)
 *   verseId?: number|null,         // explicit verseId (falls back to ref.verseId)
 *   recipeInstanceId?: string|null,
 *   rooms?: Array<{ id:number, verse_id?:number, recipe_instance_id?:string|null }>,
 *   channels?: Array<{ id:number, verse_id?:number, room_id?:number, recipe_instance_id?:string|null }>,
 * }} args
 * @returns {{ scopeKey:string|null, verseId:number|null, recipeInstanceId:string|null,
 *             roomIds:number[], channelIds:number[] }}
 */
export function deriveMetricScope({ ref = null, verseId = null, recipeInstanceId = null, rooms = [], channels = [] } = {}) {
  const vid = coerceId(verseId) ?? coerceId(ref?.verseId);
  const roomRows = Array.isArray(rooms) ? rooms : [];
  const channelRows = Array.isArray(channels) ? channels : [];

  // Only count rooms/channels that belong to THIS verse instance. When a row
  // carries no verse_id (older fixtures), include it only if no verseId filter
  // is requested — we never cross-attribute a row to the wrong verse.
  const scopedRooms = roomRows.filter((r) => vid == null || coerceId(r?.verse_id) === vid);
  const roomIds = uniqueIds(scopedRooms.map((r) => r?.id));
  const scopedChannels = channelRows.filter((c) => {
    if (vid != null) return coerceId(c?.verse_id) === vid || roomIds.includes(coerceId(c?.room_id));
    return true;
  });
  const channelIds = uniqueIds(scopedChannels.map((c) => c?.id));

  return {
    scopeKey: ref ? selfVerseMetricScopeKey(ref) : (vid != null ? `v:${vid}` : null),
    verseId: vid,
    recipeInstanceId: recipeInstanceId != null ? String(recipeInstanceId) : (ref?.recipeInstanceId ?? null),
    roomIds,
    channelIds,
  };
}

/**
 * Pure message counter — proves the join logic the analytics service must use.
 * Given already-fetched message rows (no `verse_id`), count them by the derived
 * scope. The DB service counts the same way (`.in("room_id", roomIds)` etc.);
 * this pure analog lets the Phase 6 contract prove the count without a live DB.
 *
 * @param {{
 *   messages?: Array<{ room_id?:number, channel_id?:number, recipe_instance_id?:string|null }>,
 *   scope: { roomIds:number[], channelIds:number[], recipeInstanceId:string|null },
 * }} args
 * @returns {{ roomScoped:number, channelScoped:number, recipeScoped:number, usedVerseIdColumn:false }}
 */
export function countMessagesInScope({ messages = [], scope = {} } = {}) {
  const rows = Array.isArray(messages) ? messages : [];
  const roomIds = new Set((scope.roomIds || []).map((n) => coerceId(n)).filter((n) => n != null));
  const channelIds = new Set((scope.channelIds || []).map((n) => coerceId(n)).filter((n) => n != null));
  const recipeInstanceId = scope.recipeInstanceId != null ? String(scope.recipeInstanceId) : null;

  let roomScoped = 0;
  let channelScoped = 0;
  let recipeScoped = 0;
  for (const m of rows) {
    if (roomIds.size && roomIds.has(coerceId(m?.room_id))) roomScoped += 1;
    if (channelIds.size && channelIds.has(coerceId(m?.channel_id))) channelScoped += 1;
    if (recipeInstanceId && m?.recipe_instance_id != null && String(m.recipe_instance_id) === recipeInstanceId) recipeScoped += 1;
  }
  // The literal `false` documents (and lets the contract assert) that this path
  // never consults the nonexistent `verse_chat_messages.verse_id`.
  return { roomScoped, channelScoped, recipeScoped, usedVerseIdColumn: false };
}

// ─── Moderation message-target resolution (storage-shape repair) ─────────────

/**
 * Resolve a chat-message moderation target to its verse instance through
 * room/channel, NEVER through the nonexistent `verse_chat_messages.verse_id`.
 *
 * Resolution order:
 *   message.channel_id → channel.verse_id (channel also yields room + recipe)
 *   message.room_id    → room.verse_id
 * The caller fetches the message (and, by its channel_id/room_id, the channel
 * and/or room rows) and hands them here. A target that resolves to no
 * room/channel binding fails closed (no silent accept, no invented verse).
 *
 * @param {{
 *   message: { id?:string, room_id?:number|null, channel_id?:number|null, recipe_instance_id?:string|null },
 *   channel?: { id:number, verse_id?:number, room_id?:number, recipe_instance_id?:string|null }|null,
 *   room?: { id:number, verse_id?:number }|null,
 *   expectedVerseId?: number|null,   // when verifying "message belongs to THIS verse"
 * }} args
 * @returns {{ ok:boolean, targetKind:'message', messageId:string|null, verseId:number|null,
 *             roomId:number|null, channelId:number|null, recipeInstanceId:string|null,
 *             reason:string, usedVerseIdColumn:false, errors:object[] }}
 */
export function resolveModerationMessageTarget({ message = {}, channel = null, room = null, expectedVerseId = null } = {}) {
  const messageId = message?.id != null ? String(message.id) : null;
  const channelId = coerceId(message?.channel_id) ?? coerceId(channel?.id);
  const roomId = coerceId(message?.room_id) ?? coerceId(channel?.room_id) ?? coerceId(room?.id);

  let verseId = null;
  let recipeInstanceId = message?.recipe_instance_id != null ? String(message.recipe_instance_id) : null;
  let reason = "unresolved";

  const ch = asObject(channel);
  const rm = asObject(room);

  if (ch && coerceId(ch.id) === channelId && coerceId(ch.id) != null) {
    verseId = coerceId(ch.verse_id);
    if (recipeInstanceId == null && ch.recipe_instance_id != null) recipeInstanceId = String(ch.recipe_instance_id);
    reason = "resolved_via_channel";
  } else if (rm && coerceId(rm.id) === roomId && coerceId(rm.id) != null) {
    verseId = coerceId(rm.verse_id);
    reason = "resolved_via_room";
  }

  const errors = [];
  if (verseId == null) {
    errors.push(warn("MESSAGE_VERSE_BINDING_UNAVAILABLE", "message has no room/channel binding to resolve a verse (never via verse_chat_messages.verse_id)", "error"));
    reason = "verse_binding_unavailable";
  }
  const expected = coerceId(expectedVerseId);
  if (verseId != null && expected != null && verseId !== expected) {
    errors.push(warn("MESSAGE_NOT_IN_VERSE", `resolved verse ${verseId} != expected ${expected}`, "error"));
    reason = "message_not_in_this_verse";
  }

  return {
    ok: errors.length === 0,
    targetKind: "message",
    messageId,
    verseId,
    roomId,
    channelId,
    recipeInstanceId,
    reason,
    usedVerseIdColumn: false,
    errors,
  };
}

// ─── Analytics / support instance context builder ────────────────────────────

/**
 * Build the analytics/support-safe canonical instance context.
 *
 * @param {{
 *   verse?: object|null,            // a `verses` row (predefined or self)
 *   membership?: object|null,       // a `verse_memberships` row
 *   subaccount?: object|null,       // a `verse_sub_accounts` row
 *   recipeInstance?: object|null,   // a `verse_recipe_instances` row
 *   rooms?: Array<object>,          // `verse_chat_rooms` rows (for metric scope)
 *   channels?: Array<object>,       // `verse_chat_channels` rows (for metric scope)
 *   route?: { surface?: string|null, allowVerseIdFallback?: boolean },
 *   legacy?: { verseType?, versetype?, verseKey?, verseId?, slug?, templateKey?, isPredefined? },
 * }} args
 * @returns {{ instanceRef: object, analyticsContext: object }}
 */
export function buildAnalyticsInstanceContext({
  verse = null,
  membership = null,
  subaccount = null,
  recipeInstance = null,
  rooms = [],
  channels = [],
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
      "legacy verseType is the base template key 'aesthetic_club'; count by verseId / room+channel joins, never by this key",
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

  const metricScope = deriveMetricScope({
    ref,
    verseId: ref.verseId,
    recipeInstanceId: ref.recipeInstanceId,
    rooms,
    channels,
  });

  const analyticsContext = {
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
    metricScope,
    // Compatibility fields — present for legacy consumers, NEVER the route/scope source.
    legacy: {
      verseType: legacyVerseKey,
      versetype: legacyVerseKey,
    },
    warnings,
  };

  return { instanceRef: ref, analyticsContext };
}

/**
 * Validate an analytics/support instance context before a reader counts/routes
 * with it. Self-verse: requires verseId (and, when requireSafeRoute, slug + safe
 * route). Predefined: requires a usable key/slug. Surfaces any error-severity
 * warning (e.g. membership/subaccount mismatch) as a failure.
 *
 * @param {{ analyticsContext: object }} context - output of buildAnalyticsInstanceContext
 * @param {{ requireSafeRoute?: boolean }} [options]
 * @returns {{ ok: boolean, errors: object[] }}
 */
export function validateAnalyticsInstanceContext(context, options = {}) {
  const { requireSafeRoute = true } = options;
  const c = context?.analyticsContext || {};
  const errors = [];

  if (c.isPredefined) {
    if (!text(c.legacyVerseKey) && !text(c.slug)) {
      errors.push(warn("MISSING_PREDEFINED_KEY", "predefined analytics requires a verse key/slug", "error"));
    }
  } else {
    if (coerceId(c.verseId) == null) {
      errors.push(warn("MISSING_VERSE_ID", "self-verse analytics requires verseId (primary internal coordinate)", "error"));
    }
    if (requireSafeRoute) {
      if (!text(c.slug)) {
        errors.push(warn("MISSING_SLUG", "self-verse analytics requires slug for a safe nav target", "error"));
      }
      if (!(c.route && c.route.safe === true)) {
        errors.push(warn("UNSAFE_SELF_VERSE_ROUTE", "self-verse analytics has no safe route (would collapse to /verse/aesthetic_club)", "error"));
      }
    }
  }

  for (const w of c.warnings || []) {
    if (w && w.severity === "error") errors.push(w);
  }

  return { ok: errors.length === 0, errors };
}

// ─── Profile-activity aggregate grouping (instance-native on read) ───────────

/**
 * Resolve the aggregate group for ONE profile-activity event. Self-verse events
 * (verse_key === aesthetic_club) group by their instance scope `v:<verseId>`
 * when the Phase 4 `context.verseInstance` carries the verseId. Self-verse
 * events WITHOUT instance context (old rows) fall into a single
 * `legacy:aesthetic_club` bucket explicitly marked legacy/ambiguous — never a
 * false per-instance identity. Predefined events keep their (unique) verse_key.
 *
 * @param {{ verse_key?:string, event_type?:string, created_at?:string,
 *           surface?:string|null, context?:object }} event
 * @returns {{ key:string, descriptor:object }}
 */
export function resolveActivityAggregateGroup(event = {}) {
  const verseKey = lower(event?.verse_key);
  const ctx = asObject(event?.context);
  const verseInstance = asObject(ctx?.verseInstance);
  const navTarget = verseInstance && asObject(verseInstance.navTarget) ? verseInstance.navTarget : null;

  const isSelfVerse =
    verseInstance?.isPredefined === false
    || verseKey === SELF_VERSE_TEMPLATE_KEY
    || lower(verseInstance?.templateKey) === SELF_VERSE_TEMPLATE_KEY;

  if (!isSelfVerse) {
    // Predefined: the verse_key is unique safe identity.
    return {
      key: verseKey || "unknown",
      descriptor: {
        instanceKey: verseKey || "unknown",
        verseKey: verseKey || null,
        verseId: null,
        slug: null,
        templateKey: verseKey || null,
        legacyVerseKey: verseKey || null,
        recipeKey: null,
        displayName: verseKey || "Verse",
        navTarget: null,
        isSelfVerse: false,
        legacy: false,
        ambiguous: false,
      },
    };
  }

  const vid = coerceId(verseInstance?.verseId);
  if (vid != null) {
    const slug = text(verseInstance?.slug) || null;
    return {
      key: `v:${vid}`,
      descriptor: {
        instanceKey: `v:${vid}`,
        verseKey: verseKey || SELF_VERSE_TEMPLATE_KEY,
        verseId: vid,
        slug,
        templateKey: lower(verseInstance?.templateKey) || SELF_VERSE_TEMPLATE_KEY,
        legacyVerseKey: SELF_VERSE_TEMPLATE_KEY,
        recipeKey: lower(verseInstance?.recipeKey) || null,
        displayName: text(verseInstance?.name) || slug || `v:${vid}`,
        navTarget,
        isSelfVerse: true,
        legacy: false,
        ambiguous: false,
      },
    };
  }

  // Self-verse event with no instance context: a legacy/ambiguous bucket. We do
  // NOT invent a verseId; the row predates the Phase 4 instance context.
  return {
    key: `legacy:${SELF_VERSE_TEMPLATE_KEY}`,
    descriptor: {
      instanceKey: `legacy:${SELF_VERSE_TEMPLATE_KEY}`,
      verseKey: verseKey || SELF_VERSE_TEMPLATE_KEY,
      verseId: null,
      slug: null,
      templateKey: SELF_VERSE_TEMPLATE_KEY,
      legacyVerseKey: SELF_VERSE_TEMPLATE_KEY,
      recipeKey: null,
      displayName: "Self-verse (legacy)",
      navTarget: null,
      isSelfVerse: true,
      legacy: true,
      ambiguous: true,
    },
  };
}

/**
 * Group already-fetched profile-activity events into instance-native aggregates.
 * Two self-verses sharing `aesthetic_club` produce two groups (`v:151`, `v:152`),
 * never one merged `aesthetic_club` bucket. Events are assumed pre-sorted newest
 * first (the model orders by created_at desc); the function does not re-sort the
 * input but sorts its outputs.
 *
 * @param {Array<object>} events
 * @param {{ activeWindowMs?:number, now?:number }} [options]
 * @returns {{ activeNow:object[], countsByVerse:object, countsByInstance:object[] }}
 */
export function groupProfileActivityEvents(events = [], { activeWindowMs = 10 * 60 * 1000, now = Date.now() } = {}) {
  const rows = Array.isArray(events) ? events : [];
  const activeCutoffMs = now - activeWindowMs;

  const groups = new Map();          // key → { descriptor, count, lastEventAt }
  const activeMap = new Map();       // key → activeNow row (first/most-recent seen)

  for (const e of rows) {
    const { key, descriptor } = resolveActivityAggregateGroup(e);
    const createdAt = text(e?.created_at) || null;

    if (!groups.has(key)) {
      groups.set(key, { descriptor, count: 0, lastEventAt: createdAt });
    }
    const g = groups.get(key);
    g.count += 1;
    if (createdAt && (!g.lastEventAt || createdAt > g.lastEventAt)) g.lastEventAt = createdAt;

    const createdMs = createdAt ? new Date(createdAt).getTime() : NaN;
    if (Number.isFinite(createdMs) && createdMs >= activeCutoffMs && !activeMap.has(key)) {
      activeMap.set(key, {
        verseKey: descriptor.verseKey,
        instanceKey: descriptor.instanceKey,
        verseId: descriptor.verseId,
        slug: descriptor.slug,
        displayName: descriptor.displayName,
        navTarget: descriptor.navTarget,
        isSelfVerse: descriptor.isSelfVerse,
        legacy: descriptor.legacy,
        lastActiveAt: createdAt,
      });
    }
  }

  const countsByInstance = [...groups.values()]
    .map((g) => ({ ...g.descriptor, count: g.count, lastEventAt: g.lastEventAt }))
    .sort((a, b) => b.count - a.count);

  // Backward-compatible map keyed by the SAME instance keys — so two self-verses
  // stay distinct (`v:151`, `v:152`) instead of collapsing to `aesthetic_club`.
  const countsByVerse = {};
  for (const g of countsByInstance) countsByVerse[g.instanceKey] = g.count;

  const activeNow = [...activeMap.values()].sort(
    (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime(),
  );

  return { activeNow, countsByVerse, countsByInstance };
}

// ─── Support telemetry / health classification (§8.6) ────────────────────────

/**
 * Metric classes for the owner/support telemetry surface. Per §8.6, a count is
 * either bound to ONE verse instance, to a recipe instance, a shared platform
 * support service (not an instance-owned metric), unavailable, or deferred.
 */
export const TELEMETRY_METRIC_CLASSES = Object.freeze({
  INSTANCE_METRIC:          "instance_metric",
  RECIPE_METRIC:            "recipe_metric",
  PLATFORM_SUPPORT_SERVICE: "platform_support_service",
  UNAVAILABLE:              "unavailable",
  DEFERRED:                 "deferred",
});

/**
 * Classify a Rora support-catalog service by its implementation status. Every
 * catalog service is a SHARED platform support service (owningArchitecture
 * `rora_platform`), so it is platform support — never an instance-owned metric.
 * FUTURE entries are deferred; UNAVAILABLE entries are unavailable.
 *
 * @param {{ implementationStatus?:string }} service
 * @returns {string} one of TELEMETRY_METRIC_CLASSES
 */
export function classifySupportService(service = {}) {
  const status = lower(service?.implementationStatus);
  if (status === "future") return TELEMETRY_METRIC_CLASSES.DEFERRED;
  if (status === "unavailable") return TELEMETRY_METRIC_CLASSES.UNAVAILABLE;
  // active | partial — a working/partial shared platform service.
  return TELEMETRY_METRIC_CLASSES.PLATFORM_SUPPORT_SERVICE;
}

/**
 * Classify the owner-overview instance telemetry counts. Message/room/channel
 * counts are instance-scoped (`instance_metric`); the recipe-stamped message
 * count is a `recipe_metric`. Used to label the owner-overview honestly.
 */
export const INSTANCE_TELEMETRY_CLASSIFICATION = Object.freeze({
  roomCount:           TELEMETRY_METRIC_CLASSES.INSTANCE_METRIC,
  channelCount:        TELEMETRY_METRIC_CLASSES.INSTANCE_METRIC,
  messageCount:        TELEMETRY_METRIC_CLASSES.INSTANCE_METRIC,
  recipeMessageCount:  TELEMETRY_METRIC_CLASSES.RECIPE_METRIC,
  activeSenderCount:   TELEMETRY_METRIC_CLASSES.INSTANCE_METRIC,
});

export { SELF_VERSE_TEMPLATE_KEY };
