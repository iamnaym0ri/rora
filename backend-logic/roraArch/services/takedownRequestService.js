import { createHash, randomInt } from "node:crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { sendTransactionalEmail } from "./emailSender.js";

/**
 * PS-SAFE-API-012: TAKE IT DOWN notices (D2-L3). Anyone may file; the 48-hour
 * clock starts at receipt and is fixed by the database (migration 06). The
 * receipt is idempotent on clientRequestId, so an ambiguous submit is resolved
 * by looking it up or resending the same payload, never by a second notice.
 */

export const TAKEDOWN_ERRORS = Object.freeze({
  CONFLICT: "takedown_request_conflict",
  NOT_FOUND: "takedown_request_not_found",
  UNAVAILABLE: "takedown_unavailable",
});
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1
const RECEIPT_FIELDS = "reference,status,received_at,due_at,request_sha256";

function fail(status, code, message) { return Object.assign(new Error(message), { status, code }); }

export function newReference(rand = randomInt) {
  let out = "TD-";
  for (let i = 0; i < 10; i += 1) out += ALPHABET[rand(ALPHABET.length)];
  return out;
}

/** The canonical payload a receipt is bound to (order-stable, trimmed values). */
export function canonicalRequest(body) {
  return JSON.stringify({
    requesterRole: body.requesterRole,
    signatureName: body.signatureName,
    contactEmail: String(body.contactEmail).toLowerCase(),
    contactPhone: body.contactPhone ?? null,
    contentLocations: [...body.contentLocations],
    description: body.description,
    goodFaithStatementVersion: body.goodFaithStatementVersion,
  });
}
export function requestDigest(body) {
  return createHash("sha256").update(canonicalRequest(body)).digest("hex");
}

export function receipt(row, { replayed = false } = {}) {
  return { ok: true, reference: row.reference, status: row.status, receivedAt: row.received_at, dueAt: row.due_at, replayed };
}

async function findByClientId(clientRequestId, db) {
  const { data, error } = await db.from("takedown_requests").select(RECEIPT_FIELDS)
    .eq("client_request_id", clientRequestId).maybeSingle();
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The request could not be checked. Try again.");
  return data || null;
}

// The owner's phone gets the reference and the deadline; never the requester,
// the locations or the description.
export async function alertTakedownReceived(row, { env = process.env, send = sendTransactionalEmail, db = supabase } = {}) {
  const to = String(env.RORA_TAKEDOWN_ALERT_EMAIL || env.RORA_MEDIA_ALERT_EMAIL || "").trim();
  if (!to) throw new Error("takedown alert route not configured");
  const result = await send({
    to, purpose: "takedown_request_received",
    subject: `TAKE IT DOWN notice ${row.reference}: remove by ${row.due_at}`,
    text: `A TAKE IT DOWN notice (${row.reference}) was received at ${row.received_at}. The 48-hour removal deadline is ${row.due_at}. Review it in the moderator portal under Takedown requests. This email deliberately carries no requester or content details.`,
  });
  if (result?.sent !== true) throw new Error("takedown alert not accepted");
  await db.from("takedown_requests").update({ alerted_at: new Date().toISOString() }).eq("reference", row.reference);
}

/**
 * PS-SAFE-API-012: an alert that failed at intake (route unset, provider down)
 * is re-sent by the essential scheduler until it is accepted: every OPEN notice
 * without alerted_at, oldest first, bounded per tick. At least once: a send
 * whose alerted_at write fails is sent again (a duplicate alert beats none).
 * Any failure fails the run (the worker state shows it); the outcome carries no
 * counts, so the public worker summary never reveals notice activity.
 */
export async function retryTakedownAlerts({ db = supabase, alert = alertTakedownReceived, limit = 20 } = {}) {
  const { data, error } = await db.from("takedown_requests").select("reference,received_at,due_at")
    .in("status", ["received", "in_review"]).is("alerted_at", null)
    .order("received_at", { ascending: true }).limit(limit);
  if (error) throw Object.assign(new Error("takedown_alerts_unreadable"), { code: "takedown_alerts_unreadable" });
  let failed = 0;
  for (const row of data || []) {
    try { await alert(row, { db }); }
    catch (err) {
      failed += 1;
      logger.error({ err, reference: row.reference, context: "takedownRequest.alertRetry" }, "TAKE IT DOWN alert still not accepted; retried next tick");
    }
  }
  if (failed) throw Object.assign(new Error("takedown_alerts_pending"), { code: "takedown_alerts_pending" });
  return {};
}

