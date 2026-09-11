import ChatBlock from "../chatBlock.jsx";

/**
 * TechLiveDiscussionBlock (tech)
 * Threaded help/discussion.
 */
export default function TechLiveDiscussionBlock({ data, ui, behavior }) {
  return (
    <ChatBlock
      mode="threads"
      data={{ ...data, channelKey: data?.channelKey || "tech-help" }}
      ui={{ title: ui?.title || "Live Discussion" }}
      behavior={{ ...behavior, channelKey: behavior?.channelKey || data?.channelKey || "tech-help" }}
    />
  );
}
