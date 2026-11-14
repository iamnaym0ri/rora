// MEDIA RELEASE OUTBOX DRAINER (media safety M05.1, IMPLEMENTATION-CONTRACTS §3.4–3.5)
// ============================================================================
// `media_safety_release_v1` is the only path from held to released. In the same
// transaction it inserts ONE `media_safety_release_outbox` row per admission
// (unique on admission_id). This loop claims those rows under a lease and
// performs the logical-delivery effects the send path deliberately skipped:
//
//   Main DM      seats closed before the send reopen (closedBefore = created_at),
//                the thread is touched and its doorbell rings, the DM
//                notification job (re-armed by the release) is claimed → one
//                inbox event per seat (`dm:<message>:<seat>`) and its push, and
//                non-restricting recipients get an unread signal;
//   Look Into /  the thread preview moves to the released message (only if it
//   Verse DM     is newer than the current preview), Verse activity is upserted
//                under its dedupe key, the doorbell rings, recipients get an
//                unread signal;
//   profile /    the database already installed `pending_target`; friends get
//   group avatar the existing profile/thread doorbell.
//
// Every effect is idempotent per admission: a doorbell or signal causes a
// reread, inbox events and activity are keyed, the preview only moves forward.
// A row is marked done only after all its effects ran; a failure leaves it for
// the next lease. Network-level exactly-once is not promised (contract §5.1).
//
// Prompt: a send that admits media switches this process to a short tick for a
// while (`noteMediaAdmissionPending`), and in-process release paths (human
// clears) can `wakeMediaReleaseDrainer()`. Otherwise a slow recovery tick runs.
import { randomUUID } from "node:crypto";
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { isMissingSchemaObject } from "../../shared/schemaCapabilities.js";
import { emitLookIntoThreadChanged, emitMainThreadChanged } from "../../realtimeArch/realtimeEmit.js";
import { openMessageRow } from "../contracts/protectedConversations.js";
import { recipientWantsDmActivity, verseDmActivityDedupeKey, verseDmActor } from "../contracts/verseDmActivity.js";

/** The outbox functions this API calls (MEDIA_SAFETY_2026-10-06_06_release_outbox.sql). */
export const RELEASE_OUTBOX_RPC = Object.freeze({
  // (p_owner text, p_limit int = 20, p_lease_seconds int = 60) → SETOF media_safety_release_outbox
  //   due rows (done_at NULL, available_at ≤ now, lease free/expired), leased, attempts + 1.
  claim: "media_safety_claim_release_outbox_v1",
  // (p_id bigint, p_owner text, p_effect text) → boolean — marks one effect done
  //   in `effects`, so a drainer that crashed half way does not repeat it.
  recordEffect: "media_safety_record_release_effect_v1",
  // (p_id bigint, p_owner text) → boolean — done_at = now() (lease owner only).
  complete: "media_safety_complete_release_outbox_v1",
  // (p_id bigint, p_owner text, p_error text, p_retry_seconds int = 30) → boolean
  //   releases the lease, records last_error, available again after the delay.
  fail: "media_safety_fail_release_outbox_v1",
});
const LEASE_SECONDS = 60;
const retrySeconds = (attempts) => Math.min(3600, 15 * 2 ** Math.min(8, Math.max(0, Number(attempts) || 1) - 1));

