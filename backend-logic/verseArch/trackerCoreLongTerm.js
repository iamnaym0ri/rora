/**
 * Release 2.2.18a (owner, 14 Nov 2026): the core aesthetic is a LONG-TERM signal.
 *
 * Owner: "a core should take time to form, maybe even hours of hours of data analysis to determine the general
 * aesthetic the user is most associated with, and then it can drift over a long time where it can switch to drift and
 * then showcase something new; it's a long term signal and shouldn't change so easily, but lately is the exact
 * opposite, it shows what you're into currently."
 *
 * Before: the core was classified from the feed's taste embedding (verse_feed_user_profiles.taste_emb), which every
 * interaction moves by up to 35% (verseService blendEmb), so it remembered only the last 5 to 10 interactions, and the
 * core was "ready" after 18 interactions: inside the first hour. That embedding still drives the feed; it no longer
 * decides the core.
 *
 * Now the core reads its own long-term state, kept on the tracker snapshot (layers.core.longTerm) and advanced by each
 * recompute with only the interactions it has not seen yet:
 *   - sum: the decayed sum of every interaction's post image embedding, each weighted by its kind (v2.events: a view
 *     0.08, a like 0.26, a save 0.30, a hide -0.22 ...), halving every v2.core.longTerm.halfLifeDays (21) days;
 *   - weight: the decayed sum of |weights| (the evidence behind it), events (how many interactions it has seen);
 *   - activeHours / activeDays: how many distinct clock hours and days held an interaction (the "hours of data").
 * The core embedding is the sum's direction. A drift has to outweigh weeks of history before the leader even moves,
 * and then the engine's hysteresis (resolveCoreHysteresis) asks for the lead to hold for days.
 *
 * Pure: no I/O. The sum is stored as base64 Float32 (2.7 kB) and never served (publicTrackerSnapshot strips it).
 */
import { TRACKER_CONFIG } from "./aestheticTrackerConfig.js";

export const CORE_LONG_TERM_VERSION = 1;
const DIM = 512;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

const cfg = () => TRACKER_CONFIG?.v2?.core?.longTerm || {};
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

export function encodeVector(values) {
  if (!Array.isArray(values) && !(values instanceof Float64Array) && !(values instanceof Float32Array)) return null;
  const f = Float32Array.from(values);
  return Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString("base64");
}

export function decodeVector(text) {
  if (typeof text !== "string" || !text) return null;
  try {
    const buf = Buffer.from(text, "base64");
    if (buf.byteLength !== DIM * 4) return null;
    const f = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    return Array.from(f);
  } catch { return null; }
}

/** A usable previous state, or null (absent, another version, or damaged). */
export function readCoreLongTerm(state) {
  if (!state || typeof state !== "object" || state.v !== CORE_LONG_TERM_VERSION) return null;
  const sum = decodeVector(state.sum);
  if (!sum) return null;
  return {
    sum,
    weight: Math.max(0, num(state.weight)),
    events: Math.max(0, Math.floor(num(state.events))),
    activeHours: Math.max(0, Math.floor(num(state.activeHours))),
    activeDays: Math.max(0, Math.floor(num(state.activeDays))),
    lastHourKey: Number.isFinite(Number(state.lastHourKey)) ? Number(state.lastHourKey) : null,
    lastDayKey: Number.isFinite(Number(state.lastDayKey)) ? Number(state.lastDayKey) : null,
    firstAt: state.firstAt || null,
    watermark: state.watermark || null,
    watermarkId: state.watermarkId ?? null,
    at: state.at || null,
  };
}

function l2(values) {
  let s = 0;
  for (const x of values) s += x * x;
  const n = Math.sqrt(s);
  return n > 0 ? values.map((x) => x / n) : null;
}

/** The event's weight by kind (v2.events), the same table the feed and the lately layer use. */
export function coreEventWeight(eventType) {
  const events = TRACKER_CONFIG?.v2?.events || {};
  const raw = Number(events[eventType] ?? events.default ?? 0.09);
  return Number.isFinite(raw) ? raw : 0.09;
}

/** Strictly after the watermark (created_at, then id), so nothing is counted twice. */
function afterWatermark(event, prev) {
  if (!prev?.watermark) return true;
  const at = String(event?.created_at || "");
  if (at !== prev.watermark) return at > prev.watermark;
  return prev.watermarkId == null ? false : Number(event?.id) > Number(prev.watermarkId);
}