export async function submitTakedownRequest(body, { db = supabase, alert = alertTakedownReceived, rand = randomInt } = {}) {
  const digest = requestDigest(body);
  const existing = await findByClientId(body.clientRequestId, db);
  if (existing) {
    if (existing.request_sha256 !== digest) throw fail(409, TAKEDOWN_ERRORS.CONFLICT, "This request id was already used for a different notice.");
    return receipt(existing, { replayed: true });
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await db.from("takedown_requests").insert({
      reference: newReference(rand), client_request_id: body.clientRequestId, request_sha256: digest,
      requester_role: body.requesterRole, signature_name: body.signatureName, contact_email: body.contactEmail,
      contact_phone: body.contactPhone ?? null, content_locations: body.contentLocations, description: body.description,
      good_faith_statement_version: body.goodFaithStatementVersion, good_faith_confirmed: true,
    }).select(RECEIPT_FIELDS).single();
    if (!error) {
      // Recording the notice is what starts the clock; a failed alert never
      // undoes it. The portal lists every open notice by deadline regardless.
      await alert(data).catch((err) => logger.error({ err, reference: data.reference, context: "takedownRequest.alert" },
        "TAKE IT DOWN alert failed; the notice is recorded and listed in the portal"));
      return receipt(data);
    }
    if (error.code !== "23505") throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The request could not be recorded. Try again.");
    // A concurrent submit with the same id won the insert: answer with it.
    const raced = await findByClientId(body.clientRequestId, db);
    if (raced) {
      if (raced.request_sha256 !== digest) throw fail(409, TAKEDOWN_ERRORS.CONFLICT, "This request id was already used for a different notice.");
      return receipt(raced, { replayed: true });
    }
    // Otherwise the reference collided; draw another.
  }
  throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The request could not be recorded. Try again.");
}

export async function lookupTakedownRequest(clientRequestId, { db = supabase } = {}) {
  const row = await findByClientId(clientRequestId, db);
  if (!row) throw fail(404, TAKEDOWN_ERRORS.NOT_FOUND, "No request with this id was received.");
  return receipt(row, { replayed: true });
}

export async function takedownStatus(reference, { db = supabase } = {}) {
  if (!/^TD-[A-HJ-NP-Z2-9]{10}$/.test(String(reference || ""))) throw fail(404, TAKEDOWN_ERRORS.NOT_FOUND, "No request with this reference.");
  const { data, error } = await db.from("takedown_requests").select("reference,status,received_at,due_at,decided_at")
    .eq("reference", reference).maybeSingle();
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The request could not be checked. Try again.");
  if (!data) throw fail(404, TAKEDOWN_ERRORS.NOT_FOUND, "No request with this reference.");
  return { ok: true, reference: data.reference, status: data.status, receivedAt: data.received_at, dueAt: data.due_at, decidedAt: data.decided_at };
}

// ── Portal (admin and up) ───────────────────────────────────────────────
export const TAKEDOWN_DECISIONS = Object.freeze(["in_review", "removed", "not_found", "invalid"]);

// The open list is every open notice, each with a running 48-hour clock (#1392
// class): paged in (due_at, reference) order, advancing by the rows each answer
// carried, so neither a fixed prefix nor a server row cap can hide one. The
// all-notices view (closed history included) stops at LIST_ALL_MAX and says so.
const LIST_PAGE = 500;
export const LIST_ALL_MAX = 1000;
export async function listTakedownRequests({ db = supabase, now = Date.now(), status = "open" } = {}) {
  const open_ = status === "open";
  const page = (from, size) => {
    let q = db.from("takedown_requests").select("reference,status,requester_role,received_at,due_at,alerted_at,decided_at,content_locations");
    if (open_) q = q.in("status", ["received", "in_review"]);
    return q.order("due_at", { ascending: true }).order("reference", { ascending: true }).range(from, from + size - 1);
  };
  const rows = [];
  let truncated = false;
  for (;;) {
    if (!open_ && rows.length >= LIST_ALL_MAX) {
      const { data, error } = await page(rows.length, 1);
      if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown requests are unavailable");
      truncated = Boolean(data?.length);
      break;
    }
    const { data, error } = await page(rows.length, open_ ? LIST_PAGE : Math.min(LIST_PAGE, LIST_ALL_MAX - rows.length));
    if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown requests are unavailable");
    if (!data?.length) break;
    rows.push(...data);
  }
  return { truncated, requests: rows.map((r) => {
    const open = r.status === "received" || r.status === "in_review";
    const remainingMs = Date.parse(r.due_at) - now;
    return { reference: r.reference, status: r.status, requesterRole: r.requester_role, receivedAt: r.received_at, dueAt: r.due_at,
      alerted: Boolean(r.alerted_at), decidedAt: r.decided_at, locationCount: Array.isArray(r.content_locations) ? r.content_locations.length : 0,
      remainingMs: open ? remainingMs : null, overdue: open && remainingMs <= 0 };
  }) };
}