async function checked(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

// Lazily imported so this module stays loadable in unit tests and so the
// messaging service (which imports noteMediaAdmissionPending) has no cycle.
export const defaultReleaseDeps = Object.freeze({
  async subjectVisible(type, id, db) {
    return (await import("../../pushArch/pushEligibility.js")).subjectVisible(type, id, db);
  },
  async reopenAllSeats(threadId, options) {
    return (await import("../models/messagingModel.js")).reopenAllSeats(threadId, options);
  },
  async deliverReleasedMessage(args) {
    return (await import("../models/messagingModel.js")).deliverReleasedMessage(args);
  },
  async directRecipients(threadId, senderUserId) {
    return (await import("../models/messageSignalModel.js")).directRecipients(threadId, senderUserId);
  },
  async lookIntoRecipients(threadId, senderSubaccountId) {
    return (await import("../models/messageSignalModel.js")).lookIntoRecipients(threadId, senderSubaccountId);
  },
  async filterRestrictorsOf(senderUserId, recipientUserIds) {
    return (await import("../models/blockModel.js")).filterRestrictorsOf(senderUserId, recipientUserIds);
  },
  async signalUnread(args) {
    return (await import("../models/messageSignalModel.js")).signalUnread(args);
  },
  async signalSources() {
    return (await import("../models/messageSignalModel.js")).SIGNAL_SOURCES;
  },
  async touchDmThreadPreview(args) {
    return (await import("../../verseArch/verseModel.js")).touchDmThreadPreview(args);
  },
  async getDmThreadMemberSubAccIds(args) {
    return (await import("../../verseArch/verseModel.js")).getDmThreadMemberSubAccIds(args);
  },
  async upsertDmMessageActivity(args) {
    return (await import("../../verseArch/verseModel.js")).upsertDmMessageActivity(args);
  },
  async readVerseSettings(args) {
    return (await import("../../verseArch/verseModel.js")).getVerseSettingsForSubAccId(args);
  },
  emitLookIntoThreadChanged,
  emitMainThreadChanged,
  async emitUpdatedProfile(userId, fields) {
    return (await import("./friendActivityService.js")).emitUpdatedProfile(userId, fields);
  },
});

// ─── Effects per subject type ────────────────────────────────────────────────
//
// `delivery` (set by media_safety_release_v1):
//   first_delivery — a held message reaches its recipients now: every effect;
//   revision       — an already-delivered subject is visible again after an
//                    edit hold: open views reread (doorbell), nothing else;
//   slot           — a pending picture was installed: the surface's doorbell.
// `once(name, fn)` runs an effect unless the outbox row already records it,
// then records it (media_safety_record_release_effect_v1).

async function releaseMainDmMessage(row, { db, deps, once }) {
  const message = await checked(db.from("main_messages").select("id,thread_id,sender_id,created_at,visible_at")
    .eq("id", row.subject_id).maybeSingle());
  // Deleted, withdrawn, or held again by a human after release: nothing to announce.
  if (!message) return { skipped: "subject_gone" };
  if (message.visible_at == null || !(await deps.subjectVisible("main_dm_message", message.id, db))) return { skipped: "not_visible" };
  const threadId = message.thread_id;
  if (row.delivery === "revision") {
    await once("doorbell", () => deps.emitMainThreadChanged({ threadId }));
    return { delivered: true };
  }
  const senderId = Number(message.sender_id);
  await once("reopen_seats", () => deps.reopenAllSeats(threadId, { closedBefore: message.created_at }));
  await once("deliver", () => deps.deliverReleasedMessage({ threadId, messageId: message.id }));
  await once("signal_unread", async () => {
    const recipients = (await deps.directRecipients(threadId, senderId)) || [];
    const restrictors = new Set(((await deps.filterRestrictorsOf(senderId, recipients)) || []).map(Number));
    const sources = await deps.signalSources();
    await deps.signalUnread({
      recipientUserIds: recipients.filter((id) => !restrictors.has(Number(id))),
      source: sources.DIRECT,
      threadId,
    });
  });
  return { delivered: true };
}

async function releaseVerseDmMessage(row, { db, deps, once }) {
  const raw = await checked(db.from("dm_messages")
    .select("id,thread_id,sender_subaccount_id,content,content_enc,created_at,visible_at")
    .eq("id", row.subject_id).maybeSingle());
  if (!raw) return { skipped: "subject_gone" };
  if (raw.visible_at == null || !(await deps.subjectVisible("verse_dm_message", raw.id, db))) return { skipped: "not_visible" };
  const message = openMessageRow({ table: "dm_messages", row: raw });
  const threadId = message.thread_id;
  if (row.delivery === "revision") {
    await once("doorbell", () => deps.emitLookIntoThreadChanged({ threadId }));
    return { delivered: true };
  }
  const senderSubaccountId = Number(message.sender_subaccount_id);
  const thread = await checked(db.from("dm_threads").select("id,verse_type,last_message_at").eq("id", threadId).maybeSingle());
  if (!thread) return { skipped: "thread_gone" };
  const text = message.content ? String(message.content) : "";
  // The preview only moves forward: a later message keeps its place.
  if (!thread.last_message_at || Date.parse(thread.last_message_at) < Date.parse(raw.visible_at)) {
    await once("thread_preview", () => deps.touchDmThreadPreview({
      threadId, lastMessageText: text ? text.slice(0, 100) : "[attachment]",
      lastSenderSubAccId: senderSubaccountId, lastMessageAt: raw.visible_at,
    }));
  }
  // Activity exactly as Verse's own send writes it (verseService.sendDmMessage):
  // gated by each recipient's notifications.dms, the same rollup key (so a
  // release never adds a second row for the thread), the same actor and intent.
  await once("activity", async () => {
    const verseType = thread.verse_type;
    const sender = await checked(db.from("verse_sub_accounts").select("id,profiledata").eq("id", senderSubaccountId).maybeSingle());
    const actor = verseDmActor(sender || { id: senderSubaccountId });
    const preview = text ? text.slice(0, 280) : "[media]";
    const members = (await deps.getDmThreadMemberSubAccIds({ threadId })) || [];
    for (const recipientSubAccId of members.filter((id) => Number(id) !== senderSubaccountId)) {
      if (!(await recipientWantsDmActivity({ recipientSubAccId, verseType, readSettings: deps.readVerseSettings }))) continue;
      await deps.upsertDmMessageActivity({
        verseType,
        recipientSubAccId: Number(recipientSubAccId),
        actorSubAccId: senderSubaccountId,
        threadId,
        messagePreview: preview.slice(0, 120),
        actor,
        intent: { type: "OPEN_DM_THREAD", payload: { threadId, label: actor.name || "DM" } },
        dedupeKey: verseDmActivityDedupeKey({ verseType, threadId, senderSubaccountId }),
      });
    }
  });
  await once("doorbell", () => deps.emitLookIntoThreadChanged({ threadId }));
  await once("signal_unread", async () => {
    const sources = await deps.signalSources();
    await deps.signalUnread({
      recipientUserIds: (await deps.lookIntoRecipients(threadId, senderSubaccountId)) || [],
      source: sources.LOOK_INTO,
      threadId,
    });
  });
  return { delivered: true };
}

// Profile slots: subject_id is the user id; the slot is the admission's
// pending_target.column (the database installed it in the release).
async function releaseUserProfileSlot(row, { db, deps, once }) {
  const [userId, legacyField] = String(row.subject_id || "").split(":");
  let field = legacyField || null;
  if (!field && row.admission_id) {
    const admission = await checked(db.from("media_admissions").select("pending_target").eq("id", row.admission_id).maybeSingle());
    field = admission?.pending_target?.column || null;
  }
  const changed = { profile_picture: "pfp", banner_picture: "banner", background_image: "background" }[field];
  if (!Number.isSafeInteger(Number(userId)) || !changed) return { skipped: "not_a_slot" };
  await once("profile_doorbell", () => deps.emitUpdatedProfile(Number(userId), [changed]));
  return { delivered: true };
}

async function releaseGroupAvatar(row, { deps, once }) {
  await once("doorbell", () => deps.emitMainThreadChanged({ threadId: String(row.subject_id) }));
  return { delivered: true };
}

// Release 2.2.18a (migration 54): the Discord picture is installed on the connector row by the database; the card
// reads it on its next load, and nothing is announced (no doorbell, no friend activity).
async function releaseConnectorAvatar() {
  return { delivered: true };
}

const handlers = new Map([
  ["main_dm_message", releaseMainDmMessage],
  ["verse_dm_message", releaseVerseDmMessage],
  ["user_profile", releaseUserProfileSlot],
  ["main_group_avatar", releaseGroupAvatar],
  ["connector_avatar", releaseConnectorAvatar],
]);

/**
 * Other workstreams register the effects of subject types they own (Verse
 * chat, Channel Hub, posts, Verse visuals). An unregistered type is retried,
 * not dropped: a later deploy with its handler delivers it.
 */
export function registerReleaseEffect(subjectType, handler) {
  if (!/^[a-z_]{1,60}$/.test(String(subjectType)) || typeof handler !== "function") throw new Error("invalid release effect");
  handlers.set(subjectType, handler);
}

const safeCode = (error) => (/^[a-z0-9_]{1,80}$/i.test(String(error?.code || "")) ? String(error.code) : "release_effect_failed");

function effectRecorder({ db, row, owner }) {
  const recorded = row?.effects && typeof row.effects === "object" ? row.effects : {};
  return async function once(name, effect) {
    if (Object.prototype.hasOwnProperty.call(recorded, name)) return;
    await effect();
    const { data, error } = await db.rpc(RELEASE_OUTBOX_RPC.recordEffect, { p_id: row.id, p_owner: owner, p_effect: name });
    // A lost record only means a repeat of an idempotent effect after a crash.
    if (error) throw Object.assign(new Error("release_effect_unrecorded"), { code: "release_effect_unrecorded", cause: error });
    // `false`: this drainer no longer holds the lease (expired, or another
    // instance claimed the row). Stop here; the holder continues.
    if (data === false) throw Object.assign(new Error("release_lease_lost"), { code: "release_lease_lost" });
    recorded[name] = true;
  };
}

export async function drainReleaseOutbox({ db = supabase, limit = 10, owner = randomUUID(), deps = defaultReleaseDeps, effects = handlers, log = logger } = {}) {
  const claimed = await checked(db.rpc(RELEASE_OUTBOX_RPC.claim, { p_owner: owner, p_limit: limit, p_lease_seconds: LEASE_SECONDS }));
  const rows = Array.isArray(claimed) ? claimed : claimed ? [claimed] : [];
  let done = 0, failed = 0, skipped = 0;
  for (const row of rows) {
    let success = false, code = null;
    try {
      const handler = effects.get(row.subject_type);
      if (!handler) throw Object.assign(new Error("no_release_handler"), { code: "no_release_handler" });
      const result = await handler(row, { db, deps, once: effectRecorder({ db, row, owner }) });
      if (result?.skipped) skipped += 1;
      success = true;
      done += 1;
    } catch (error) {
      failed += 1;
      code = safeCode(error);
      log.warn({ context: "media.release", subjectType: row.subject_type, attempts: Number(row.attempts) || null, outcome: code, err: error },
        "Release effects will retry");
    }
    const { data: finished, error: finishError } = success
      ? await db.rpc(RELEASE_OUTBOX_RPC.complete, { p_id: row.id, p_owner: owner })
      : await db.rpc(RELEASE_OUTBOX_RPC.fail, { p_id: row.id, p_owner: owner, p_error: code, p_retry_seconds: retrySeconds(row.attempts) });
    if (finishError) log.warn({ context: "media.release", err: finishError }, "Release outbox row could not be finished; its lease will expire");
    else if (finished === false) log.warn({ context: "media.release", subjectType: row.subject_type }, "Release outbox lease was lost; the current holder finishes the row");
  }
  return { claimed: rows.length, done, failed, skipped };
}

// ─── The loop ────────────────────────────────────────────────────────────────

// While media this process admitted may be pending: a release by the worker is
// picked up within 1 s (0.5 s on average). One indexed outbox query per second,
// for the window only; Supavisor transaction pooling rules out LISTEN/NOTIFY.
const FAST_MS = 1_000;
const SLOW_MS = 15_000;
const MISSING_SCHEMA_MS = 5 * 60_000;
const FAST_WINDOW_MS = 15 * 60_000;
let fastUntil = 0;
let current = null;

/** A send admitted media: poll briefly so its release is delivered promptly. */
export function noteMediaAdmissionPending(windowMs = FAST_WINDOW_MS) {
  fastUntil = Math.max(fastUntil, Date.now() + windowMs);
  current?.reschedule?.();
}

/** An in-process release (e.g. a human clear) happened: drain now. */
export function wakeMediaReleaseDrainer() {
  current?.wake?.();
}

// The Verse surfaces register their release effects (verse_chat_message,
// verse_profile, board_cover, verse_visual, verse_resource) when this module is
// loaded. Loading it here guarantees registration in whatever process drains,
// not only one that happens to have loaded the Verse routes. (Dynamic: the
// effects module imports registerReleaseEffect from this one.)
export const loadVerseReleaseEffects = () => import("../../verseArch/services/mediaReleaseEffects.js");

export function startMediaReleaseDrainer({
  enabled = process.env.RORA_MEDIA_RELEASE_DRAINER !== "false",
  db = supabase, deps = defaultReleaseDeps, fastMs = FAST_MS, slowMs = SLOW_MS, batch = 10, maxBatchesPerTick = 5,
  log = logger, now = () => Date.now(), loadEffects = loadVerseReleaseEffects,
} = {}) {
  if (!enabled) return { enabled: false, stop() {}, wake() {}, tick: async () => null };
  // A failed load leaves those subject types unregistered: their rows fail with
  // no_release_handler and are retried, never dropped.
  const effectsLoaded = Promise.resolve().then(loadEffects).catch((error) => {
    log.error({ context: "media.release", err: error }, "Verse release effects could not be loaded; their rows will retry");
  });
  let running = false, stopped = false, timer = null, wakeRequested = false;
  let backoffUntil = 0, warnedMissing = false;
  const delay = () => {
    if (now() < backoffUntil) return Math.max(1_000, backoffUntil - now());
    return now() < fastUntil ? fastMs : slowMs;
  };
  const schedule = (ms = delay()) => {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => void tick(), ms);
    timer.unref?.();
  };
  async function tick() {
    if (stopped) return null;
    if (running) { wakeRequested = true; return null; }
    running = true;
    let total = { claimed: 0, done: 0, failed: 0, skipped: 0 };
    try {
      await effectsLoaded;
      for (let i = 0; i < maxBatchesPerTick && !stopped; i += 1) {
        const result = await drainReleaseOutbox({ db, deps, limit: batch, log });
        for (const key of Object.keys(total)) total[key] += result[key] || 0;
        if (result.claimed < batch) break;
      }
      warnedMissing = false;
      if (total.claimed) log.info({ context: "media.release", ...total }, "Release outbox drained");
    } catch (error) {
      if (isMissingSchemaObject(error)) {
        backoffUntil = now() + MISSING_SCHEMA_MS;
        if (!warnedMissing) log.warn({ context: "media.release" }, "Release outbox is not in this schema; retrying later");
        warnedMissing = true;
      } else {
        log.error({ context: "media.release", err: error }, "Release outbox drain failed; it retries on the next tick");
      }
    } finally {
      running = false;
      if (wakeRequested) { wakeRequested = false; schedule(0); } else schedule();
    }
    return total;
  }
  const handle = {
    enabled: true,
    tick,
    wake() { backoffUntil = 0; schedule(0); },
    reschedule() { if (!running) schedule(); },
    stop() { stopped = true; clearTimeout(timer); if (current === handle) current = null; },
  };
  current = handle;
  schedule(Math.min(fastMs, 1_000));
  return handle;
}
