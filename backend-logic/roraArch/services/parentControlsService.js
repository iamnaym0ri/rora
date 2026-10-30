/**
 * PS-AGE-API-904 part 2: what a linked parent can do (Texas SCOPE §509.054
 * tools and §509.103 data rights; owner option A). Contract:
 * docs/reports/platform-sweep-2026-10/server/contracts/parent-link-contract.json
 * ("controls", "timeUse", "data"). Migration 13 holds the controls, the usage
 * days and the functions that change them; every change by the parent is
 * recorded with its operation in parent_link_events (status-first recovery).
 */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { buildDefaults } from "../contracts/mainSettingsSchema.js";
import * as settingsModel from "../models/settingsModel.js";
import { fail, unavailable, linkFor, operationOf, fingerprint, recorded, needConfirm, notifyParties, handler } from "./parentLinkService.js";
import { validZone, localDay, limitStatus, shiftDay } from "./parentTimeLimit.js";
export { timeLimitRefusal, resetTimeLimitCache } from "./parentTimeLimit.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);
const missingTable = (error) => ["42P01", "PGRST205"].includes(String(error?.code || ""));

/**
 * The privacy settings a parent may lock, and the values each may be locked
 * to: equal to or MORE private than the 16-17 defaults. A parent can never
 * loosen a protection (owner question open; contract default "no").
 */
export const LOCKABLE = Object.freeze({
  profileVisibility: Object.freeze(["friends", "private"]),
  friendRequestPolicy: Object.freeze(["friends_of_friends", "none"]),
  directMessagePolicy: Object.freeze(["friends", "none"]),
  showOnlineStatus: Object.freeze([false]),
  verseActivityVisibility: Object.freeze(["friends", "self"]),
  friendsActivityVisibility: Object.freeze(["friends", "self"]),
});
/** SCOPE §509.052 duties: none is a switch on Rora (nothing to turn on, for anyone). */
export const SECTION_509_052 = Object.freeze([
  { duty: "limit collection and use of personal data", rora: "always", alterable: false },
  { duty: "no purchases or financial transactions", rora: "none offered", alterable: false },
  { duty: "no sharing, disclosure or sale", rora: "never (named processors only)", alterable: false },
  { duty: "no precise geolocation", rora: "not collected", alterable: false },
  { duty: "no targeted advertising", rora: "no advertising", alterable: false },
]);
const PURCHASES = Object.freeze({ offered: false, restricted: true, explanation: "Rora has no purchases or payments." });
export const LIMIT_MINUTES = Object.freeze({ min: 15, max: 1440, step: 15 });

/** The active link this caller is a party to (role in `role`), or a 404/409. */
async function activeLink(db, linkId, userId, { parentOnly = false } = {}) {
  const row = await linkFor(db, linkId, userId);
  if (!row || (parentOnly && Number(row.parent_user_id) !== Number(userId))) throw fail(404, "parent_link_not_found");
  if (row.state !== "active") throw fail(409, "parent_link_not_active");
  return { ...row, role: Number(row.teen_user_id) === Number(userId) ? "teen" : "parent" };
}

async function controlsRow(db, linkId) {
  const { data, error } = await db.from("parent_link_controls").select("link_id, teen_user_id, settings_locks, daily_limit_minutes, revision, updated_at").eq("link_id", linkId).maybeSingle();
  if (error) throw unavailable(error);
  return oneRow(data);
}

async function teenPrivacy(db, teenId) {
  const { data, error } = await db.from("rora_main_settings").select("settings").eq("user_id", Number(teenId)).maybeSingle();
  if (error && !missingTable(error)) throw unavailable(error);
  const defaults = buildDefaults(null).privacy || {};
  return { ...defaults, ...(oneRow(data)?.settings?.privacy || {}) };
}

function shapeControls(row, privacy) {
  const locks = row?.settings_locks?.privacy || {};
  const settings = { privacy: Object.fromEntries(Object.entries(LOCKABLE).map(([key, allowed]) => [key,
    { effective: privacy[key] ?? null, lockedTo: Object.prototype.hasOwnProperty.call(locks, key) ? locks[key] : null, allowed: [...allowed] }])) };
  return { revision: row ? Number(row.revision) : 0, settings, dailyLimitMinutes: row?.daily_limit_minutes ?? null, purchases: PURCHASES,
    defaults: SECTION_509_052, updatedAt: row?.updated_at ?? null };
}

