// HYBRID CLUB — Phase 5 Open Hours Cadence Policy (backend, PURE)
// Owner: every Cadence / Scheduler decision that does NOT need a database —
//   recurrence + timezone math (next-run, countdown, This-Week schedule),
//   cadence-definition validation, the owner/member permission matrix, the
//   ritual / cadence moderation-target resolvers, the analytics/event key set,
//   the cadence support-state builder, and the manifest cadence-seed extractor.
//
//   This is Phase 5 in the construction track; it corresponds to blueprint §10
//   Phase 4 — Cadence / Scheduler.
//
//   It performs NO database reads and imports only the canonical instance
//   reference layer, so the Phase 5 contract
//   (scripts/audits/hybridClubOpenHoursCadenceContract.mjs) can prove all of it
//   under plain `node` with no live connection — the same pure-context pattern
//   used by promptEnginePolicy.js / ambientRoomStatePolicy.js.
//
//   Core identity rule (identical to the rest of the runway): a cadence /
//   ritual is identified and scoped by `verseId` (primary), routed by `slug`.
//   The base template key `aesthetic_club` is NEVER identity and must NEVER
//   become a route path. recipeInstanceId is preserved where available.
//
//   Timezone strategy: a robust Intl-based offset technique (no fragile manual
//   offset math). `tzOffsetMs` derives the zone offset of an instant via
//   Intl.DateTimeFormat, and `zonedWallTimeToUtc` inverts it (guess + correct)
//   so "18:00 in America/New_York" resolves to the correct UTC instant across
//   DST. daily/weekly recurrence is computed from that instant.
//
// See: docs/blueprint.md §5.2.4 + §8.3 · docs/parkingLot.md §6–§16
//      docs/RECIPE_ERA_ARCHIVE.md (manifest maps the historical Open Hours report)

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

export const CADENCE_STATUSES = Object.freeze(["active", "paused", "archived"]);
export const RECURRENCE_KINDS = Object.freeze(["daily", "weekly", "custom"]);
// Recurrence kinds the Phase 5 runtime actually schedules (custom is reserved).
export const RUNTIME_RECURRENCE_KINDS = Object.freeze(["daily", "weekly"]);
// Response shapes a ritual prompt may use — bounded by what the Prompt Engine
// supports (promptEnginePolicy.RUNTIME_RESPONSE_SHAPES).
export const CADENCE_RESPONSE_SHAPES = Object.freeze(["one_tap", "word", "short_text"]);
export const CADENCE_RUN_STATUSES = Object.freeze(["spawned", "skipped", "closed", "error"]);

export const CADENCE_LIMITS = Object.freeze({
  name: 80,
  promptText: 400,
  options: 12,
  durationMin: 5,            // a ritual must stay open at least 5 minutes
  durationMax: 7 * 24 * 60,  // …and at most 7 days (matches the SQL CHECK)
  durationDefault: 240,      // daily ritual duration — hours, not days (blueprint)
});

// cadence.* management = owner or cohost/mod (same privileged set as prompts).
// COMMAND PANEL V2 — Phase 1. This was one of five byte-identical copies of the
// same six-role array. `admin`, `cohost` and `co_host` are not roles this
// platform can write to `verse_memberships.role` and do not appear on any live
// membership row; the accepted set is now derived from the shared authority as
// exactly the roles whose bundle carries `verse.recipe.configure`. The export is
// kept because the recipe contracts read it.
export const CADENCE_MANAGE_ROLES = Object.freeze(
  VERSE_ROLE_KEYS.filter((role) => BUILT_IN_ROLE_BUNDLES[role].includes(VERSE_CAPABILITY.RECIPE_CONFIGURE)),
);

// ─── Small helpers ───────────────────────────────────────────────────────────

export function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}
export function text(value, max = null) {
  const s = String(value == null ? "" : value).trim();
  return max && s.length > max ? s.slice(0, max) : s;
}
export function coerceId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}
export function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

// ─── Permission matrix (instance-native, role-based) ─────────────────────────

/**
 * Can this membership create/edit/pause/resume/skip/force-open a cadence?
 * Requires an active membership in a privileged role. Fails closed on a
 * missing/inactive membership or a wrong-verse subaccount (the caller already
 * scopes the membership read by verseId, so a wrong-verse actor resolves to no
 * membership here → false).
 */
