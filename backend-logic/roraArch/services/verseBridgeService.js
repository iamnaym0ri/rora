/**
 * Verse Bridge Service
 *
 * Main-side bridge for replying to verse messages from the Messages section
 * / Look Into flow. Routes replies through Main safely while preserving
 * the Main/Verse boundary.
 *
 * Objective covered: 5) Main-side reply foundation for verse messages
 */

import { supabase } from "../../shared/db.js";
import { isCapable } from "../contracts/verseCapabilityGate.js";
import * as blockModel from "../models/blockModel.js";
import {
  isSubAccMemberOfThread,
  insertDmMessage,
  touchDmThread,
  getDmMessages,
  getDmThreadMemberSubAccIds,
  upsertDmMessageActivity,
} from "../../verseArch/verseModel.js";
import { filterVerseDmMessages, moderateVerseDm } from "../../moderationArch/moderationHooks.js";
import { logger } from "../../shared/logger.js";
import { getVerseSettingsForSubAccId } from "../../verseArch/verseModel.js";
import { recipientWantsDmActivity, verseDmActivityDedupeKey } from "../contracts/verseDmActivity.js";

async function hasBlockWithThreadMembers({ userId, threadId, selfSubAccId }) {
  const memberSubAccIds = await getDmThreadMemberSubAccIds({ threadId: Number(threadId) });
  const otherSubAccIds = (memberSubAccIds || [])
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id) && id !== Number(selfSubAccId));

  if (otherSubAccIds.length === 0) return false;

  const { data: otherSubAccounts, error } = await supabase
    .from("verse_sub_accounts")
    .select("user_id")
    .in("id", otherSubAccIds);

  if (error) throw error;

  const otherUserIds = [...new Set((otherSubAccounts || [])
    .map((row) => Number(row.user_id))
    .filter(Number.isFinite))];

  for (const otherUserId of otherUserIds) {
    if (otherUserId === Number(userId)) continue;
    if (await blockModel.isBlocked(userId, otherUserId)) {
      return true;
    }
  }

  return false;
}

/**
 * POST /rora/main/messages/verse-reply
 *
 * Reply to a verse DM thread from Main without entering the verse.
 *
 * Body:
 *   verseKey   - Verse type key (required)
 *   threadId   - DM thread ID to reply to (required)
 *   content    - Message text content (required)
 *   mediaUrl   - Optional media attachment URL
 *   mediaType  - Optional media type (image, video, file)
 */