// ── Controls ───────────────────────────────────────────────────────────────

/** GET /parent-link/links/:linkId/controls — the teen and the parent read the same view. */
export async function readControls({ userId, linkId }, { db = supabase } = {}) {
  const link = await activeLink(db, linkId, userId);
  const row = await controlsRow(db, link.id);
  return { ok: true, role: link.role, controls: shapeControls(row, await teenPrivacy(db, link.teen_user_id)) };
}

/** Validate a controls body against the current locks: the next lock set, the next limit and which keys change. */
export function nextControls(current, body) {
  const locks = { ...(current?.settings_locks?.privacy || {}) };
  const privacy = body?.settings?.privacy;
  if (privacy != null && (typeof privacy !== "object" || Array.isArray(privacy))) throw fail(400, "invalid_parent_link_request");
  const changed = [];
  for (const [key, value] of Object.entries(privacy || {})) {
    if (!LOCKABLE[key]) throw fail(422, "control_not_allowed", { key });
    if (value === null) { if (key in locks) { delete locks[key]; changed.push(key); } continue; }
    if (!LOCKABLE[key].includes(value)) throw fail(422, "control_not_allowed", { key, allowed: [...LOCKABLE[key]] });
    if (locks[key] !== value) { locks[key] = value; changed.push(key); }
  }
  let limit = current?.daily_limit_minutes ?? null;
  if (body && Object.prototype.hasOwnProperty.call(body, "dailyLimitMinutes")) {
    const v = body.dailyLimitMinutes;
    if (v !== null && !(Number.isInteger(v) && v >= LIMIT_MINUTES.min && v <= LIMIT_MINUTES.max && v % LIMIT_MINUTES.step === 0)) {
      throw fail(422, "control_not_allowed", { key: "dailyLimitMinutes", allowed: LIMIT_MINUTES });
    }
    if (v !== limit) changed.push("dailyLimitMinutes");
    limit = v;
  }
  return { locks, limit, changed };
}

/** Apply locked values to the teen's settings (only ever toward more private). */
async function applyLocksToSettings(teenId, locks) {
  if (!Object.keys(locks).length) return;
  await settingsModel.updateSettingsDocument(teenId, (settings) => {
    const privacy = { ...(settings?.privacy || {}) };
    let moved = false;
    for (const [key, value] of Object.entries(locks)) if (privacy[key] !== value) { privacy[key] = value; moved = true; }
    return moved ? { ...(settings || {}), privacy } : null;
  });
}

/**
 * PUT /parent-link/links/:linkId/controls — the parent only. The locked
 * values are applied to the teen's settings FIRST (always toward more
 * private, so a failure after it can't loosen anything), then the controls and
 * their operation record are written together (revision compare-and-set).
 */
