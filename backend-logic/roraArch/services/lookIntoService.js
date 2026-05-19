/**
 * Look Into Service
 *
 * Provides verse message summaries for the Main Messages "Look Into" panel.
 * For each joined verse, aggregates unread DM counts and last message previews.
 *
 * V2: Full thread mode — view messages, send replies, mark read, all from Main.
 *
 * IMPORTANT: Verse DM thread IDs are UUIDs — never coerce to Number().
 * Mark-read uses DB server time via RPC to avoid clock skew.
 */

import { supabase } from "../../shared/db.js";
import * as blockModel from "../models/blockModel.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { buildLookIntoSummary, sortLookIntoSummaries } from "../contracts/lookIntoContract.js";
import { isCapable } from "../contracts/verseCapabilityGate.js";
import {
  isSubAccMemberOfThread,
  insertDmMessage,
  touchDmThread,
  getDmThreadMemberSubAccIds,
  upsertDmMessageActivity,
} from "../../verseArch/verseModel.js";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { parseAndValidateGif } from "./gifProxyService.js";
import { filterVerseDmMessages, moderateVerseDm } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";

// ─── Canonical deep-link contract ───────────────────────────────────

function buildEnterVerseUrl(verseKey, threadId) {
  return `/verse/${encodeURIComponent(verseKey)}?surface=messaging&threadId=${threadId}`;
}

// ─── Helpers ─────────────────────────────────────────────────────────

function normalizeMessage(msg) {
  const sender = msg.sender || {};
  const pd = sender.profiledata || {};
  return {
    id: msg.id,
    messageId: msg.id,
    threadId: msg.thread_id,
    senderSubaccountId: msg.sender_subaccount_id,
    senderDisplayName: pd.displayName || pd.username || "Unknown",
    senderPfp: pd.profilePicture || pd.pfp || null,
    text: msg.content || null,
    attachments: msg.attachments || parseAttachments(msg.media_url, msg.media_type),
    replyToMessageId: msg.reply_to_message_id || null,
    createdAt: msg.created_at,
  };
}

function parseAttachments(mediaUrl, mediaType) {
  if (!mediaUrl) return [];
  return [{ type: mediaType || "file", url: mediaUrl }];
}

function buildCursor(msg) {
  return `${msg.created_at}|${msg.id}`;
}

function parseCursor(cursor) {
  if (!cursor) return null;
  const idx = cursor.lastIndexOf("|");
  if (idx < 0) return { ts: cursor, id: null };
  return { ts: cursor.slice(0, idx), id: cursor.slice(idx + 1) };
}

// ─── GET /rora/main/messages/look-into ──────────────────────────────

