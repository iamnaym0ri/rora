// Channel Hub Switchboard — room group (Phase 4A-R3A).
//
// Rooms organize the wall coherently but stay visually secondary to the Verse.
// Collapse/expand is component-local presentation state only (not persisted,
// not wired). A collapsed room keeps a safe aggregate unread/here total. A
// partial page may hand us a room with only the current page's authorized
// nodes; the group never implies it is complete.

import { ChevronDown } from "lucide-react";
import SwitchboardChannelNode from "./SwitchboardChannelNode.jsx";
import { channelIsReadable, formatCount } from "./switchboardViewModel.js";
// Track A / A2a — outreach draft preview mode (null for every live Verse).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";

export default function SwitchboardRoomGroup({
  room,
  collapsed,
  onToggle,
  selectedChannelId,
  verseId,
  nowMs,
  registerNode,
  getTabIndex,
  onSelect,
  onMarkRead,
  onKeyNav,
}) {
  const channels = Array.isArray(room?.channels) ? room.channels : [];
  const readable = channels.filter(channelIsReadable);
  const draftPreview = useDraftPreview();
  const unreadTotal = readable.reduce((s, c) => s + (c.unreadCount || 0), 0);
  const hereTotal = readable.reduce((s, c) => s + (c.presence?.activeCount || 0), 0);
  const headingId = `sbw-room-${room.id}`;

  return (
    <section className="sbw-room" aria-labelledby={headingId}>
      <div className="sbw-room-head">
        <button
          type="button"
          className="sbw-room-toggle"
          aria-expanded={!collapsed}
          aria-controls={`sbw-room-list-${room.id}`}
          onClick={() => onToggle(room.id)}
        >
          <ChevronDown
            className={`sbw-room-chevron ${collapsed ? "sbw-room-chevron-collapsed" : ""}`.trim()}
            size={13}
            strokeWidth={2.4}
            aria-hidden="true"
          />
          <h2 id={headingId} className="sbw-room-name">{room.name}</h2>
          {draftPreview ? null : <span className="sbw-room-count" aria-hidden="true">{readable.length}</span>}
        </button>
        <span className="sbw-room-totals">
          {unreadTotal > 0 && (
            <span className="sbw-room-total sbw-room-total-unread">
              <span className="sbw-ember-dot" aria-hidden="true" />
              {formatCount(unreadTotal)} unread
            </span>
          )}
          {hereTotal > 0 && (
            <span className="sbw-room-total sbw-room-total-here">{hereTotal} here</span>
          )}
        </span>
      </div>

      <div
        id={`sbw-room-list-${room.id}`}
        className="sbw-room-listclip"
        data-collapsed={collapsed ? "true" : "false"}
        aria-hidden={collapsed ? "true" : undefined}
        inert={collapsed ? true : undefined}
      >
        <div className="sbw-room-listclip-inner">
          <ul className="sbw-room-list">
            {channels.map((channel) => (
              <SwitchboardChannelNode
                key={channel.id}
                channel={channel}
                verseId={verseId}
                roomId={room.id}
                nowMs={nowMs}
                selected={channelIsReadable(channel) && channel.id === selectedChannelId}
                tabIndex={channelIsReadable(channel) ? getTabIndex(channel.id) : -1}
                ref={channelIsReadable(channel) ? (el) => registerNode(channel.id, el) : undefined}
                onSelect={onSelect}
                onMarkRead={onMarkRead}
                onKeyNav={onKeyNav}
              />
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
