// PHASE 11UX v2 — Channel Hub: channel list.
// Renders the active chatroom's channels with plain-language restriction
// pills (gap report §6.1 channel-rail spec), mounts a SuggestedChannels
// block below the live rows when the recipe emits suggestions, and shows
// `+ new channel` foot for owners.
//
// SELECT_CHANNEL emit carries both the first-class channel.id and the
// legacy composite channelKey `${roomSlug}:${channelSlug}`.
import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import SuggestedChannelsBlock from "./suggestedChannelsBlock.jsx";
import "../../verse.css";

const KIND_GLYPH = {
  text:           "#",
  announcements:  "⌁",
  rules:          "§",
  media:          "◇",
  voice:          "~",
};

// Plain-language restriction labels per gap report §6.1.
function restrictionLabel(channel) {
  if (!channel) return null;
  const write = channel.writePolicy || channel.write_policy;
  const read  = channel.readPolicy  || channel.read_policy;
  const posting = channel.postingMode || channel.posting_mode;
  if (read === "owner") return "owner-only";
  if (read === "mod")   return "mod-only";
  if (posting === "announcements" || write === "owner") return "owner posts";
  if (posting === "slow") return "slow mode";
  if (write === "mod")    return "mod-only";
  return null;
}

export default function ChannelListBlock({ data, ui }) {
  const { emitIntent, routeState, verseRooms, currentUserRole, recipeState } = useVerse();
  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  const activeRoomId = routeState?.activeRoomId ?? null;
  const activeRoom = useMemo(() => {
    if (!Array.isArray(verseRooms)) return null;
    if (activeRoomId != null) {
      return verseRooms.find((r) => Number(r?.id) === Number(activeRoomId)) || null;
    }
    return null;
  }, [verseRooms, activeRoomId]);

  // PHASE 11UX Phase 3 — Unread map. Channel is unread when
  // latest_message_at > last_read_at. Channels with no message activity
  // are never unread. Map indexed by channel id keeps lookup O(1) per row.
  const unreadMap = useMemo(() => {
    const map = new Map();
    const reads = Array.isArray(recipeState?.reads) ? recipeState.reads : [];
    const latest = Array.isArray(recipeState?.latest_message_at) ? recipeState.latest_message_at : [];
    const readBy = new Map();
    for (const r of reads) readBy.set(Number(r.channel_id), r.last_read_at);
    for (const l of latest) {
      const cid = Number(l.channel_id);
      const last = l.last_msg_at;
      if (!last) continue;
      const readAt = readBy.get(cid);
      const isUnread = !readAt || new Date(last).getTime() > new Date(readAt).getTime();
      if (isUnread) map.set(cid, true);
    }
    return map;
  }, [recipeState?.reads, recipeState?.latest_message_at]);

  const chatroomSlug = (activeRoom?.name || data?.activeChatroomSlug || "").toString().toLowerCase();

  // PHASE 11UX Phase 1 — Live channels (with first-class `id`) must beat
  // manifest-baked starter channels. Starter channels carry no `id` so a
  // SELECT_CHANNEL emit from them produces a null `activeChannelId`, which
  // collapses chat fetch/send to room-level routing. The manifest fallback
  // remains available so callers can still see structure when the active
  // room isn't yet resolved, but it is explicitly marked as a fallback
  // shape (`__fallback: true`) so consumers can detect it.
  const channels = useMemo(() => {
    if (activeRoom && Array.isArray(activeRoom.channels) && activeRoom.channels.length) {
      return activeRoom.channels;
    }
    if (!activeRoom) {
      // No active room resolved yet — surface the manifest snapshot only
      // so the user sees structure during bootstrap. These rows carry no
      // live id; the runtime will replace them once `verseRooms[].channels`
      // arrive.
      const starter = Array.isArray(data?.channels) ? data.channels : [];
      return starter.map((ch) => ({ ...ch, __fallback: true }));
    }
    return [];
  }, [activeRoom, data?.channels]);

  const hasLiveChannels = useMemo(
    () => channels.some((c) => c && !c.__fallback && c.id != null),
    [channels],
  );

  const suggestedChannels = useMemo(() => {
    return Array.isArray(data?.suggestedChannels) ? data.suggestedChannels : [];
  }, [data?.suggestedChannels]);

  const activeChannelId = routeState?.activeChannelId ?? null;
  const activeChannelKey = String(routeState?.activeChannelKey || "").trim();

  const open = (ch) => {
    if (!ch || !ch.slug) return;
    const channelKey = chatroomSlug ? `${chatroomSlug}:${ch.slug}` : ch.slug;
    // PHASE 11UX Phase 1 — `fallback` flag tells verseNav this is a
    // starter row without a live id, so it can refuse to treat it as a
    // live channel for message routing (no `channel_id` flows through).
    emitIntent({
      type: "SELECT_CHANNEL",
      from: "ChannelListBlock",
      payload: {
        channelId: ch.id != null ? Number(ch.id) : null,
        channelKey,
        chatroomSlug,
        channelSlug: ch.slug,
        channel: ch,
        fallback: !!ch.__fallback,
      },
    });
  };

  const openCreateChannel = () => {
    emitIntent({
      type: "OPEN_CHANNEL_CREATE_SHEET",
      from: "ChannelListBlock",
      payload: { chatroomSlug },
    });
  };

  const openEditRoom = () => {
    emitIntent({
      type: "OPEN_ROOM_EDIT_SHEET",
      from: "ChannelListBlock",
      payload: { chatroomSlug, room: activeRoom },
    });
  };

  return (
    <div
      className="v-channel-list"
      data-role="channel-list"
      data-channel-source={hasLiveChannels ? "live" : (channels.length ? "fallback" : "empty")}
    >
      <div className="v-channel-list-head">
        <span className="v-channel-list-room-title">
          {activeRoom?.name || ui?.title || "Channels"}
        </span>
        {isOwner && activeRoom && (
          <button
            type="button"
            className="v-channel-list-edit"
            onClick={openEditRoom}
            title="Edit room"
            aria-label="Edit room"
          >
            ✎
          </button>
        )}
      </div>

      <div className="v-channel-list-section-label">CHANNELS</div>

      <div className="v-channel-list-body">
        {channels.length === 0 && (
          <div className="v-channel-list-empty">
            <div className="v-channel-list-empty-title">No channels yet.</div>
            {isOwner && (
              <button
                type="button"
                className="v-channel-list-empty-action"
                onClick={openCreateChannel}
              >
                + Add the first channel
              </button>
            )}
          </div>
        )}
        {channels.map((ch) => {
          const key = chatroomSlug ? `${chatroomSlug}:${ch.slug}` : ch.slug;
          const isActive =
            (activeChannelId != null && ch.id != null && Number(activeChannelId) === Number(ch.id)) ||
            (activeChannelKey && activeChannelKey === key);
          const label = restrictionLabel(ch);
          // Unread is meaningful for live channels (ch.id present). Active
          // channels can still carry an unread dot — they only clear once the
          // read marker actually fires (SELECT_CHANNEL, SEND_CHAT_MESSAGE,
          // or MARK_CHANNEL_READ). This lets the dot remain visible when the
          // user lands on a room whose first channel was auto-selected but
          // not yet explicitly viewed.
          const isUnread = ch && ch.id != null && unreadMap.has(Number(ch.id));
          return (
            <div
              key={ch.id ?? ch.slug}
              className={`v-channel-list-row-wrap ${isActive ? "is-active" : ""} ${isUnread ? "is-unread" : ""}`}
              data-role="channel-row-wrap"
            >
              <button
                type="button"
                className={`v-channel-list-row ${isActive ? "is-active" : ""}`}
                data-role="channel-row"
                data-active={isActive ? "true" : "false"}
                data-unread={isUnread ? "true" : "false"}
                onClick={() => open(ch)}
              >
                <span className="v-channel-list-glyph" aria-hidden="true">
                  {KIND_GLYPH[ch.kind] || "#"}
                </span>
                <span className="v-channel-list-name">{ch.name || ch.slug}</span>
                {isUnread && (
                  <span
                    className="v-channel-list-unread-dot"
                    data-role="channel-unread-dot"
                    aria-label="unread messages"
                  />
                )}
                {label && (
                  <span
                    className="v-channel-list-pill"
                    data-role="restriction-pill"
                    title={`policy: ${label}`}
                  >
                    {label}
                  </span>
                )}
              </button>
              {isOwner && ch && ch.id != null && !ch.__fallback && (
                <button
                  type="button"
                  className="v-channel-list-row-menu"
                  data-role="channel-row-menu"
                  title="Channel options"
                  aria-label={`Options for ${ch.name || ch.slug}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    emitIntent({
                      type: "OPEN_CHANNEL_MENU",
                      from: "ChannelListBlock",
                      payload: { chatroomSlug, channel: ch, channelId: Number(ch.id) },
                    });
                  }}
                >
                  ⋯
                </button>
              )}
            </div>
          );
        })}

        <SuggestedChannelsBlock
          suggestedChannels={suggestedChannels}
          chatroomSlug={chatroomSlug}
          isOwner={isOwner}
        />
      </div>

      {isOwner && channels.length > 0 && (
        <button
          type="button"
          className="v-channel-list-add"
          data-role="channel-list-add"
          onClick={openCreateChannel}
        >
          + new channel
        </button>
      )}
    </div>
  );
}