/**
 * Returns sorted Look Into summaries for all joined verses.
 * Uses batched queries to avoid N+1 patterns.
 */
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
    const versesById = new Map();
    if (verseIdSet.length > 0) {
      const { data: verseRows } = await supabase
        .from("verses")
        .select("verse_id, slug, is_predefined, compiled_payload")
        .in("verse_id", verseIdSet);
      for (const v of verseRows || []) {
        const runtime = v?.compiled_payload?.manifest?.runtime || {};
        versesById.set(Number(v.verse_id), {
          slug: v.slug || null,
          isPredefined: v.is_predefined === true,
          defaultSurface: runtime.defaultSurface || null,
        });
      }
    }

    // 2. Batch: get ALL memberships for all subaccounts at once
    const allSubAccIds = subaccounts.map((sa) => sa.id);
    const { data: allMemberships } = await supabase
      .from("dm_members")
      .select("thread_id, subaccount_id, last_read_at")
      .in("subaccount_id", allSubAccIds);

    // Group memberships by subaccount
    const membershipsBySa = new Map();
    for (const m of allMemberships || []) {
      const key = String(m.subaccount_id);
      if (!membershipsBySa.has(key)) membershipsBySa.set(key, []);
      membershipsBySa.get(key).push(m);
    }

    // 3. Batch: get ALL threads for all thread IDs at once
    const allThreadIds = [...new Set((allMemberships || []).map((m) => m.thread_id))];
    let threadsMap = new Map();
    if (allThreadIds.length > 0) {
      const { data: allThreads } = await supabase
        .from("dm_threads")
        .select("id, title, last_message_text, last_message_at, last_sender_subaccount_id, verse_type, is_group")
        .in("id", allThreadIds)
        .order("last_message_at", { ascending: false });

      for (const t of allThreads || []) {
        threadsMap.set(String(t.id), t);
      }
    }

    // 4. Batch: get ALL dm_members for thread-level member resolution
    let allDmMembers = [];
    if (allThreadIds.length > 0) {
      const { data } = await supabase
        .from("dm_members")
        .select("thread_id, subaccount_id")
        .in("thread_id", allThreadIds);
      allDmMembers = data || [];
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

    // 6. Batch: count unread messages per thread for each subaccount
    // Use a single query per subaccount instead of per-thread
    const summaries = [];

    for (const sa of subaccounts) {
      const verseMeta = await getVerseMetadata(sa.versetype);
      const memberships = membershipsBySa.get(String(sa.id)) || [];
      const instance = versesById.get(Number(sa.verse_id)) || {};

      if (memberships.length === 0) {
        summaries.push(
          buildLookIntoSummary({
            verseKey: sa.versetype,
            verseName: verseMeta?.displayName || sa.versetype,
            fontClass: verseMeta?.fontClass,
            accentColor: verseMeta?.accentColor,
            iconUrl: verseMeta?.iconUrl,
            subaccountId: sa.id,
            unreadCount: 0,
            lastMessage: null,
            verseId: sa.verse_id || null,
            slug: instance.slug || null,
            isPredefined: instance.isPredefined === true,
            defaultSurface: instance.defaultSurface || null,
          })
        );
        continue;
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
        summaries.push(
          buildLookIntoSummary({
            verseKey: sa.versetype,
            verseName: verseMeta?.displayName || sa.versetype,
            fontClass: verseMeta?.fontClass,
            accentColor: verseMeta?.accentColor,
            iconUrl: verseMeta?.iconUrl,
            subaccountId: sa.id,
            unreadCount: 0,
            lastMessage: null,
            verseId: sa.verse_id || null,
            slug: instance.slug || null,
            isPredefined: instance.isPredefined === true,
            defaultSurface: instance.defaultSurface || null,
          })
        );
        continue;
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
      if (unreadThreadIds.length > 0) {
        // Get earliest last_read_at to use as floor filter
        const minLastRead = memberships
          .filter((m) => unreadThreadIds.includes(m.thread_id) && m.last_read_at)
          .map((m) => m.last_read_at)
          .sort()[0] || null;

        // Fetch unread messages in batch
        let unreadQuery = supabase
          .from("dm_messages")
          .select("thread_id")
          .in("thread_id", unreadThreadIds)
          .neq("sender_subaccount_id", sa.id);

        if (minLastRead) {
          unreadQuery = unreadQuery.gt("created_at", minLastRead);
        }

        const { data: unreadRows } = await unreadQuery;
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

      const canReply = isCapable(sa.versetype, "verse.messaging.reply");
      const canPreview = isCapable(sa.versetype, "verse.thread.preview");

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
          enterVerseUrl: buildEnterVerseUrl(sa.versetype, thread.id),
          capabilities: { canReply, canPreview, canSendMedia: canReply, canEnterVerse: true },
        };
      });

      const summary = buildLookIntoSummary({
        verseKey: sa.versetype,
        verseName: verseMeta?.displayName || sa.versetype,
        fontClass: verseMeta?.fontClass,
        accentColor: verseMeta?.accentColor,
        iconUrl: verseMeta?.iconUrl,
        subaccountId: sa.id,
        unreadCount: totalUnread,
        lastMessage,
        lastActivityAt: threads[0]?.last_message_at || null,
        verseId: sa.verse_id || null,
        slug: instance.slug || null,
        isPredefined: instance.isPredefined === true,
        defaultSurface: instance.defaultSurface || null,
      });

      summary.threads = threadSummaries;
      summary.capabilities = { canReply, canPreview, canSendMedia: canReply, canEnterVerse: true };
      summary.enterVerseUrl = lastMessage?.threadId
        ? buildEnterVerseUrl(sa.versetype, lastMessage.threadId)
        : `/verse/${encodeURIComponent(sa.versetype)}?surface=messaging`;

      summaries.push(summary);
    }

    const sorted = sortLookIntoSummaries(summaries);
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
    const { verseKey, threadId, cursor, since, limit: limitStr } = req.query;

    if (!verseKey || !threadId) {
      return res.status(400).json({ error: "verseKey and threadId are required" });
    }

    if (!isCapable(verseKey, "verse.thread.preview")) {
      return res.status(400).json({ error: "Thread preview not supported for this verse" });
    }

    const { data: sa } = await supabase
      .from("verse_sub_accounts")
      .select("id")
      .eq("user_id", userId)
      .eq("versetype", verseKey)
      .is("deactivated_at", null)
      .maybeSingle();

    if (!sa) return res.status(403).json({ error: "No active subaccount for this verse" });

    // threadId is UUID string — pass as-is
    const isMember = await isSubAccMemberOfThread({ threadId, subAccId: sa.id });
    if (!isMember) return res.status(403).json({ error: "Not a member of this thread" });

    const requestedLimit = Math.max(1, Math.min(Number(limitStr) || 40, 100));
    const sinceCursor = since || cursor;

    let q = supabase
      .from("dm_messages")
      .select(`
        id, thread_id, sender_subaccount_id, content, media_url, media_type,
        attachments, reply_to_message_id, created_at,
        sender:verse_sub_accounts!dm_messages_sender_subaccount_id_fkey (id, profiledata)
      `)
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true });

    if (sinceCursor) {
      const parsed = parseCursor(sinceCursor);
      if (parsed) {
        q = q.gt("created_at", parsed.ts);
      }
    }

    q = q.limit(requestedLimit + 1);

    const { data: messages, error: msgErr } = await q;
    if (msgErr) throw msgErr;

    const rows = messages || [];
    const hasMore = rows.length > requestedLimit;
    const paged = rows.slice(0, requestedLimit);

    const { data: thread } = await supabase
      .from("dm_threads")
      .select("id, verse_type, is_group, title, updated_at")
      .eq("id", threadId)
      .maybeSingle();

    const normalized = paged.map(normalizeMessage);
    const filtered = await filterVerseDmMessages(normalized, userId);
    const nextCursor = paged.length > 0 ? buildCursor(paged[paged.length - 1]) : null;

    return res.json({
      threadId,
      verseKey,
      thread: thread || null,
      messages: filtered,
      selfSubaccountId: sa.id,
      pagination: { hasMore, nextCursor },
      enterVerseUrl: buildEnterVerseUrl(verseKey, threadId),
    });
  } catch (err) {
    logger.error({ err, context: "lookInto.getLookIntoThread" }, "Failed to fetch Look Into thread");
    return res.status(500).json({ error: "Failed to fetch thread" });
  }
}

