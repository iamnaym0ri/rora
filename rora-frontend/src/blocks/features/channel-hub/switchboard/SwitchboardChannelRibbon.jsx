// Channel Hub Switchboard — channel ribbon (Phase 4A-R3A).
//
// The wall's compact recomposition: a horizontal live ribbon at ~768 and the
// phone channel chip strip at 390/320. Same data + same selection intent as the
// vertical wall — never a squeezed desktop rail. A "Floor" chip returns to the
// domain/home view.
//
// A chip carries the SAME semantic state its desktop node card carries — kind
// glyph, channel identity, policy signage (restricted / read-only) and the
// unread ember. Only the geometry is compact. Dropping the glyph and the policy
// chip left tablet and phone readers unable to tell a read-only or restricted
// channel from an open one, which the desktop wall states plainly.

import { LayoutGrid } from "lucide-react";
import { KindGlyph, MonoTag, PolicyChip, UnreadEmber } from "./switchboardBits.jsx";
import {
  channelIsReadable,
  formatCount,
  makeIntent,
  postingStateLabel,
  INTENT,
} from "./switchboardViewModel.js";

export default function SwitchboardChannelRibbon({
  wall,
  verseId,
  view,
  selectedChannelId,
  onSelectChannel,
  onFloor,
}) {
  const rooms = Array.isArray(wall?.rooms) ? wall.rooms : [];
  const channels = [];
  for (const room of rooms) {
    for (const ch of room.channels || []) {
      channels.push({ ...ch, roomId: room.id });
    }
  }

  return (
    <nav className="sbw-ribbon" aria-label="Channels">
      <button
        type="button"
        className={`sbw-ribbon-floor ${view === "floor" ? "sbw-ribbon-chip-active" : ""}`.trim()}
        aria-current={view === "floor" ? "true" : undefined}
        onClick={onFloor}
      >
        <LayoutGrid size={14} strokeWidth={2} aria-hidden="true" />
        <span>Floor</span>
      </button>
      <div className="sbw-ribbon-scroll">
        {channels.map((ch) => {
          if (!channelIsReadable(ch)) {
            return (
              <span key={ch.id} className="sbw-ribbon-locked" role="note">
                <KindGlyph locked size={14} />
                <span className="sbw-ribbon-locked-label">Private channel</span>
                <MonoTag tone="mute" className="sbw-ribbon-locked-status">restricted</MonoTag>
              </span>
            );
          }
          const postingLabel = postingStateLabel(ch.postingState);
          const restricted = (ch.readPolicy && ch.readPolicy !== "members") || postingLabel;
          return (
            <button
              key={ch.id}
              type="button"
              className={`sbw-ribbon-chip ${view === "channel" && ch.id === selectedChannelId ? "sbw-ribbon-chip-active" : ""}`.trim()}
              data-kind={ch.kind}
              aria-current={view === "channel" && ch.id === selectedChannelId ? "true" : undefined}
              aria-label={`${ch.name}${ch.unreadCount > 0 ? `, ${formatCount(ch.unreadCount)} unread` : ""}${postingLabel ? `, ${postingLabel}` : ""}`}
              onClick={() => onSelectChannel(makeIntent(INTENT.OPEN_CHANNEL, { verseId, roomId: ch.roomId, channelId: ch.id }), ch.id)}
            >
              <KindGlyph kind={ch.kind} size={14} />
              <span className="sbw-ribbon-chip-name">{ch.name}</span>
              {restricted ? <PolicyChip readPolicy={ch.readPolicy} postingLabel={postingLabel} /> : null}
              {ch.unreadCount > 0 && <UnreadEmber count={ch.unreadCount} formatted={formatCount(ch.unreadCount)} />}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
