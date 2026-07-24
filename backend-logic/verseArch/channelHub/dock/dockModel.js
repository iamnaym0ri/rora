import { supabase } from "../../../shared/db.js";
import { attachmentModel } from "../attachments/attachmentModel.js";
import { CHANNEL_HUB_DOCK_LIMITS } from "./dockLimits.js";

const EMPTY_UUID = "00000000-0000-0000-0000-000000000000";

function counted(result) {
  if (result.error) throw result.error;
  const rows = result.data || [];
  return {
    rows,
    count: Number.isSafeInteger(Number(result.count)) ? Number(result.count) : rows.length,
  };
}

export function createChannelHubDockModel(
  client = supabase,
  { attachments = attachmentModel } = {},
) {
  return Object.freeze({
    async getVerse({ verseId }) {
      const { data, error } = await client
        .from("verses")
        .select("verse_id, owner_user_id, template_key, status, is_predefined")
        .eq("verse_id", verseId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    async getActiveMembership({ verseId, userId }) {
      const { data, error } = await client
        .from("verse_memberships")
        .select("id, verse_id, user_id, role, subaccount_id, status")
        .eq("verse_id", verseId)
        .eq("user_id", userId)
        .eq("status", "active")
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    async getRoom({ verseId, roomId }) {
      const { data, error } = await client
        .from("verse_chat_rooms")
        .select("id, verse_id, name, is_private, status")
        .eq("verse_id", verseId)
        .eq("id", roomId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    async getChannel({ verseId, roomId, channelId }) {
      const { data, error } = await client
        .from("verse_chat_channels")
        .select("id, room_id, verse_id, slug, name, kind, topic, read_policy, write_policy, posting_mode, status")
        .eq("verse_id", verseId)
        .eq("room_id", roomId)
        .eq("id", channelId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    async listPrivateRoomMemberships({ userId, roomId }) {
      return counted(await client
        .from("verse_chat_room_members")
        .select("room_id, user_id, status", { count: "exact" })
        .eq("user_id", userId)
        .eq("room_id", roomId)
        .eq("status", "active")
        .range(0, 1));
    },

    async listRecentMessages({ roomId, channelId }) {
      const { data, error } = await client
        .from("verse_chat_messages")
        .select(`
          id,
          room_id,
          channel_id,
          sender_subaccount_id,
          content,
          created_at,
          sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (
            id,
            user_id,
            verse_id,
            profiledata
          )
        `)
        .eq("room_id", roomId)
        .eq("channel_id", channelId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(CHANNEL_HUB_DOCK_LIMITS.ACTIVITY_ROWS);
      if (error) throw error;
      return data || [];
    },

    async listModerationStates({ messageIds }) {
      return counted(await client
        .from("moderation_subject_state")
        .select("subject_id, visibility_state, decision_state", { count: "exact" })
        .eq("subject_type", "verse_chat_message")
        .in("subject_id", messageIds.length ? messageIds.map(String) : [EMPTY_UUID])
        .order("subject_id", { ascending: true })
        .range(0, CHANNEL_HUB_DOCK_LIMITS.ACTIVITY_ROWS));
    },

    async listReadMarkers({ verseId, userId, channelId }) {
      return counted(await client
        .from("verse_chat_channel_reads")
        .select("channel_id, user_id, verse_id, last_read_at", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("user_id", userId)
        .eq("channel_id", channelId)
        .range(0, 1));
    },

    async countUnreadMessages({
      verseId,
      roomId,
      channelId,
      actorSubaccountId,
      lastReadAt,
    }) {
      let query = client
        .from("verse_chat_messages")
        .select(
          "id,sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey!inner(verse_id)",
          {
            count: "exact",
            head: true,
          },
        )
        .eq("room_id", roomId)
        .eq("channel_id", channelId)
        .eq("sender.verse_id", verseId);
      if (actorSubaccountId != null) {
        query = query.neq("sender_subaccount_id", actorSubaccountId);
      }
      if (lastReadAt) query = query.gt("created_at", lastReadAt);
      const { count, error } = await query;
      if (error) throw error;
      return Number(count || 0);
    },

    async listActivePresence({ verseType, channelKey, cutoff }) {
      return counted(await client
        .from("verse_chat_presence")
        .select("channel_key, subaccount_id, last_seen_at", { count: "exact" })
        .eq("verse_type", verseType)
        .eq("channel_key", channelKey)
        .gte("last_seen_at", cutoff)
        .order("last_seen_at", { ascending: false })
        .order("subaccount_id", { ascending: true })
        .range(0, CHANNEL_HUB_DOCK_LIMITS.MAX_PRESENCE_SCAN));
    },

    async listActiveMembershipsBySubaccount({ verseId, subaccountIds }) {
      return counted(await client
        .from("verse_memberships")
        .select("verse_id, user_id, subaccount_id, status", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("status", "active")
        .in("subaccount_id", subaccountIds.length ? subaccountIds : [-1])
        .order("subaccount_id", { ascending: true })
        .range(0, CHANNEL_HUB_DOCK_LIMITS.MAX_PRESENCE_SCAN));
    },

    async listSubaccounts({ verseId, subaccountIds }) {
      return counted(await client
        .from("verse_sub_accounts")
        .select("id, user_id, verse_id, profiledata", { count: "exact" })
        .eq("verse_id", verseId)
        .in("id", subaccountIds.length ? subaccountIds : [-1])
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_DOCK_LIMITS.MAX_PRESENCE_SCAN));
    },

    async listMessageAttachments({ messageIds }) {
      return attachments.listMessageAttachments(
        messageIds.length ? messageIds : [EMPTY_UUID],
      );
    },
  });
}

export const channelHubDockModel = createChannelHubDockModel();
