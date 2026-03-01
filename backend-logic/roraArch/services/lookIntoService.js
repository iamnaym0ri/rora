/**
 * Look Into Service
 *
 * Provides verse message summaries for the Main Messages "Look Into" panel.
 * For each joined verse, aggregates unread DM counts and last message previews.
 */

import { supabase } from "../../shared/db.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { buildLookIntoSummary, sortLookIntoSummaries } from "../contracts/lookIntoContract.js";

/**
 * GET /rora/main/messages/look-into
 * Returns sorted Look Into summaries for all joined verses.
 */
export async function getLookIntoSummaries(req, res) {
  try {
    const userId = req.session.user.id;

    // 1. Get user's verse subaccounts
    const { data: subaccounts, error: saErr } = await supabase
      .from("verse_sub_accounts")
      .select("id, versetype")
      .eq("user_id", userId)
      .is("deactivated_at", null);

    if (saErr) throw saErr;
    if (!subaccounts || subaccounts.length === 0) {
      return res.json({ summaries: [] });
    }

    // 2. For each subaccount, get DM thread summary
    const summaries = [];

    for (const sa of subaccounts) {
      const verseMeta = await getVerseMetadata(sa.versetype);

      // Get threads this subaccount is a member of
      const { data: memberships } = await supabase
        .from("dm_members")
        .select("thread_id")
        .eq("subaccount_id", sa.id);

      if (!memberships || memberships.length === 0) {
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
          })
        );
        continue;
      }

      const threadIds = memberships.map((m) => m.thread_id);

      // Get threads with last message info
      const { data: threads } = await supabase
        .from("dm_threads")
        .select("id, title, last_message_text, last_message_at, last_sender_subaccount_id, verse_type")
        .in("id", threadIds)
        .eq("verse_type", sa.versetype)
        .order("last_message_at", { ascending: false });

      if (!threads || threads.length === 0) {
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
          })
        );
        continue;
      }

      // Count unread: messages after the member's last_read equivalent
      // Since verse DMs don't have last_read_at on dm_members, we approximate
      // using the last_message_at of the thread vs any read tracking
      // For now, count threads with messages not from self
      let unreadCount = 0;
      let lastMessage = null;

      for (const thread of threads) {
        if (thread.last_sender_subaccount_id && thread.last_sender_subaccount_id !== sa.id) {
          unreadCount++;
        }

        if (!lastMessage && thread.last_message_text) {
          // Get sender info for last message
          let senderName = "Unknown";
          if (thread.last_sender_subaccount_id) {
            const { data: senderSa } = await supabase
              .from("verse_sub_accounts")
              .select("profiledata")
              .eq("id", thread.last_sender_subaccount_id)
              .maybeSingle();
            if (senderSa?.profiledata?.displayName) {
              senderName = senderSa.profiledata.displayName;
            }
          }

          lastMessage = {
            senderName,
            body: thread.last_message_text,
            sentAt: thread.last_message_at,
            threadId: thread.id,
            threadTitle: thread.title,
          };
        }
      }

      summaries.push(
        buildLookIntoSummary({
          verseKey: sa.versetype,
          verseName: verseMeta?.displayName || sa.versetype,
          fontClass: verseMeta?.fontClass,
          accentColor: verseMeta?.accentColor,
          iconUrl: verseMeta?.iconUrl,
          subaccountId: sa.id,
          unreadCount,
          lastMessage,
          lastActivityAt: threads[0]?.last_message_at || null,
        })
      );
    }

    const sorted = sortLookIntoSummaries(summaries);
    return res.json({ summaries: sorted });
  } catch (err) {
    console.error("[lookInto] getLookIntoSummaries error:", err.message);
    return res.status(500).json({ error: "Failed to fetch Look Into summaries" });
  }
}
