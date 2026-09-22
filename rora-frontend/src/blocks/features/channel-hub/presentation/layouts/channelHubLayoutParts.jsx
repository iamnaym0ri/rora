// Channel Hub alternative layouts — shared navigator parts.
//
// One channel node, four densities. Stage rail renders it as a 32px `row`;
// Community map renders it as a terrace `card`, as a `mini` card in the map
// column, and as a `chip` in the summoned stage's channel strip.
//
// Density is the ONLY thing that varies. Every node, in every variant:
//   · is one <button> with NO nested interactive control;
//   · announces the same accessible name (`channelNodeAccessibleName`);
//   · states access and posting truth in WORDS, never colour alone;
//   · renders a locked placeholder as content-free, non-interactive signage —
//     no name, topic, author, count or occupancy;
//   · carries the unread marker as a REAL sibling control that emits MARK_READ,
//     exactly as the canonical wall node does;
//   · emits OPEN_CHANNEL through the one wall model's `onSelect`.
//
// These parts hold NO state, NO permission logic and NO transport. They render
// the supplied envelope and emit typed intents.

import { forwardRef } from "react";
import { Hash, Megaphone, Image as ImageIcon, PenLine, StickyNote, Lock } from "lucide-react";

import {
  channelIsLocked,
  channelNodeAccessibleName,
  formatCount,
  formatActivityTime,
  makeIntent,
  postingRestrictionLabel,
  INTENT,
} from "../../switchboard/switchboardViewModel.js";
// Track A / A2a — outreach draft preview mode (null for every live Verse).
import { useDraftPreview } from "../../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../../draftPreview/DraftPlaceholder.jsx";

const KIND_ICON = {
  announcement: Megaphone,
  media: ImageIcon,
  contribution: PenLine,
  notes: StickyNote,
  talk: Hash,
};

export function ChannelKindGlyph({ kind, size = 13, locked = false }) {
  const Ico = locked ? Lock : KIND_ICON[kind] || Hash;
  return <Ico className="chx-glyph" data-kind={locked ? "locked" : kind} size={size} strokeWidth={2} aria-hidden="true" />;
}

/** Access + posting signage. Real system facts, stated in words. */
export function ChannelPolicyTags({ channel, compact = false }) {
  // PHASE 7.2 §5.3 — the full label names the restriction and its expiry.
  const postingLabel = postingRestrictionLabel(channel);
  const policy = channel?.readPolicy && channel.readPolicy !== "members" ? channel.readPolicy : null;
  if (!policy && !postingLabel) return null;
  // The COMPACT form branches on `postingState`, not on the label's text. It
  // used to compare the label against the literal "Read-only", which was
  // already fragile and would have silently become "no posting" for every
  // restriction the moment the labels gained a reason — a chip saying the
  // opposite of the chip beside it.
  const compactLabel = channel?.postingState === "read_only" ? "read only" : "no posting";
  return (
    <>
      {policy && (
        <span className="chx-tag" data-tone="policy">{policy}</span>
      )}
      {postingLabel && !compact && (
        <span className="chx-tag" data-tone="posting">{postingLabel}</span>
      )}
      {postingLabel && compact && (
        <span className="chx-tag" data-tone="posting">{compactLabel}</span>
      )}
    </>
  );
}

/** Real presence only — never membership, never fabricated. */
export function ChannelPresenceHere({ presence }) {
  const active = presence?.activeCount || 0;
  if (!(active > 0)) return null;
  return (
    <span className="chx-here">
      <span className="chx-pdot" aria-hidden="true" />
      {active} here
    </span>
  );
}

/**
 * The unread marker as a REAL control. A SIBLING of the node button, never
 * nested in it: clicking it emits MARK_READ for this channel through the
 * existing read-marker owner.
 *
 * A chip is deliberately excluded. It is a compact switcher with no room for a
 * second control at the coarse-pointer floor, so there it renders as inert
 * signage inside the chip instead — the count is still spoken as part of the
 * chip's accessible name, and marking read stays available on every other
 * density.
 */
export function ChannelUnreadMark({ channel, verseId, roomId, onMarkRead }) {
  const count = channel?.unreadCount || 0;
  if (!(count > 0)) return null;
  return (
    <button
      type="button"
      className="chx-node-unread"
      title={`${count} unread — mark as seen`}
      aria-label={`Mark ${channel.name} as read, ${formatCount(count)} unread`}
      onClick={() => onMarkRead?.(
        makeIntent(INTENT.MARK_READ, { verseId, roomId, channelId: channel.id }),
        channel.id,
      )}
    >
      <span className="chx-unread">{formatCount(count)}</span>
    </button>
  );
}