export async function writeControls(req, { db = supabase, applyLocks = applyLocksToSettings, notify = notifyParties } = {}) {
  const userId = Number(req.user?.id);
  const operationId = operationOf(req);
  const linkId = String(req.params?.linkId || "");
  const body = { revision: req.body?.revision, settings: req.body?.settings ?? null, confirm: req.body?.confirm,
    ...(req.body && Object.prototype.hasOwnProperty.call(req.body, "dailyLimitMinutes") ? { dailyLimitMinutes: req.body.dailyLimitMinutes } : {}) };
  const replay = await recorded(db, userId, operationId, "controls", linkId, body);
  if (replay) {
    // The recorded answer holds the controls row as written; drawn with the teen's current settings.
    const row = replay.body.controls;
    return { status: replay.status, body: { ...replay.body, controls: shapeControls(row, row ? await teenPrivacy(db, row.teen_user_id) : {}) } };
  }
  needConfirm(body);
  if (!Number.isInteger(body.revision) || body.revision < 0) throw fail(400, "invalid_parent_link_request");
  const link = await activeLink(db, linkId, userId, { parentOnly: true });
  const current = await controlsRow(db, link.id);
  const currentRevision = current ? Number(current.revision) : 0;
  if (body.revision !== currentRevision) throw fail(409, "parent_controls_changed", { controls: shapeControls(current, await teenPrivacy(db, link.teen_user_id)) });
  const next = nextControls(current, body);
  try { await applyLocks(Number(link.teen_user_id), next.locks); }
  catch (err) { throw unavailable(err); }
  const { data, error } = await db.rpc("parent_link_controls_v1", { p_actor: userId, p_operation: operationId, p_request_hash: fingerprint(userId, operationId, "controls", linkId, body),
    p_link: link.id, p_revision: body.revision, p_locks: { privacy: next.locks }, p_limit: next.limit, p_detail: { changed: next.changed } });
  if (error) throw unavailable(error);
  const out = Array.isArray(data) ? data[0] : data;
  if (out?.outcome === "conflict") throw fail(409, "idempotency_conflict");
  if (out?.outcome === "not_found") throw fail(404, "parent_link_not_found");
  if (out?.outcome === "not_active") throw fail(409, "parent_link_not_active");
  if (out?.outcome === "revision_conflict") throw fail(409, "parent_controls_changed", { controls: shapeControls(out.controls, await teenPrivacy(db, link.teen_user_id)) });
  if (out?.outcome !== "applied" && out?.outcome !== "replayed") throw unavailable(new Error("parent_link_controls_v1 answered nothing"));
  if (out.outcome === "applied" && next.changed.length) await notify(db, link, "controls_changed");
  return { status: 200, body: { ok: true, operationId, controls: shapeControls(out.answer?.controls ?? out.controls, await teenPrivacy(db, link.teen_user_id)) } };
}

export { privacyLocksFor, lockRefusal } from "./parentLockReads.js";

// ── Time use ───────────────────────────────────────────────────────────────

/** POST /rora/main/usage/heartbeat {sessionId, timeZone}: recorded only while the caller is a linked teen. */
export async function heartbeat(req, { db = supabase, now = new Date() } = {}) {
  const userId = Number(req.user?.id);
  const sessionId = String(req.body?.sessionId || "");
  if (!UUID.test(sessionId)) throw fail(400, "invalid_heartbeat");
  const zone = validZone(req.body?.timeZone);
  const { data, error } = await db.rpc("record_usage_beat_v1", { p_user: userId, p_session: sessionId.toLowerCase(), p_zone: zone || "UTC" });
  if (error) throw unavailable(error);
  const out = Array.isArray(data) ? data[0] : data;
  if (!out?.recorded) return { ok: true, recorded: false, limit: null };
  const { timeZone: _z, ...limit } = await limitStatus(db, userId, { now });
  return { ok: true, recorded: true, timeZoneKnown: Boolean(zone), limit };
}

/** GET /parent-link/links/:linkId/usage?days=1..30 — both sides; a day with no record is unknown (null), never 0. */
export async function readUsage({ userId, linkId, days = 7 }, { db = supabase, now = new Date() } = {}) {
  const link = await activeLink(db, linkId, userId);
  const count = Math.min(Math.max(Number.parseInt(days, 10) || 7, 1), 30);
  const { data, error } = await db.from("account_usage_days").select("usage_day, seconds, gap, time_zone").eq("user_id", Number(link.teen_user_id))
    .order("usage_day", { ascending: false }).limit(31);
  if (error) throw unavailable(error);
  const rows = data || [];
  const zone = validZone(rows[0]?.time_zone) || "UTC";
  const byDay = new Map(rows.map((r) => [String(r.usage_day), r]));
  const today = localDay(zone, now);
  const list = [];
  for (let i = 0; i < count; i++) {
    const day = shiftDay(today, -i);
    const row = byDay.get(day);
    list.push({ day, seconds: row ? Number(row.seconds) : null, complete: Boolean(row) && day !== today && !row.gap });
  }
  const { timeZone: _z, ...limit } = await limitStatus(db, link.teen_user_id, { now });
  return { ok: true, timeZone: zone, timeZoneKnown: Boolean(validZone(rows[0]?.time_zone)), days: list, limit };
}

