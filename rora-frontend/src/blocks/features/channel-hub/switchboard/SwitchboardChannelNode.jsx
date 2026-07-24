// Channel Hub Switchboard — living node card (Phase 4A-R3A).
//
// One channel node on the wall. Renders ONLY supplied safe data. Optional
// fields (latest line, presence, media, unread) are absent-by-design when the
// envelope omits them — never filled with fake artwork, placeholder people, or
// generated media. R2 currently omits media preview + avatars, so the node must
// read as deliberate without them.
//
// A locked node (private outsider placeholder) shows a content-free restricted
// marker only: no name, topic, latest line, author, count, or occupancy.

import { forwardRef } from "react";
import { Columns2, Lock } from "lucide-react";
import {
  KindGlyph,
  PolicyChip,
  UnreadEmber,
  PresenceMinis,
  MonoTag,
} from "./switchboardBits.jsx";
import {
  channelIsLocked,
  latestIsTombstone,
  formatCount,
  formatActivityTime,
  channelKindLabel,
  postingStateLabel,
  unreadAccessibleSuffix,
  presenceAccessibleSuffix,
  makeIntent,
  INTENT,
} from "./switchboardViewModel.js";

const SwitchboardChannelNode = forwardRef(function SwitchboardChannelNode(
  {
    channel,
    verseId,
    roomId,
    selected = false,
    tabIndex = -1,
    nowMs = null,
    onSelect,
    onDock,
    onKeyNav,
  },
  ref,
) {
  if (channelIsLocked(channel)) {
    return (
      <li className="sbw-node sbw-node-locked" aria-hidden="false">
        <span className="sbw-node-locked-inner">
          <Lock className="sbw-kind-glyph" size={14} strokeWidth={2} aria-hidden="true" />
          <span className="sbw-node-locked-label">Private channel</span>
          <MonoTag tone="mute">restricted</MonoTag>
        </span>
      </li>
    );
  }

  const {
    id: channelId,
    name,
    kind,
    topic,
    readPolicy,
    postingState,
    latest,
    unreadCount = 0,
    presence,
    mediaPreview,
    activityAt,
  } = channel;

  const postingLabel = postingStateLabel(postingState);
  const tomb = latestIsTombstone(latest);
  const accessibleName = [
    name,
    channelKindLabel(kind),
    unreadAccessibleSuffix(unreadCount),
    presenceAccessibleSuffix(presence),
    postingLabel ? `, ${postingLabel}` : "",
  ].join("");

  return (
    <li className="sbw-node-wrap">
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
          {unreadCount > 0 && <UnreadEmber count={unreadCount} formatted={formatCount(unreadCount)} />}
        </span>

        {(readPolicy && readPolicy !== "members") || postingLabel ? (
          <span className="sbw-node-policy"><PolicyChip readPolicy={readPolicy} postingLabel={postingLabel} /></span>
        ) : null}

        {topic && <span className="sbw-node-topic" title={topic}>{topic}</span>}

        <span className="sbw-node-latest">
          {latest ? (
            tomb ? (
              <span className="sbw-node-tomb">
                <span className="sbw-node-tomb-mark" aria-hidden="true" />
                <span className="sbw-node-tomb-text">Message removed</span>
              </span>
            ) : (
              <span className="sbw-node-line">
                <span className="sbw-node-author">{latest.author?.displayName}</span>
                <span className="sbw-node-sep" aria-hidden="true">·</span>
                <span className="sbw-node-preview">{latest.safeText}</span>
              </span>
            )
          ) : (
            <span className="sbw-node-quiet">Quiet</span>
          )}
        </span>

        <span className="sbw-node-foot">
          <PresenceMinis members={presence?.members} activeCount={presence?.activeCount || 0} />
          {mediaPreview && (
            <MonoTag tone="iris" className="sbw-node-media">
              {mediaPreview.kind === "image" ? "image" : "file"}
            </MonoTag>
          )}
          {activityAt && <span className="sbw-node-time">{formatActivityTime(activityAt, nowMs)}</span>}
        </span>
      </button>
      {!selected ? (
        <button
          type="button"
          className="sbw-node-dock"
          aria-label={`Dock ${name}`}
          onClick={(event) => onDock?.(
            makeIntent(INTENT.DOCK_CHANNEL, { verseId, roomId, channelId }),
            {
              roomId,
              channelId,
              name,
              kind,
              topic,
              readPolicy,
              postingState,
            },
            event.currentTarget,
          )}
        >
          <Columns2 size={13} aria-hidden="true" />
          Dock
        </button>
      ) : null}
    </li>
  );
});

export default SwitchboardChannelNode;
