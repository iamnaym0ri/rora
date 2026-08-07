// Channel Hub Switchboard — stage message list (Phase 4A-R3A).
//
// Bounded message presentation over the R1 stage fixture (never a live message
// endpoint). Safe author/time/content; consecutive same-author messages group
// under one header. Restricted/removed messages render an authorless tombstone
// with no content. No per-message interactive toolbar is nested inside message
// text; R3A prefers omission of reply/report/react affordances entirely (no
// authoritative path exists here), keeping focus order coherent.

import { useEffect } from "react";
import { FileText } from "lucide-react";
import { AvatarTile } from "./switchboardBits.jsx";
import { messageIsTombstone, formatActivityTime } from "./switchboardViewModel.js";

function MessageAttachment({
  messageId,
  attachment,
  onOpenAttachment,
  onLoadAttachmentPreview,
  onReleaseAttachmentPreview,
  accessStatus,
  preview,
}) {
  const isImage = attachment.mediaClass === "image";
  const previewStatus = preview?.status || "idle";

  useEffect(() => {
    if (isImage && previewStatus === "idle" && typeof onLoadAttachmentPreview === "function") {
      onLoadAttachmentPreview(messageId, attachment.attachmentId);
    }
  }, [
    attachment.attachmentId,
    isImage,
    messageId,
    onLoadAttachmentPreview,
    previewStatus,
  ]);

  useEffect(() => () => {
    if (isImage && typeof onReleaseAttachmentPreview === "function") {
      onReleaseAttachmentPreview(attachment.attachmentId);
    }
  }, [attachment.attachmentId, isImage, onReleaseAttachmentPreview]);

  if (isImage) {
    if (previewStatus === "ready" && preview?.objectUrl) {
      return (
        <button
          type="button"
          className="sbw-msg-media sbw-msg-media-image"
          onClick={() => onOpenAttachment?.(messageId, attachment.attachmentId)}
          aria-label={`Open ${attachment.name}`}
          disabled={accessStatus === "loading"}
        >
          <img src={preview.objectUrl} alt={attachment.name} />
        </button>
      );
    }

    return (
      <span className="sbw-msg-media sbw-msg-media-placeholder">
        <span className="sbw-msg-media-label">
          {previewStatus === "loading" ? "Loading image…" : "Image preview unavailable"}
        </span>
        {previewStatus === "error" && typeof onLoadAttachmentPreview === "function" && (
          <button
            type="button"
            className="sbw-msg-attach-open"
            onClick={() => onLoadAttachmentPreview(messageId, attachment.attachmentId)}
          >
            Try again
          </button>
        )}
      </span>
    );
  }

  const fileBody = (
    <>
      <FileText size={16} strokeWidth={1.9} aria-hidden="true" />
      <span className="sbw-msg-file-copy">
        <span className="sbw-msg-attach-name" title={attachment.name}>{attachment.name}</span>
        {attachment.sizeLabel && <span className="sbw-msg-attach-meta">{attachment.sizeLabel}</span>}
      </span>
      {accessStatus === "loading" && <span className="sbw-msg-file-status">Opening…</span>}
    </>
  );

  if (typeof onOpenAttachment === "function") {
    return (
      <button
        type="button"
        className="sbw-msg-media sbw-msg-media-file"
        onClick={() => onOpenAttachment(messageId, attachment.attachmentId)}
        disabled={accessStatus === "loading"}
        aria-label={`Open ${attachment.name}`}
      >
        {fileBody}
      </button>
    );
  }

  return <span className="sbw-msg-media sbw-msg-media-file">{fileBody}</span>;
}

export default function SwitchboardMessageList({
  messages = [],
  nowMs = null,
  emptyLabel = "No messages yet.",
  onOpenAttachment = null,
  onLoadAttachmentPreview = null,
  onReleaseAttachmentPreview = null,
  accessState = {},
  previewState = {},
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
              {!grouped && (
                <AvatarTile
                  name={m.author?.displayName}
                  size="lg"
                  avatar={m.author?.avatar}
                />
              )}
            </span>
            <span className="sbw-msg-body">
              {!grouped && (
                <span className="sbw-msg-meta">
                  <span className="sbw-msg-author">{m.author?.displayName}</span>
                  <time className="sbw-msg-time" dateTime={m.createdAt}>{formatActivityTime(m.createdAt, nowMs)}</time>
                </span>
              )}
              {m.safeText && <span className="sbw-msg-text">{m.safeText}</span>}
              {m.attachment && (
                <MessageAttachment
                  messageId={m.id}
                  attachment={m.attachment}
                  onOpenAttachment={onOpenAttachment}
                  onLoadAttachmentPreview={onLoadAttachmentPreview}
                  onReleaseAttachmentPreview={onReleaseAttachmentPreview}
                  accessStatus={accessState[m.attachment.attachmentId]}
                  preview={previewState[m.attachment.attachmentId]}
                />
              )}
              {m.attachment && accessState[m.attachment.attachmentId] === "error" && (
                <span className="sbw-msg-attach-error" role="status">Couldn't open — try again.</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
