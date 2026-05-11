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
  const { emitIntent, routeState, verseRooms, currentUserRole } = useVerse();
  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  const activeRoomId = routeState?.activeRoomId ?? null;
  const activeRoom = useMemo(() => {
    if (!Array.isArray(verseRooms)) return null;
    if (activeRoomId != null) {
      return verseRooms.find((r) => Number(r?.id) === Number(activeRoomId)) || null;
    }
    return null;
  }, [verseRooms, activeRoomId]);

  const chatroomSlug = (activeRoom?.name || data?.activeChatroomSlug || "").toString().toLowerCase();

  const channels = useMemo(() => {
    if (activeRoom && Array.isArray(activeRoom.channels) && activeRoom.channels.length) {
      return activeRoom.channels;
    }
    return Array.isArray(data?.channels) ? data.channels : [];
  }, [activeRoom, data?.channels]);

  const suggestedChannels = useMemo(() => {
    return Array.isArray(data?.suggestedChannels) ? data.suggestedChannels : [];
  }, [data?.suggestedChannels]);

  const activeChannelId = routeState?.activeChannelId ?? null;
  const activeChannelKey = String(routeState?.activeChannelKey || "").trim();

  const open = (ch) => {
    if (!ch || !ch.slug) return;
    const channelKey = chatroomSlug ? `${chatroomSlug}:${ch.slug}` : ch.slug;
    emitIntent({
      type: "SELECT_CHANNEL",
      from: "ChannelListBlock",
      payload: {
        channelId: ch.id != null ? Number(ch.id) : null,
        channelKey,
        chatroomSlug,
        channelSlug: ch.slug,
        channel: ch,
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
    <div className="v-channel-list" data-role="channel-list">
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
          return (
            <button
              key={ch.id ?? ch.slug}
              type="button"
              className={`v-channel-list-row ${isActive ? "is-active" : ""}`}
              data-role="channel-row"
              data-active={isActive ? "true" : "false"}
              onClick={() => open(ch)}
            >
              <span className="v-channel-list-glyph" aria-hidden="true">
                {KIND_GLYPH[ch.kind] || "#"}
              </span>
              <span className="v-channel-list-name">{ch.name || ch.slug}</span>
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
