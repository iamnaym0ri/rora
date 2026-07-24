import { ExternalLink, FileText, Paperclip, Users, X } from "lucide-react";
import {
  KindGlyph,
  PolicyChip,
  UnreadEmber,
} from "./switchboardBits.jsx";
import {
  formatActivityTime,
  formatCount,
  postingStateLabel,
} from "./switchboardViewModel.js";

const STATE_COPY = Object.freeze({
  loading: "Loading recent activity…",
  refreshing: "Refreshing recent activity…",
  stale: "Showing the last safe snapshot.",
  offline: "Dock paused while offline.",
  rate_limited: "Refresh paused until the shared cadence resumes.",
  error: "Recent activity is temporarily unavailable.",
  unavailable: "This channel is no longer available.",
});

function DockState({ status }) {
  const copy = STATE_COPY[status];
  if (!copy) return null;
  return (
    <p className={`sbw-dock-state sbw-dock-state-${status}`} role="status">
      {copy}
    </p>
  );
}

function AttachmentDescriptor({ attachment }) {
  const size = attachment.sizeBytes < 1_000_000
    ? `${Math.max(1, Math.round(attachment.sizeBytes / 1_000))} KB`
    : `${(attachment.sizeBytes / 1_000_000).toFixed(1)} MB`;
  return (
    <span className="sbw-dock-attachment">
      {attachment.mediaClass === "image"
        ? <Paperclip size={12} aria-hidden="true" />
        : <FileText size={12} aria-hidden="true" />}
      <span className="sbw-dock-attachment-name">{attachment.name}</span>
      <span className="sbw-dock-attachment-size">{size}</span>
    </span>
  );
}

export default function SwitchboardLiveDock({
  dock,
  nowMs = null,
  onClose,
  onOpenInStage,
}) {
  const projection = dock?.projection || null;
  const selection = dock?.selection || null;
  const identity = projection?.channel || selection || {};
  const headingId = `sbw-dock-heading-${selection?.channelId || "channel"}`;
  const activity = projection?.activity || [];
  const hasProjection = !!projection;
  const blockingState = !hasProjection
    && ["loading", "offline", "rate_limited", "error", "unavailable"].includes(dock?.status);
  const postingLabel = postingStateLabel(identity.postingState);
  const refreshAnnouncement = hasProjection
    ? `Live dock updated. ${activity.length} recent ${activity.length === 1 ? "item" : "items"}.`
    : "";

  return (
    <aside className="sbw-dock" aria-labelledby={headingId}>
      <header className="sbw-dock-head">
        <div className="sbw-dock-identity">
          <span className="sbw-dock-glyph"><KindGlyph kind={identity.kind} /></span>
          <div className="sbw-dock-titles">
            <span className="sbw-dock-kicker">Live dock</span>
            <h2 id={headingId} className="sbw-dock-name" title={identity.name}>
              {identity.name || "Channel"}
            </h2>
          </div>
          {projection?.unreadCount > 0 ? (
            <UnreadEmber
              count={projection.unreadCount}
              formatted={formatCount(projection.unreadCount)}
            />
          ) : null}
        </div>
        <button
          type="button"
          className="sbw-dock-close"
          aria-label={`Close ${identity.name || "channel"} live dock`}
          onClick={onClose}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </header>

      <div className="sbw-dock-summary">
        <span className="sbw-dock-readable">Readable</span>
        <span className="sbw-dock-presence">
          <Users size={13} aria-hidden="true" />
          {projection?.presence?.activeCount || 0} here
        </span>
        <PolicyChip readPolicy={identity.readPolicy} postingLabel={postingLabel} />
      </div>

      <span className="sbw-visually-hidden" aria-live="polite" aria-atomic="true">
        {refreshAnnouncement}
      </span>

      <div className="sbw-dock-scroll">
        {identity.topic ? <p className="sbw-dock-topic">{identity.topic}</p> : null}
        {blockingState ? <DockState status={dock.status} /> : null}
        {hasProjection && dock.status !== "ready" ? <DockState status={dock.status} /> : null}
        {hasProjection && activity.length === 0 ? (
          <p className="sbw-dock-empty">No recent activity in this channel.</p>
        ) : null}
        {hasProjection && activity.length > 0 ? (
          <ol className="sbw-dock-activity" aria-label="Recent channel activity">
            {activity.map((message) => (
              <li
                key={message.messageId}
                className={`sbw-dock-message sbw-dock-message-${message.state}`}
              >
                {message.state === "removed" ? (
                  <span className="sbw-dock-tomb">
                    <span className="sbw-node-tomb-mark" aria-hidden="true" />
                    Message removed
                  </span>
                ) : (
                  <>
                    <span className="sbw-dock-message-meta">
                      <strong>{message.author?.displayName || "Member"}</strong>
                      <time dateTime={message.createdAt}>
                        {formatActivityTime(message.createdAt, nowMs)}
                      </time>
                    </span>
                    {message.safeText ? (
                      <span className="sbw-dock-message-body">{message.safeText}</span>
                    ) : null}
                    {message.attachments?.length ? (
                      <span className="sbw-dock-attachments">
                        {message.attachments.map((attachment) => (
                          <AttachmentDescriptor key={attachment.id} attachment={attachment} />
                        ))}
                      </span>
                    ) : null}
                  </>
                )}
              </li>
            ))}
          </ol>
        ) : null}
      </div>

      <footer className="sbw-dock-foot">
        <button type="button" className="sbw-dock-open" onClick={onOpenInStage}>
          <ExternalLink size={14} aria-hidden="true" />
          Open in Stage
        </button>
        <span className="sbw-dock-read-note">Viewing here keeps unread intact.</span>
      </footer>
    </aside>
  );
}
