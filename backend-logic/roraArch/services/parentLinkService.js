/**
 * PS-AGE-API-904: the parent link (Texas SCOPE Act ch. 509 verified-parent
 * tools; owner option A, 30 Oct 2026: a mutual-consent adult account link).
 * Contract: docs/reports/platform-sweep-2026-10/server/contracts/parent-link-contract.json.
 *
 * A known minor (effective band 16_17) in a parentLinkRegions state invites a
 * parent's account by exact username (confirmation 1); the parent, an adult
 * account by birthday AND every store signal (lowest-age rule), accepts
 * (confirmation 2). Either side can end it; the other side is told. Every
 * change goes through parent_link_apply_v1 (migration 12), which applies it
 * and records its operation (account, Idempotency-Key, keyed fingerprint,
 * answer) in one transaction, so a lost answer is recovered status-first and
 * never applied twice.
 */
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { verifierDigest, parseVerifier, constantTimeEqual } from "../../shared/protectedData.js";
import { readEffectiveAgeStatus } from "./accountAgeSignalService.js";
import { AGE_BANDS } from "../contracts/storeAgeSignal.js";
import { signupRegions, visitorUsState } from "../contracts/signupRegions.js";

// The published contract version (contracts/parent-link-contract.json). Every
// answer a parent-link handler produces carries it, success or refusal (android
// #1366); the shared middleware refusals before the handlers (authentication,
// CSRF, rate limit) keep their own shapes (iMac #1379).
export const PARENT_LINK_VERSION = "parent-link-2026-10-30.5";
export const MAX_ACTIVE_LINKS_PER_PARENT = 5;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME = /^[^\s]{1,40}$/;
const OPEN = ["invited", "active"];
const LINK_COLUMNS = "id, teen_user_id, parent_user_id, parent_username_typed, state, invite_region, teen_confirmed_at, invite_expires_at, parent_confirmed_at, closed_at, closed_by, close_reason, revision";

export const fail = (status, code, extra = {}) => Object.assign(new Error(code), { status, code, ...extra });
export const unavailable = (cause) => fail(503, "parent_link_unavailable", { cause });
const oneRow = (data) => (data && typeof data === "object" && !Array.isArray(data) ? data : null);

/** The states SCOPE applies in (data: signupRegions.json parentLinkRegions). */
export function parentLinkRegions(regions = signupRegions) {
  return new Set(Array.isArray(regions.parentLinkRegions) ? regions.parentLinkRegions : []);
}

/** The visitor's US state as US-XX: the Cloudflare header, else the declared one (the 901 fallback); null when unknown. */
export function linkRegion(req, declared = null) {
  const country = String(req?.headers?.["cf-ipcountry"] || "").trim().toUpperCase();
  if (country && country !== "US") return { region: null, outside: true };
  const header = visitorUsState(req);
  const typed = typeof declared === "string" && /^[A-Za-z]{2}$/.test(declared.trim()) ? declared.trim().toUpperCase() : null;
  const state = header || typed;
  return { region: state ? `US-${state}` : null, outside: false };
}

// ── Standing (the other account's, as requireAuth would decide its own) ──────

async function standing(db, userId) {
  const [{ data: banRows, error: banError }, { data: lifecycle, error: lifecycleError }] = await Promise.all([
    db.from("moderation_subject_state").select("visibility_state, metadata").eq("subject_type", "user_profile").eq("subject_id", String(userId))
      .order("updated_at", { ascending: false }).limit(1),
    db.from("account_deletion_requests").select("status").eq("cleanup_user_id", userId).in("status", ["pending", "purging"]).maybeSingle(),
  ]);
  if (banError || lifecycleError) throw unavailable(banError || lifecycleError);
  const ban = Array.isArray(banRows) ? banRows[0] : banRows;
  const banned = Boolean(ban && ban.visibility_state === "removed"
    && !(ban.metadata?.ban_type === "suspension" && ban.metadata?.suspended_until && Date.parse(ban.metadata.suspended_until) <= Date.now()));
  return { banned, pendingDeletion: Boolean(oneRow(lifecycle)) };
}

async function blockedEitherWay(db, a, b) {
  const pair = [Number(a), Number(b)];
  const { data, error } = await db.from("user_blocks").select("user_id, blocked_user_id").eq("kind", "block").in("user_id", pair).in("blocked_user_id", pair);
  if (error) throw unavailable(error);
  return (data || []).some((r) => Number(r.user_id) !== Number(r.blocked_user_id));
}

