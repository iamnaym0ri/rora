import { supabase } from "../../../shared/db.js";
import { listActiveChannelGrantIds } from "../access/channelGrants.js";
import { CHANNEL_HUB_WALL_LIMITS } from "./wallSummaryLimits.js";
import { openMessageRows } from "../../../roraArch/contracts/protectedConversations.js";

function counted(result) {
  if (result.error) throw result.error;
  const rows = result.data || [];
  return {
    rows,
    count: Number.isSafeInteger(Number(result.count)) ? Number(result.count) : rows.length,
  };
}

export function createChannelHubWallSummaryModel(client = supabase) {
  return Object.freeze({
    async getVerse({ verseId }) {
      const { data, error } = await client
        // PHASE 7.1 §7.2 — `governance` is here because the composer's posting
        // state now consults the shared authority, and a custom role's bundle
        // lives in `governance.roles`. Without it `resolveVerseActor` would see
        // no custom roles, fall back to the built-in grade, and a member whose
        // role omits `verse.chat.write` would keep getting an `enabled`
        // composer — the exact defect this repair exists to close, silently
        // half-fixed by a missing column.
        .from("verses")
        .select("verse_id, owner_user_id, template_key, status, is_predefined, governance")
        .eq("verse_id", verseId)
        .maybeSingle();
      if (error) throw error;
      return data || null;
    },

    async getActiveMembership({ verseId, userId }) {
      const { data, error } = await client
        // PHASE 7.1 §7.2 — `metadata` is here because the mute lives in
        // `metadata.muted_until`. `resolveMuteState` reads a field that is not
        // in the projection unless it is named, and an absent field parses as
        // "not muted", so omitting it would make the repair pass every
        // in-memory contract and change nothing in production.
        .from("verse_memberships")
        .select("id, verse_id, user_id, role, subaccount_id, status, metadata")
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
        .select("id, verse_id, name, is_private, status, sort_index, created_at", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("status", "active")
        .order("sort_index", { ascending: true })
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_ROOMS));
    },

    async listActiveChannels({ verseId }) {
      return counted(await client
        .from("verse_chat_channels")
        .select("id, room_id, verse_id, slug, name, kind, topic, write_policy, read_policy, posting_mode, sort_index, status, created_at, updated_at", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("status", "active")
        .order("room_id", { ascending: true })
        .order("sort_index", { ascending: true })
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_CANDIDATE_CHANNELS));
    },

    // VERSE-B6 C6-CH-GRANT: channel ids this member holds an owner grant for.
    async listActiveChannelGrants({ verseId, userId }) {
      return listActiveChannelGrantIds({ verseId, userId }, client);
    },

    async listPrivateRoomMemberships({ userId, roomIds }) {
      const ids = Array.isArray(roomIds) && roomIds.length > 0 ? roomIds : [-1];
      return counted(await client
        .from("verse_chat_room_members")
        .select("room_id, user_id, status", { count: "exact" })
        .eq("user_id", userId)
        .eq("status", "active")
        .in("room_id", ids)
        .order("room_id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_ROOMS));
    },

    async listChannelMessages({ channelIds }) {
      const ids = Array.isArray(channelIds) && channelIds.length > 0 ? channelIds : [-1];
      const result = counted(await client
        .from("verse_chat_messages")
        .select(`
          id,
          room_id,
          channel_id,
          sender_subaccount_id,
          content,
          content_enc,
          media_type,
          created_at,
          sender:verse_sub_accounts!verse_chat_messages_sender_subaccount_id_fkey (
            id,
            user_id,
            verse_id,
            profiledata
          )
        `, { count: "exact" })
        .in("channel_id", ids)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_MESSAGE_SCAN));
      return { ...result, rows: openMessageRows({ table: "verse_chat_messages", rows: result.rows }) };
    },

    async listLatestModerationStates({ messageIds }) {
      const ids = Array.isArray(messageIds) && messageIds.length > 0
        ? messageIds.map(String)
        : ["00000000-0000-0000-0000-000000000000"];
      return counted(await client
        .from("moderation_subject_state")
        .select("subject_id, visibility_state, decision_state", { count: "exact" })
        .eq("subject_type", "verse_chat_message")
        .in("subject_id", ids)
        .order("subject_id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_CANDIDATE_CHANNELS));
    },

    async listReadMarkers({ verseId, userId, channelIds }) {
      const ids = Array.isArray(channelIds) && channelIds.length > 0 ? channelIds : [-1];
      return counted(await client
        .from("verse_chat_channel_reads")
        .select("channel_id, user_id, verse_id, last_read_at", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("user_id", userId)
        .in("channel_id", ids)
        .order("channel_id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_PAGE_SIZE));
    },

    async listActivePresence({ verseType, channelKeys, cutoff }) {
      const keys = Array.isArray(channelKeys) && channelKeys.length > 0 ? channelKeys : ["__no_wall_lane__"];
      return counted(await client
        .from("verse_chat_presence")
        .select("channel_key, subaccount_id, last_seen_at", { count: "exact" })
        .eq("verse_type", verseType)
        .in("channel_key", keys)
        .gte("last_seen_at", cutoff)
        .order("last_seen_at", { ascending: false })
        .order("subaccount_id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_PRESENCE_SCAN));
    },

    async listActiveMembershipsBySubaccount({ verseId, subaccountIds }) {
      const ids = Array.isArray(subaccountIds) && subaccountIds.length > 0 ? subaccountIds : [-1];
      return counted(await client
        .from("verse_memberships")
        .select("verse_id, user_id, subaccount_id, status", { count: "exact" })
        .eq("verse_id", verseId)
        .eq("status", "active")
        .in("subaccount_id", ids)
        .order("subaccount_id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_PRESENCE_SCAN));
    },

    async listSubaccounts({ verseId, subaccountIds }) {
      const ids = Array.isArray(subaccountIds) && subaccountIds.length > 0 ? subaccountIds : [-1];
      return counted(await client
        .from("verse_sub_accounts")
        .select("id, user_id, verse_id, profiledata", { count: "exact" })
        .eq("verse_id", verseId)
        .in("id", ids)
        .order("id", { ascending: true })
        .range(0, CHANNEL_HUB_WALL_LIMITS.MAX_PRESENCE_SCAN));
    },
  });
}

export const channelHubWallSummaryModel = createChannelHubWallSummaryModel();