// ─── POST /rora/main/messages/look-into/send ────────────────────────

export async function sendLookIntoMessage(req, res) {
  try {
    const userId = req.session.user.id;
    const { verseKey, threadId, text, replyToMessageId, gif } = req.body;

    if (!verseKey || !threadId) {
      return res.status(400).json({ error: "verseKey and threadId are required" });
    }

    if (!isCapable(verseKey, "verse.messaging.reply")) {
      return res.status(400).json({ error: "Reply not supported for this verse" });
    }

    const { data: sa } = await supabase
      .from("verse_sub_accounts")
      .select("id, profiledata")
      .eq("user_id", userId)
      .eq("versetype", verseKey)
      .is("deactivated_at", null)
      .maybeSingle();

    if (!sa) return res.status(403).json({ error: "No active subaccount for this verse" });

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

    // Process attachments
    const attachments = [];
    const files = req.files || [];
    for (const file of files) {
      try {
        const folder = `verse-dm/${verseKey}/${threadId}`;
        const { publicUrl } = await uploadToBucket({ file, folder });
        const mimeBase = (file.mimetype || "").split("/")[0];
        attachments.push({
          type: mimeBase === "image" ? "image" : mimeBase === "video" ? "video" : "file",
          url: publicUrl,
          name: file.originalname || null,
          size: file.size || null,
          mime: file.mimetype || null,
        });
      } catch (uploadErr) {
        logger.error({ err: uploadErr, context: "lookInto.sendLookIntoMessage" }, "Attachment upload failed");
      }
    }

    // Process GIF metadata (validated)
    if (gif) {
      const { gif: gifAttachment, error: gifError } = parseAndValidateGif(gif);
      if (gifError) {
        return res.status(400).json({ error: gifError.message, code: gifError.code });
      }
      if (gifAttachment) {
        attachments.push(gifAttachment);
      }
    }

    const messageText = text ? String(text).trim() : null;
    if (!messageText && attachments.length === 0) {
      return res.status(400).json({ error: "text or attachments required" });
    }

    // Insert message — threadId passed as string (UUID)
    const primaryAttachment = attachments[0] || null;
    const message = await insertDmMessage({
      threadId,
      senderSubAccId: sa.id,
      content: messageText,
      mediaUrl: primaryAttachment?.url || null,
      mediaType: primaryAttachment?.type || null,
      replyToMessageId: replyToMessageId || null,
    });

    // Fire-and-forget write-time moderation
    moderateVerseDm(message, verseKey).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    // Store full attachments array
    if (attachments.length > 0) {
      await supabase
        .from("dm_messages")
        .update({ attachments })
        .eq("id", message.id);
    }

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
        await upsertDmMessageActivity({
          verseType: verseKey,
          recipientSubAccId: recipientId,
          actorSubAccId: sa.id,
          threadId,
          messagePreview: preview,
          actor: { subAccId: sa.id, name: senderName },
          dedupeKey: `dm:${threadId}:${sa.id}`,
        });
      }
    } catch (actErr) {
      logger.error({ err: actErr, context: "lookInto.sendLookIntoMessage" }, "Activity creation failed");
    }

    return res.json({
      success: true,
      message: {
        id: message.id,
        messageId: message.id,
        threadId,
        senderSubaccountId: sa.id,
        senderDisplayName: sa.profiledata?.displayName || sa.profiledata?.username || "Unknown",
        senderPfp: sa.profiledata?.profilePicture || sa.profiledata?.pfp || null,
        text: messageText,
        attachments,
        replyToMessageId: replyToMessageId || null,
        createdAt: message.created_at,
      },
    });
  } catch (err) {
    logger.error({ err, context: "lookInto.sendLookIntoMessage" }, "Failed to send Look Into message");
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
    const { verseKey, threadId } = req.body;

    if (!verseKey || !threadId) {
      return res.status(400).json({ error: "verseKey and threadId are required" });
    }

    const { data: sa } = await supabase
      .from("verse_sub_accounts")
      .select("id")
      .eq("user_id", userId)
      .eq("versetype", verseKey)
      .is("deactivated_at", null)
      .maybeSingle();

    if (!sa) return res.status(403).json({ error: "No active subaccount for this verse" });

    // Use RPC to set last_read_at = max(created_at) from dm_messages (DB server time)
    const { data: readAt, error: rpcErr } = await supabase.rpc("mark_dm_thread_read", {
      p_thread_id: threadId,
      p_subaccount_id: sa.id,
    });

    if (rpcErr) throw rpcErr;

    // Compute remaining unread (should be 0 after mark-read unless new messages arrived)
    const { count: remainingUnread } = await supabase
      .from("dm_messages")
      .select("id", { count: "exact", head: true })
      .eq("thread_id", threadId)
      .neq("sender_subaccount_id", sa.id)
      .gt("created_at", readAt || new Date().toISOString());

    return res.json({ ok: true, unreadCount: remainingUnread || 0 });
  } catch (err) {
    logger.error({ err, context: "lookInto.markLookIntoRead" }, "Failed to mark Look Into thread as read");
    return res.status(500).json({ error: "Failed to mark as read" });
  }
}