/** Whether this account may be a linked teen now (a known minor in good standing). */
export async function teenStatus(userId, { db = supabase, readStatus = readEffectiveAgeStatus } = {}) {
  let status;
  try { status = await readStatus(userId, { db }); } catch (err) { throw unavailable(err); }
  const reasons = [];
  if (status.band !== AGE_BANDS.MINOR) reasons.push("not_known_minor");
  else if (status.restricted || status.held) reasons.push("account_restricted");
  return { knownMinor: status.band === AGE_BANDS.MINOR, eligible: reasons.length === 0, reasons };
}

/** Whether this account may be a parent now: adult by birthday and every store signal, in good standing. */
export async function parentEligible(userId, { db = supabase, readStatus = readEffectiveAgeStatus } = {}) {
  let status;
  try { status = await readStatus(userId, { db }); } catch (err) { if (err?.code === "account_not_found") return false; throw unavailable(err); }
  if (status.band !== AGE_BANDS.ADULT || status.verificationRequired || status.restricted || status.held) return false;
  const s = await standing(db, userId);
  return !s.banned && !s.pendingDeletion;
}

// ── Shapes ─────────────────────────────────────────────────────────────────

async function profiles(db, ids) {
  const unique = [...new Set(ids.filter((id) => id != null).map(Number))];
  if (!unique.length) return new Map();
  const { data, error } = await db.from("rora").select("id, username, name, pfp").in("id", unique);
  if (error) throw unavailable(error);
  return new Map((data || []).map((r) => [Number(r.id), { userId: Number(r.id), username: r.username ?? null, displayName: r.name ?? null, pfp: r.pfp ?? null }]));
}

/** One link row as the contract's Invitation (before acceptance) or Link, for the caller's side. */
function shape(row, people, callerId) {
  const teen = people.get(Number(row.teen_user_id)) || { userId: Number(row.teen_user_id), username: null, displayName: null, pfp: null };
  const accepted = row.parent_confirmed_at != null;
  const role = Number(row.teen_user_id) === Number(callerId) ? "teen" : "parent";
  if (!accepted) {
    return { invitationId: row.id, state: row.state, role, teen, parent: { username: row.parent_username_typed },
      sentAt: row.teen_confirmed_at, expiresAt: row.invite_expires_at, closedAt: row.closed_at ?? null, closeReason: row.close_reason ?? null, revision: row.revision };
  }
  const parent = people.get(Number(row.parent_user_id)) || { userId: Number(row.parent_user_id), username: null, displayName: null, pfp: null };
  return { linkId: row.id, state: row.state, role, teen, parent, teenConfirmedAt: row.teen_confirmed_at, parentConfirmedAt: row.parent_confirmed_at,
    endedAt: row.state === "ended" ? row.closed_at : null, endedBy: row.state === "ended" ? row.closed_by : null,
    endReason: row.state === "ended" ? row.close_reason : null, revision: row.revision };
}
async function shapeRows(db, rows, callerId) {
  const people = await profiles(db, rows.flatMap((r) => [r.teen_user_id, r.parent_user_id]));
  return rows.map((r) => shape(r, people, callerId));
}

// ── Reads ──────────────────────────────────────────────────────────────────

