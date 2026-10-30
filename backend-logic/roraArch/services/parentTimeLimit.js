/**
 * PS-AGE-API-904: the daily time limit a linked parent set, enforced on the
 * teen's own authenticated requests (requireAuth). Deliberately small: it
 * imports only the database client and the logger, so requireAuth gains no
 * other dependency. The supervised set is cached for 60 s; usage for 15 s.
 */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);
const missingTable = (error) => ["42P01", "PGRST205"].includes(String(error?.code || ""));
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
// last set (first failure: none) and is logged. Exempt: the exits below.
const EXEMPT = [
  (r, m) => r.startsWith("/parent-link"), (r) => r === "/usage/heartbeat", (r, m) => r === "/settings" && m === "GET",
  (r) => r.startsWith("/settings/blocks"), (r) => r.startsWith("/legal"), (r) => r.startsWith("/auth"), (r) => r.startsWith("/account"),
  (r) => r === "/logout", (r) => r === "/report", (r) => r === "/csrf", (r) => r === "/app/version-policy", (r) => r.startsWith("/takedown"),
];
let supervised = { at: 0, limits: new Map() };
const usageCache = new Map();
export function resetTimeLimitCache() { supervised = { at: 0, limits: new Map() }; usageCache.clear(); }
const note = (fields, message) => { try { (logger?.warn || logger?.error)?.call(logger, fields, message); } catch { /* logging never decides */ } };
/**
 * The 423 body for a supervised teen past today's limit, or null. Never
 * throws: an unexpected failure applies no limit to this request (logged), so
 * the limit can never lock anyone out of authentication or the exits.
 */
export async function timeLimitRefusal(req, userId, opts = {}) {
  try { return await check(req, userId, opts); }
  catch (err) { note({ code: err?.code, context: "parentTimeLimit" }, "Time limit not applied to this request"); return null; }
}
async function check(req, userId, { db = supabase, now = new Date() } = {}) {
  if (now.getTime() - supervised.at > 60_000) {
    try {
      const { data, error } = await db.from("parent_link_controls").select("teen_user_id, daily_limit_minutes").gte("daily_limit_minutes", 15);
      if (error) throw error;
      supervised = { at: now.getTime(), limits: new Map((data || []).map((r) => [Number(r.teen_user_id), Number(r.daily_limit_minutes)])) };
    } catch (err) {
      if (!missingTable(err)) note({ code: err?.code, context: "parentTimeLimit.refresh" }, "Supervised time limits not refreshed; the last set applies");
      supervised = { ...supervised, at: now.getTime() };
    }
  }
  if (!supervised.limits.has(Number(userId))) return null;
  const route = String(req.route?.path || req.path || "");
  if (EXEMPT.some((test) => test(route, String(req.method || "GET").toUpperCase()))) return null;
  let status = usageCache.get(Number(userId));
  if (!status || now.getTime() - status.at > 15_000) {
    try { status = { at: now.getTime(), value: await limitStatus(db, userId, { now }) }; }
    catch (err) { note({ code: err?.code, context: "parentTimeLimit.usage" }, "Usage unreadable; the limit is not applied to this request"); return null; }
    usageCache.set(Number(userId), status);
  }
  return status.value.reached ? { ok: false, code: "parent_time_limit_reached", resetsAt: status.value.resetsAt, message: "You've reached today's time limit set by your linked parent." } : null;
}