/**
 * A channel node at one of four densities.
 *
 * @param {"row"|"card"|"mini"|"chip"} variant
 */
// Track A / A2a — in a draft preview a channel card's activity foot names what
// it will hold. Its own component, so the hook never sits behind the locked
// early return in ChannelNode. Renders nothing outside a preview.
function DraftPreviewNodeFoot() {
  const draftPreview = useDraftPreview();
  if (!draftPreview) return null;
  return <DraftPlaceholder as="span" compact kind="channel-hub-node">{draftPreview.copy.node}</DraftPlaceholder>;
}

export const ChannelNode = forwardRef(function ChannelNode(
  {
    channel,
    verseId,
    roomId,
    variant = "row",
    selected = false,
    tabIndex = -1,
    nowMs = null,
    onSelect,
    onMarkRead,
    onKeyNav,
  },
  ref,
) {
  if (channelIsLocked(channel)) {
    // Not a channel this actor can enter, so it must never look like one. It
    // keeps its place in the navigator — the community shape stays truthful —
    // but carries no name, topic, author, count or occupancy.
    return (
      <li className="chx-node-locked" data-variant={variant}>
        <span className="chx-node-locked-inner">
          <ChannelKindGlyph locked size={13} />
          <span className="chx-node-locked-label">Private channel</span>
          <span className="chx-tag" data-tone="locked">restricted</span>
        </span>
      </li>
    );
  }

  const { id: channelId, name, kind, topic, unreadCount = 0, presence, activityAt } = channel || {};
  const hasUnread = unreadCount > 0;
  const showTopic = (variant === "card" || variant === "mini") && !!topic;
  const isChip = variant === "chip";

  return (
    <li
      className="chx-node-wrap"
      data-variant={variant}
      data-unread={hasUnread ? "true" : "false"}
    >
      <button
        type="button"
        ref={ref}
        className={`chx-node${selected ? " is-selected" : ""}${hasUnread ? " is-unread" : ""}`}
        data-variant={variant}
        data-channel-id={channelId}
        data-kind={kind}
        tabIndex={tabIndex}
        aria-current={selected ? "true" : undefined}
        aria-label={channelNodeAccessibleName(channel)}
        onKeyDown={(e) => onKeyNav && onKeyNav(e, channelId)}
        onClick={() => onSelect && onSelect(
          makeIntent(INTENT.OPEN_CHANNEL, { verseId, roomId, channelId }),
          channelId,
        )}
      >
        <span className="chx-node-head">
          <ChannelKindGlyph kind={kind} size={variant === "card" ? 14 : 13} />
          <span className="chx-node-name" title={name}>{name}</span>
          <ChannelPolicyTags channel={channel} compact={variant !== "card"} />
          {isChip && hasUnread && (
            <span className="chx-unread" aria-hidden="true">{formatCount(unreadCount)}</span>
          )}
        </span>

        {showTopic && <span className="chx-node-topic" title={topic}>{topic}</span>}

        {variant !== "chip" && (
          <span className="chx-node-foot">
            {variant === "card" ? <DraftPreviewNodeFoot /> : null}
            <ChannelPresenceHere presence={presence} />
            {activityAt && variant !== "row" && (
              <span className="chx-node-time">{formatActivityTime(activityAt, nowMs)}</span>
            )}
          </span>
        )}
      </button>

      {!isChip && (
        <ChannelUnreadMark
          channel={channel}
          verseId={verseId}
          roomId={roomId}
          onMarkRead={onMarkRead}
        />
      )}
    </li>
  );
});

/**
 * The paginated-wall affordance. The wall is one aggregate read; when another
 * page exists BOTH navigators say so, and the open conversation is unaffected
 * by paging past its node (blueprint P-6).
 */
export function LoadMoreChannels({ hasNextPage, onLoadMore = null, label = "Load more channels" }) {
  if (!hasNextPage) return null;
  if (typeof onLoadMore !== "function") {
    // No pager owner is wired into this presentation, so the affordance states
    // the fact rather than offering a control that cannot act.
    return (
      <p className="chx-loadmore" data-inert="true" role="note">
        <span className="chx-mono">more channels below · wall is paginated</span>
      </p>
    );
  }
  return (
    <button type="button" className="chx-loadmore chx-btn" onClick={onLoadMore}>
      {label}
    </button>
  );
}

/** A typed empty / denial body. Never attention-begging, never fabricated. */
export function TypedEmpty({ mark = "—", title, children }) {
  return (
    <div className="chx-empty">
      <div className="chx-empty-mark" aria-hidden="true">{mark}</div>
      <h4>{title}</h4>
      {children ? <p>{children}</p> : null}
    </div>
  );
}