/** GET /rora/main/parent-link: the caller's open invitation and link as teen, and as parent. */
export async function readParentLink(req, { db = supabase, readStatus = readEffectiveAgeStatus, regions = signupRegions } = {}) {
  const userId = Number(req.user?.id);
  const teen = await teenStatus(userId, { db, readStatus });
  const asParent = await parentEligible(userId, { db, readStatus });
  const [{ data: asTeenRows, error: teenError }, { data: asParentRows, error: parentError }] = await Promise.all([
    db.from("parent_links").select(LINK_COLUMNS).in("state", OPEN).eq("teen_user_id", userId),
    db.from("parent_links").select(LINK_COLUMNS).in("state", OPEN).eq("parent_user_id", userId),
  ]);
  if (teenError || parentError) throw unavailable(teenError || parentError);
  const rows = [...(asTeenRows || []), ...(asParentRows || [])];
  const mine = rows.filter((r) => Number(r.teen_user_id) === userId);
  const theirs = rows.filter((r) => Number(r.parent_user_id) === userId);
  const shaped = await shapeRows(db, [...mine, ...theirs], userId);
  const byId = new Map(shaped.map((s) => [s.invitationId || s.linkId, s]));
  let asTeen = null;
  if (teen.knownMinor) {
    const open = mine[0] || null;
    const reasons = [...teen.reasons];
    const { region, outside } = linkRegion(req, req.query?.region ?? null);
    if (open) reasons.push("link_open");
    else if (outside || (region && !parentLinkRegions(regions).has(region))) reasons.push("region_not_supported");
    else if (!region) reasons.push("region_required");
    asTeen = { eligibility: { canInvite: reasons.length === 0, reasons, region },
      invitation: open && open.state === "invited" ? byId.get(open.id) : null, link: open && open.state === "active" ? byId.get(open.id) : null };
  }
  return { ok: true, version: PARENT_LINK_VERSION, asTeen,
    asParent: asParent ? { invitations: theirs.filter((r) => r.state === "invited").map((r) => byId.get(r.id)),
      links: theirs.filter((r) => r.state === "active").map((r) => byId.get(r.id)),
      capacity: { max: MAX_ACTIVE_LINKS_PER_PARENT, active: theirs.filter((r) => r.state === "active").length } } : null };
}

/**
 * GET /rora/main/parent-link/operations/:operationId — the caller's operation:
 * the recorded answer, null when there is none, or 409 while a change under
 * that id is still running (parent_link_operation_v1 tries that operation's
 * lock, which every parent-link change holds until its transaction ends). So
 * null means nothing was changed under that id (iMac #1377 R2).
 */
export async function readOperation({ userId, operationId }, { db = supabase } = {}) {
  if (!UUID.test(String(operationId || ""))) throw fail(400, "invalid_parent_link_request");
  const { data, error } = await db.rpc("parent_link_operation_v1", { p_actor: Number(userId), p_operation: String(operationId).toLowerCase() });
  if (error) throw unavailable(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.state === "in_progress") throw fail(409, "parent_link_operation_in_progress", { message: "This change is still running. Check again shortly." });
  if (row?.state === "absent") return null;
  if (row?.state !== "recorded") throw unavailable(new Error("parent_link_operation_v1 answered nothing"));
  const id = String(operationId).toLowerCase();
  // `result` is the original answer body, exactly as a same-key retry answers it
  // (recorded(): ok, operationId and the item), as the contract says (#1366).
  return { operationId: id, kind: OPERATION_KIND[row.kind] || row.kind, status: row.answer_status,
    result: { ok: true, operationId: id, ...(await answerBody(db, row.answer, userId)) }, at: row.created_at };
}
const OPERATION_KIND = { invited: "invite", cancelled: "cancel", accepted: "accept", declined: "decline", ended: "end" };

// #238 (android #1383): the event log pages on a keyset cursor over (created_at, id),
// newest first. Events written in one transaction share now(), so a timestamp-only
// cursor skipped the rest of a tie group at a page boundary. The cursor is opaque
// (base64url of {v:1,t,i}): the last event's instant and id. Each read advances by
// the rows it actually returned (a row cap below the page never ends it early), and
// nextCursor is set only when a probe finds an older event.
const EVENT_TIME = /^\d{4}-\d{2}-\d{2}[T ][\d:.]+([Zz]|[+-]\d{2}(:?\d{2})?)?$/;
const encodeEventCursor = (e) => Buffer.from(JSON.stringify({ v: 1, t: String(e.created_at), i: String(e.id) }), "utf8").toString("base64url");
function decodeEventCursor(cursor) {
  let c = null;
  try { c = JSON.parse(Buffer.from(String(cursor), "base64url").toString("utf8")); } catch { c = null; }
  if (!c || c.v !== 1 || !EVENT_TIME.test(String(c.t ?? "")) || !UUID.test(String(c.i ?? ""))) throw fail(400, "invalid_parent_link_request");
  return { t: String(c.t), i: String(c.i) };
}