export async function replyToVerseDm(req, res) {
  try {
    const userId = req.session.user.id;
    const { verseKey, threadId, content, mediaUrl, mediaType } = req.body;

    // Validate required fields
    if (!verseKey || !threadId) {
      return res.status(400).json({ error: "verseKey and threadId are required" });
    }
    if (!content && !mediaUrl) {
      return res.status(400).json({ error: "content or mediaUrl is required" });
    }
    // Media safety (contract §1): a caller-supplied media URL is unverified
    // external media and never bypasses admission. No client sends one here;
    // media goes through Look Into send, which stages and admits it.
    if (mediaUrl) {
      return res.status(400).json({
        code: "external_media_unverified",
        message: "This media link can't be sent. Upload the file instead.",
        error: "This media link can't be sent. Upload the file instead.",
      });
    }

    // Capability check
    if (!isCapable(verseKey, "verse.messaging.reply")) {
      return res.status(400).json({
        error: "Reply not supported for this verse",
        capability: "unavailable",
      });
    }

    // Find user's active subaccount for this verse
    const { data: sa, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, profiledata")
      .eq("user_id", userId)
      .eq("versetype", verseKey)
      .is("deactivated_at", null)
      .maybeSingle();

    if (saErr) throw saErr;
    if (!sa) {
      return res.status(403).json({ error: "No active subaccount for this verse" });
    }

    // Validate thread membership
    const isMember = await isSubAccMemberOfThread({
      threadId: Number(threadId),
      subAccId: sa.id,
    });
    if (!isMember) {
      return res.status(403).json({ error: "Not a member of this thread" });
    }

    // Block check against other thread members
    if (await hasBlockWithThreadMembers({ userId, threadId, selfSubAccId: sa.id })) {
      return res.status(403).json({ error: "Cannot send message to this thread" });
    }

    // Insert message
    const message = await insertDmMessage({
      threadId: Number(threadId),
      senderSubAccId: sa.id,
      content: content ? String(content).trim() : null,
      mediaUrl: mediaUrl || null,
      mediaType: mediaType || null,
      replyToMessageId: null,
    });

    // Fire-and-forget write-time moderation
    moderateVerseDm(message, verseKey).catch((err) => logger.error({ err, context: "moderationHook" }, "Moderation hook failed"));

    // Touch thread timestamp
    await touchDmThread({
      threadId: Number(threadId),
      lastMessageText: content ? String(content).trim().slice(0, 100) : "[media]",
      lastSenderSubAccId: sa.id,
    });

    // Create activity events for other thread members
    try {
      const memberIds = await getDmThreadMemberSubAccIds({ threadId: Number(threadId) });
      const otherMembers = memberIds.filter((id) => id !== sa.id);
      const senderName = sa.profiledata?.displayName || sa.profiledata?.username || "Someone";
      const preview = content ? String(content).trim().slice(0, 60) : "[media]";

      for (const recipientId of otherMembers) {
        // Verse's preference and rollup key (contracts/verseDmActivity.js).
        if (!(await recipientWantsDmActivity({ recipientSubAccId: recipientId, verseType: verseKey, readSettings: getVerseSettingsForSubAccId }))) continue;
        await upsertDmMessageActivity({
          verseType: verseKey,
          recipientSubAccId: recipientId,
          actorSubAccId: sa.id,
          threadId: Number(threadId),
          messagePreview: preview,
          actor: { subAccId: sa.id, name: senderName },
          dedupeKey: verseDmActivityDedupeKey({ verseType: verseKey, threadId, senderSubaccountId: sa.id }),
        });
      }
    } catch (actErr) {
      // Activity creation is best-effort — don't fail the reply
      logger.error({ err: actErr, context: "replyToVerseDm.activity" }, "Verse DM activity creation failed");
    }

    return res.json({
      success: true,
      messageId: message.id,
      threadId: Number(threadId),
      sentAt: message.created_at,
    });
  } catch (err) {
    logger.error({ err, context: "replyToVerseDm" }, "Failed to reply to verse DM");
    return res.status(500).json({ error: "Failed to send verse reply" });
  }
}

/**
 * GET /rora/main/messages/verse-thread/:threadId
 *
 * Preview a verse DM thread from Main (read-only).
 * Returns the last N messages with sender profile data.
 *
 * Query params:
 *   verseKey - Verse type key (required)
 *   limit    - Max messages (default 20, max 50)
 */
export async function getVerseThreadPreview(req, res) {
  try {
    const userId = req.session.user.id;
    const threadId = Number(req.params.threadId);
    const verseKey = req.query.verseKey;
    const limit = Math.min(Math.max(1, Number(req.query.limit) || 20), 50);

    if (!verseKey) {
      return res.status(400).json({ error: "verseKey query param is required" });
    }

    // Capability check
    if (!isCapable(verseKey, "verse.thread.preview")) {
      return res.status(400).json({
        error: "Thread preview not supported for this verse",
        capability: "unavailable",
      });
    }

    // Find user's subaccount for this verse
    const { data: sa, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id")
      .eq("user_id", userId)
      .eq("versetype", verseKey)
      .is("deactivated_at", null)
      .maybeSingle();

    if (saErr) throw saErr;
    if (!sa) {
      return res.status(403).json({ error: "No active subaccount for this verse" });
    }

    // Validate thread membership
    const isMember = await isSubAccMemberOfThread({ threadId, subAccId: sa.id });
    if (!isMember) {
      return res.status(403).json({ error: "Not a member of this thread" });
    }

    // Block check against other thread members
    if (await hasBlockWithThreadMembers({ userId, threadId, selfSubAccId: sa.id })) {
      return res.status(403).json({ error: "This thread is not available" });
    }

    // Fetch messages (newest first, with sender profiles via join)
    const messages = await getDmMessages({ threadId, limit });

    // Get thread metadata
    const { data: thread } = await supabase
      .from("dm_threads")
      .select("id, verse_type, is_group, title, updated_at")
      .eq("id", threadId)
      .maybeSingle();

    const filtered = await filterVerseDmMessages(messages.reverse(), userId);
    return res.json({
      threadId,
      verseKey,
      thread: thread || null,
      messages: filtered,
      selfSubaccountId: sa.id,
    });
  } catch (err) {
    logger.error({ err, context: "getVerseThreadPreview" }, "Failed to fetch verse thread preview");
    return res.status(500).json({ error: "Failed to fetch thread preview" });
  }
}