// ── Data (§509.103) ────────────────────────────────────────────────────────

async function count(db, table, column, userId) {
  const { count: n, error } = await db.from(table).select("id", { count: "exact", head: true }).eq(column, Number(userId));
  if (error) { if (missingTable(error)) return null; throw unavailable(error); }
  return n ?? 0;
}

/** The teen's personal data the parent may review: identity, profile, settings, age records, usage; content as counts only. */
async function teenData(db, teenId) {
  const [{ data: account, error: e1 }, { data: profile, error: e2 }, { data: signals, error: e3 }, { data: usage, error: e4 }] = await Promise.all([
    db.from("rora").select("username, name, email, created_at, birth_date, age_band").eq("id", Number(teenId)).maybeSingle(),
    db.from("user_profiles").select("bio, profile_picture, banner_picture, background_image").eq("user_id", Number(teenId)).maybeSingle(),
    db.from("account_age_signals").select("platform, source, status, lower_bound, upper_bound, observed_at").eq("user_id", Number(teenId)),
    db.from("account_usage_days").select("usage_day, seconds").eq("user_id", Number(teenId)).order("usage_day", { ascending: false }).limit(31),
  ]);
  for (const e of [e1, e2, e4]) if (e) throw unavailable(e);
  if (e3 && !missingTable(e3)) throw unavailable(e3);
  const a = oneRow(account) || {}, p = oneRow(profile) || {};
  return [
    { category: "account", fields: { username: a.username ?? null, email: a.email ?? null, createdAt: a.created_at ?? null,
      birthday: a.birth_date ?? (a.age_band ? `stored sealed (age band ${a.age_band})` : null) } },
    { category: "profile", fields: { displayName: a.name ?? null, bio: p.bio ?? null, avatar: p.profile_picture ?? null, banner: p.banner_picture ?? null, background: p.background_image ?? null } },
    { category: "settings", fields: { privacy: await teenPrivacy(db, teenId) } },
    { category: "age records", fields: { signals: (signals || []).map((s) => ({ platform: s.platform, source: s.source, status: s.status, lowerBound: s.lower_bound, upperBound: s.upper_bound, observedAt: s.observed_at })) } },
    { category: "usage days", fields: { days: (usage || []).map((u) => ({ day: String(u.usage_day), seconds: Number(u.seconds) })) } },
    { category: "content counts", fields: { posts: await count(db, "rora_posts", "user_id", teenId), comments: await count(db, "rora_comments", "user_id", teenId),
      messagesSent: await count(db, "main_messages", "sender_id", teenId), note: "Counts only: the content of posts, comments and messages is not shown." } },
  ];
}
async function record(db, userId, linkId, kind, extra = {}) {
  const { data, error } = await db.rpc("parent_link_record_v1", { p_actor: userId, p_link: linkId, p_kind: kind, p_operation: extra.operationId ?? null,
    p_request_hash: extra.requestHash ?? null, p_answer: extra.answer ?? null, p_detail: extra.detail ?? {} });
  if (error) throw unavailable(error);
  const out = Array.isArray(data) ? data[0] : data;
  if (out?.outcome === "not_found") throw fail(404, "parent_link_not_found");
  if (out?.outcome === "not_active") throw fail(409, "parent_link_not_active");
  if (out?.outcome === "conflict") throw fail(409, "idempotency_conflict");
  return out;
}

/** GET /parent-link/links/:linkId/data (and /data/download): the parent only; each read is logged for both sides. */
export async function reviewData({ userId, linkId }, { db = supabase, kind = "data_reviewed", now = new Date() } = {}) {
  const link = await activeLink(db, linkId, userId, { parentOnly: true });
  const categories = await teenData(db, link.teen_user_id);
  await record(db, Number(userId), link.id, kind, { detail: { categories: categories.map((c) => c.category) } });
  return { ok: true, linkId: link.id, teenUserId: Number(link.teen_user_id), categories, generatedAt: now.toISOString() };
}