/** GET /rora/main/parent-link/links/:linkId/events — both sides of an active link; codes only. */
export async function readEvents({ userId, linkId, cursor = null, limit = 50 }, { db = supabase } = {}) {
  const row = await linkFor(db, linkId, userId);
  if (!row || row.state !== "active") throw fail(404, "parent_link_not_found");
  let at = cursor ? decodeEventCursor(cursor) : null;
  const size = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const base = () => db.from("parent_link_events").select("id, kind, actor_role, detail, created_at").eq("link_id", row.id);
  const read = async (query) => { const { data, error } = await query; if (error) throw unavailable(error); return data || []; };
  // Up to n events strictly after `at` in (created_at desc, id desc): the rest of its instant, then older instants.
  const after = async (n) => {
    if (!at) return read(base().order("created_at", { ascending: false }).order("id", { ascending: false }).limit(n));
    const ties = await read(base().eq("created_at", at.t).lt("id", at.i).order("id", { ascending: false }).limit(n));
    if (ties.length) return ties;
    return read(base().lt("created_at", at.t).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(n));
  };
  const page = [];
  while (page.length < size) {
    const got = await after(size - page.length);
    if (!got.length) break;
    page.push(...got);
    const last = got[got.length - 1];
    at = { t: String(last.created_at), i: String(last.id) };
  }
  const more = page.length === size && (await after(1)).length > 0;
  return { events: page.map((e) => ({ id: e.id, kind: e.kind, by: e.actor_role, at: e.created_at, detail: e.detail || {} })),
    nextCursor: more ? encodeEventCursor(page[page.length - 1]) : null };
}

/** The link if the caller is one of its two accounts; null otherwise (nobody else learns it exists). */
export async function linkFor(db, linkId, userId) {
  if (!UUID.test(String(linkId || ""))) return null;
  const { data, error } = await db.from("parent_links").select(LINK_COLUMNS).eq("id", linkId).maybeSingle();
  if (error) throw unavailable(error);
  const row = oneRow(data);
  return row && (Number(row.teen_user_id) === Number(userId) || Number(row.parent_user_id) === Number(userId)) ? row : null;
}

/** The recorded answer, decorated with the parties' current names (never changes the recorded state). */
async function answerBody(db, answer, userId) {
  const base = answer && typeof answer === "object" ? answer : {};
  if (!base.link) return base;
  const [shaped] = await shapeRows(db, [base.link], userId);
  const { link: _raw, ...rest } = base;
  return shaped.invitationId ? { ...rest, invitation: shaped } : { ...rest, link: shaped };
}

// ── Changes ────────────────────────────────────────────────────────────────

export function operationOf(req) {
  const key = String(req.get?.("Idempotency-Key") || req.headers?.["idempotency-key"] || "").trim();
  if (!UUID.test(key)) throw fail(400, "operation_id_required", { message: "Send an Idempotency-Key (a UUID) with every parent-link change." });
  return key.toLowerCase();
}
export function fingerprint(userId, operationId, kind, target, body) {
  return verifierDigest({ purpose: "parent-link", context: `${Number(userId)}:${operationId}`, secret: JSON.stringify({ kind, target: target ?? null, body }) });
}
function sameFingerprint(stored, userId, operationId, kind, target, body) {
  const kid = parseVerifier(stored)?.kid;
  return Boolean(kid) && constantTimeEqual(stored, verifierDigest({ purpose: "parent-link", context: `${Number(userId)}:${operationId}`, secret: JSON.stringify({ kind, target: target ?? null, body }), kid }));
}

async function apply(db, { actor, operationId, requestHash, kind, linkId = null, args = {}, answer = null }) {
  const { data, error } = await db.rpc("parent_link_apply_v1", { p_actor: actor, p_operation: operationId, p_request_hash: requestHash, p_kind: kind,
    p_link: linkId, p_args: args, p_answer: answer, p_max: MAX_ACTIVE_LINKS_PER_PARENT });
  if (error) throw unavailable(error);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.outcome) throw unavailable(new Error("parent_link_apply_v1 answered nothing"));
  return row;
}

/**
 * The operation already completed by this account under this id: the recorded
 * answer for the same request, 409 idempotency_conflict for a different one.
 * Checked first (status-first), then again by the function under its lock.
 */
