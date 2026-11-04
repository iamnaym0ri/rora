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
import { unreadCount } from "../contracts/unreadCount.js";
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
} from "./lookIntoInstanceContext.js";
import {
  isSubAccMemberOfThread,
  insertDmMessage,
  touchDmThread,
  getDmThreadMemberSubAccIds,
  upsertDmMessageActivity,
  getVerseSettingsForSubAccId,
} from "../../verseArch/verseModel.js";
import { resolveLookIntoActor, assertLookIntoDmSendAllowed, authorizeLookIntoMessageTarget } from "./lookIntoMessageAccess.js";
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
  isReleasedMessageAdmission,
  logAdmission,
  ownerAdmissionView,
  withOwnerAdmission,
} from "../../shared/mediaAdmission.js";
import { classifyCommitError, classifyPrecommitError, isTypedMediaError, mediaErrorResponse, mediaError, toTypedMediaError } from "../../shared/mediaErrors.js";
import { fetchVerifiedProviderGif } from "../../shared/externalMediaImport.js";
import { requestMediaWorkerDispatch } from "../../shared/mediaWorkerDispatch.js";
import { withOptionalColumn } from "../../shared/schemaCapabilities.js";
import { afterDeliveryCursor, deliveredAtOf, deliveredBetween, orderByDelivery } from "../contracts/deliveryOrder.js";
import { recipientWantsDmActivity, verseDmActivityDedupeKey } from "../contracts/verseDmActivity.js";
import { latestAdmission } from "../models/mediaAdmissionModel.js";
import { noteMediaAdmissionPending, wakeMediaReleaseDrainer } from "./mediaReleaseDrainer.js";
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
 * Current DM contribution for active Look Into seats. Recipe-native aggregate
 * parity is tracked separately in W-09; this function does not fetch content.
 * Delivery/read marks, not cached thread tails, determine unread messages.
 */
export async function countUnreadLookInto(userId) {
  const numericUserId = Number(userId);
  if (!Number.isSafeInteger(numericUserId) || numericUserId <= 0) return 0;
  const { data: subaccounts, error: saError } = await supabase
    .from("verse_sub_accounts")
    .select("id")
    .eq("user_id", numericUserId)
    .is("deactivated_at", null)
    .is("purged_at", null);
  if (saError) throw saError;
  if (!Array.isArray(subaccounts)) throw new Error("Unread seats unavailable");
  const subaccountIds = subaccounts.map((row) => Number(row.id));
  if (subaccountIds.length === 0) return 0;
  const { data: members, error: memberError } = await supabase
    .from("dm_members")
    .select("thread_id, subaccount_id, last_read_at")
    .in("subaccount_id", subaccountIds);
  if (memberError) throw memberError;
  if (!Array.isArray(members)) throw new Error("Unread memberships unavailable");
  const bySubaccount = new Map();
  for (const membership of members) {
    const key = Number(membership.subaccount_id);
    if (!bySubaccount.has(key)) bySubaccount.set(key, []);
    bySubaccount.get(key).push(membership.thread_id);
  }
  return (await dmUnreadCounts(bySubaccount)).total;
}

