// Channel Hub Switchboard — living node card (Phase 4A-R3A; R7 stream card).
//
// One channel node on the wall. Renders ONLY supplied safe data. Optional
// fields (recent stream, presence, media, unread) are absent-by-design when the
// envelope omits them — never filled with fake artwork, placeholder people, or
// generated media.
//
// The card carries the channel's live activity inline: a bounded, self-scrolling
// stream of the last few safe messages. It replaces the separate live dock — a
// glance at the wall now shows what is happening everywhere, so no second
// surface (and no per-node "Dock" control) is needed.
//
// The unread marker is a real control, not decoration: it sits on the card's
// leading corner and clicking it emits MARK_READ for this channel. It is a
// SIBLING of the card button, never nested inside it (nested buttons are
// invalid and break keyboard semantics).
//
// A locked node (private outsider placeholder) shows a content-free restricted
// marker only: no name, topic, stream, author, count, or occupancy.

import { forwardRef, useEffect, useRef } from "react";
import { Lock } from "lucide-react";
import {
  AvatarTile,
  KindGlyph,
  PolicyChip,
  PresenceMinis,
  MonoTag,
} from "./switchboardBits.jsx";
import {
  channelIsLocked,
  latestIsTombstone,
  formatCount,
  formatActivityTime,
  channelNodeAccessibleName,
  postingRestrictionLabel,
  makeIntent,
  INTENT,
} from "./switchboardViewModel.js";
// Track A / A2a — outreach draft preview mode (null for every live Verse).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

// Newest-last activity for the inline stream. `recent` is the contract field;
// a wall page that predates it (or a channel with a single safe line) still
// renders honestly from `latest`.
function streamMessages(recent, latest) {
  if (Array.isArray(recent) && recent.length > 0) return recent;
  return latest ? [latest] : [];
}

// Spans only: the card itself is a <button>, whose content model permits
// phrasing content only. A list element here would be invalid markup.
//
// A tombstone carries no author, so it gets no avatar — inventing a face for a
// removed message would be exactly the fabrication the tombstone exists to
// prevent.
function StreamLine({ message }) {
  if (latestIsTombstone(message)) {
    return (
      <span className="sbw-node-streamline sbw-node-streamline-tomb">
        <span className="sbw-node-tomb-mark" aria-hidden="true" />
        <span className="sbw-node-tomb-text">Message removed</span>
      </span>
    );
  }
  return (
    <span className="sbw-node-streamline">
      <AvatarTile name={message.author?.displayName} size="xs" />
      <span className="sbw-node-author">{message.author?.displayName}</span>
      <span className="sbw-node-preview">{message.safeText}</span>
    </span>
  );
}

const SwitchboardChannelNode = forwardRef(function SwitchboardChannelNode(
  {
    channel,
    verseId,
    roomId,
    selected = false,
    tabIndex = -1,
    nowMs = null,
    onSelect,
    onMarkRead,
    onKeyNav,
  },
  ref,
) {
  const streamRef = useRef(null);
  const {
    id: channelId,
    name,
    kind,
    topic,
    readPolicy,
    latest,
    recent,
    unreadCount = 0,
    presence,
    mediaPreview,
    activityAt,
  } = channel || {};

  const stream = streamMessages(recent, latest);
  const streamKey = stream.map((message) => message.messageId).join("|");
  const draftPreview = useDraftPreview();

  // Keep the newest line in view as the wall refreshes. `scrollTop` assignment
  // (not scrollIntoView) so a card deep in the wall can never scroll the wall
  // itself — the stream advances in place while the reader stays put.
  useEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [streamKey]);

  // No card chrome for a locked placeholder: it is not a channel the actor can
  // enter, so it must never look like one.
  if (channelIsLocked(channel)) {
    return (
      <li className="sbw-node-locked">
        <span className="sbw-node-locked-inner">
          <Lock className="sbw-kind-glyph" size={14} strokeWidth={2} aria-hidden="true" />
          <span className="sbw-node-locked-label">Private channel</span>
          <MonoTag tone="mute">restricted</MonoTag>
        </span>
      </li>
    );
  }

  const postingLabel = postingRestrictionLabel(channel);
  const hasUnread = unreadCount > 0;
  const accessibleName = channelNodeAccessibleName(channel);

  return (
    <li className="sbw-node-wrap" data-unread={hasUnread ? "true" : "false"}>
      <button
        type="button"
        ref={ref}
        className={`sbw-node ${selected ? "sbw-node-selected" : ""}`.trim()}
        data-channel-id={channelId}
        data-kind={kind}
        tabIndex={tabIndex}
        aria-current={selected ? "true" : undefined}
        aria-label={accessibleName}
        onKeyDown={(e) => onKeyNav && onKeyNav(e, channelId)}
        onClick={() => onSelect && onSelect(makeIntent(INTENT.OPEN_CHANNEL, { verseId, roomId, channelId }), channelId)}
      >
        <span className="sbw-node-head">
          <span className="sbw-node-glyph"><KindGlyph kind={kind} /></span>
          <span className="sbw-node-name" title={name}>{name}</span>
          {(readPolicy && readPolicy !== "members") || postingLabel ? (
            <span className="sbw-node-policy"><PolicyChip readPolicy={readPolicy} postingLabel={postingLabel} /></span>
          ) : null}
        </span>

        {topic && <span className="sbw-node-topic" title={topic}>{topic}</span>}

        {/* Live status sits ABOVE the stream: who is here and how fresh the
            channel is frames the conversation you are about to read. */}
        <span className="sbw-node-foot">
          <PresenceMinis members={presence?.members} activeCount={presence?.activeCount || 0} />
          {mediaPreview && (
            <MonoTag tone="iris" className="sbw-node-media">
              {mediaPreview.kind === "image" ? "image" : "file"}
            </MonoTag>
          )}
          {activityAt && <span className="sbw-node-time">{formatActivityTime(activityAt, nowMs)}</span>}
        </span>

        <span
          className="sbw-node-stream"
          data-quiet={stream.length > 0 ? "false" : "true"}
          ref={streamRef}
        >
          {stream.length > 0 ? (
            <span className="sbw-node-streamlist">
              {stream.map((message) => (
                <StreamLine key={message.messageId} message={message} />
              ))}
            </span>
          ) : (
            draftPreview
              ? <DraftPlaceholder as="span" compact kind="channel-hub-node">{draftPreview.copy.node}</DraftPlaceholder>
              : <span className="sbw-node-quiet">Quiet</span>
          )}
        </span>
      </button>

      {hasUnread ? (
        <button
          type="button"
          className="sbw-node-unread"
          title={`${unreadCount} unread — mark as seen`}
          aria-label={`Mark ${name} as read, ${formatCount(unreadCount)} unread`}
          onClick={() => onMarkRead?.(
            makeIntent(INTENT.MARK_READ, { verseId, roomId, channelId }),
            channelId,
          )}
        >
          <span className="sbw-node-unread-count">{formatCount(unreadCount)}</span>
        </button>
      ) : null}
    </li>
  );
});

export default SwitchboardChannelNode;