// PS-SAFE-API-012 durable reads (iMac #1392 R3). Every read of the notice's
// durable work and hashes is keyset-paged on a unique key and advances by the
// rows each answer actually carried, stopping only at an empty page: a server
// row cap (PostgREST max-rows) smaller than the requested range never ends a
// read early, and settled rows never consume the read budget.
export const WORK_STATES = Object.freeze(["outstanding", "removed", "gone", "attested", "withdrawn"]);
export const OUTSTANDING_PAGE = 500;
const READ_PAGE = 1000;
// The copy lookup searches by every stored hash. Past this many the run says so
// (scanLimited) and the notice can't close through it; never a silent prefix.
export const MAX_REMOVAL_HASHES = 50_000;
export const WORK_ITEM_KEY = /^([a-z_]{1,40}:[A-Za-z0-9_-]{1,64}|manual:[a-z_]{1,64}:[A-Za-z0-9_-]{1,64})$/;

async function noticeId(reference, db) {
  const { data, error } = await db.from("takedown_requests").select("id").eq("reference", reference).maybeSingle();
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown request unavailable");
  if (!data) throw fail(404, TAKEDOWN_ERRORS.NOT_FOUND, "Takedown request not found");
  return data.id;
}

/** Exact counts of the notice's work by state (HEAD count, never a prefix of the rows). */
async function workCounts(requestId, db) {
  const counts = { total: 0 };
  for (const state of WORK_STATES) {
    const { count, error } = await db.from("takedown_removal_work").select("item_key", { count: "exact", head: true })
      .eq("request_id", requestId).eq("state", state);
    if (error || !Number.isInteger(count)) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown request unavailable");
    counts[state] = count;
    counts.total += count;
  }
  return counts;
}

/**
 * One page of the notice's OUTSTANDING work, read directly (filtered before it
 * is paged), in item-key order after `after`. `nextAfter` is the cursor of the
 * next page, or null when nothing outstanding follows.
 */
export async function readOutstandingWork(requestId, { db = supabase, after = null, limit = OUTSTANDING_PAGE } = {}) {
  const items = [];
  let cursor = after;
  const page = (size) => {
    let q = db.from("takedown_removal_work").select("item_key,kind,detail").eq("request_id", requestId).eq("state", "outstanding")
      .order("item_key", { ascending: true });
    if (cursor != null) q = q.gt("item_key", cursor);
    return q.range(0, size - 1);
  };
  while (items.length < limit) {
    const { data, error } = await page(limit - items.length);
    if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown request unavailable");
    if (!data?.length) return { items, nextAfter: null };
    items.push(...data);
    cursor = data[data.length - 1].item_key;
  }
  const { data: more, error } = await page(1);
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown request unavailable");
  return { items, nextAfter: more?.length ? cursor : null };
}

export async function getTakedownRequest(reference, { db = supabase, after = null } = {}) {
  const { data, error } = await db.from("takedown_requests")
    .select("id,reference,status,requester_role,signature_name,contact_email,contact_phone,content_locations,description,good_faith_statement_version,received_at,due_at,alerted_at,decided_at,decision_note,removal_record")
    .eq("reference", reference).maybeSingle();
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown request unavailable");
  if (!data) throw fail(404, TAKEDOWN_ERRORS.NOT_FOUND, "Takedown request not found");
  // PS-SAFE-API-012 (#1377 R3): every removal run of the notice, oldest first (append-only), keyset-paged (#1392).
  const runs = [];
  for (let last = 0; ;) {
    const { data: page, error: runError } = await db.from("takedown_removal_runs").select("run_number,created_at,complete,record")
      .eq("request_id", data.id).gt("run_number", last).order("run_number", { ascending: true }).range(0, READ_PAGE - 1);
    if (runError) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown request unavailable");
    if (!page?.length) break;
    runs.push(...page);
    last = page[page.length - 1].run_number;
  }
  // #1392 R3: exact counts, and the outstanding items themselves (500 a page,
  // `after` continues), so no number of settled items can hide one.
  const counts = await workCounts(data.id, db);
  const { items, nextAfter } = await readOutstandingWork(data.id, { db, after });
  const { id: _id, ...request } = data;
  return { ...request, removal_runs: runs.map((r) => ({ run: r.run_number, at: r.created_at, complete: r.complete, record: r.record })),
    removal_work: { counts, outstanding: items.map((w) => ({ itemKey: w.item_key, kind: w.kind, detail: w.detail })), after: after ?? null, nextAfter } };
}

/**
 * The image hashes the notice's earlier runs recorded (#1387 R3), only for the
 * copy lookup, never answered to anyone: { hashes, complete }. Every stored
 * hash in sha256 order (#1392 R3); `complete` is false only when more than
 * `max` are stored, and then the run records scanLimited and can't close.
 */
