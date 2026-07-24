// Channel Hub Switchboard — stage message list (Phase 4A-R3A).
//
// Bounded message presentation over the R1 stage fixture (never a live message
// endpoint). Safe author/time/content; consecutive same-author messages group
// under one header. Restricted/removed messages render an authorless tombstone
// with no content. No per-message interactive toolbar is nested inside message
// text; R3A prefers omission of reply/report/react affordances entirely (no
// authoritative path exists here), keeping focus order coherent.

import { Fragment } from "react";
import { AvatarTile } from "./switchboardBits.jsx";
import { messageIsTombstone, formatActivityTime } from "./switchboardViewModel.js";

export default function SwitchboardMessageList({
  messages = [],
  nowMs = null,
  emptyLabel = "No messages yet.",
  onOpenAttachment = null,
  accessState = {},
}) {
  const list = Array.isArray(messages) ? messages : [];
  if (list.length === 0) {
    return (
      <div className="sbw-msglist sbw-msglist-empty">
        <p className="sbw-stage-empty-line">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <ol className="sbw-msglist">
      {list.map((m, i) => {
        const tomb = messageIsTombstone(m);
        const prev = list[i - 1];
        const grouped = !tomb
          && prev
          && !messageIsTombstone(prev)
          && prev.author?.subaccountId === m.author?.subaccountId;

        if (tomb) {
          return (
            <li key={m.id} className="sbw-msg sbw-msg-tomb">
              <span className="sbw-msg-tomb-mark" aria-hidden="true" />
              <span className="sbw-msg-tomb-text">This message was removed.</span>
              <time className="sbw-msg-time" dateTime={m.createdAt}>{formatActivityTime(m.createdAt, nowMs)}</time>
            </li>
          );
        }

        return (
          <li key={m.id} className={`sbw-msg ${grouped ? "sbw-msg-grouped" : ""}`.trim()}>
            <span className="sbw-msg-gutter">
              {!grouped && <AvatarTile name={m.author?.displayName} size="md" />}
            </span>
            <span className="sbw-msg-body">
              {!grouped && (
                <span className="sbw-msg-meta">
                  <span className="sbw-msg-author">{m.author?.displayName}</span>
                  <time className="sbw-msg-time" dateTime={m.createdAt}>{formatActivityTime(m.createdAt, nowMs)}</time>
                </span>
              )}
              <span className="sbw-msg-text">{m.safeText}</span>
              {m.attachment && (() => {
                const status = accessState[m.attachment.attachmentId];
                return (
                  <span className={`sbw-msg-attach sbw-msg-attach-${m.attachment.mediaClass || "document"}`}>
                    <span className="sbw-msg-attach-glyph">{m.attachment.mediaLabel}</span>
                    <span className="sbw-msg-attach-main">
                      <span className="sbw-msg-attach-name" title={m.attachment.name}>{m.attachment.name}</span>
                      {m.attachment.sizeLabel && <span className="sbw-msg-attach-meta">{m.attachment.sizeLabel}</span>}
                    </span>
                    {onOpenAttachment && (
                      <button
                        type="button"
                        className="sbw-msg-attach-open"
                        onClick={() => onOpenAttachment(m.id, m.attachment.attachmentId)}
                        disabled={status === "loading"}
                        aria-disabled={status === "loading"}
                        aria-label={`Open ${m.attachment.name}`}
                      >
                        {status === "loading" ? "Opening…" : "Open"}
                      </button>
                    )}
                    {status === "error" && (
                      <span className="sbw-msg-attach-error" role="status">Couldn't open — try again.</span>
                    )}
                  </span>
                );
              })()}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
