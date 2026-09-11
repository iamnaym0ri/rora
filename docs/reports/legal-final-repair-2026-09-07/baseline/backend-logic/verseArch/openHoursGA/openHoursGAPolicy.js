// HYBRID CLUB — Phase 6 Open Hours GA Policy (backend, PURE)
//
// Owns the Open Hours GA decisions that do not need a database:
//   * Archive item shaping from closed/archived cadence-linked prompts.
//   * Featured-response payload shape.
//   * Broadcast-mode response sampling.
//   * Soft, non-punitive streak computation from real response periods.
//   * Support-state extensions and event payloads.
//
// Archive stays narrow by design: closed/archived verse_prompts with cadence_id
// set are the archive. There is no generic resources/archive registry here.

import { wallPartsInZone, isValidTimezone, coerceId } from "../openHoursCadence/cadencePolicy.js";

export const OPEN_HOURS_GA_EVENTS = Object.freeze({
  RESPONSE_FEATURED: "response_featured",
  RESPONSE_UNFEATURED: "response_unfeatured",
  ARCHIVE_VIEWED: "archive_viewed",
  STREAK_REFRESHED: "streak_refreshed",
});

export const BROADCAST_SAMPLE_LIMIT = 5;
export const ARCHIVE_RESPONSE_LIMIT = 4;

export function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}

export function text(value, max = null) {
  const s = String(value == null ? "" : value).trim();
  return max && s.length > max ? s.slice(0, max) : s;
}

export function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

export function responseText(value) {
  if (value == null) return "";
  if (typeof value === "string") return text(value);
  const obj = asObject(value);
  if (!obj) return text(value);
  return text(obj.text ?? obj.option ?? obj.value ?? obj.label);
}

export function isBroadcastMode(modeKey) {
  return lower(modeKey) === "broadcast";
}

export function isClosedArchivePrompt(prompt) {
  const status = lower(prompt?.status);
  return !!prompt?.cadence_id && (status === "closed" || status === "archived");
}

export function isLiveRitualPrompt(prompt, now = Date.now()) {
  if (!prompt || !prompt.cadence_id || lower(prompt.status) !== "live") return false;
  if (!prompt.closes_at) return true;
  return new Date(prompt.closes_at).getTime() > now;
}

function compareNewest(a, b) {
  return new Date(b?.created_at || b?.createdAt || 0).getTime() - new Date(a?.created_at || a?.createdAt || 0).getTime();
}

export function countResponders(responses = []) {
  const ids = new Set();
  for (const r of Array.isArray(responses) ? responses : []) {
    const sid = coerceId(r?.subaccount_id ?? r?.subaccountId);
    if (sid != null) ids.add(sid);
  }
  return ids.size;
}

export function shapeResponse(response, { featured = false } = {}) {
  if (!response) return null;
  return {
    id: String(response.id),
    promptId: response.prompt_id != null ? String(response.prompt_id) : null,
    subaccountId: coerceId(response.subaccount_id ?? response.subaccountId),
    value: response.value ?? null,
    text: responseText(response.value),
    createdAt: response.created_at || response.createdAt || null,
    editedAt: response.edited_at || response.editedAt || null,
    featured: !!featured,
  };
}

export function shapeFeaturedResponse({ featured = null, response = null, prompt = null } = {}) {
  if (!featured || !response) return null;
  return {
    id: String(featured.id),
    responseId: String(response.id),
    promptId: String(response.prompt_id ?? prompt?.id ?? featured.prompt_id),
    cadenceId: featured.cadence_id != null ? String(featured.cadence_id) : (prompt?.cadence_id ? String(prompt.cadence_id) : null),
    text: responseText(response.value),
    value: response.value ?? null,
    subaccountId: coerceId(response.subaccount_id),
    featuredAt: featured.featured_at || null,
    featuredBy: coerceId(featured.featured_by),
    note: text(featured.note, 180) || null,
    promptText: prompt?.text || null,
  };
}

