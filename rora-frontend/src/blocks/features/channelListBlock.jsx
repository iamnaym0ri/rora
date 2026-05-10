// PHASE 11UX — Channel Hub: channel list (vertical channel browser
// for the active chatroom). Channels come from the live verseRooms
// (each room embeds .channels[] from verse_chat_channels) when a room
// is active; falls back to data.channels (manifest snapshot) otherwise.
// Click emits SELECT_CHANNEL with both the first-class channel.id and
// the legacy composite channelKey `${roomSlug}:${channelSlug}`.
import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

const KIND_GLYPH = {
  text:           "#",
  announcements:  "!",
  rules:          "§",
  media:          "*",
  voice:          "~",
};

export default function ChannelListBlock({ data, ui }) {
  const { emitIntent, routeState, verseRooms } = useVerse();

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

  return (
    <div className="v-channel-list">
      <div className="v-channel-list-head">{activeRoom?.name || ui?.title || "Channels"}</div>
      <div className="v-channel-list-body">
        {channels.length === 0 && (
          <div className="v-channel-list-empty">No channels yet.</div>
        )}
        {channels.map((ch) => {
          const key = chatroomSlug ? `${chatroomSlug}:${ch.slug}` : ch.slug;
          const isActive =
            (activeChannelId != null && ch.id != null && Number(activeChannelId) === Number(ch.id)) ||
            (activeChannelKey && activeChannelKey === key);
          const writePolicy = ch?.writePolicy || ch?.write_policy;
          const restricted = writePolicy && writePolicy !== "members";
          return (
            <button
              key={ch.id ?? ch.slug}
              type="button"
              className={`v-channel-list-row ${isActive ? "is-active" : ""}`}
              onClick={() => open(ch)}
            >
              <span className="v-channel-list-glyph">
                {KIND_GLYPH[ch.kind] || "#"}
              </span>
              <span className="v-channel-list-name">{ch.name || ch.slug}</span>
              {restricted && (
                <span className="v-channel-list-pip" title={`write: ${writePolicy}`} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
