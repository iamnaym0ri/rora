// PHASE 11UX — Channel Hub: channel stage. Thin wrapper around the
// existing ChatBlock that forwards the composite `${roomSlug}:${channelSlug}`
// channelKey from manifest/route into the substrate. The substrate
// continues to dual-key by room_id / (verseType, channelKey) — see
// docs/self-verse-design/chat-community/recipes/channel_hub for the
// composite-key bridge tradeoff.
import ChatBlock from "./chatBlock.jsx";

export default function ChannelStageBlock(props) {
  return <ChatBlock {...props} />;
}