export function sampleResponsesForMode({ responses = [], modeKey = "club", limit = BROADCAST_SAMPLE_LIMIT } = {}) {
  const clean = (Array.isArray(responses) ? responses : []).filter((r) => responseText(r?.value));
  const sorted = clean.slice().sort(compareNewest);
  const broadcast = isBroadcastMode(modeKey);
  const max = broadcast ? Math.max(1, Math.min(Number(limit) || BROADCAST_SAMPLE_LIMIT, BROADCAST_SAMPLE_LIMIT)) : ARCHIVE_RESPONSE_LIMIT;
  return {
    mode: broadcast ? "broadcast" : "club",
    sampled: broadcast && sorted.length > max,
    displayedCount: Math.min(sorted.length, max),
    totalCount: sorted.length,
    responses: sorted.slice(0, max).map((r) => shapeResponse(r)),
  };
}

export function buildArchiveItems({ prompts = [], responses = [], featuredRows = [], modeKey = "club", navTarget = null } = {}) {
  const responseByPrompt = new Map();
  for (const r of Array.isArray(responses) ? responses : []) {
    const key = String(r.prompt_id);
    if (!responseByPrompt.has(key)) responseByPrompt.set(key, []);
    responseByPrompt.get(key).push(r);
  }

  const featuredByPrompt = new Map();
  for (const f of Array.isArray(featuredRows) ? featuredRows : []) {
    if (lower(f?.status) !== "featured") continue;
    featuredByPrompt.set(String(f.prompt_id), f);
  }

  return (Array.isArray(prompts) ? prompts : [])
    .filter(isClosedArchivePrompt)
    .map((p) => {
      const promptResponses = responseByPrompt.get(String(p.id)) || [];
      const featuredRow = featuredByPrompt.get(String(p.id)) || null;
      const featuredResponse = featuredRow
        ? promptResponses.find((r) => String(r.id) === String(featuredRow.response_id))
        : null;
      const sample = sampleResponsesForMode({ responses: promptResponses, modeKey });
      return {
        promptId: String(p.id),
        cadenceId: String(p.cadence_id),
        ritualText: p.text || "",
        openedAt: p.opens_at || p.created_at || null,
        closedAt: p.closes_at || p.updated_at || null,
        status: lower(p.status),
        responseCount: promptResponses.length,
        responderCount: countResponders(promptResponses),
        featuredResponse: shapeFeaturedResponse({ featured: featuredRow, response: featuredResponse, prompt: p }),
        responseSample: sample,
        navTarget: navTarget ? `${navTarget}?surface=archive&prompt=${encodeURIComponent(String(p.id))}` : null,
      };
    })
    .sort((a, b) => new Date(b.closedAt || b.openedAt || 0).getTime() - new Date(a.closedAt || a.openedAt || 0).getTime());
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function dateKeyFromParts(parts) {
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

function weekStartFromParts(parts) {
  const noon = Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0);
  const delta = (Number(parts.weekday) + 6) % 7; // Monday start
  const d = new Date(noon - delta * 86400000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function periodKeyForInstant({ instant, timezone = "UTC", recurrenceKind = "daily" } = {}) {
  const ms = instant ? new Date(instant).getTime() : NaN;
  if (!Number.isFinite(ms)) return null;
  const tz = isValidTimezone(timezone) ? timezone : "UTC";
  const parts = wallPartsInZone(ms, tz);
  if (lower(recurrenceKind) === "weekly") return `week:${weekStartFromParts(parts)}`;
  return `day:${dateKeyFromParts(parts)}`;
}

function periodStartMs(periodKey) {
  const raw = String(periodKey || "").replace(/^day:/, "").replace(/^week:/, "");
  const ms = new Date(`${raw}T00:00:00.000Z`).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function periodStepMs(recurrenceKind) {
  return lower(recurrenceKind) === "weekly" ? 7 * 86400000 : 86400000;
}

export function computeOpenHoursStreak({
  prompts = [],
  responses = [],
  cadence = null,
  subaccountId = null,
  recipeInstanceId = null,
  now = Date.now(),
} = {}) {
  const sid = coerceId(subaccountId);
  const recurrenceKind = cadence?.recurrence_kind || cadence?.recurrenceKind || "daily";
  const timezone = cadence?.timezone || "UTC";
  const promptById = new Map((Array.isArray(prompts) ? prompts : []).map((p) => [String(p.id), p]));
  const periods = new Map();
  let lastResponse = null;

  for (const r of Array.isArray(responses) ? responses : []) {
    if (sid != null && coerceId(r?.subaccount_id) !== sid) continue;
    const p = promptById.get(String(r.prompt_id));
    if (!p || !p.cadence_id) continue;
    const key = periodKeyForInstant({ instant: p.opens_at || r.created_at, timezone, recurrenceKind });
    if (!key) continue;
    const current = periods.get(key);
    const createdMs = new Date(r.created_at || 0).getTime();
    if (!current || createdMs > new Date(current.created_at || 0).getTime()) periods.set(key, r);
    if (!lastResponse || createdMs > new Date(lastResponse.created_at || 0).getTime()) lastResponse = r;
  }

  const keys = Array.from(periods.keys()).sort((a, b) => (periodStartMs(b) || 0) - (periodStartMs(a) || 0));
  let currentStreak = 0;
  let longestStreak = 0;
  let run = 0;
  let prevMs = null;
  let stillCountingCurrent = true;
  const step = periodStepMs(recurrenceKind);

  for (const key of keys) {
    const start = periodStartMs(key);
    if (start == null) continue;
    if (prevMs == null || prevMs - start === step) run += 1;
    else {
      stillCountingCurrent = false;
      run = 1;
    }
    if (stillCountingCurrent) currentStreak = run;
    longestStreak = Math.max(longestStreak, run);
    prevMs = start;
  }

  const lastPeriod = keys[0] || null;
  const currentPeriod = periodKeyForInstant({ instant: new Date(now).toISOString(), timezone, recurrenceKind });
  const lastStart = periodStartMs(lastPeriod);
  const currentStart = periodStartMs(currentPeriod);
  const stale = lastStart != null && currentStart != null && currentStart - lastStart > step;
  const state = keys.length === 0 ? "quiet" : (stale ? "resting" : "active");

  return {
    recipeInstanceId: recipeInstanceId || cadence?.recipe_instance_id || null,
    subaccountId: sid,
    currentStreak: stale ? 0 : currentStreak,
    longestStreak,
    lastParticipatedPromptId: lastResponse?.prompt_id ? String(lastResponse.prompt_id) : null,
    lastParticipatedAt: lastResponse?.created_at || null,
    lastCadencePeriod: lastPeriod,
    recurrenceKind: lower(recurrenceKind),
    timezone,
    state,
    label: state === "quiet"
      ? "No ritual responses yet"
      : state === "resting"
        ? "Participation can restart anytime"
        : `${currentStreak} ${currentStreak === 1 ? "ritual" : "rituals"} in rhythm`,
    punitive: false,
  };
}

export function buildOpenHoursGASupportState({ archiveCount = 0, hasStreakState = false, featuredCount = 0, modeKey = "club" } = {}) {
  return {
    archive: {
      state: "enabled",
      label: archiveCount > 0 ? `${archiveCount} archived rituals from live prompts` : "Archive reads closed cadence prompts",
    },
    streaks: {
      state: "enabled",
      label: hasStreakState ? "Streaks compute from real responses" : "Streaks are ready; no member rhythm yet",
    },
    featuredResponse: {
      state: "enabled",
      label: featuredCount > 0 ? "Featured responses are active" : "Hosts can feature ritual responses",
    },
    broadcast: {
      state: isBroadcastMode(modeKey) ? "sampled" : "full",
      label: isBroadcastMode(modeKey) ? "Broadcast mode samples response streams" : "Club mode shows full compact streams",
    },
    reminders: {
      state: "deferred",
      label: "Reminder delivery remains deferred; payload events are recorded",
    },
    scheduler: {
      state: "callable",
      deployed: "unknown",
      label: "Scheduler is callable with lazy self-heal; recurring deployment not confirmed",
    },
  };
}

export function buildOpenHoursGAEventPayload({ event, instance = {}, promptId = null, responseId = null, cadenceId = null, actorUserId = null, actorSubaccountId = null, extra = {} } = {}) {
  return {
    event,
    verseId: instance.verseId ?? null,
    slug: instance.slug ?? null,
    recipeKey: instance.recipeKey ?? "open_hours",
    recipeInstanceId: instance.recipeInstanceId ?? null,
    cadenceId: cadenceId != null ? String(cadenceId) : null,
    promptId: promptId != null ? String(promptId) : null,
    responseId: responseId != null ? String(responseId) : null,
    actorUserId: coerceId(actorUserId),
    actorSubaccountId: coerceId(actorSubaccountId),
    navTarget: instance.navTarget ?? null,
    ...extra,
  };
}