export async function recorded(db, userId, operationId, kind, target, body) {
  const { data, error } = await db.from("parent_link_events").select("request_hash, answer_status, answer")
    .eq("actor_user_id", Number(userId)).eq("operation_id", operationId).maybeSingle();
  if (error) throw unavailable(error);
  const row = oneRow(data);
  if (!row) return null;
  if (!sameFingerprint(row.request_hash, userId, operationId, kind, target, body)) throw fail(409, "idempotency_conflict", { message: "This operation id was used for a different request." });
  return { status: row.answer_status, body: { ok: true, operationId, ...(await answerBody(db, row.answer, userId)) } };
}
async function settle(db, out, userId, operationId, kind) {
  if (out.outcome === "conflict") throw fail(409, "idempotency_conflict", { message: "This operation id was used for a different request." });
  if (out.outcome === "applied" || out.outcome === "replayed") return { status: out.answer_status, body: { ok: true, operationId, ...(await answerBody(db, out.answer, userId)) } };
  if (out.outcome === "not_found") throw fail(404, "parent_link_not_found");
  const [current] = out.link ? await shapeRows(db, [out.link], userId) : [null];
  const extra = current ? (current.invitationId ? { invitation: current } : { link: current }) : {};
  if (out.outcome === "invitation_open") throw fail(409, "invitation_open", extra);
  if (out.outcome === "capacity") throw fail(409, "parent_link_capacity", { max: MAX_ACTIVE_LINKS_PER_PARENT, ...extra });
  // A change against a state it no longer applies to: the current item, so the client can redraw.
  if (["expired", "eligibility_changed", "stale"].includes(out.outcome)) throw fail(409, kind === "end" ? "parent_link_not_active" : "invitation_unavailable", extra);
  throw unavailable(new Error(`unexpected outcome ${out.outcome}`));
}
export const needConfirm = (body) => { if (body?.confirm !== true) throw fail(400, "confirmation_required", { message: "Confirm this change (confirm: true)." }); };

/** POST /invitations — the teen's confirmation (1). */
export async function invite(req, { db = supabase, readStatus = readEffectiveAgeStatus, regions = signupRegions, notify = notifyParties } = {}) {
  const userId = Number(req.user?.id);
  const operationId = operationOf(req);
  const body = { parentUsername: typeof req.body?.parentUsername === "string" ? req.body.parentUsername.trim() : null, region: req.body?.region ?? null, confirm: req.body?.confirm };
  const replay = await recorded(db, userId, operationId, "invite", null, body);
  if (replay) return replay;
  needConfirm(body);
  if (!body.parentUsername || !USERNAME.test(body.parentUsername)) throw fail(400, "invalid_parent_link_request");
  const teen = await teenStatus(userId, { db, readStatus });
  if (!teen.knownMinor) throw fail(403, "not_known_minor");
  if (!teen.eligible) throw fail(403, "account_restricted");
  const { region, outside } = linkRegion(req, body.region);
  if (outside || (region && !parentLinkRegions(regions).has(region))) throw fail(422, "region_not_supported");
  if (!region) throw fail(422, "region_required", { message: "Choose your state to continue." });
  // Every parent-side reason answers the same (no account, age or status is revealed).
  const { data: found, error } = await db.from("rora").select("id").ilike("username", body.parentUsername.replace(/[\\%_]/g, (c) => `\\${c}`)).limit(2);
  if (error) throw unavailable(error);
  const candidate = (found || []).length === 1 ? Number(found[0].id) : null;
  const parentOk = candidate != null && candidate !== userId && (await parentEligible(candidate, { db, readStatus })) && !(await blockedEitherWay(db, userId, candidate));
  if (!parentOk) throw fail(422, "parent_unavailable", { message: "We can't send an invitation to that account." });
  const out = await apply(db, { actor: userId, operationId, requestHash: fingerprint(userId, operationId, "invite", null, body), kind: "invite",
    args: { parentUserId: candidate, parentUsernameTyped: body.parentUsername, region } });
  const result = await settle(db, out, userId, operationId, "invite");
  if (out.outcome === "applied") await notify(db, out.link, "invited");
  return result;
}

