import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function ChannelTopTabsBlock({ data }) {
  const { emitIntent, routeState, verseRooms } = useVerse();
  const activeRoomId = routeState?.activeRoomId ?? null;
  const activeRoom = useMemo(() => {
    const rooms = Array.isArray(verseRooms) ? verseRooms : [];
    if (activeRoomId != null) {
      const match = rooms.find((room) => Number(room?.id) === Number(activeRoomId));
      if (match) return match;
    }
    return rooms[0] || null;
  }, [activeRoomId, verseRooms]);

  const channels = useMemo(() => {
    if (Array.isArray(activeRoom?.channels) && activeRoom.channels.length) return activeRoom.channels;
    return Array.isArray(data?.channels) ? data.channels : [];
  }, [activeRoom?.channels, data?.channels]);
  const activeChannelId = routeState?.activeChannelId ?? null;
  const activeChannelKey = String(routeState?.activeChannelKey || "");
  const roomSlug = String(activeRoom?.name || data?.activeChatroomSlug || "").toLowerCase();

  const open = (channel) => {
    if (!channel?.slug) return;
    const channelKey = roomSlug ? `${roomSlug}:${channel.slug}` : channel.slug;
    emitIntent({
      type: "SELECT_CHANNEL",
      from: "ChannelTopTabsBlock",
      payload: {
        channelId: channel.id != null ? Number(channel.id) : null,
        channelKey,
        chatroomSlug: roomSlug,
        channelSlug: channel.slug,
        channel,
        fallback: channel.id == null,
      },
    });
  };

  return (
    <nav className="v-channel-tabs" data-role="channel-top-tabs" aria-label="Channels">
      {channels.map((channel) => {
        const key = roomSlug ? `${roomSlug}:${channel.slug}` : channel.slug;
        const active = (activeChannelId != null && channel.id != null && Number(activeChannelId) === Number(channel.id))
          || (activeChannelKey && activeChannelKey === key);
        return (
          <button
            key={channel.id ?? channel.slug}
            type="button"
            className="v-channel-tab"
            data-active={active ? "true" : "false"}
            onClick={() => open(channel)}
          >
            #{channel.name || channel.slug}
          </button>
        );
      })}
    </nav>
  );
}
