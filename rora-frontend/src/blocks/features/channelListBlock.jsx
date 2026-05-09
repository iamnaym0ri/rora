// PHASE 11UX — Channel Hub: channel list (vertical channel browser
// for the active chatroom). Shows kind glyph (#text, ⚑rules,
// 📣announcements, 🖼media), channel name, and a small posting-mode
// pip when a write restriction is in effect.
// Channels are passed in via data.channels (from manifest.recipe
// starterStructure for the active room) and clicking emits
// SELECT_CHANNEL with the composite channelKey `${roomSlug}:${channelSlug}`.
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
  const { emitIntent, routeState } = useVerse();

  const chatroomSlug = data?.activeChatroomSlug || null;
  const channels = useMemo(
    () => (Array.isArray(data?.channels) ? data.channels : []),
    [data?.channels]
  );

  const activeChannelKey = String(routeState?.activeChannelKey || "").trim();

  const open = (ch) => {
    if (!ch || !ch.slug) return;
    const channelKey = chatroomSlug ? `${chatroomSlug}:${ch.slug}` : ch.slug;
    emitIntent({
      type: "SELECT_CHANNEL",
      from: "ChannelListBlock",
      payload: { channelKey, chatroomSlug, channelSlug: ch.slug, channel: ch },
    });
  };

  return (
    <div className="v-channel-list">
      <div className="v-channel-list-head">{ui?.title || "Channels"}</div>
      <div className="v-channel-list-body">
        {channels.length === 0 && (
          <div className="v-channel-list-empty">No channels yet.</div>
        )}
        {channels.map((ch) => {
          const key = chatroomSlug ? `${chatroomSlug}:${ch.slug}` : ch.slug;
          const isActive = activeChannelKey && activeChannelKey === key;
          const restricted = ch?.writePolicy && ch.writePolicy !== "members";
          return (
            <button
              key={ch.slug}
              type="button"
              className={`v-channel-list-row ${isActive ? "is-active" : ""}`}
              onClick={() => open(ch)}
            >
              <span className="v-channel-list-glyph">
                {KIND_GLYPH[ch.kind] || "#"}
              </span>
              <span className="v-channel-list-name">{ch.name || ch.slug}</span>
              {restricted && (
                <span className="v-channel-list-pip" title={`write: ${ch.writePolicy}`} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