/**
 * Advance the long-term state to `nowIso` with `events` (any order; only those after the watermark and, with a reset,
 * at or after it count). `embOf(event)` gives the event's post embedding (512 numbers) or null. Returns the new state
 * (for the snapshot) and the core embedding (or null while there is no evidence).
 */
export function advanceCoreLongTerm({ previous = null, events = [], embOf, nowIso = new Date().toISOString(), resetAt = null } = {}) {
  const halfLifeMs = Math.max(1, num(cfg().halfLifeDays, 21)) * DAY_MS;
  const nowMs = Date.parse(nowIso);
  const resetMs = resetAt ? Date.parse(resetAt) : NaN;
  let prev = readCoreLongTerm(previous);
  // A reset of the taste (Settings) after this state began starts it again from the reset.
  if (prev && Number.isFinite(resetMs) && (!prev.firstAt || Date.parse(prev.firstAt) < resetMs)) prev = null;

  const decay = (fromMs) => (Number.isFinite(fromMs) ? Math.pow(0.5, Math.max(0, nowMs - fromMs) / halfLifeMs) : 1);
  const prevAtMs = prev?.at ? Date.parse(prev.at) : nowMs;
  const k = prev ? decay(prevAtMs) : 1;
  const sum = prev ? prev.sum.map((x) => x * k) : new Array(DIM).fill(0);
  let weight = prev ? prev.weight * k : 0;
  let counted = prev ? prev.events : 0;
  let activeHours = prev ? prev.activeHours : 0;
  let activeDays = prev ? prev.activeDays : 0;
  let lastHourKey = prev ? prev.lastHourKey : null;
  let lastDayKey = prev ? prev.lastDayKey : null;
  let firstAt = prev?.firstAt || null;
  let watermark = prev?.watermark || null;
  let watermarkId = prev?.watermarkId ?? null;

  const fresh = (Array.isArray(events) ? events : [])
    .filter((e) => e && e.created_at && afterWatermark(e, prev))
    .filter((e) => !Number.isFinite(resetMs) || Date.parse(e.created_at) >= resetMs)
    .sort((a, b) => (String(a.created_at) < String(b.created_at) ? -1 : String(a.created_at) > String(b.created_at) ? 1 : Number(a.id) - Number(b.id)));

  for (const event of fresh) {
    const atMs = Date.parse(event.created_at);
    if (!Number.isFinite(atMs) || atMs > nowMs + 60_000) continue;
    // The watermark moves past every event seen, used or not, so an event without an embedding is not retried.
    watermark = event.created_at;
    watermarkId = event.id ?? null;
    const emb = embOf ? embOf(event) : null;
    const unit = Array.isArray(emb) && emb.length === DIM ? l2(emb.map(Number)) : null;
    if (!unit) continue;
    const w = coreEventWeight(event.event_type);
    const d = decay(atMs);
    for (let i = 0; i < DIM; i += 1) sum[i] += w * d * unit[i];
    weight += Math.abs(w) * d;
    counted += 1;
    if (!firstAt) firstAt = event.created_at;
    const hourKey = Math.floor(atMs / HOUR_MS);
    const dayKey = Math.floor(atMs / DAY_MS);
    if (hourKey !== lastHourKey) { activeHours += 1; lastHourKey = hourKey; }
    if (dayKey !== lastDayKey) { activeDays += 1; lastDayKey = dayKey; }
  }

  const emb = weight > 0 ? l2(sum) : null;
  const state = {
    v: CORE_LONG_TERM_VERSION,
    sum: encodeVector(sum),
    weight: Number(weight.toFixed(6)),
    events: counted,
    activeHours,
    activeDays,
    lastHourKey,
    lastDayKey,
    firstAt,
    watermark,
    watermarkId,
    at: nowIso,
  };
  return { state, emb, added: fresh.length };
}

/** The evidence the core's readiness reads. */
export function coreEvidence(state) {
  return {
    interactions: Math.max(0, Math.floor(num(state?.events))),
    activeHours: Math.max(0, Math.floor(num(state?.activeHours))),
    activeDays: Math.max(0, Math.floor(num(state?.activeDays))),
  };
}

/** The snapshot as it is served: the long-term sum (an embedding of the member's own history) stays on the server. */
export function publicTrackerSnapshot(snapshot) {
  const lt = snapshot?.layers?.core?.longTerm;
  if (!lt || typeof lt !== "object") return snapshot;
  const { sum, lastHourKey, lastDayKey, watermarkId, ...kept } = lt;
  return { ...snapshot, layers: { ...snapshot.layers, core: { ...snapshot.layers.core, longTerm: kept } } };
}
