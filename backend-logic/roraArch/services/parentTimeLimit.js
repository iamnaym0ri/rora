/**
 * PS-AGE-API-904: the daily time limit a linked parent set, enforced on the
 * teen's own authenticated requests (requireAuth). Deliberately small: it
 * imports only the database client and the logger, so requireAuth gains no
 * other dependency. The supervised set is cached for 60 s; usage for 15 s.
 */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);
const unavailable = (cause) => Object.assign(new Error("parent_link_unavailable"), { status: 503, code: "parent_link_unavailable", cause });

export function validZone(zone) {
  if (typeof zone !== "string" || !zone || zone.length > 64) return null;
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); return zone; } catch { return null; }
}
/** The local calendar date (YYYY-MM-DD) of an instant in a zone. */
export function localDay(zone, at = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
/** The next local midnight in a zone, as an instant (daylight-saving safe: searched, not assumed). */
export function nextLocalMidnight(zone, at = new Date()) {
  const today = localDay(zone, at);
  let lo = at.getTime(), hi = at.getTime() + 26 * 3600_000;
  while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (localDay(zone, new Date(mid)) === today) lo = mid; else hi = mid; }
  return new Date(Math.ceil(hi / 1000) * 1000).toISOString();
}
export function shiftDay(day, delta) { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + delta); return d.toISOString().slice(0, 10); }

export async function limitStatus(db, teenId, { now = new Date() } = {}) {
  const { data: control, error } = await db.from("parent_link_controls").select("daily_limit_minutes").eq("teen_user_id", Number(teenId)).maybeSingle();
  if (error) throw unavailable(error);
  const limit = oneRow(control)?.daily_limit_minutes ?? null;
  const { data: days, error: dayError } = await db.from("account_usage_days").select("usage_day, seconds, time_zone").eq("user_id", Number(teenId))
    .order("usage_day", { ascending: false }).limit(1);
  if (dayError) throw unavailable(dayError);
  const last = (days || [])[0] || null;
  const zone = validZone(last?.time_zone) || "UTC";
  const today = localDay(zone, now);
  const used = last && String(last.usage_day) === today ? Number(last.seconds) : 0;
  return { dailyLimitMinutes: limit, usedTodaySeconds: used, reached: limit != null && used >= limit * 60, resetsAt: nextLocalMidnight(zone, now), timeZone: zone };
}


// The daily limit, enforced on the teen's own requests (requireAuth). The
// supervised set is small and cached for 60 s; a refresh that fails keeps the
// last set and is logged. Exempt: the exits below, decided from the request
// alone before anything is read, so they stay open whatever fails.
//
// Fail-safe (iMac #1377 R4, #1387 R4): when the limit can't be established for
// an account that may be supervised, its non-exempt request is refused with a
// stable 503 parent_time_limit_unavailable, never let through:
//   - the supervised set is FRESH only after a successful read, for 60 s. When
//     it was never read, or its refresh fails (any error, a missing table
//     included: migration 13 is applied before the backend that reads it), it
//     is stale: an account it doesn't list that is not a known adult may be a
//     supervised teen (a link ends when its teen turns 18), so it is refused
//     until a refresh succeeds (retried every 5 s); a known adult passes. A stale
//     set never turns into "nobody is supervised";
//   - an account the set lists keeps its limit while the set is stale;
//   - a supervised teen's usage can't be refreshed: a limit already known to be
//     reached today stays reached until its local reset; otherwise refused.
const EXEMPT = [
  (r, m) => r.startsWith("/parent-link"), (r) => r === "/usage/heartbeat", (r, m) => r === "/settings" && m === "GET",
  // Release 2.2.19 (owner item 19): Verse Settings' own read, as GET /settings (the page opens past the limit to read).
  (r, m) => r === "/verses/settings-root" && m === "GET",
  (r) => r.startsWith("/settings/blocks"), (r) => r.startsWith("/legal"), (r) => r.startsWith("/auth"), (r) => r.startsWith("/account"),
  (r) => r === "/logout", (r) => r === "/report", (r) => r === "/csrf", (r) => r === "/app/version-policy", (r) => r.startsWith("/takedown"),
];
const SUPERVISED_TTL_MS = 60_000, SUPERVISED_RETRY_MS = 5_000, USAGE_TTL_MS = 15_000;
let supervised = { at: 0, fresh: false, limits: new Map() };
const usageCache = new Map();
export function resetTimeLimitCache() { supervised = { at: 0, fresh: false, limits: new Map() }; usageCache.clear(); }
const note = (fields, message) => { try { (logger?.warn || logger?.error)?.call(logger, fields, message); } catch { /* logging never decides */ } };
const reached = (value) => ({ ok: false, code: "parent_time_limit_reached", resetsAt: value.resetsAt, message: "You've reached today's time limit set by your linked parent." });
const unavailableLimit = () => ({ ok: false, code: "parent_time_limit_unavailable", message: "Rora couldn't check the time limit set by your linked parent. Try again shortly." });
/** The HTTP status of a refusal body: 423 for a reached limit, 503 when the limit can't be established. */
export function timeLimitStatus(body) { return body?.code === "parent_time_limit_reached" ? 423 : 503; }
// requireAuth sets viewerEligibility from the request's fresh account read.
const maybeSupervised = (req) => req?.viewerEligibility?.isAdult !== true;

/**
 * The refusal body for a supervised teen past today's limit, or when the
 * limit can't be established for an account that may be supervised; null to
 * go on. Never throws, and never refuses an exempt exit.
 */
export async function timeLimitRefusal(req, userId, opts = {}) {
  const route = String(req?.route?.path || req?.path || "");
  if (EXEMPT.some((test) => test(route, String(req?.method || "GET").toUpperCase()))) return null;
  try { return await check(req, userId, opts); }
  catch (err) {
    note({ code: err?.code, context: "parentTimeLimit" }, "Time limit not established for this request");
    return maybeSupervised(req) ? unavailableLimit() : null;
  }
}
async function check(req, userId, { db = supabase, now = new Date() } = {}) {
  const id = Number(userId);
  const at = now.getTime();
  if (at - supervised.at > SUPERVISED_TTL_MS) {
    try {
      const { data, error } = await db.from("parent_link_controls").select("teen_user_id, daily_limit_minutes").gte("daily_limit_minutes", 15);
      if (error) throw error;
      supervised = { at, fresh: true, limits: new Map((data || []).map((r) => [Number(r.teen_user_id), Number(r.daily_limit_minutes)])) };
    } catch (err) {
      note({ code: err?.code, context: "parentTimeLimit.refresh" }, "Supervised time limits not refreshed; listed accounts keep their limit, others that may be supervised are refused until a refresh succeeds");
      supervised = { ...supervised, fresh: false, at: at - SUPERVISED_TTL_MS + SUPERVISED_RETRY_MS };
    }
  }
  if (!supervised.limits.has(id)) return supervised.fresh || !maybeSupervised(req) ? null : unavailableLimit();
  let status = usageCache.get(id);
  if (!status || at - status.at > USAGE_TTL_MS) {
    try { status = { at, value: await limitStatus(db, id, { now }) }; }
    catch (err) {
      note({ code: err?.code, context: "parentTimeLimit.usage" }, "Usage unreadable; a known reached limit stays, otherwise the request is refused");
      return status?.value?.reached && at < Date.parse(status.value.resetsAt) ? reached(status.value) : unavailableLimit();
    }
    usageCache.set(id, status);
  }
  return status.value.reached ? reached(status.value) : null;
}
