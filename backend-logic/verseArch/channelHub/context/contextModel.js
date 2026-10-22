import { supabase } from "../../../shared/db.js";
import { listActiveChannelGrantIds } from "../access/channelGrants.js";
import { CHANNEL_HUB_CONTEXT_LIMITS } from "./contextLimits.js";
import { openMessageRows } from "../../../roraArch/contracts/protectedConversations.js";

function counted(result) {
  if (result.error) throw result.error;
  const rows = result.data || [];
  return {
    rows,
    count: Number.isSafeInteger(Number(result.count)) ? Number(result.count) : rows.length,
  };
}

export function createChannelHubContextModel(client = supabase) {
  return Object.freeze({
    async getVerse({ verseId }) {
      const { data, error } = await client
        .from("verses")
        .select("verse_id, owner_user_id, template_key, status, is_predefined, visibility")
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

    async listActiveRooms({ verseId }) {
      return counted(await client
        .from("verse_chat_rooms")
        .select("id, verse_id, name, is_private, status", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("status", "active")
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_ROOMS));
    },

    async listActiveChannels({ verseId }) {
      return counted(await client
        .from("verse_chat_channels")
        .select("id, room_id, verse_id, slug, name, read_policy, write_policy, posting_mode, status", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("status", "active")
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_CHANNELS));
    },

    // VERSE-B6 C6-CH-GRANT: channel ids this member holds an owner grant for.
    async listActiveChannelGrants({ verseId, userId }) {
      return listActiveChannelGrantIds({ verseId, userId }, client);
    },

    async listPrivateRoomMemberships({ userId, roomIds }) {
      return counted(await client
        .from("verse_chat_room_members")
        .select("room_id, user_id, status", { count: "exact" })
        .eq("user_id", userId)
        .eq("status", "active")
        .in("room_id", roomIds.length ? roomIds : [-1])
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_ROOMS));
    },

    async countActiveMemberships({ verseId }) {
      const { count, error } = await client
        .from("verse_memberships")
        .select("id", { count: "exact", head: true })
        .eq("verse_id", verseId)
        .eq("status", "active");
      if (error) throw error;
      return Number(count || 0);
    },

    async listActiveMembershipPage({ verseId, afterId = null, limit }) {
      let query = client
        .from("verse_memberships")
        .select("id, verse_id, user_id, role, subaccount_id, status")
        .eq("verse_id", verseId)
        .eq("status", "active");
      if (afterId != null) query = query.gt("id", afterId);
      const { data, error } = await query.order("id", { ascending: true }).limit(limit + 1);
      if (error) throw error;
      return data || [];
    },

    async listSubaccounts({ verseId, subaccountIds, limit = CHANNEL_HUB_CONTEXT_LIMITS.MAX_PRESENCE_SCAN }) {
      return counted(await client
        .from("verse_sub_accounts")
        .select("id, user_id, verse_id, profiledata", { count: "exact" })
        .eq("verse_id", verseId)
        .in("id", subaccountIds.length ? subaccountIds : [-1])
        .order("id", { ascending: true })
        .range(0, limit));
    },

    async listActivePresence({ verseType, channelKeys, cutoff }) {
      return counted(await client
        .from("verse_chat_presence")
        .select("channel_key, subaccount_id, last_seen_at", { count: "exact" })
        .eq("verse_type", verseType)
        .in("channel_key", channelKeys.length ? channelKeys : ["__no_context_lane__"])
        .gte("last_seen_at", cutoff)
        .order("last_seen_at", { ascending: false })
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_PRESENCE_SCAN));
    },

    async listActiveMembershipsBySubaccount({ verseId, subaccountIds }) {
      return counted(await client
        .from("verse_memberships")
        .select("id, verse_id, user_id, role, subaccount_id, status", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("status", "active")
        .in("subaccount_id", subaccountIds.length ? subaccountIds : [-1])
        .order("subaccount_id", { ascending: true })
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_PRESENCE_SCAN));
    },

    async listMaterialLinks({ verseId, scopeType, scopeId = null }) {
      let query = client
        .from("verse_resource_links")
        .select(
          "id, verse_id, resource_id, scope_type, scope_id, access_restriction, label, note, sort_index, pinned, created_at",
          { count: "exact" },
        )
        .eq("verse_id", verseId)
        .eq("scope_type", scopeType);
      query = scopeType === "verse"
        ? query.is("scope_id", null)
        : query.eq("scope_id", String(scopeId));
      return counted(await query
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_PLACEMENT_SCAN_PER_SCOPE));
    },

    async listChannelPins({ verseId, channelId }) {
      return counted(await client
        .from("verse_channel_pins")
        .select("id, channel_id, verse_id, message_id, kind, title, body, pinned_at", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("channel_id", channelId)
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_REFERENCE_SCAN));
    },

    async listPinnedMessages({ roomId, channelId, messageIds }) {
      const ids = messageIds.length
        ? messageIds
        : ["00000000-0000-0000-0000-000000000000"];
      const result = counted(await client
        .from("verse_chat_messages")
        .select("id, room_id, channel_id, content, content_enc, created_at", { count: "exact" })
        .eq("room_id", roomId)
        .eq("channel_id", channelId)
        .in("id", ids)
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_PAGE_SIZE));
      return { ...result, rows: openMessageRows({ table: "verse_chat_messages", rows: result.rows }) };
    },

    async listModerationStates({ messageIds }) {
      return counted(await client
        .from("moderation_subject_state")
        .select("subject_id, visibility_state, decision_state", { count: "exact" })
        .eq("subject_type", "verse_chat_message")
        .in("subject_id", messageIds.length ? messageIds : ["00000000-0000-0000-0000-000000000000"])
        .range(0, CHANNEL_HUB_CONTEXT_LIMITS.MAX_PAGE_SIZE));
    },
  });
}

export const channelHubContextModel = createChannelHubContextModel();
