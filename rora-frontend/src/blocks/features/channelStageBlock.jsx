// PHASE 11UX — Channel Hub: channel stage. Reads the active room/channel
// from routeState (set by ENTER_CHAT_ROOM / SELECT_CHANNEL in verseNav)
// and overrides the manifest-baked props before forwarding to ChatBlock.
// This is what makes the stage re-render when the user switches channels:
// channel_id / channelKey / room_id flow from routeState → ChatBlock and
// trigger its useEffect deps to refetch.
import { useMemo } from "react";
import ChatBlock from "./chatBlock.jsx";
import { useVerse } from "../../verseContext.js";

export default function ChannelStageBlock(props) {
  const { routeState } = useVerse();

  const activeRoomId    = routeState?.activeRoomId    ?? null;
  const activeChannelId = routeState?.activeChannelId ?? null;
  const activeChannelKey = routeState?.activeChannelKey || null;
  const activeChannelSlug = routeState?.activeChannelSlug || null;
  const activeChatroomSlug = routeState?.activeChatroomSlug || null;
  const activeRoom    = routeState?.activeRoom    || null;
  const activeChannel = routeState?.activeChannel || null;

  const data = useMemo(() => ({
    ...(props.data || {}),
    kind: "room",
    room: activeRoom || props.data?.room || null,
    room_id: activeRoomId ?? props.data?.room_id ?? null,
    channel_id: activeChannelId ?? props.data?.channel_id ?? null,
    channelKey: activeChannelKey || props.data?.channelKey || null,
    chatroomSlug: activeChatroomSlug || props.data?.chatroomSlug || null,
    channelSlug: activeChannelSlug || props.data?.channelSlug || null,
  }), [props.data, activeRoom, activeRoomId, activeChannelId, activeChannelKey, activeChatroomSlug, activeChannelSlug]);

  const ui = useMemo(() => {
    const baseUi = props.ui || {};
    const title = activeChannel?.name
      ? `#${activeChannel.name}`
      : (activeChannelSlug ? `#${activeChannelSlug}` : baseUi.title);
    const writePolicy = activeChannel?.writePolicy || activeChannel?.write_policy;
    const postingMode = activeChannel?.postingMode  || activeChannel?.posting_mode;
    const announceMode = postingMode === "announcements" || writePolicy === "owner";
    return {
      ...baseUi,
      title: title || baseUi.title,
      atmosphere: announceMode ? "announcement" : (baseUi.atmosphere || "open"),
    };
  }, [props.ui, activeChannel, activeChannelSlug]);

  const behavior = useMemo(() => ({
    ...(props.behavior || {}),
    kind: "room",
    room_id: activeRoomId ?? props.behavior?.room_id ?? null,
    channel_id: activeChannelId ?? props.behavior?.channel_id ?? null,
    channelKey: activeChannelKey || props.behavior?.channelKey || null,
  }), [props.behavior, activeRoomId, activeChannelId, activeChannelKey]);

  return <ChatBlock {...props} data={data} ui={ui} behavior={behavior} />;
}