export async function loadRemovalHashes(reference, { db = supabase, max = MAX_REMOVAL_HASHES } = {}) {
  const requestId = await noticeId(reference, db);
  const hashes = [];
  let cursor = null;
  const page = (size) => {
    let q = db.from("takedown_removal_hashes").select("sha256").eq("request_id", requestId).order("sha256", { ascending: true });
    if (cursor != null) q = q.gt("sha256", cursor);
    return q.range(0, size - 1);
  };
  for (;;) {
    const size = hashes.length < max ? Math.min(READ_PAGE, max - hashes.length) : 1;
    const { data, error } = await page(size);
    if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "Takedown request unavailable");
    if (!data?.length) return { hashes, complete: true };
    if (hashes.length >= max) return { hashes, complete: false };
    hashes.push(...data.map((r) => r.sha256));
    cursor = data[data.length - 1].sha256;
  }
}

/**
 * Record a run's work BEFORE anything is removed (#1387 R3): the hashes and the
 * items found, in one transaction under the notice's lock
 * (plan_takedown_removal_v1). Answers EVERY item of the notice with its state.
 */
export async function planTakedownRemoval({ reference, hashes, items, db = supabase }) {
  const { data, error } = await db.rpc("plan_takedown_removal_v1", { p_reference: reference, p_hashes: hashes, p_items: items });
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The removal could not be planned");
  const out = Array.isArray(data) ? data[0] : data;
  if (out?.outcome === "not_found") throw fail(404, TAKEDOWN_ERRORS.NOT_FOUND, "Takedown request not found");
  if (out?.outcome === "closed") throw fail(409, "takedown_request_closed", "This request is already closed or does not exist");
  if (out?.outcome !== "planned" || !Array.isArray(out.work)) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The removal could not be planned");
  return out.work;
}

/**
 * Record one removal run (#1377 R3, #1387 R3): its settlements applied to the
 * durable work, the run appended to takedown_removal_runs and, only when NO
 * item of the notice is outstanding and the scan was not cut short (counted by
 * the database), the notice closed as `removed`, in one transaction under the
 * notice's lock (record_takedown_removal_v1). Otherwise the notice stays open
 * (in_review) with its original deadline.
 * Returns { closed, run, status, decidedAt, namedOutstanding, copiesOutstanding }.
 */
export async function recordTakedownRemoval({ reference, actor, record, settle = [], note, db = supabase }) {
  const { data, error } = await db.rpc("record_takedown_removal_v1", { p_reference: reference, p_actor: actor.id,
    p_record: record, p_settle: settle, p_note: String(note ?? "").trim() || null });
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The removal could not be recorded");
  const out = Array.isArray(data) ? data[0] : data;
  if (out?.outcome === "not_found") throw fail(404, TAKEDOWN_ERRORS.NOT_FOUND, "Takedown request not found");
  if (out?.outcome === "closed") throw fail(409, "takedown_request_closed", "This request is already closed or does not exist");
  if (out?.outcome !== "removed" && out?.outcome !== "open") throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The removal could not be recorded");
  return { closed: out.outcome === "removed", run: out.run_number, status: out.status, decidedAt: out.decided_at ?? null,
    namedOutstanding: out.named_outstanding, copiesOutstanding: out.copies_outstanding };
}

/** The checks a decision must pass before anything is changed (also run before a removal starts). */
export function validateTakedownDecision({ decision, note }) {
  if (!TAKEDOWN_DECISIONS.includes(decision)) throw fail(400, "takedown_decision_invalid", "Unknown decision");
  const text = String(note ?? "").trim();
  if (decision !== "in_review" && !text) throw fail(400, "takedown_decision_note_required", "Say what was done");
  if (text.length > 2000) throw fail(400, "takedown_decision_note_too_long", "The note is limited to 2,000 characters");
  return text;
}

export async function decideTakedownRequest({ reference, decision, note, actor, db = supabase }) {
  const text = validateTakedownDecision({ decision, note });
  // PS-SAFE-API-012 copy removal: `removed` closes a notice only through a
  // complete removal run (recordTakedownRemoval); the database refuses it otherwise.
  if (decision === "removed") throw fail(400, "takedown_removal_required", "Name the removed items so their copies are removed too");
  const closing = decision !== "in_review";
  const { data, error } = await db.from("takedown_requests")
    .update({ status: decision, decided_at: closing ? new Date().toISOString() : null, decided_by_account_id: closing ? actor.id : null, decision_note: text || null })
    .eq("reference", reference).in("status", ["received", "in_review"])
    .select("reference,status,decided_at").maybeSingle();
  if (error) throw fail(503, TAKEDOWN_ERRORS.UNAVAILABLE, "The decision could not be recorded");
  if (!data) throw fail(409, "takedown_request_closed", "This request is already closed or does not exist");
  return data;
}