async function change(req, kind, idParam, { db = supabase, readStatus = readEffectiveAgeStatus, notify = notifyParties } = {}) {
  const userId = Number(req.user?.id);
  const operationId = operationOf(req);
  const target = String(req.params?.[idParam] || "");
  const body = { confirm: req.body?.confirm };
  const replay = await recorded(db, userId, operationId, kind, target, body);
  if (replay) return replay;
  needConfirm(body);
  if (!UUID.test(target)) throw fail(404, "parent_link_not_found");
  const args = {};
  if (kind === "accept") {
    const row = await linkFor(db, target, userId);
    if (!row || Number(row.parent_user_id) !== userId) throw fail(404, "parent_link_not_found");
    if (!(await parentEligible(userId, { db, readStatus }))) throw fail(403, "parent_not_eligible");
    // Confirmation 2 needs the teen to be eligible NOW too (a known minor in good standing, no block either way).
    const teenId = Number(row.teen_user_id);
    args.teenEligible = (await teenStatus(teenId, { db, readStatus })).eligible
      && !Object.values(await standing(db, teenId)).some(Boolean) && !(await blockedEitherWay(db, teenId, userId));
  }
  const out = await apply(db, { actor: userId, operationId, requestHash: fingerprint(userId, operationId, kind, target, body), kind, linkId: target, args });
  if (out.outcome === "eligibility_changed" || out.outcome === "expired") await notify(db, out.link, "expired");
  const result = await settle(db, out, userId, operationId, kind);
  if (out.outcome === "applied") await notify(db, out.link, { cancel: "cancelled", accept: "accepted", decline: "declined", end: "ended" }[kind]);
  return result;
}
export const cancelInvitation = (req, opts) => change(req, "cancel", "invitationId", opts);
export const acceptInvitation = (req, opts) => change(req, "accept", "invitationId", opts);
export const declineInvitation = (req, opts) => change(req, "decline", "invitationId", opts);
export const endLink = (req, opts) => change(req, "end", "linkId", opts);

// ── Notices (inbox platform_notice; existing type, no new vocabulary) ───────

const NOTICE = {
  invited: { to: "parent", kind: "parent_link_invited", message: "A teen invited you to link as their parent on Rora." },
  accepted: { to: "teen", kind: "parent_link_accepted", message: "Your parent accepted your link invitation." },
  declined: { to: "teen", kind: "parent_link_declined", message: "Your parent link invitation was declined." },
  cancelled: { to: "parent", kind: "parent_link_cancelled", message: "A parent link invitation to you was cancelled." },
  expired: { to: "teen", kind: "parent_link_expired", message: "Your parent link invitation expired." },
  ended: { to: "other", kind: "parent_link_ended", message: "A parent link on your account ended." },
  controls_changed: { to: "teen", kind: "parent_link_controls_changed", message: "Your linked parent changed your controls." },
  data_deleted: { to: "teen", kind: "parent_link_data_deleted", message: "Your linked parent deleted some of your account data." },
};

/** Tell the other side (both, for a system end). A notice that can't be written is logged; the link change stands. */
export async function notifyParties(db, link, event, { createEvent = null } = {}) {
  const spec = NOTICE[event];
  if (!spec || !link) return;
  const recipients = spec.to === "parent" ? [link.parent_user_id] : spec.to === "teen" ? [link.teen_user_id]
    : link.closed_by === "system" ? [link.teen_user_id, link.parent_user_id]
      : [link.closed_by === "teen" ? link.parent_user_id : link.teen_user_id];
  let create = createEvent;
  try { create ||= (await import("../models/inboxModel.js")).createInboxEvent; }
  catch (err) { logger.error({ code: err?.code, context: "parentLink.notify" }, "Parent-link notice unavailable"); return; }
  for (const recipient of recipients) {
    try {
      await create({ userId: Number(recipient), actorId: null, eventType: "platform_notice", status: "unread", message: spec.message,
        targetType: "parent_link", targetId: link.id, navTarget: { route: "parent_link", id: link.id },
        actorUsername: "Rora", actorDisplayName: "Rora", actorPfp: null,
        actionPayload: { kind: spec.kind, linkId: link.id, by: link.closed_by ?? (event === "invited" ? "teen" : ["accepted", "controls_changed", "data_deleted"].includes(event) ? "parent" : null), reason: link.close_reason ?? null },
        idempotencyKey: `parent_link_${link.id}_${event}_${recipient}`, bodyPreview: spec.message, focusTarget: null });
    } catch (err) {
      logger.error({ code: err?.code, context: "parentLink.notify", event }, "Parent-link notice not written");
    }
  }
}

// ── Maintenance (essential.parent_links) ───────────────────────────────────

