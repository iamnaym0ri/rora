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
 * The settings a linked parent controls (owner decision 30 Oct: a verified
 * parent may LOOSEN Rora's own 16-17 defaults as well as tighten them).
 * Each path: every value an adult account can choose (never more), its
 * strictness rank (higher = more private) and the 16-17 default
 * (agePrivacyDefaults.js, else the schema default). A value looser than the
 * default is restored to it when the link ends, for any reason (migration
 * 13's close trigger, restore_on_end).
 */
export const CONTROLS = Object.freeze({
  "privacy.profileVisibility": { values: ["public", "friends", "private"], rank: { public: 0, friends: 1, private: 2 }, minorDefault: "friends" },
  "privacy.friendRequestPolicy": { values: ["everyone", "friends_of_friends", "none"], rank: { everyone: 0, friends_of_friends: 1, none: 2 }, minorDefault: "friends_of_friends" },
  "privacy.directMessagePolicy": { values: ["everyone", "friends", "none"], rank: { everyone: 0, friends: 1, none: 2 }, minorDefault: "friends" },
  "privacy.showOnlineStatus": { values: [true, false], rank: { true: 0, false: 1 }, minorDefault: true },
  "privacy.verseActivityVisibility": { values: ["public", "friends", "self"], rank: { public: 0, friends: 1, self: 2 }, minorDefault: "friends" },
  "privacy.friendsActivityVisibility": { values: ["public", "friends", "self"], rank: { public: 0, friends: 1, self: 2 }, minorDefault: "self" },
  // The personalised feed and learning (owner 16-7): off for 16-17 unless the parent turns them on.
  "verseSystem.data.allowPersonalization": { values: [true, false], rank: { true: 0, false: 1 }, minorDefault: false },
  "verseSystem.data.allowTasteLearning": { values: [true, false], rank: { true: 0, false: 1 }, minorDefault: false },
  "verseSystem.data.allowCooccurrenceLearning": { values: [true, false], rank: { true: 0, false: 1 }, minorDefault: false },
  // Rora's server-side 16-17 rules that are not settings (owner 16-6, 16-9): read by the minor-mode
  // consumers (PS-SAFE-API-014). Not written to the settings document; they end with the controls.
  "minorMode.dmsFromFollowedOnly": { values: [true, false], rank: { false: 0, true: 1 }, minorDefault: true, rule: true },
  "minorMode.adultDiscovery": { values: [true, false], rank: { true: 0, false: 1 }, minorDefault: false, rule: true },
});
/** What no parent can change: SCOPE §509.052 duties and other laws Rora keeps for every 16-17 account. */
export const LOCKED_BY_LAW = Object.freeze([
  { item: "push quiet hours (overnight and school hours)", reason: "California SB 976 and New York SAFE for Kids: kept for every 16-17 account" },
  { item: "no purchases or payments", reason: "Rora offers none (SCOPE §509.052)" },
  { item: "no advertising", reason: "Rora shows none (SCOPE §509.052)" },
  { item: "no precise location", reason: "Rora collects none (SCOPE §509.052)" },
  { item: "no sale or sharing of personal data", reason: "never, beyond the named processors (SCOPE §509.052)" },
]);
const looser = (path, value) => { const c = CONTROLS[path]; return c.rank[String(value)] < c.rank[String(c.minorDefault)]; };
const pathOf = (path) => path.split(".");
function readPath(doc, path) { return pathOf(path).reduce((v, k) => (v && typeof v === "object" ? v[k] : undefined), doc); }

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

/** The teen's settings document as the app reads it: the 16-17 defaults under what is stored. */
async function teenSettings(db, teenId) {
  const { data, error } = await db.from("rora_main_settings").select("settings").eq("user_id", Number(teenId)).maybeSingle();
  if (error && !missingTable(error)) throw unavailable(error);
  const stored = oneRow(data)?.settings || {};
  const defaults = buildDefaults({ is_minor: true });
  return { privacy: { ...(defaults.privacy || {}), ...(stored.privacy || {}) },
    verseSystem: { ...(defaults.verseSystem || {}), ...(stored.verseSystem || {}), data: { ...(defaults.verseSystem?.data || {}), ...(stored.verseSystem?.data || {}) } } };
}

function shapeControls(row, settings) {
  const locks = row?.settings_locks || {};
  const controls = Object.fromEntries(Object.entries(CONTROLS).map(([path, c]) => {
    const lockedTo = Object.prototype.hasOwnProperty.call(locks, path) ? locks[path] : null;
    const effective = c.rule ? (lockedTo ?? c.minorDefault) : (readPath(settings, path) ?? c.minorDefault);
    return [path, { effective, lockedTo, allowed: [...c.values], minorDefault: c.minorDefault, loosened: lockedTo !== null && looser(path, lockedTo), kind: c.rule ? "minor_mode_rule" : "setting" }];
  }));
  return { revision: row ? Number(row.revision) : 0, controls, dailyLimitMinutes: row?.daily_limit_minutes ?? null, purchases: PURCHASES,
    lockedByLaw: LOCKED_BY_LAW, defaults: SECTION_509_052, restoreOnEnd: Array.isArray(row?.restore_on_end) ? row.restore_on_end : [], updatedAt: row?.updated_at ?? null };
}

// ── Controls ───────────────────────────────────────────────────────────────

/** GET /parent-link/links/:linkId/controls — the teen and the parent read the same view. */
export async function readControls({ userId, linkId }, { db = supabase } = {}) {
  const link = await activeLink(db, linkId, userId);
  const row = await controlsRow(db, link.id);
  return { ok: true, role: link.role, controls: shapeControls(row, await teenSettings(db, link.teen_user_id)) };
}

/**
 * Validate a controls body against the current controls: the next set
 * (flat paths), the next limit, which paths change, and restore_on_end (each
 * value looser than the 16-17 default, with that default).
 */
export function nextControls(current, body) {
  const locks = { ...(current?.settings_locks || {}) };
  const sent = body?.controls;
  if (sent != null && (typeof sent !== "object" || Array.isArray(sent))) throw fail(400, "invalid_parent_link_request");
  const changed = [];
  for (const [path, value] of Object.entries(sent || {})) {
    const c = CONTROLS[path];
    if (!c) throw fail(422, "control_not_allowed", { key: path });
    if (value === null) { if (path in locks) { delete locks[path]; changed.push(path); } continue; }
    if (!c.values.includes(value)) throw fail(422, "control_not_allowed", { key: path, allowed: [...c.values] });
    if (locks[path] !== value) { locks[path] = value; changed.push(path); }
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
  const restore = Object.entries(locks).filter(([path, value]) => !CONTROLS[path].rule && looser(path, value))
    .map(([path]) => ({ path: pathOf(path), value: CONTROLS[path].minorDefault }));
  const loosened = Object.entries(locks).filter(([path, value]) => looser(path, value)).map(([path]) => path);
  return { locks, limit, changed, restore, loosened };
}

/** Apply the parent's setting values to the teen's settings document (minor-mode rules are not settings). */
async function applyLocksToSettings(teenId, locks) {
  const entries = Object.entries(locks).filter(([path]) => !CONTROLS[path]?.rule);
  if (!entries.length) return;
  await settingsModel.updateSettingsDocument(teenId, (settings) => {
    const next = JSON.parse(JSON.stringify(settings || {}));
    let moved = false;
    for (const [path, value] of entries) {
      const keys = pathOf(path);
      let node = next;
      for (const k of keys.slice(0, -1)) { if (!node[k] || typeof node[k] !== "object") node[k] = {}; node = node[k]; }
      if (node[keys.at(-1)] !== value) { node[keys.at(-1)] = value; moved = true; }
    }
    return moved ? next : null;
  });
}

/**
 * PUT /parent-link/links/:linkId/controls — the parent only. The controls
 * (with restore_on_end for every loosened value) and their operation record
 * are written FIRST, together (revision compare-and-set); then the values are
 * applied to the teen's settings. So no loosened setting can ever exist
 * without the record that restores it when the link ends. A failed apply
 * answers 503; a retry with the SAME Idempotency-Key answers the record and
 * applies the values again (idempotent). The teen's own save imposes them too.
 */
export async function writeControls(req, { db = supabase, applyLocks = applyLocksToSettings, notify = notifyParties } = {}) {
  const userId = Number(req.user?.id);
  const operationId = operationOf(req);
  const linkId = String(req.params?.linkId || "");
  const body = { revision: req.body?.revision, controls: req.body?.controls ?? null, confirm: req.body?.confirm,
    ...(req.body && Object.prototype.hasOwnProperty.call(req.body, "dailyLimitMinutes") ? { dailyLimitMinutes: req.body.dailyLimitMinutes } : {}) };
  const apply = async (row) => {
    if (!row) return;
    try { await applyLocks(Number(row.teen_user_id), row.settings_locks || {}); }
    catch (err) { throw unavailable(err); }
  };
  const replay = await recorded(db, userId, operationId, "controls", linkId, body);
  if (replay) {
    // The recorded answer holds the controls row as written: apply it again, then draw it.
    const row = replay.body.controls;
    const live = row ? await controlsRow(db, row.link_id) : null;
    if (live && Number(live.revision) === Number(row.revision)) await apply(live);
    return { status: replay.status, body: { ...replay.body, controls: shapeControls(row, row ? await teenSettings(db, row.teen_user_id) : {}) } };
  }
  needConfirm(body);
  if (!Number.isInteger(body.revision) || body.revision < 0) throw fail(400, "invalid_parent_link_request");
  const link = await activeLink(db, linkId, userId, { parentOnly: true });
  const current = await controlsRow(db, link.id);
  const currentRevision = current ? Number(current.revision) : 0;
  if (body.revision !== currentRevision) throw fail(409, "parent_controls_changed", { controls: shapeControls(current, await teenSettings(db, link.teen_user_id)) });
  const next = nextControls(current, body);
  const { data, error } = await db.rpc("parent_link_controls_v1", { p_actor: userId, p_operation: operationId, p_request_hash: fingerprint(userId, operationId, "controls", linkId, body),
    p_link: link.id, p_revision: body.revision, p_locks: next.locks, p_limit: next.limit, p_detail: { changed: next.changed, loosened: next.loosened }, p_restore: next.restore });
  if (error) throw unavailable(error);
  const out = Array.isArray(data) ? data[0] : data;
  if (out?.outcome === "conflict") throw fail(409, "idempotency_conflict");
  if (out?.outcome === "not_found") throw fail(404, "parent_link_not_found");
  if (out?.outcome === "not_active") throw fail(409, "parent_link_not_active");
  if (out?.outcome === "revision_conflict") throw fail(409, "parent_controls_changed", { controls: shapeControls(out.controls, await teenSettings(db, link.teen_user_id)) });
  if (out?.outcome !== "applied" && out?.outcome !== "replayed") throw unavailable(new Error("parent_link_controls_v1 answered nothing"));
  const written = out.answer?.controls ?? out.controls;
  await apply(written);
  if (out.outcome === "applied" && next.changed.length) await notify(db, link, "controls_changed");
  return { status: 200, body: { ok: true, operationId, controls: shapeControls(written, await teenSettings(db, link.teen_user_id)) } };
}

export { settingsLocksFor, lockRefusal, imposeLocks, minorModeRulesFor } from "./parentLockReads.js";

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
    { category: "settings", fields: await teenSettings(db, teenId) },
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
    const { PARENT_LINK_VERSION } = await import("./parentLinkService.js");
    return res.status(200).json({ ...body, version: PARENT_LINK_VERSION });
  } catch (err) {
    const { send } = await import("./parentLinkService.js");
    return send(res, err, "parentControls.download");
  }
}