// Each response fits below the provider's row ceiling. One call covers many
// threads, and a bounded pool covers seats. Never fall back to a capped content
// scan or treat a missing/revoked membership row as a proven zero.
const DM_COUNT_BATCH = 500;
async function dmUnreadCounts(threadIdsBySubaccount) {
  const jobs = [];
  for (const [subaccountId, ids] of threadIdsBySubaccount) {
    const threadIds = [...new Set(ids.map(String))];
    for (let offset = 0; offset < threadIds.length; offset += DM_COUNT_BATCH) {
      jobs.push({ subaccountId, threadIds: threadIds.slice(offset, offset + DM_COUNT_BATCH) });
    }
  }
  const answers = await mapInOrderWithConcurrency(jobs, LOOK_INTO_SEAT_CONCURRENCY, async (job) => {
    const { data, error } = await supabase.rpc("dm_thread_unread_counts_v1", {
      p_subaccount_id: job.subaccountId, p_thread_ids: job.threadIds,
    });
    if (error) throw error;
    if (!Array.isArray(data) || data.length !== job.threadIds.length) throw new Error("Unread counts incomplete");
    const wanted = new Set(job.threadIds);
    const counts = new Map();
    for (const row of data) {
      const id = String(row.thread_id);
      if (!wanted.has(id) || counts.has(id)) throw new Error("Unread count identity mismatch");
      counts.set(id, unreadCount(row.unread_count));
    }
    return { ...job, counts };
  });
  const bySubaccount = new Map();
  let total = 0;
  for (const { subaccountId, counts } of answers) {
    if (!bySubaccount.has(subaccountId)) bySubaccount.set(subaccountId, new Map());
    for (const [id, count] of counts) {
      bySubaccount.get(subaccountId).set(id, count);
      total = unreadCount(total + count);
    }
  }
  return { total, bySubaccount };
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
      .is("deactivated_at", null)
      .is("purged_at", null);

    if (saErr) throw saErr;
    if (!subaccounts || subaccounts.length === 0) {
      return res.json({ summaries: [] });
    }

    // Batch-load verse rows for the instance-aware subaccounts so we can
    // pass slug / defaultSurface / isPredefined into the Look Into summary.
    // Predefined-only subaccounts (verse_id NULL) keep the legacy
    // template-keyed path. Query failure must not masquerade as absent seats.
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
      const { data: verseRows, error: verseError } = await supabase
        .from("verses")
        .select("verse_id, slug, is_predefined, template_key, compiled_payload, owner_user_id, status, governance")
        .in("verse_id", verseIdSet)
        // A3 (Translation Layer V2): an archived or discarded Verse must not be
        // offered as somewhere to look into. The seat survives archiving, so the
        // seat is dropped below rather than the Verse being rendered routeless.
        .not("status", "in", TERMINAL_STATUS_IN_LIST);
      if (verseError) throw verseError;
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
      const [{ data: allThreads, error: threadError }, { data: threadMemberRows, error: memberError }] = await Promise.all([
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

      if (threadError) throw threadError;
      if (memberError) throw memberError;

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
          throw adapterError;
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

      // An own latest reply does not prove older incoming messages were read.
      // Nor can a cached last_message_at prefilter a newly released older row.
      const counted = await dmUnreadCounts(new Map([[Number(sa.id), threads.map((t) => t.id)]]));
      const unreadByThread = counted.bySubaccount.get(Number(sa.id)) || new Map();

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
      await assertLookIntoDmSendAllowed({ userId, threadId, subaccountId: sa.id });
    } catch (blockErr) {
      if (blockErr?.code === "blocked_user") return res.status(403).json({ error: "Cannot send message to this user", code: "blocked_user" });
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
      return await sendHeldLookIntoMessage(req, res, { sa, threadId, verseKey, verseId, messageText, files, gifAttachment, replyToMessageId });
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

// A released ledger is not itself a content projection. Re-authorize the
// native seat/thread, then read and filter the current canonical message.
async function releasedLookIntoMessageView({ ownerId, sa, threadId, verseKey, verseId, message, admission }) {
  const target = await authorizeLookIntoMessageTarget({ userId: ownerId, verseKey, verseId, threadId });
  if (Number(target.subaccountId) !== Number(sa.id)) throw mediaError("outcome_unknown");
  const { data: current, error } = await supabase.from("dm_messages")
    .select("id,thread_id,sender_subaccount_id,content,content_enc,media_url,media_type,media_storage_provider,media_storage_bucket,media_storage_object_key,attachments,reply_to_message_id,created_at,visible_at,media_admission,sender:verse_sub_accounts!dm_messages_sender_subaccount_id_fkey(id,profiledata)")
    .eq("id", message.id).eq("thread_id", threadId).eq("sender_subaccount_id", sa.id).maybeSingle();
  if (error || !current || String(current.id) !== String(message.id) || String(current.thread_id) !== String(threadId)
    || Number(current.sender_subaccount_id) !== Number(sa.id)
    || typeof current.visible_at !== "string" || !Number.isFinite(Date.parse(current.visible_at))
    || !isReleasedMessageAdmission(admission, { subjectType: ADMISSION_SUBJECTS.VERSE_DM_MESSAGE,
      subjectId: current.id, ownerId, envelope: current.media_admission })) throw mediaError("outcome_unknown");
  const [view] = await filterVerseDmMessages([normalizeMessage(openMessageRow({ table: "dm_messages", row: current }))], ownerId);
  if (!view) throw mediaError("outcome_unknown");
  return view;
}

async function sendHeldLookIntoMessage(req, res, { sa, threadId, verseKey, verseId, messageText, files, gifAttachment, replyToMessageId }) {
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
      const fetched = await fetchVerifiedProviderGif({ url: gifAttachment.url, provider: gifAttachment.provider, providerId: gifAttachment.providerId });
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
    const admission = await latestAdmission(ADMISSION_SUBJECTS.VERSE_DM_MESSAGE, message.id);
    const released = isReleasedMessageAdmission(admission, { subjectType: ADMISSION_SUBJECTS.VERSE_DM_MESSAGE,
      subjectId: message.id, ownerId, envelope: message.media_admission });
    if (admission?.state === "released" && !released) throw mediaError("outcome_unknown");
    if (!released && Object.prototype.hasOwnProperty.call(message, "visible_at") && message.visible_at !== null) {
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
    if (!released) requestMediaWorkerDispatch();
    noteMediaAdmissionPending();
    try { wakeMediaReleaseDrainer(); } catch (err) {
      logger.warn({ err, context: "lookInto.sendHeld.releaseWake" }, "Release outbox nudge unavailable");
    }
    logAdmission({ surface: "look_into", objects, outcome: released ? "released" : "admitted", held: !released });

    if (released) return res.json({ success: true,
      message: await releasedLookIntoMessageView({ ownerId, sa, threadId, verseKey, verseId, message, admission }),
    });
    const view = ownerAdmissionView(admission);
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
    const typed = phase === "committed" ? mediaError("outcome_unknown")
      : isTypedMediaError(err) ? err
        : phase === "commit" ? classifyCommitError(err).typed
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
