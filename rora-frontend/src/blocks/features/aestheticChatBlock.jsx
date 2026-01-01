import ChatBlock from "./chatBlock.jsx";

/**
 * AestheticChatBlock (grunge)
 * Wraps ChatBlock using a vibe channelKey
 */
export default function AestheticChatBlock({ vibeKey = "grunge-global", data, ui, behavior }) {
  return (
    <ChatBlock
      mode={behavior?.mode || "global"}
      data={{ ...data, channelKey: vibeKey }}
      ui={{ title: ui?.title || "Vibe Chat" }}
      behavior={{ ...behavior, channelKey: vibeKey }}
    />
  );
}