const SCOPES = Object.freeze(["profile_text", "avatar", "usage"]);
/**
 * POST /parent-link/links/:linkId/data/delete {scopes, confirm} — the parent
 * only. Deletes exactly the named scopes (idempotent), then records the
 * operation with what was done; never deletes the account, never touches
 * child-safety evidence (a separate store under its own legal hold).
 */
export async function deleteData(req, { db = supabase, notify = notifyParties } = {}) {
  const userId = Number(req.user?.id);
  const operationId = operationOf(req);
  const linkId = String(req.params?.linkId || "");
  const scopes = Array.isArray(req.body?.scopes) ? [...new Set(req.body.scopes.map(String))].sort() : null;
  const body = { scopes, confirm: req.body?.confirm };
  const replay = await recorded(db, userId, operationId, "data_delete", linkId, body);
  if (replay) return replay;
  needConfirm(body);
  if (!scopes || !scopes.length || scopes.some((s) => !SCOPES.includes(s))) throw fail(400, "invalid_parent_link_request", { allowed: [...SCOPES] });
  const link = await activeLink(db, linkId, userId, { parentOnly: true });
  const teenId = Number(link.teen_user_id);
  const deleted = [];
  if (scopes.includes("profile_text")) {
    const { data: acct, error } = await db.from("rora").select("username").eq("id", teenId).maybeSingle();
    if (error) throw unavailable(error);
    const { error: nameError } = await db.from("rora").update({ name: oneRow(acct)?.username ?? null }).eq("id", teenId);
    const { error: bioError } = await db.from("user_profiles").update({ bio: null }).eq("user_id", teenId);
    if (nameError || bioError) throw unavailable(nameError || bioError);
    deleted.push("profile_text");
  }
  if (scopes.includes("avatar")) {
    const { error } = await db.from("user_profiles").update({ profile_picture: null }).eq("user_id", teenId);
    if (error) throw unavailable(error);
    deleted.push("avatar");
  }
  if (scopes.includes("usage")) {
    const { data, error } = await db.rpc("parent_link_delete_usage_v1", { p_actor: userId, p_link: link.id });
    if (error) throw unavailable(error);
    if ((Array.isArray(data) ? data[0] : data) === false) throw fail(409, "parent_link_not_active");
    deleted.push("usage");
  }
  const answer = { deleted, notDeleted: [] };
  const out = await record(db, userId, link.id, "data_deleted", { operationId, requestHash: fingerprint(userId, operationId, "data_delete", linkId, body), answer, detail: { scopes: deleted } });
  if (out.outcome === "applied") await notify(db, link, "data_deleted");
  return { status: 200, body: { ok: true, operationId, ...(out.answer || answer) } };
}

// ── Route handlers ─────────────────────────────────────────────────────────

export const controlsReadHandler = handler(async (req) => ({ status: 200, body: await readControls({ userId: req.user?.id, linkId: req.params.linkId }) }), "parentControls.read");
export const controlsWriteHandler = handler((req) => writeControls(req), "parentControls.write");
export const usageReadHandler = handler(async (req) => ({ status: 200, body: await readUsage({ userId: req.user?.id, linkId: req.params.linkId, days: req.query?.days }) }), "parentControls.usage");
export const heartbeatHandler = handler(async (req) => ({ status: 200, body: await heartbeat(req) }), "parentControls.heartbeat");
export const dataReadHandler = handler(async (req) => ({ status: 200, body: await reviewData({ userId: req.user?.id, linkId: req.params.linkId }) }), "parentControls.data");
export const dataDeleteHandler = handler((req) => deleteData(req), "parentControls.dataDelete");
export async function dataDownloadHandler(req, res) {
  try {
    const body = await reviewData({ userId: req.user?.id, linkId: req.params.linkId }, { kind: "data_downloaded" });
    res.set("Content-Disposition", `attachment; filename="rora-teen-data-${body.generatedAt.slice(0, 10)}.json"`);
    res.set("Cache-Control", "no-store");
    return res.status(200).json(body);
  } catch (err) {
    const { send } = await import("./parentLinkService.js");
    return send(res, err, "parentControls.download");
  }
}