/**
 * Invitations past their 7 days expire; an active link whose teen is no
 * longer a known minor, or whose parent is no longer an adult account in good
 * standing, ends (system). Each side is told. Any failure fails the run
 * (after trying the rest); no counts out.
 */
export async function runParentLinkMaintenance({ batch = 200 } = {}, { db = supabase, readStatus = readEffectiveAgeStatus, notify = notifyParties } = {}) {
  let pending = false;
  const { data: due, error } = await db.from("parent_links").select(LINK_COLUMNS).eq("state", "invited").lt("invite_expires_at", new Date().toISOString()).limit(batch);
  if (error) throw fail(503, "parent_link_maintenance_unreadable");
  for (const row of due || []) {
    try { const out = await apply(db, { actor: null, operationId: null, requestHash: null, kind: "expire", linkId: row.id, args: { reason: "not_accepted" } });
      if (out.outcome === "applied") await notify(db, out.link, "expired"); }
    catch { pending = true; }
  }
  const { data: active, error: activeError } = await db.from("parent_links").select(LINK_COLUMNS).eq("state", "active").limit(1000);
  if (activeError) throw fail(503, "parent_link_maintenance_unreadable");
  for (const row of active || []) {
    try {
      const teen = await teenStatus(Number(row.teen_user_id), { db, readStatus });
      const teenGone = (await standing(db, Number(row.teen_user_id))).pendingDeletion;
      const reason = !teen.knownMinor ? "teen_adult" : teenGone ? "account_deleted" : !(await parentEligible(Number(row.parent_user_id), { db, readStatus })) ? "parent_ineligible" : null;
      if (!reason) continue;
      const out = await apply(db, { actor: null, operationId: null, requestHash: null, kind: "system_end", linkId: row.id, args: { reason } });
      if (out.outcome === "applied") await notify(db, out.link, "ended");
    } catch { pending = true; }
  }
  // Usage older than 30 days (migration 13).
  const { error: retentionError } = await db.rpc("parent_link_usage_retention_v1", {});
  if (retentionError) pending = true;
  if (pending) throw fail(503, "parent_link_maintenance_pending");
  return {};
}

// ── Route handlers (requireAuth, CSRF and the rate limit run before them) ───

export function send(res, err, context) {
  if (err?.status && err.status < 500) {
    const { status, code, message, cause: _c, stack: _s, ...extra } = err;
    return res.status(status).json({ ok: false, code, ...(message && message !== code ? { message } : {}), ...extra, version: PARENT_LINK_VERSION });
  }
  logger.error({ code: err?.code, context }, "Parent link unavailable");
  res.set("Retry-After", "3");
  return res.status(503).json({ ok: false, code: "parent_link_unavailable", version: PARENT_LINK_VERSION });
}
export const handler = (fn, context) => async (req, res) => {
  try {
    const out = await fn(req);
    const body = out.body ?? out;
    // The envelope names the contract version on every answer (#1366).
    return res.status(out.status || 200).json(body && typeof body === "object" && !Array.isArray(body) ? { ...body, version: PARENT_LINK_VERSION } : body);
  } catch (err) { return send(res, err, context); }
};
export const readHandler = handler(async (req) => ({ status: 200, body: await readParentLink(req) }), "parentLink.read");
export const inviteHandler = handler((req) => invite(req), "parentLink.invite");
export const cancelHandler = handler((req) => cancelInvitation(req), "parentLink.cancel");
export const acceptHandler = handler((req) => acceptInvitation(req), "parentLink.accept");
export const declineHandler = handler((req) => declineInvitation(req), "parentLink.decline");
export const endHandler = handler((req) => endLink(req), "parentLink.end");
export const operationHandler = handler(async (req) => {
  const op = await readOperation({ userId: req.user?.id, operationId: req.params.operationId });
  if (!op) throw fail(404, "parent_link_operation_not_found", { message: "No completed operation with that id: nothing was changed by it." });
  return { status: 200, body: { ok: true, operation: op } };
}, "parentLink.operation");
export const eventsHandler = handler(async (req) => ({ status: 200, body: { ok: true, ...(await readEvents({ userId: req.user?.id, linkId: req.params.linkId, cursor: req.query?.cursor || null, limit: req.query?.limit })) } }), "parentLink.events");
