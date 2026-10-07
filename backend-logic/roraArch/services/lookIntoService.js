/**
 * Look Into Service
 *
 * Provides communication summaries for the Main Messages "Look Into" panel.
 * Predefined Verses keep their DM contract; self-Verse recipes register their
 * own participation targets and keep native read/write authority.
 *
 * V2: Full thread mode — view messages, send replies, mark read, all from Main.
 *
 * IMPORTANT: Verse DM thread IDs are UUIDs — never coerce to Number().
 * Mark-read uses DB server time via RPC to avoid clock skew.
 */

import { supabase } from "../../shared/db.js";
import * as blockModel from "../models/blockModel.js";
import { getAllVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { buildLookIntoSummary, sortLookIntoSummaries } from "../contracts/lookIntoContract.js";
import {
  buildCommunicationTargetId,
  isLookIntoCommunicationEligible,
  LOOK_INTO_MEDIUM,
  resolveLookIntoCommunicationProfile,
} from "../contracts/lookIntoCommunicationContract.js";
import { isCapable } from "../contracts/verseCapabilityGate.js";
import {
  buildLookIntoInstanceContext,
  buildLookIntoEnterUrl,
  resolveLookIntoCapabilities,
  looksLikeSelfVerseLookInto,
} from "./lookIntoInstanceContext.js";
import {
  isSubAccMemberOfThread,
  insertDmMessage,
  touchDmThread,
  getDmThreadMemberSubAccIds,
  upsertDmMessageActivity,
  getVerseSettingsForSubAccId,
  fetchSubAccountUser,
  fetchVerseById,
} from "../../verseArch/verseModel.js";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { parseAndValidateGif } from "./gifProxyService.js";
import { TERMINAL_STATUS_IN_LIST } from "../../verseArch/lifecycle/verseLifecycleStatus.js";
import { filterVerseDmMessages, moderateVerseDm } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import * as messageSignalModel from "../models/messageSignalModel.js";
import { messageColumns, openMessageRow, openMessageRows, openThreadRows } from "../contracts/protectedConversations.js";
import { randomUUID } from "node:crypto";
import {
  ADMISSION_SUBJECTS,
  admissionObjectFromUpload,
  assertMediaAdmissionReady,
  buildMediaAdmission,
  initialOwnerAdmissionView,
  logAdmission,
  ownerAdmissionView,
  withOwnerAdmission,
} from "../../shared/mediaAdmission.js";
import { classifyCommitError, classifyPrecommitError, isTypedMediaError, mediaErrorResponse, mediaError, toTypedMediaError } from "../../shared/mediaErrors.js";
import { fetchAllowlistedGif } from "../../shared/externalMediaImport.js";
import { requestMediaWorkerDispatch } from "../../shared/mediaWorkerDispatch.js";
import { withOptionalColumn } from "../../shared/schemaCapabilities.js";
import { afterDeliveryCursor, deliveredAtOf, deliveredBetween, orderByDelivery } from "../contracts/deliveryOrder.js";
import { recipientWantsDmActivity, verseDmActivityDedupeKey } from "../contracts/verseDmActivity.js";
import { latestAdmission } from "../models/mediaAdmissionModel.js";
import { noteMediaAdmissionPending } from "./mediaReleaseDrainer.js";
import { afterMessageCursor } from "../contracts/messageCursor.js";
import { listRecipeCommunicationTargets } from "./lookIntoCommunicationService.js";
import {
  projectMediaDeep,
  projectMediaItem,
  projectMediaUrl,
} from "../../mediaArch/mediaProjection.js";

// ─── Canonical deep-link contract ───────────────────────────────────

// Legacy template-keyed deep link. SAFE ONLY for predefined verses (one verse
// owns each key). For self-verses this would emit `/verse/aesthetic_club`, which
// collapses every self-verse onto one instance — so self-verse callers must use
// `buildLookIntoEnterUrl(ref, ...)` (slug-based, fails closed) instead. Kept for
// the predefined path's exact prior behavior.
function buildEnterVerseUrl(verseKey, threadId) {
  return `/verse/${encodeURIComponent(verseKey)}?surface=messaging&threadId=${threadId}`;
}

function coerceVerseId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/**
 * Instance-native Look Into actor resolution (Phase 5).
 *
 * Self-verses (`verseKey === aesthetic_club`) are resolved by `(user_id, verse_id)`
 * via the canonical membership-aware resolver `fetchSubAccountUser` — NEVER by
 * `(user_id, versetype)`, which collapses every self-verse onto `aesthetic_club`
 * and (with two self-verses) returns nothing and 403s. A self-verse request with
 * no `verseId` FAILS CLOSED (no first-row fallback, no template-keyed lookup).
 * Predefined verses keep the exact legacy `(user_id, versetype)` lookup.
 *
 * Returns `{ ok, status, error, code }` on failure, or
 * `{ ok:true, subaccount, verseRow, isSelf }` on success.
 *
 * @param {{ userId:number, verseKey:string, verseId?:number|null,
 *           select?:string }} args
 */
async function resolveLookIntoActor({ userId, verseKey, verseId = null, select = "id" }) {
  const isSelf = looksLikeSelfVerseLookInto({ verseKey });

  if (isSelf) {
    const vid = coerceVerseId(verseId);
    if (vid == null) {
      return {
        ok: false,
        status: 400,
        error: "verseId is required for this verse",
        code: "self_verse_verse_id_required",
      };
    }
    // (user_id, verse_id) -> membership -> subaccount (Phase 10B fence honored
    // inside fetchSubAccountUser: no versetype-keyed fallback for self-verses).
    const subaccount = await fetchSubAccountUser(userId, verseKey, vid);
    if (!subaccount) {
      return { ok: false, status: 403, error: "No active subaccount for this verse", code: "no_subaccount" };
    }
    const verseRow = await fetchVerseById(vid);
    return { ok: true, subaccount, verseRow: verseRow || null, isSelf: true };
  }

  // Predefined: legacy versetype lookup (safe — one verse per key).
  const { data: subaccount } = await supabase
    .from("verse_sub_accounts")
    .select(select)
    .eq("user_id", userId)
    .eq("versetype", verseKey)
    .is("deactivated_at", null)
    .maybeSingle();

  if (!subaccount) {
    return { ok: false, status: 403, error: "No active subaccount for this verse", code: "no_subaccount" };
  }
  return { ok: true, subaccount, verseRow: null, isSelf: false };
}

// ─── Helpers ─────────────────────────────────────────────────────────

function projectLookIntoAttachment(attachment, message = null) {
  if (!attachment || typeof attachment !== "object") return attachment;
  const projectionInput = {
    ...attachment,
    storageProvider:
      attachment.storageProvider
      || attachment.storage_provider
      || message?.media_storage_provider
      || null,
    storageBucket:
      attachment.storageBucket
      || attachment.storage_bucket
      || message?.media_storage_bucket
      || null,
    storageObjectKey:
      attachment.storageObjectKey
      || attachment.storage_object_key
      || message?.media_storage_object_key
      || null,
  };
  const provider = String(projectionInput.storageProvider || "").toLowerCase();
  const projected = provider && provider !== "supabase"
    ? projectionInput
    : projectMediaItem(projectionInput);
  return projectMediaDeep({ ...attachment, url: projected.url });
}

export function projectLookIntoMessageForResponse(msg) {
  const sender = msg.sender || {};
  const pd = sender.profiledata || {};
  const attachments = msg.attachments || parseAttachments(msg.media_url, msg.media_type);
  return {
    id: msg.id,
    messageId: msg.id,
    threadId: msg.thread_id,
    senderSubaccountId: msg.sender_subaccount_id,
    senderDisplayName: pd.displayName || pd.username || "Unknown",
    senderPfp: projectMediaUrl(pd.profilePicture || pd.pfp || null),
    text: msg.content || null,
    attachments: (attachments || []).map((attachment) => projectLookIntoAttachment(attachment, msg)),
    replyToMessageId: msg.reply_to_message_id || null,
    createdAt: msg.created_at,
    // Additive (media safety §3.2): when recipients could first see it; null while held.
    visibleAt: deliveredAtOf(msg, "dm_messages"),
  };
}

function normalizeMessage(msg) {
  return projectMediaDeep(projectLookIntoMessageForResponse(msg));
}

function parseAttachments(mediaUrl, mediaType) {
  if (!mediaUrl) return [];
  return [{ type: mediaType || "file", url: mediaUrl }];
}

// Since-cursors follow delivery order (visible_at, id). A held row (the
// owner's own) carries no visible_at and falls back to its creation time, which
// only ever re-fetches, never skips.
function buildCursor(msg) {
  return `${deliveredAtOf(msg, "dm_messages") || msg.created_at}|${msg.id}`;
}

// Look Into reads assume the delivery column and fall back once if this schema
// lacks it (shared/schemaCapabilities.js): no probe query on the hot path.
function withDmDelivery(build) {
  return withOptionalColumn("dm_messages", "visible_at", build);
}

function parseCursor(cursor) {
  if (!cursor) return null;
  const idx = cursor.lastIndexOf("|");
  if (idx < 0) return { ts: cursor, id: null };
  return { ts: cursor.slice(0, idx), id: cursor.slice(idx + 1) };
}

// Seats are independent: each reads the batched maps built once per request
// plus its own recipe adapter. Awaiting them one after another made the wait
// the SUM of every seat's round trips (an account with 47 servable seats paid
// ~110 sequential provider round trips per poll). Same remedy as
// verseService's FEED_FEATURE_CHUNK_CONCURRENCY: bounded concurrency, so the
// wait approaches the slowest seat instead. Bounded, not unbounded, so one
// request cannot open dozens of simultaneous provider calls.
const LOOK_INTO_SEAT_CONCURRENCY = 6;

// Order-preserving worker pool. Results land at their input index, so callers
// see exactly the order a serial loop would have produced. The first rejection
// stops further work and rejects the call, as an exception escaping the old
// serial loop did.
async function mapInOrderWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = await fn(items[index], index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  const workers = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

// ─── GET /rora/main/messages/look-into ──────────────────────────────

/**
 * Returns sorted Look Into summaries for all joined verses.
 * Uses batched queries to avoid N+1 patterns.
 */
/**
 * Total unread Look Into messages for a user, across every Verse subaccount.
 *
 * A lean sibling of `getLookIntoSummaries`, which computes the same number as
 * a by-product of building the whole rail. The Messages dock badge polls this
 * on its own every 20s, so it must not pay for adapter dispatch, profile
 * hydration or route building — and it must not scan the message table.
 *
 * Bounding, in order, because a badge query that grows with total history is
 * a table scan on a timer:
 *   1. skip threads whose `last_message_at` is not newer than the member's
 *      `last_read_at` — most threads, most of the time, cost nothing
 *   2. floor the message fetch at the earliest relevant `last_read_at`
 *   3. cap the fetch at UNREAD_SCAN_CAP rows
 *
 * The cap makes the answer exact up to that many unread messages and a floor
 * beyond it. The badge renders "99+" long before then, so the cap is invisible
 * and the query stays O(unread), not O(history).
 *
 * Counted per (thread, subaccount): messages after that member's own
 * `last_read_at`, excluding messages the member sent. A member who has never
 * read a thread counts every message in it, which is what "unread" means on a
 * first visit.
 *
 * @returns {Promise<number>}
 */
const UNREAD_SCAN_CAP = 500;

export async function countUnreadLookInto(userId) {
  const numericUserId = Number(userId);
  if (!Number.isFinite(numericUserId) || numericUserId <= 0) return 0;

  const { data: subaccounts, error: saError } = await supabase
    .from("verse_sub_accounts")
    .select("id")
    .eq("user_id", numericUserId);
  if (saError) throw saError;

  const subaccountIds = (subaccounts || []).map((row) => Number(row.id)).filter(Boolean);
  if (subaccountIds.length === 0) return 0;

  const { data: members, error: memberError } = await supabase
    .from("dm_members")
    .select("thread_id, subaccount_id, last_read_at")
    .in("subaccount_id", subaccountIds);
  if (memberError) throw memberError;

  const memberships = members || [];
  if (memberships.length === 0) return 0;

  // (1) Thread-level prefilter. `dm_threads.last_message_at` is maintained on
  // send, so this rules out quiet threads without touching dm_messages.
  const { data: threads, error: threadError } = await supabase
    .from("dm_threads")
    .select("id, last_message_at")
    .in("id", [...new Set(memberships.map((row) => row.thread_id))]);
  if (threadError) throw threadError;

  const lastMessageAt = new Map((threads || []).map((row) => [String(row.id), row.last_message_at]));
  const live = memberships.filter((membership) => {
    const newest = lastMessageAt.get(String(membership.thread_id));
    if (!newest) return false; // no messages at all
    return !membership.last_read_at || newest > membership.last_read_at;
  });
  if (live.length === 0) return 0;

  // (2) Exact counts from the database's delivery rule (media safety §3.2):
  // a held or hidden message is nobody's unread, and a released one counts
  // from its release. One call per subaccount with new activity.
  const bySubaccount = new Map();
  for (const membership of live) {
    const key = Number(membership.subaccount_id);
    if (!bySubaccount.has(key)) bySubaccount.set(key, []);
    bySubaccount.get(key).push(membership.thread_id);
  }
  const counted = await dmUnreadCounts(bySubaccount);
  if (counted) return counted.total;
  return countUnreadLookIntoLegacy({ live, subaccountIds });
}

/**
 * dm_thread_unread_counts_v1 for each subaccount (thread → count), or null
 * when this schema does not have the function yet (old schema: legacy path).
 */
async function dmUnreadCounts(threadIdsBySubaccount) {
  const entries = [...threadIdsBySubaccount.entries()];
  const answers = await Promise.all(entries.map(([subaccountId, threadIds]) => supabase.rpc("dm_thread_unread_counts_v1", {
    p_subaccount_id: subaccountId, p_thread_ids: threadIds,
  })));
  const missing = answers.find(({ error }) => error && /PGRST202|42883/.test(String(error.code || "")));
  if (missing) return null;
  const failed = answers.find(({ error }) => error);
  if (failed) throw failed.error;
  const bySubaccount = new Map();
  let total = 0;
  answers.forEach(({ data }, index) => {
    const counts = new Map((data || []).map((row) => [String(row.thread_id), Number(row.unread_count) || 0]));
    bySubaccount.set(entries[index][0], counts);
    for (const value of counts.values()) total += value;
  });
  return { total, bySubaccount };
}

// The pre-migration count (no dm_thread_unread_counts_v1): bounded scan.
async function countUnreadLookIntoLegacy({ live, subaccountIds }) {
  // (2) Floor the scan. A membership that has never been read has no floor,
  // so the whole fetch is unfloored in that case — correct, and still capped.
  const floors = live.map((membership) => membership.last_read_at);
  const floor = floors.includes(null) || floors.includes(undefined)
    ? null
    : floors.slice().sort()[0];

  // Unread follows delivery (visible_at): a held message is nobody's unread.
  const { data: messages, error: messageError } = await withDmDelivery((column) => {
    let query = supabase
      .from("dm_messages")
      .select(`thread_id, sender_subaccount_id, created_at${column ? ", visible_at" : ""}`)
      .in("thread_id", [...new Set(live.map((membership) => membership.thread_id))])
      .not("sender_subaccount_id", "in", `(${subaccountIds.join(",")})`);
    if (column) {
      query = orderByDelivery(deliveredBetween(query, { table: "dm_messages", after: floor || null }), { ascending: false });
    } else {
      query = query.order("created_at", { ascending: false });
      if (floor) query = query.gt("created_at", floor);
    }
    return query.limit(UNREAD_SCAN_CAP); // (3)
  });
  if (messageError) throw messageError;

  // Index by thread once, then fold. The previous shape compared every
  // membership against every message — O(memberships x messages) per poll.
  const byThread = new Map();
  for (const message of messages || []) {
    const key = String(message.thread_id);
    if (!byThread.has(key)) byThread.set(key, []);
    byThread.get(key).push(message);
  }

  // Fold per membership, not per thread: one user can hold two subaccounts in
  // the same Verse thread, each with its own read position.
  let total = 0;
  for (const membership of live) {
    const bucket = byThread.get(String(membership.thread_id));
    if (!bucket) continue;
    for (const message of bucket) {
      if (Number(message.sender_subaccount_id) === Number(membership.subaccount_id)) continue;
      if (membership.last_read_at && !((message.visible_at || message.created_at) > membership.last_read_at)) continue;
      total += 1;
    }
  }

  return total;
}

export async function getLookIntoSummaries(req, res) {
  try {
    const userId = req.session.user.id;

    // 1. Get user's verse subaccounts (incl. instance verse_id so we can
    //    surface slug + defaultSurface for self-verses on enter-verse).
    const { data: subaccounts, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, versetype, verse_id")
      .eq("user_id", userId)
      .is("deactivated_at", null);

    if (saErr) throw saErr;
    if (!subaccounts || subaccounts.length === 0) {
      return res.json({ summaries: [] });
    }

    // Batch-load verse rows for the instance-aware subaccounts so we can
    // pass slug / defaultSurface / isPredefined into the Look Into summary.
    // Predefined-only subaccounts (verse_id NULL) keep the legacy
    // template-keyed path. Failure here is non-fatal — Look Into degrades
    // to the verseKey route.
    const verseIdSet = [...new Set(
      (subaccounts || [])
        .map((sa) => Number(sa?.verse_id))
        .filter((id) => Number.isFinite(id) && id > 0)
    )];
    // Store the raw verse row so we can build the Phase 5 canonical instance
    // context (verseId/slug/templateKey/recipeKey/defaultSurface/safe route) for
    // each self-verse subaccount, not just slug/defaultSurface.
    const versesById = new Map();
    if (verseIdSet.length > 0) {
      const { data: verseRows } = await supabase
        .from("verses")
        .select("verse_id, slug, is_predefined, template_key, compiled_payload, owner_user_id, status, governance")
        .in("verse_id", verseIdSet)
        // A3 (Translation Layer V2): an archived or discarded Verse must not be
        // offered as somewhere to look into. The seat survives archiving, so the
        // seat is dropped below rather than the Verse being rendered routeless.
        .not("status", "in", TERMINAL_STATUS_IN_LIST);
      for (const v of verseRows || []) {
        versesById.set(Number(v.verse_id), v);
      }
    }

    // Drop every seat bound to a Verse that did not come back — it is archived
    // or discarded. A seat with no `verse_id` at all is a legacy predefined seat
    // and keeps the template-keyed path.
    const servableSubaccounts = subaccounts.filter((sa) => {
      const vid = Number(sa?.verse_id);
      if (!Number.isFinite(vid) || vid <= 0) return true;
      return versesById.has(vid);
    });
    if (servableSubaccounts.length === 0) {
      return res.json({ summaries: [] });
    }

    // Communication is recipe-owned. Build the canonical instance context once
    // per seat, then resolve a medium from the recipe registry. In particular,
    // a self-Verse using the shared `aesthetic_club` template does NOT inherit
    // DMs merely because that legacy template is DM-capable.
    const contextBySubaccount = new Map();
    const communicationBySubaccount = new Map();
    for (const sa of servableSubaccounts) {
      const verseRow = versesById.get(Number(sa.verse_id)) || null;
      const context = buildLookIntoInstanceContext({
        verse: verseRow,
        subaccount: { id: sa.id, verse_id: sa.verse_id, versetype: sa.versetype, user_id: userId },
        participant: { userId, subaccountId: sa.id },
        legacy: { verseType: sa.versetype, versetype: sa.versetype },
      });
      contextBySubaccount.set(String(sa.id), context);
      communicationBySubaccount.set(String(sa.id), resolveLookIntoCommunicationProfile({
        recipeKey: context.lookIntoContext.recipeKey,
        isPredefined: context.lookIntoContext.isPredefined === true,
      }));
    }

    // 2. Batch: get ALL memberships for all subaccounts at once
    const allSubAccIds = servableSubaccounts
      .filter((sa) => communicationBySubaccount.get(String(sa.id))?.medium === LOOK_INTO_MEDIUM.DIRECT_MESSAGE)
      .map((sa) => sa.id);
    let allMemberships = [];
    if (allSubAccIds.length > 0) {
      const { data, error } = await supabase
        .from("dm_members")
        .select("thread_id, subaccount_id, last_read_at")
        .in("subaccount_id", allSubAccIds);
      if (error) throw error;
      allMemberships = data || [];
    }

    // Group memberships by subaccount
    const membershipsBySa = new Map();
    for (const m of allMemberships || []) {
      const key = String(m.subaccount_id);
      if (!membershipsBySa.has(key)) membershipsBySa.set(key, []);
      membershipsBySa.get(key).push(m);
    }

    // 3 + 4. Batch: get ALL threads, and ALL dm_members for thread-level
    // member resolution. Both depend only on allThreadIds, so they share one
    // round trip instead of two.
    const allThreadIds = [...new Set((allMemberships || []).map((m) => m.thread_id))];
    let threadsMap = new Map();
    let allDmMembers = [];
    if (allThreadIds.length > 0) {
      const [{ data: allThreads }, { data: threadMemberRows }] = await Promise.all([
        supabase
          .from("dm_threads")
          .select("id, title, last_message_text, last_message_text_enc, last_message_at, last_sender_subaccount_id, verse_type, is_group")
          .in("id", allThreadIds)
          .order("last_message_at", { ascending: false }),
        supabase
          .from("dm_members")
          .select("thread_id, subaccount_id")
          .in("thread_id", allThreadIds),
      ]);

      // A sealed preview lives in `last_message_text_enc`. The rows are opened
      // here, once, so every summary below reads plain text and no envelope
      // is ever a `lastMessagePreview`.
      for (const t of openThreadRows({ rows: allThreads || [] })) {
        threadsMap.set(String(t.id), t);
      }
      allDmMembers = threadMemberRows || [];
    }
    const dmMembersByThread = new Map();
    for (const m of allDmMembers) {
      const key = String(m.thread_id);
      if (!dmMembersByThread.has(key)) dmMembersByThread.set(key, []);
      dmMembersByThread.get(key).push(m.subaccount_id);
    }

    // 5. Batch: collect all subaccount IDs we need profiles for
    const profileSubAccIds = new Set();
    for (const members of dmMembersByThread.values()) {
      for (const id of members) profileSubAccIds.add(id);
    }
    // Add last_sender IDs
    for (const t of threadsMap.values()) {
      if (t.last_sender_subaccount_id) profileSubAccIds.add(t.last_sender_subaccount_id);
    }

    let profileMap = new Map();
    if (profileSubAccIds.size > 0) {
      const { data: profiles } = await supabase
        .from("verse_sub_accounts")
        .select("id, profiledata")
        .in("id", [...profileSubAccIds]);

      for (const p of profiles || []) {
        profileMap.set(p.id, p.profiledata || {});
      }
    }

    // 6. Per seat: one summary (or null). Unread counts stay one query per
    // subaccount instead of per thread. Seats run with bounded concurrency
    // (see mapInOrderWithConcurrency); results keep seat order, so the stable
    // sortLookIntoSummaries breaks ties exactly as the serial loop did.
    // Metadata is read once (5-minute in-memory cache) rather than per seat,
    // so concurrent seats cannot stampede a cold cache.
    const metadataByKey = await getAllVerseMetadata();

    const buildSeatSummary = async (sa) => {
      const verseMeta = metadataByKey.get(sa.versetype) || null;
      const memberships = membershipsBySa.get(String(sa.id)) || [];
      const verseRow = versesById.get(Number(sa.verse_id)) || null;
      const communicationProfile = communicationBySubaccount.get(String(sa.id));

      // Phase 5: canonical instance context for this subaccount's verse. Carries
      // verseId/slug/templateKey/recipeKey/defaultSurface + a SAFE route (never
      // /verse/aesthetic_club). Self-verses are kept distinct by verseId even
      // though they all share template_key = aesthetic_club.
      const { instanceRef, lookIntoContext } = contextBySubaccount.get(String(sa.id));
      const instanceFields = {
        verseId: lookIntoContext.verseId || sa.verse_id || null,
        slug: lookIntoContext.slug || null,
        isPredefined: lookIntoContext.isPredefined === true,
        defaultSurface: lookIntoContext.defaultSurface || null,
        templateKey: lookIntoContext.templateKey || null,
        legacyVerseKey: lookIntoContext.legacyVerseKey || sa.versetype || null,
        recipeKey: lookIntoContext.recipeKey || null,
        recipeInstanceId: lookIntoContext.recipeInstanceId || null,
        navTarget: lookIntoContext.navTarget || null,
        nativeFontFamily: String(
          verseRow?.compiled_payload?.manifest?.runtime?.designTokens?.fontDisplay
          || verseRow?.compiled_payload?.manifest?.runtime?.themeTokens?.fontDisplay
          || "",
        ).trim() || null,
      };
      const verseName = String(
        verseRow?.compiled_payload?.name
        || verseRow?.compiled_payload?.manifest?.name
        || verseMeta?.displayName
        || sa.versetype,
      ).trim() || sa.versetype;

      if (!isLookIntoCommunicationEligible(communicationProfile)) {
        // Unknown/future self-Verse recipes are intentionally absent until they
        // register an adapter. Falling back to template DMs would invent a
        // communication product the Verse does not own.
        return null;
      }

      if (communicationProfile.medium !== LOOK_INTO_MEDIUM.DIRECT_MESSAGE) {
        try {
          const targets = await listRecipeCommunicationTargets({
            profile: communicationProfile,
            verse: verseRow,
            subaccount: sa,
            userId,
          });
          // Reply targets are participation-driven. A joined Verse with no
          // interaction does not emit a fake empty channel/discussion row.
          if (!targets.length) return null;
          const topTarget = targets[0];
          const capabilityFlags = {
            canReply: targets.some((target) => target?.capabilities?.canReply === true),
            canPreview: true,
            canSendMedia: targets.some((target) => target?.capabilities?.canSendMedia === true),
            canEnterVerse: !!lookIntoContext.navTarget,
          };
          const summary = buildLookIntoSummary({
            verseKey: sa.versetype,
            verseName,
            fontClass: verseMeta?.fontClass,
            accentColor: verseMeta?.accentColor,
            iconUrl: verseMeta?.iconUrl,
            subaccountId: sa.id,
            unreadCount: targets.reduce((sum, target) => sum + Number(target?.unreadCount || 0), 0),
            lastMessage: topTarget?.lastMessageAt
              ? {
                  senderName: topTarget.title,
                  body: topTarget.lastMessagePreview,
                  sentAt: topTarget.lastMessageAt,
                }
              : null,
            lastActivityAt: topTarget?.lastMessageAt || null,
            ...instanceFields,
            communicationModel: communicationProfile,
            targets,
          });
          summary.capabilities = capabilityFlags;
          summary.enterVerseUrl = buildLookIntoEnterUrl(instanceRef, {
            surface: instanceFields.defaultSurface,
            querySurface: communicationProfile.medium,
          });
          return summary;
        } catch (adapterError) {
          logger.warn({
            err: adapterError,
            context: "lookInto.getLookIntoSummaries.recipeAdapter",
            verseId: instanceFields.verseId,
            recipeKey: instanceFields.recipeKey,
          }, "Recipe communication targets could not be projected");
          return null;
        }
      }

      // Instance-aware capabilities: for self-verses the grant is bound to this
      // resolved instance (verseId + the viewer's subaccount), not the shared
      // aesthetic_club key. The viewer holds this subaccount, so isMember=true.
      const caps = resolveLookIntoCapabilities({
        ref: instanceRef,
        isMember: true,
        baseCapabilities: {
          canReply: isCapable(sa.versetype, "verse.messaging.reply"),
          canPreview: isCapable(sa.versetype, "verse.thread.preview"),
          canSendMedia: isCapable(sa.versetype, "verse.messaging.reply"),
        },
      });
      const capabilityFlags = {
        canReply: caps.canReply,
        canPreview: caps.canPreview,
        canSendMedia: caps.canSendMedia,
        canEnterVerse: caps.canEnterVerse,
      };

      // Safe enter URL: predefined keeps the exact legacy template-keyed link
      // (one verse per key); self-verses route by slug and fail closed (null)
      // rather than collapse onto /verse/aesthetic_club.
      const enterUrlFor = (threadId) => {
        if (instanceFields.isPredefined) {
          return threadId != null
            ? buildEnterVerseUrl(sa.versetype, threadId)
            : `/verse/${encodeURIComponent(sa.versetype)}?surface=messaging`;
        }
        return buildLookIntoEnterUrl(instanceRef, { threadId, surface: instanceFields.defaultSurface });
      };

      if (memberships.length === 0) {
        // A DM medium has reply targets only when the viewer belongs to an
        // actual thread. Do not manufacture the old "Direct thread / No
        // messages yet" placeholder from Verse membership alone.
        return null;
      }

      const lastReadMap = new Map(memberships.map((m) => [String(m.thread_id), m.last_read_at]));
      const saThreadIds = memberships.map((m) => m.thread_id);

      // Filter threads for this verse
      const threads = saThreadIds
        .map((tid) => threadsMap.get(String(tid)))
        .filter((t) => t && t.verse_type === sa.versetype)
        .sort((a, b) => {
          const at = a.last_message_at || "";
          const bt = b.last_message_at || "";
          return bt > at ? 1 : bt < at ? -1 : 0;
        });

      if (threads.length === 0) {
        return null;
      }

      // Batch unread count: one query for all threads of this subaccount
      // Count messages not from self, after last_read_at, grouped by thread
      const unreadThreadIds = threads
        .filter((t) => {
          if (!t.last_message_at) return false;
          if (t.last_sender_subaccount_id === sa.id) return false;
          const lr = lastReadMap.get(String(t.id));
          return !lr || t.last_message_at > lr;
        })
        .map((t) => t.id);

      let unreadByThread = new Map();
      // Exact per-thread counts by the database's delivery rule (held and
      // hidden messages excluded); the legacy batch scan only on an old schema.
      const counted = unreadThreadIds.length > 0 ? await dmUnreadCounts(new Map([[Number(sa.id), unreadThreadIds]])) : null;
      if (counted) unreadByThread = counted.bySubaccount.get(Number(sa.id)) || new Map();
      else if (unreadThreadIds.length > 0) {
        // Get earliest last_read_at to use as floor filter
        const minLastRead = memberships
          .filter((m) => unreadThreadIds.includes(m.thread_id) && m.last_read_at)
          .map((m) => m.last_read_at)
          .sort()[0] || null;

        // Fetch unread messages in batch
        const { data: unreadRows } = await withDmDelivery((column) => {
          let unreadQuery = supabase
            .from("dm_messages")
            .select("thread_id")
            .in("thread_id", unreadThreadIds)
            .neq("sender_subaccount_id", sa.id);
          if (column) return deliveredBetween(unreadQuery, { table: "dm_messages", after: minLastRead || null });
          if (minLastRead) {
            unreadQuery = unreadQuery.gt("created_at", minLastRead);
          }
          return unreadQuery;
        });
        for (const row of unreadRows || []) {
          const tid = String(row.thread_id);
          const lr = lastReadMap.get(tid);
          // We fetched from minLastRead but each thread has its own last_read_at
          // For threads without last_read_at, all messages count
          // For threads with last_read_at > minLastRead, we already filtered globally
          // This is an approximation; for exact counts we'd need per-thread filtering
          // but it's much better than N+1
          unreadByThread.set(tid, (unreadByThread.get(tid) || 0) + 1);
        }
      }

      let totalUnread = 0;
      for (const [, count] of unreadByThread) totalUnread += count;

      // Last message preview
      let lastMessage = null;
      const topThread = threads[0];
      if (topThread?.last_message_text) {
        const senderPd = profileMap.get(topThread.last_sender_subaccount_id) || {};
        lastMessage = {
          senderName: senderPd.displayName || senderPd.username || "Unknown",
          body: topThread.last_message_text,
          sentAt: topThread.last_message_at,
          threadId: topThread.id,
          threadTitle: topThread.title,
        };
      }

      // Build thread summaries from batched data (no per-thread queries)
      const threadSummaries = threads.slice(0, 10).map((thread) => {
        const memberIds = dmMembersByThread.get(String(thread.id)) || [];
        const otherIds = memberIds.filter((id) => id !== sa.id);
        const otherParties = otherIds.map((id) => {
          const pd = profileMap.get(id) || {};
          return {
            subaccountId: id,
            displayName: pd.displayName || pd.username || "Unknown",
            pfp: pd.profilePicture || pd.pfp || null,
          };
        });

        return {
          threadId: thread.id,
          title: thread.title || null,
          isGroup: thread.is_group || false,
          otherParties,
          lastMessagePreview: thread.last_message_text || null,
          lastMessageAt: thread.last_message_at || null,
          unreadCount: unreadByThread.get(String(thread.id)) || 0,
          enterVerseUrl: enterUrlFor(thread.id),
          capabilities: { ...capabilityFlags },
        };
      });

      const summary = buildLookIntoSummary({
        verseKey: sa.versetype,
        verseName,
        fontClass: verseMeta?.fontClass,
        accentColor: verseMeta?.accentColor,
        iconUrl: verseMeta?.iconUrl,
        subaccountId: sa.id,
        unreadCount: totalUnread,
        lastMessage,
        lastActivityAt: threads[0]?.last_message_at || null,
        ...instanceFields,
        communicationModel: communicationProfile,
        targets: threadSummaries.map((thread) => ({
          ...thread,
          targetId: buildCommunicationTargetId("dm", thread.threadId),
          targetType: "dm_thread",
          surfaceKind: LOOK_INTO_MEDIUM.DIRECT_MESSAGE,
          selfSubaccountId: sa.id,
        })),
      });

      summary.threads = threadSummaries;
      summary.capabilities = { ...capabilityFlags };
      summary.enterVerseUrl = enterUrlFor(lastMessage?.threadId || null);

      return summary;
    };

    const summaries = (await mapInOrderWithConcurrency(
      servableSubaccounts,
      LOOK_INTO_SEAT_CONCURRENCY,
      buildSeatSummary,
    )).filter(Boolean);

    const sorted = projectMediaDeep(sortLookIntoSummaries(summaries));
    return res.json({ summaries: sorted });
  } catch (err) {
    logger.error({ err, context: "lookInto.getLookIntoSummaries" }, "Failed to fetch Look Into summaries");
    return res.status(500).json({ error: "Failed to fetch Look Into summaries" });
  }
}

// ─── GET /rora/main/messages/look-into/thread ───────────────────────

export async function getLookIntoThread(req, res) {
  try {
    const userId = req.session.user.id;
    const { verseKey, threadId, verseId, cursor, since, limit: limitStr } = req.query;

    if (!verseKey || !threadId) {
      return res.status(400).json({ error: "verseKey and threadId are required" });
    }

    if (!isCapable(verseKey, "verse.thread.preview")) {
      return res.status(400).json({ error: "Thread preview not supported for this verse" });
    }

    // Phase 5: resolve the participant subaccount by INSTANCE. Self-verses resolve
    // by (user_id, verse_id) — never by (user_id, aesthetic_club), which 403s when
    // the user has multiple self-verses and can preview the wrong thread.
    const resolved = await resolveLookIntoActor({ userId, verseKey, verseId, select: "id" });
    if (!resolved.ok) {
      return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
    }
    const sa = resolved.subaccount;

    // threadId is UUID string — pass as-is
    const isMember = await isSubAccMemberOfThread({ threadId, subAccId: sa.id });
    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const requestedLimit = Math.max(1, Math.min(Number(limitStr) || 40, 100));
    const sinceCursor = since || cursor;
    // A since read follows delivery order (visible_at, id) and never returns a
    // held row; a first read keeps its creation order (the owner's held rows
    // are filtered to the owner by the read filter).
    const { data: messages, error: msgErr } = await withDmDelivery((delivery) => {
      let q = supabase
        .from("dm_messages")
        .select(`
          id, thread_id, sender_subaccount_id, content, content_enc, media_url, media_type,
          media_storage_provider, media_storage_bucket, media_storage_object_key,
          attachments, reply_to_message_id, created_at,${delivery ? " visible_at, media_admission," : ""}
          sender:verse_sub_accounts!dm_messages_sender_subaccount_id_fkey (id, profiledata)
        `)
        .eq("thread_id", threadId);
      const parsed = sinceCursor ? parseCursor(sinceCursor) : null;
      if (parsed && delivery) {
        // Delivered rows after the cursor, in delivery order; never a held row.
        q = afterDeliveryCursor(orderByDelivery(q, { ascending: true }), parsed, { table: "dm_messages", id: "uuid" });
      } else {
        // Newer is (created_at, id) order: a page that ends inside one instant
        // resumes inside it (contracts/messageCursor.js).
        q = q.order("created_at", { ascending: true }).order("id", { ascending: true });
        if (parsed) q = afterMessageCursor(q, parsed, { id: "uuid" });
      }
      return q.limit(requestedLimit + 1);
    });
    if (msgErr) throw msgErr;

    // Opened before anything shapes, filters or cursors them: a sealed body
    // becomes `content`, and `content_enc` does not survive the read.
    const rows = openMessageRows({ table: "dm_messages", rows: messages || [] });
    const hasMore = rows.length > requestedLimit;
    const paged = rows.slice(0, requestedLimit);

    const { data: thread } = await supabase
      .from("dm_threads")
      .select("id, verse_type, is_group, title, updated_at")
      .eq("id", threadId)
      .maybeSingle();

    const normalized = paged.map(normalizeMessage);
    const filtered = await filterVerseDmMessages(normalized, userId);
    // A since page continues in delivery order; a first read was ordered by
    // creation, so its cursor is the last row's creation time (a delivery-time
    // cursor there could skip rows delivered before a late release).
    const last = paged[paged.length - 1];
    const nextCursor = last ? (sinceCursor ? buildCursor(last) : `${last.created_at}|${last.id}`) : null;

    // Phase 5: canonical instance context for re-entry. Self-verses carry
    // verseId/slug/recipeKey/defaultSurface + a safe route; the enter URL routes
    // by slug (never /verse/aesthetic_club). Predefined keeps the legacy link.
    const { instanceRef, lookIntoContext } = buildLookIntoInstanceContext({
      verse: resolved.verseRow,
      subaccount: { id: sa.id, verse_id: resolved.verseRow?.verse_id ?? null, versetype: verseKey, user_id: userId },
      participant: { userId, subaccountId: sa.id },
      thread: thread || { id: threadId },
      legacy: { verseType: verseKey, versetype: verseKey, isPredefined: !resolved.isSelf },
    });
    const safeEnterUrl = resolved.isSelf
      ? buildLookIntoEnterUrl(instanceRef, { threadId, surface: lookIntoContext.defaultSurface })
      : buildEnterVerseUrl(verseKey, threadId);

    return res.json({
      threadId,
      verseKey,
      thread: thread || null,
      messages: filtered,
      selfSubaccountId: sa.id,
      pagination: { hasMore, nextCursor },
      enterVerseUrl: safeEnterUrl,
      lookIntoContext,
    });
  } catch (err) {
    logger.error({ err, context: "lookInto.getLookIntoThread" }, "Failed to fetch Look Into thread");
    return res.status(500).json({ error: "Failed to fetch thread" });
  }
}

// ─── POST /rora/main/messages/look-into/send ────────────────────────

export async function sendLookIntoMessage(req, res) {
  // prepare → commit (the insert) → committed (thread preview, read mark,
  // activity). Look Into has no idempotency key, so a failure that may follow a
  // commit must not invite a blind retry: it is outcome_unknown (the client
  // rereads the thread), never temporarily_unavailable.
  let phase = "prepare";
  try {
    const userId = req.session.user.id;
    const { verseKey, threadId, verseId, text, replyToMessageId, gif } = req.body;

    if (!verseKey || !threadId) {
      return res.status(400).json({ error: "verseKey and threadId are required" });
    }

    if (!isCapable(verseKey, "verse.messaging.reply")) {
      return res.status(400).json({ error: "Reply not supported for this verse" });
    }

    // Phase 5: resolve the SENDER subaccount by INSTANCE. A self-verse send
    // resolves by (user_id, verse_id) and FAILS CLOSED if verseId is missing —
    // it never sends into the wrong self-verse via the shared aesthetic_club key.
    const resolved = await resolveLookIntoActor({ userId, verseKey, verseId, select: "id, profiledata" });
    if (!resolved.ok) {
      return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
    }
    const sa = resolved.subaccount;

    const isMember = await isSubAccMemberOfThread({ threadId, subAccId: sa.id });
    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    // Block check: look up other thread members' user_ids and check for blocks
    try {
      const { data: members } = await supabase
        .from("dm_members")
        .select("sub_account_id")
        .eq("thread_id", threadId)
        .neq("sub_account_id", sa.id)
        .limit(10);

      if (members && members.length > 0) {
        const subAccIds = members.map((m) => m.sub_account_id);
        const { data: subAccRows } = await supabase
          .from("verse_sub_accounts")
          .select("user_id")
          .in("id", subAccIds);

        const otherUserIds = (subAccRows || []).map((r) => Number(r.user_id)).filter(Number.isFinite);
        for (const otherUserId of otherUserIds) {
          const blocked = await blockModel.isBlocked(userId, otherUserId);
          if (blocked) {
            return res.status(403).json({
              error: "Cannot send message to this user",
              code: "blocked_user",
            });
          }
        }
      }
    } catch (blockErr) {
      logger.warn({ err: blockErr, context: "lookInto.sendLookIntoMessage" }, "Block check failed");
      return res.status(403).json({
        error: "Unable to verify messaging permissions right now.",
        code: "block_check_unavailable",
      });
    }

    // Media is admitted privately (contract §3.3): staged, described in the
    // row's `media_admission`, held in the insert transaction, and announced
    // only by the release outbox drainer. Text-only sends are unchanged.
    const files = req.files || [];
    let gifAttachment = null;
    if (gif) {
      const { gif: parsedGif, error: gifError } = parseAndValidateGif(gif);
      if (gifError) {
        return res.status(400).json({ error: gifError.message, code: gifError.code });
      }
      gifAttachment = parsedGif;
    }
    const messageText = text ? String(text).trim() : null;
    if (!messageText && files.length === 0 && !gifAttachment) {
      return res.status(400).json({ error: "text or attachments required" });
    }
    if (files.length > 0 || gifAttachment) {
      return await sendHeldLookIntoMessage(req, res, { sa, threadId, verseKey, messageText, files, gifAttachment, replyToMessageId });
    }

    const attachments = [];

    // Insert message — threadId passed as string (UUID)
    const primaryAttachment = attachments[0] || null;
    phase = "commit";
    const message = await insertDmMessage({
      threadId,
      senderSubAccId: sa.id,
      content: messageText,
      mediaUrl: primaryAttachment?.url || null,
      mediaType: primaryAttachment?.type || null,
      mediaStorageProvider: primaryAttachment?._storageObjectKey ? "supabase" : null,
      mediaStorageBucket: primaryAttachment?._storageObjectKey
        ? (process.env.SUPABASE_MEDIA_BUCKET || "rora-media")
        : null,
      mediaStorageObjectKey: primaryAttachment?._storageObjectKey || null,
      replyToMessageId: replyToMessageId || null,
    });
    phase = "committed";

    // Fire-and-forget write-time moderation
    moderateVerseDm(message, verseKey).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    await touchDmThread({
      threadId,
      lastMessageText: messageText ? messageText.slice(0, 100) : "[attachment]",
      lastSenderSubAccId: sa.id,
    });

    // Auto-mark sender as read using DB time
    await supabase.rpc("mark_dm_thread_read", {
      p_thread_id: threadId,
      p_subaccount_id: sa.id,
    });

    // Activity events (fire-and-forget)
    try {
      const memberIds = await getDmThreadMemberSubAccIds({ threadId });
      const otherMembers = memberIds.filter((id) => id !== sa.id);
      const senderName = sa.profiledata?.displayName || sa.profiledata?.username || "Someone";
      const preview = messageText ? messageText.slice(0, 60) : "[attachment]";

      for (const recipientId of otherMembers) {
        // Verse's rules (contracts/verseDmActivity.js): the recipient's
        // notifications.dms, and Verse's rollup key, so Look Into and Verse
        // (and a later media release) share one activity row per sender.
        if (!(await recipientWantsDmActivity({ recipientSubAccId: recipientId, verseType: verseKey, readSettings: getVerseSettingsForSubAccId }))) continue;
        await upsertDmMessageActivity({
          verseType: verseKey,
          recipientSubAccId: recipientId,
          actorSubAccId: sa.id,
          threadId,
          messagePreview: preview,
          actor: { subAccId: sa.id, name: senderName },
          dedupeKey: verseDmActivityDedupeKey({ verseType: verseKey, threadId, senderSubaccountId: sa.id }),
        });
      }
    } catch (actErr) {
      logger.error({ err: actErr, context: "lookInto.sendLookIntoMessage" }, "Activity creation failed");
    }

    // Ring the recipients' Messages badge. Look Into threads are keyed by
    // subaccount, so the model resolves seats back to the people who own them
    // — the badge counts per person, not per Verse seat.
    messageSignalModel
      .lookIntoRecipients(threadId, sa.id)
      .then((recipientUserIds) => messageSignalModel.signalUnread({
        recipientUserIds,
        source: messageSignalModel.SIGNAL_SOURCES.LOOK_INTO,
        threadId,
      }))
      .catch((err) => logger.error(
        { err, context: "lookInto.sendLookIntoMessage.signal", threadId },
        "Unread signal fan-out failed"
      ));

    return res.json({
      success: true,
      message: {
        id: message.id,
        messageId: message.id,
        threadId,
        senderSubaccountId: sa.id,
        senderDisplayName: sa.profiledata?.displayName || sa.profiledata?.username || "Unknown",
        senderPfp: projectMediaUrl(sa.profiledata?.profilePicture || sa.profiledata?.pfp || null),
        text: messageText,
        attachments: [],
        replyToMessageId: replyToMessageId || null,
        createdAt: message.created_at,
        visibleAt: deliveredAtOf(message, "dm_messages"),
      },
    });
  } catch (err) {
    const typed = phase === "commit" ? (isTypedMediaError(err) ? err : classifyCommitError(err).typed)
      : phase === "committed" ? mediaError("outcome_unknown")
        : (toTypedMediaError(err) || classifyPrecommitError(err));
    if (typed) return sendLookIntoTypedError(res, typed);
    logger.error({ err, context: "lookInto.sendLookIntoMessage" }, "Failed to send Look Into message");
    return res.status(500).json({ error: "Failed to send message" });
  }
}

// Look Into answers carry `error` beside the typed `code`/`message` it always had.
function sendLookIntoTypedError(res, typed) {
  const mapped = mediaErrorResponse(typed);
  if (!mapped) return false;
  for (const [name, value] of Object.entries(mapped.headers)) res.set(name, value);
  res.status(mapped.status).json({ ...mapped.body, error: mapped.body.message });
  return true;
}

function lookIntoAttachmentFor(file, uploaded, extra = null) {
  const mimeBase = (file.mimetype || "").split("/")[0];
  return {
    type: mimeBase === "image" ? "image" : mimeBase === "video" ? "video" : "file",
    url: uploaded.publicUrl,
    name: file.originalname || null,
    size: file.size || null,
    mime: file.mimetype || null,
    ...(extra || {}),
    _storageObjectKey: uploaded.objectKey || null,
  };
}

/** One insert: the row, its attachments and its admission, held by the database. */
async function insertHeldDmMessage({ threadId, senderSubAccId, content, attachments, replyToMessageId, mediaAdmission }) {
  const id = randomUUID();
  const primary = attachments[0] || null;
  const { data, error } = await supabase
    .from("dm_messages")
    .insert({
      id,
      thread_id: threadId,
      sender_subaccount_id: senderSubAccId,
      ...messageColumns({ table: "dm_messages", id, text: content }),
      media_url: primary?.url || null,
      media_type: primary?.type || null,
      media_storage_provider: primary?._storageObjectKey ? "supabase" : null,
      media_storage_bucket: primary?._storageObjectKey ? (process.env.SUPABASE_MEDIA_BUCKET || "rora-media") : null,
      media_storage_object_key: primary?._storageObjectKey || null,
      attachments: attachments.map(({ _storageObjectKey, ...attachment }) => attachment),
      reply_to_message_id: replyToMessageId ?? null,
      media_admission: mediaAdmission,
    })
    .select("*")
    .single();
  if (error) throw error;
  return openMessageRow({ table: "dm_messages", row: data });
}

async function sendHeldLookIntoMessage(req, res, { sa, threadId, verseKey, messageText, files, gifAttachment, replyToMessageId }) {
  const ownerId = Number(req.user?.id || req.session?.user?.id);
  let phase = "prepare";
  const objects = [];
  try {
    const mode = await assertMediaAdmissionReady({ surface: "look_into" });
    const folder = `verse-dm/${verseKey}/${threadId}`;
    const attachments = [];
    for (const file of files) {
      const uploaded = await uploadToBucket({ file, folder, ownerId });
      attachments.push(lookIntoAttachmentFor(file, uploaded));
      objects.push(admissionObjectFromUpload(uploaded));
    }
    if (gifAttachment) {
      const fetched = await fetchAllowlistedGif({ url: gifAttachment.url, provider: gifAttachment.provider });
      const uploaded = await uploadToBucket({ file: fetched, folder, ownerId });
      attachments.push(lookIntoAttachmentFor(fetched, uploaded, {
        type: "gif", provider: gifAttachment.provider, providerId: gifAttachment.providerId,
        width: gifAttachment.width ?? null, height: gifAttachment.height ?? null,
      }));
      objects.push(admissionObjectFromUpload(uploaded));
    }
    const mediaAdmission = buildMediaAdmission({ objects, mode });

    phase = "commit";
    const message = await insertHeldDmMessage({
      threadId, senderSubAccId: sa.id, content: messageText, attachments, replyToMessageId, mediaAdmission,
    });
    phase = "committed";
    if (Object.prototype.hasOwnProperty.call(message, "visible_at") && message.visible_at !== null) {
      // The schema did not hold it: withdraw rather than leave it visible.
      logger.error({ context: "media.admission.not_enforced", surface: "look_into" }, "Database did not hold a Look Into media message; withdrawing it");
      await supabase.from("dm_messages").delete().eq("id", message.id)
        .then(({ error }) => { if (error) throw error; })
        .catch((error) => logger.error({ err: error, context: "media.admission.not_enforced" }, "Withdrawing an unheld media message failed"));
      return sendLookIntoTypedError(res, mediaError("media_uploads_paused", { reason: "admission_not_enforced" }));
    }

    // Moderation sees the row WITH its attachments (they are in the insert).
    moderateVerseDm(message, verseKey).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));
    await supabase.rpc("mark_dm_thread_read", { p_thread_id: threadId, p_subaccount_id: sa.id })
      .then(({ error }) => { if (error) throw error; })
      .catch((err) => logger.warn({ err, context: "lookInto.sendHeld.markRead" }, "Sender read marker failed"));
    // No thread preview, activity, doorbell or unread signal until release.
    requestMediaWorkerDispatch();
    noteMediaAdmissionPending();
    logAdmission({ surface: "look_into", objects, outcome: "admitted", held: true });

    let view = null;
    try {
      view = ownerAdmissionView(await latestAdmission(ADMISSION_SUBJECTS.VERSE_DM_MESSAGE, message.id));
    } catch (error) {
      logger.warn({ err: error, context: "lookInto.sendHeld.admissionView" }, "Admission state unavailable for the send response");
    }
    const shaped = {
      id: message.id,
      messageId: message.id,
      threadId,
      senderSubaccountId: sa.id,
      senderDisplayName: sa.profiledata?.displayName || sa.profiledata?.username || "Unknown",
      senderPfp: projectMediaUrl(sa.profiledata?.profilePicture || sa.profiledata?.pfp || null),
      text: messageText,
      attachments: attachments.map((attachment) => {
        const projected = projectLookIntoAttachment(attachment, {
          media_storage_provider: attachment._storageObjectKey ? "supabase" : null,
          media_storage_bucket: attachment._storageObjectKey ? (process.env.SUPABASE_MEDIA_BUCKET || "rora-media") : null,
          media_storage_object_key: attachment._storageObjectKey || null,
        });
        const { _storageObjectKey, ...publicAttachment } = projected;
        return publicAttachment;
      }),
      replyToMessageId: replyToMessageId || null,
      createdAt: message.created_at,
      visibleAt: message.visible_at ?? null,
    };
    return res.json({
      success: true,
      message: withOwnerAdmission(shaped, view || initialOwnerAdmissionView(message.media_admission || mediaAdmission, message.created_at), { held: true }),
    });
  } catch (err) {
    const typed = isTypedMediaError(err) ? err
      : phase === "commit" ? classifyCommitError(err).typed
        : phase === "committed" ? mediaError("outcome_unknown")
          : (toTypedMediaError(err) || classifyPrecommitError(err));
    logAdmission({ surface: "look_into", objects: objects.length ? objects : files, outcome: typed?.code || "failed", held: false,
      storageStatus: typed?.storageStatus, storageStatusCode: typed?.storageStatusCode, source: typed?.source, reason: typed?.reason });
    if (typed && sendLookIntoTypedError(res, typed)) return undefined;
    logger.error({ err, context: "lookInto.sendHeldLookIntoMessage" }, "Failed to send Look Into message");
    return res.status(500).json({ error: "Failed to send message" });
  }
}

// ─── POST /rora/main/messages/look-into/read ────────────────────────

/**
 * Mark a verse DM thread as read from Main.
 * Uses DB server time via RPC to avoid clock skew.
 */
export async function markLookIntoRead(req, res) {
  try {
    const userId = req.session.user.id;
    const { verseKey, threadId, verseId } = req.body;

    if (!verseKey || !threadId) {
      return res.status(400).json({ error: "verseKey and threadId are required" });
    }

    // Phase 5: resolve the subaccount by INSTANCE (self-verse: by verse_id, fail
    // closed when missing) so mark-read can never clear the wrong self-verse's
    // unread state.
    const resolved = await resolveLookIntoActor({ userId, verseKey, verseId, select: "id" });
    if (!resolved.ok) {
      return res.status(resolved.status).json({ error: resolved.error, code: resolved.code });
    }
    const sa = resolved.subaccount;

    // Use RPC to set last_read_at = max(created_at) from dm_messages (DB server time)
    const { data: readAt, error: rpcErr } = await supabase.rpc("mark_dm_thread_read", {
      p_thread_id: threadId,
      p_subaccount_id: sa.id,
    });

    if (rpcErr) throw rpcErr;

    // Compute remaining unread (should be 0 after mark-read unless new messages arrived)
    const { count: remainingUnread } = await withDmDelivery((column) => {
      const query = supabase
        .from("dm_messages")
        .select("id", { count: "exact", head: true })
        .eq("thread_id", threadId)
        .neq("sender_subaccount_id", sa.id);
      return column
        ? deliveredBetween(query, { table: "dm_messages", after: readAt || new Date().toISOString() })
        : query.gt("created_at", readAt || new Date().toISOString());
    });

    // Clear this user's signals for the thread.
    //
    // Clearing is by USER while the read was for one SEAT, so a user holding
    // two seats in this thread can clear the doorbell while the other seat is
    // still unread. That is safe because the signal is only a doorbell: the
    // number always comes from /messages/unread-summary, which counts per
    // seat and stays correct. The cost of the mismatch is at most a delayed
    // ring, which the poll floors.
    messageSignalModel.clearUnreadSignals({
      userId,
      source: messageSignalModel.SIGNAL_SOURCES.LOOK_INTO,
      threadId,
    }).catch((signalErr) => logger.error(
      { err: signalErr, context: "lookInto.markLookIntoRead.signal", threadId },
      "Unread signal clear failed"
    ));

    return res.json({ ok: true, unreadCount: remainingUnread || 0 });
  } catch (err) {
    logger.error({ err, context: "lookInto.markLookIntoRead" }, "Failed to mark Look Into thread as read");
    return res.status(500).json({ error: "Failed to mark as read" });
  }
}