export function canManageCadence(membership, customRoles = null) {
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
 * Can this membership respond to a live ritual? Requires an active membership
 * with a resolved subaccount seat. The actual response write still goes through
 * the Prompt Engine (which re-checks); this mirrors its `canRespond`.
 */
export function canRespondToRitual(membership) {
  if (!membership || typeof membership !== "object") return false;
  if (lower(membership.status) !== "active") return false;
  return coerceId(membership.subaccount_id ?? membership.subaccountId) != null;
}

// ─── Timezone (robust, Intl-based) ───────────────────────────────────────────

export function isValidTimezone(tz) {
  const z = text(tz);
  if (!z) return false;
  try {
    // Throws RangeError for an invalid IANA zone.
    new Intl.DateTimeFormat("en-US", { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

/**
 * The offset (ms) of `timeZone` relative to UTC at the given instant. Positive
 * east of UTC (e.g. +60*60*1000 for CET). Uses Intl to read the zone's
 * wall-clock for the instant and diffs it against the instant's UTC fields.
 */
export function tzOffsetMs(instantMs, timeZone) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const parts = dtf.formatToParts(new Date(instantMs));
  const m = {};
  for (const p of parts) m[p.type] = p.value;
  const asUTC = Date.UTC(+m.year, +m.month - 1, +m.day, +m.hour, +m.minute, +m.second);
  return asUTC - instantMs;
}

/**
 * The UTC instant (ms) for a wall-clock Y/M/D H:M in `timeZone`. Guess as if
 * the fields were UTC, correct by the zone offset, then re-correct once (handles
 * DST boundaries where the offset at the guess differs from the offset at the
 * answer). No hardcoded offsets anywhere.
 */
export function zonedWallTimeToUtc({ year, month, day, hour, minute, timeZone }) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  let offset = tzOffsetMs(guess, timeZone);
  let instant = guess - offset;
  const offset2 = tzOffsetMs(instant, timeZone);
  if (offset2 !== offset) instant = guess - offset2;
  return instant;
}

/** The wall-clock parts of an instant in `timeZone` (used by This-Week). */
export function wallPartsInZone(instantMs, timeZone) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short", hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
  const m = {};
  for (const p of dtf.formatToParts(new Date(instantMs))) m[p.type] = p.value;
  const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    year: +m.year, month: +m.month, day: +m.day,
    hour: +m.hour, minute: +m.minute,
    weekday: WD[m.weekday] ?? null,
    dateKey: `${m.year}-${m.month}-${m.day}`,
  };
}

function parseOpenTime(openTime) {
  const match = /^([0-9]{1,2}):([0-9]{2})$/.exec(text(openTime));
  if (!match) return null;
  const h = +match[1];
  const min = +match[2];
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return { hour: h, minute: min };
}

function normalizeDaysOfWeek(days) {
  if (!Array.isArray(days)) return [];
  const out = [];
  for (const d of days) {
    const n = Number(d);
    if (Number.isInteger(n) && n >= 0 && n <= 6 && !out.includes(n)) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

/**
 * The first ritual-open instant (UTC ms) at or after `afterMs` for a cadence.
 * daily: the next `open_time` in `timezone`. weekly: the next `open_time` on a
 * configured day-of-week. Returns null when unschedulable (no valid open_time,
 * weekly with no days, custom, or a horizon overrun). Pure.
 */
export function computeNextRunAt({ recurrenceKind, openTime, timezone = "UTC", daysOfWeek = [], afterMs = Date.now(), inclusive = false } = {}) {
  const kind = lower(recurrenceKind);
  if (!RUNTIME_RECURRENCE_KINDS.includes(kind)) return null;
  const tz = isValidTimezone(timezone) ? text(timezone) : "UTC";
  const t = parseOpenTime(openTime);
  if (!t) return null;
  const days = normalizeDaysOfWeek(daysOfWeek);
  if (kind === "weekly" && days.length === 0) return null;

  const startParts = wallPartsInZone(afterMs, tz);
  // Scan forward day-by-day from the local date of `afterMs` (max 14 days
  // covers any weekly gap + a daily today/tomorrow).
  for (let i = 0; i < 15; i += 1) {
    // The local calendar date i days after `afterMs`'s local date, at open_time.
    const baseUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day + i, 12, 0, 0);
    const dayParts = wallPartsInZone(baseUtc, tz);
    if (kind === "weekly" && !days.includes(dayParts.weekday)) continue;
    const candidate = zonedWallTimeToUtc({
      year: dayParts.year, month: dayParts.month, day: dayParts.day,
      hour: t.hour, minute: t.minute, timeZone: tz,
    });
    if (candidate > afterMs || (inclusive && candidate >= afterMs)) return candidate;
  }
  return null;
}

// ─── Countdown ───────────────────────────────────────────────────────────────

/**
 * The live-ritual countdown derived ONLY from the prompt's closes_at (never
 * from manifest config). Returns the remaining ms + a coarse label + whether
 * the ritual is still open. A closed/expired ritual returns `open:false`,
 * `remainingMs:0`.
 */
export function computeCountdown({ closesAt = null, now = Date.now() } = {}) {
  if (!closesAt) return { open: false, remainingMs: 0, label: "no ritual open", closesAt: null };
  const ms = new Date(closesAt).getTime();
  if (!Number.isFinite(ms)) return { open: false, remainingMs: 0, label: "no ritual open", closesAt: null };
  const remaining = ms - now;
  if (remaining <= 0) return { open: false, remainingMs: 0, label: "closed", closesAt };
  const mins = Math.floor(remaining / 60000);
  const hrs = Math.floor(mins / 60);
  const days = Math.floor(hrs / 24);
  let label;
  if (days >= 1) label = `closes in ${days}d`;
  else if (hrs >= 1) label = `closes in ${hrs}h`;
  else label = `closes in ${Math.max(1, mins)}m`;
  return { open: true, remainingMs: remaining, label, closesAt };
}

// ─── Cadence definition validation ───────────────────────────────────────────

/**
 * Normalize one_tap options the same way the Prompt Engine does so a ritual's
 * stored response_options round-trip identically.
 */
export function normalizeResponseOptions(options) {
  if (!Array.isArray(options)) return [];
  const out = [];
  const seen = new Set();
  for (const opt of options.slice(0, CADENCE_LIMITS.options)) {
    if (opt == null) continue;
    let key; let label;
    if (typeof opt === "string") { key = text(opt); label = key; }
    else if (typeof opt === "object") { key = text(opt.key ?? opt.value ?? opt.id ?? opt.label); label = text(opt.label ?? opt.value ?? opt.key) || key; }
    else continue;
    if (!key || seen.has(key.toLowerCase())) continue;
    seen.add(key.toLowerCase());
    out.push({ key, label });
  }
  return out;
}

export function normalizeResponseShape(shape) {
  const s = lower(shape);
  return CADENCE_RESPONSE_SHAPES.includes(s) ? s : null;
}

/**
 * Validate + normalize an owner-supplied cadence definition (create/edit).
 * Pure. Returns `{ ok, value }` or `{ ok:false, code, error }`.
 */
export function validateCadenceConfig(config = {}) {
  const cfg = asObject(config) || {};

  const recurrenceKind = lower(cfg.recurrenceKind ?? cfg.recurrence_kind ?? cfg.recurrence ?? "daily");
  if (!RUNTIME_RECURRENCE_KINDS.includes(recurrenceKind)) {
    return { ok: false, code: "INVALID_RECURRENCE", error: `recurrence must be one of ${RUNTIME_RECURRENCE_KINDS.join("/")}` };
  }

  const tzRaw = text(cfg.timezone) || "UTC";
  if (!isValidTimezone(tzRaw)) return { ok: false, code: "INVALID_TIMEZONE", error: `unknown timezone '${tzRaw}'` };

  const t = parseOpenTime(cfg.openTime ?? cfg.open_time ?? "18:00");
  if (!t) return { ok: false, code: "INVALID_OPEN_TIME", error: "open_time must be 24h HH:MM" };
  const openTime = `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`;

  const daysOfWeek = normalizeDaysOfWeek(cfg.daysOfWeek ?? cfg.days_of_week ?? []);
  if (recurrenceKind === "weekly" && daysOfWeek.length === 0) {
    return { ok: false, code: "INVALID_DAYS", error: "a weekly cadence needs at least one day of week (0=Sun..6=Sat)" };
  }

  const durationRaw = Number(cfg.durationMinutes ?? cfg.duration_minutes
    ?? (cfg.durationHours != null ? Number(cfg.durationHours) * 60 : null)
    ?? CADENCE_LIMITS.durationDefault);
  if (!Number.isFinite(durationRaw) || durationRaw < CADENCE_LIMITS.durationMin || durationRaw > CADENCE_LIMITS.durationMax) {
    return { ok: false, code: "INVALID_DURATION", error: `duration must be ${CADENCE_LIMITS.durationMin}..${CADENCE_LIMITS.durationMax} minutes` };
  }
  const durationMinutes = Math.round(durationRaw);

  const promptText = text(cfg.promptTemplateText ?? cfg.prompt_template_text ?? cfg.promptText
    ?? (asObject(cfg.promptTemplate)?.text) ?? "");
  if (!promptText) return { ok: false, code: "MISSING_PROMPT_TEMPLATE", error: "a ritual prompt template is required" };
  if (promptText.length > CADENCE_LIMITS.promptText) {
    return { ok: false, code: "PROMPT_TOO_LONG", error: `prompt exceeds ${CADENCE_LIMITS.promptText} characters` };
  }

  const responseShape = normalizeResponseShape(cfg.responseShape ?? cfg.response_shape ?? asObject(cfg.promptTemplate)?.shape ?? "word");
  if (!responseShape) return { ok: false, code: "UNSUPPORTED_SHAPE", error: "response shape must be one_tap/word/short_text" };
  const responseOptions = normalizeResponseOptions(cfg.responseOptions ?? cfg.response_options ?? asObject(cfg.promptTemplate)?.options ?? []);
  if (responseShape === "one_tap" && responseOptions.length === 0) {
    return { ok: false, code: "OPTIONS_REQUIRED", error: "a one_tap ritual needs at least one option" };
  }

  const name = text(cfg.name, CADENCE_LIMITS.name) || (recurrenceKind === "weekly" ? "Weekly Ritual" : "Daily Ritual");

  return {
    ok: true,
    value: { name, recurrenceKind, timezone: tzRaw, openTime, daysOfWeek, durationMinutes, promptTemplateText: promptText, responseShape, responseOptions },
  };
}

// ─── Manifest cadence-seed extraction ────────────────────────────────────────
//
// The seed lives at compiled_payload.manifest.recipe.primitiveBindings.cadence.
// It is INPUT to the live write at instance creation — never a render row.

export function extractCadenceBinding(compiledPayload) {
  const recipe = asObject(asObject(compiledPayload?.manifest)?.recipe);
  return asObject(recipe?.primitiveBindings?.cadence);
}

export function isOpenHoursPayload(compiledPayload) {
  const recipe = asObject(asObject(compiledPayload?.manifest)?.recipe);
  const key = lower(recipe?.key ?? recipe?.recipeKey);
  return key === "open_hours";
}

/**
 * Resolve the cadence(s) to seed for a freshly-created Open Hours verse from
 * its compiled manifest. Only Open Hours seeds cadence (Hearth must NEVER get
 * one). Returns a normalized config list (validated); [] for Hearth / no seed.
 */
export function resolveSeedCadences(compiledPayload) {
  if (!isOpenHoursPayload(compiledPayload)) return [];
  const binding = extractCadenceBinding(compiledPayload);
  if (!binding) return [];
  const seeds = Array.isArray(binding.seed) ? binding.seed : [];
  const first = asObject(seeds[0]) || {};
  const tmpl = asObject(first.promptTemplate) || {};
  const def = validateCadenceConfig({
    name: first.name || "Daily Ritual",
    recurrenceKind: first.recurrence || first.recurrenceKind || "daily",
    timezone: first.timezone || "UTC",
    openTime: first.openTime || "18:00",
    daysOfWeek: first.days || first.daysOfWeek || [],
    durationMinutes: first.durationMinutes ?? (first.durationHours != null ? Number(first.durationHours) * 60 : null),
    promptTemplateText: tmpl.text || "Three words for today.",
    responseShape: tmpl.shape || "word",
    responseOptions: tmpl.options || [],
  });
  return def.ok ? [def.value] : [];
}

// ─── This-Week read model ────────────────────────────────────────────────────

/**
 * Build the This-Week schedule for a cadence: the 7 local days starting from
 * the local date of `now`, each carrying the ritual's open/close window, a
 * status, and (when a spawned prompt matches the day) its promptId +
 * responseCount. PURE — the caller supplies already-fetched cadence + prompt
 * rows; this never fabricates a live prompt.
 *
 * status: live | upcoming | closed | skipped | paused.
 */
export function buildThisWeekSchedule({ cadence, prompts = [], now = Date.now() } = {}) {
  const c = asObject(cadence);
  if (!c) return { ok: false, entries: [], timezone: "UTC" };
  const tz = isValidTimezone(c.timezone) ? c.timezone : "UTC";
  const kind = lower(c.recurrence_kind ?? c.recurrenceKind);
  const days = normalizeDaysOfWeek(c.days_of_week ?? c.daysOfWeek ?? []);
  const t = parseOpenTime(c.open_time ?? c.openTime);
  const durationMs = (Number(c.duration_minutes ?? c.durationMinutes) || CADENCE_LIMITS.durationDefault) * 60000;
  const paused = lower(c.status) === "paused";
  const skippedUntilMs = c.skipped_until ? new Date(c.skipped_until).getTime() : null;
  const cadenceId = c.id != null ? String(c.id) : null;

  // Index spawned cadence prompts by their local open date. When a day has more
  // than one ritual (e.g. a forced re-open), prefer the LIVE one so the strip
  // reflects the open ritual rather than an earlier closed one from the same day.
  const isPromptLive = (p) => lower(p?.status) === "live" && (!p?.closes_at || new Date(p.closes_at).getTime() > now);
  const byDate = new Map();
  for (const p of Array.isArray(prompts) ? prompts : []) {
    if (!p?.opens_at) continue;
    const key = wallPartsInZone(new Date(p.opens_at).getTime(), tz).dateKey;
    const existing = byDate.get(key);
    if (!existing || (isPromptLive(p) && !isPromptLive(existing))) byDate.set(key, p);
  }

  const startParts = wallPartsInZone(now, tz);
  const entries = [];
  for (let i = 0; i < 7; i += 1) {
    const baseUtc = Date.UTC(startParts.year, startParts.month - 1, startParts.day + i, 12, 0, 0);
    const dp = wallPartsInZone(baseUtc, tz);
    const scheduledToday = t && (kind === "daily" || (kind === "weekly" && days.includes(dp.weekday)));
    const opensAtMs = t ? zonedWallTimeToUtc({ year: dp.year, month: dp.month, day: dp.day, hour: t.hour, minute: t.minute, timeZone: tz }) : null;
    const closesAtMs = opensAtMs != null ? opensAtMs + durationMs : null;
    const prompt = byDate.get(dp.dateKey) || null;

    let status;
    if (prompt) {
      const promptLive = lower(prompt.status) === "live" && (!prompt.closes_at || new Date(prompt.closes_at).getTime() > now);
      status = promptLive ? "live" : "closed";
    } else if (!scheduledToday) {
      status = "none";
    } else if (paused) {
      status = "paused";
    } else if (skippedUntilMs != null && opensAtMs != null && Math.abs(opensAtMs - skippedUntilMs) < durationMs) {
      status = "skipped";
    } else if (opensAtMs != null && closesAtMs != null && opensAtMs <= now && closesAtMs > now) {
      status = "live"; // window is open but no prompt yet (scheduler hasn't ticked)
    } else if (opensAtMs != null && closesAtMs != null && closesAtMs <= now) {
      status = "closed";
    } else {
      status = "upcoming";
    }

    entries.push({
      cadenceId,
      date: dp.dateKey,
      weekday: dp.weekday,
      label: prompt?.text || c.prompt_template_text || c.promptTemplateText || null,
      opensAt: opensAtMs != null ? new Date(opensAtMs).toISOString() : null,
      closesAt: closesAtMs != null ? new Date(closesAtMs).toISOString() : null,
      status,
      scheduled: !!scheduledToday,
      promptId: prompt ? String(prompt.id) : null,
      responseCount: prompt && prompt.responseCount != null ? Number(prompt.responseCount) : null,
    });
  }
  return { ok: true, entries, timezone: tz };
}

// ─── Moderation targets ──────────────────────────────────────────────────────

function warn(code, message) {
  return { code, message, severity: "error" };
}

/**
 * Resolve a `cadence` moderation target (host-authored ritual template text).
 * Same shape as the Prompt Engine targets so every text-bearing object is
 * targetable. Fails closed when it cannot bind a verseId.
 */
export function resolveCadenceModerationTarget({ verseId = null, recipeInstanceId = null, cadence = null, navTarget = null } = {}) {
  const vid = coerceId(verseId) ?? coerceId(cadence?.verse_id);
  const cadenceId = text(cadence?.id) || null;
  const errors = [];
  if (vid == null) errors.push(warn("CADENCE_VERSE_BINDING_UNAVAILABLE", "cadence has no verseId (never templateKey)"));
  if (!cadenceId) errors.push(warn("CADENCE_ID_UNAVAILABLE", "cadence has no id"));
  return {
    ok: errors.length === 0,
    targetKind: "cadence",
    verseId: vid,
    cadenceId,
    recipeInstanceId: text(recipeInstanceId ?? cadence?.recipe_instance_id) || null,
    content: text(cadence?.prompt_template_text ?? cadence?.promptTemplateText),
    createdBy: coerceId(cadence?.created_by) ?? null,
    navTarget: navTarget || null,
    usedTemplateKeyIdentity: false,
    errors,
  };
}

// ─── Analytics / event keys ──────────────────────────────────────────────────

export const CADENCE_EVENTS = Object.freeze({
  CADENCE_CREATED:      "cadence_created",
  CADENCE_UPDATED:      "cadence_updated",
  CADENCE_PAUSED:       "cadence_paused",
  CADENCE_RESUMED:      "cadence_resumed",
  CADENCE_SKIPPED:      "cadence_skipped",
  CADENCE_FORCE_OPENED: "cadence_force_opened",
  RITUAL_OPENED:        "ritual_opened",
  RITUAL_CLOSED:        "ritual_closed",
  RITUAL_REMINDER_EMITTED: "ritual_reminder_emitted",
});

/**
 * Build the instance-native event payload for a Cadence event. `instance` is
 * the eventVerseContext (verseId/slug/recipeKey/recipeInstanceId/navTarget).
 * Every event carries instance context — never a predefined-only key, never
 * aesthetic_club identity.
 */
export function buildCadenceEventPayload({ event, instance = {}, cadenceId = null, promptId = null, actorSubaccountId = null, actorUserId = null, extra = {} } = {}) {
  return {
    event,
    verseId: instance.verseId ?? null,
    slug: instance.slug ?? null,
    recipeKey: instance.recipeKey ?? "open_hours",
    recipeInstanceId: instance.recipeInstanceId ?? null,
    cadenceId: cadenceId != null ? String(cadenceId) : null,
    promptId: promptId != null ? String(promptId) : null,
    actorSubaccountId: coerceId(actorSubaccountId),
    actorUserId: coerceId(actorUserId),
    navTarget: instance.navTarget ?? null,
    ...extra,
  };
}

/**
 * Build the `ritual_opening` reminder/inbox payload (blueprint §11). Phase 5
 * emits this as a controlled owner-audit/event payload only — there is no
 * user-facing notification delivery yet (supportState.reminders='deferred').
 */
export function buildRitualReminderPayload({ instance = {}, cadenceId = null, promptId = null, opensAt = null, closesAt = null } = {}) {
  return {
    kind: "ritual_opening",
    verseId: instance.verseId ?? null,
    slug: instance.slug ?? null,
    recipeKey: "open_hours",
    recipeInstanceId: instance.recipeInstanceId ?? null,
    cadenceId: cadenceId != null ? String(cadenceId) : null,
    promptId: promptId != null ? String(promptId) : null,
    opensAt: opensAt || null,
    closesAt: closesAt || null,
    navTarget: instance.navTarget ?? null,
  };
}

/**
 * Compute Cadence / Open-Hours analytics counters from already-fetched rows.
 * Pure analog of the service's DB counts so the contract can prove them.
 */
export function summarizeCadenceAnalytics({ cadences = [], ritualPrompts = [], responses = [], dueCount = 0, now = Date.now() } = {}) {
  const cadenceRows = Array.isArray(cadences) ? cadences : [];
  const promptRows = Array.isArray(ritualPrompts) ? ritualPrompts : [];
  const responseRows = Array.isArray(responses) ? responses : [];

  const activeCadenceCount = cadenceRows.filter((c) => lower(c?.status) === "active").length;
  const liveRituals = promptRows.filter((p) => lower(p?.status) === "live" && (!p?.closes_at || new Date(p.closes_at).getTime() > now));
  const closedRitualCount = promptRows.filter((p) => ["closed", "archived"].includes(lower(p?.status))).length;

  let nextRitualAt = null;
  for (const c of cadenceRows) {
    if (lower(c?.status) !== "active" || !c?.next_run_at) continue;
    const ms = new Date(c.next_run_at).getTime();
    if (!Number.isFinite(ms)) continue;
    if (nextRitualAt == null || ms < nextRitualAt) nextRitualAt = ms;
  }

  const liveRitualPromptIds = new Set(liveRituals.map((p) => String(p.id)));
  let ritualResponseCount = 0;
  const responderSet = new Set();
  for (const r of responseRows) {
    if (!liveRitualPromptIds.has(String(r?.prompt_id))) continue;
    ritualResponseCount += 1;
    const sid = coerceId(r?.subaccount_id);
    if (sid != null) responderSet.add(sid);
  }

  return {
    activeCadenceCount,
    cadenceCount: cadenceRows.length,
    liveRitualCount: liveRituals.length,
    closedRitualCount,
    nextRitualAt: nextRitualAt != null ? new Date(nextRitualAt).toISOString() : null,
    ritualResponseCount,
    ritualResponderCount: responderSet.size,
    dueCadenceCount: Number(dueCount) || 0,
  };
}

// ─── Support state (honest) ──────────────────────────────────────────────────
//
// Cadence/scheduler/reminder/schedule honesty. The scheduler is a CALLABLE
// runner (runDueCadences) — NOT a deployed recurring production job — so
// `scheduler.deployed` is reported as `unknown` unless an operator wires the
// cron. Reminders are event/audit payloads only → `deferred`.

export function buildCadenceSupportState({
  cadenceAvailable = true,
  activeCadenceCount = 0,
  hasLiveRitual = false,
  nextRitualAt = null,
  schedulerDeployed = false,
  promptAvailable = true,
} = {}) {
  return {
    cadence: {
      state: cadenceAvailable ? (activeCadenceCount > 0 ? "active" : "degraded") : "unavailable",
      activeCadenceCount,
      label: cadenceAvailable
        ? (activeCadenceCount > 0 ? "Active cadence drives the rituals" : "Cadence service available, no active cadence")
        : "Cadence table unavailable",
    },
    scheduler: {
      state: cadenceAvailable ? "callable" : "unavailable",
      deployed: schedulerDeployed ? "active" : "unknown",
      label: schedulerDeployed
        ? "Recurring scheduler is deployed"
        : "Scheduler is callable (runDueCadences); recurring deployment not confirmed",
    },
    prompt: {
      state: promptAvailable ? "enabled" : "unavailable",
      label: promptAvailable ? "Ritual responses use the Prompt Engine" : "Prompt Engine unavailable",
    },
    reminders: {
      state: "deferred",
      label: "Reminder payload/event is built; user-facing delivery is deferred to Phase 6",
    },
    schedule: {
      state: hasLiveRitual || nextRitualAt ? "known" : "unknown",
      nextRitualAt: nextRitualAt || null,
      label: hasLiveRitual ? "A ritual is live now" : (nextRitualAt ? "Next ritual time is known" : "No next ritual scheduled"),
    },
  };
}

export { SELF_VERSE_TEMPLATE_KEY };
