// Channel Hub Switchboard — composer frame (Phase 4A-R3A visual, R4B interaction).
//
// Presentation only. Every control and state is driven by the mapped reliable-
// composer view model (`composer`) and the typed `actions` callbacks that
// forward to the R4A controller. This component NEVER calls a transport,
// generates an action UUID, manages a parallel draft/history, or persists
// anything. Send/Retry/Attach are live only when controller/control truth says
// so; otherwise they are honestly unavailable with a calm explanation.

import { useLayoutEffect, useRef, useState } from "react";
import { Send, Paperclip, X, RotateCcw } from "lucide-react";
import { EMPTY_COMPOSER_SNAPSHOT } from "../runtime/send/composerSession.js";
import { ATTACHMENT_DISPLAY_KEY } from "../runtime/send/composerPresentationAdapter.js";

const ATTACH_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain";

// The controller rejects a locally-invalid file by throwing before staging; the
// composer surfaces that as a calm, honest local note rather than dropping it.
function localAttachmentRejection(error) {
  switch (error?.code) {
    case "attachment_type_unsupported": return "That file type isn't supported. Try an image, PDF, or text file.";
    case "attachment_too_large": return "That file is too large. The limit is 10 MB.";
    case "attachment_empty": return "That file appears to be empty.";
    case "attachment_count_invalid": return "Only one file can be attached.";
    default: return "That file can't be attached.";
  }
}

function AttachmentChip({ attachment, canRemove, onRemove, onRetry }) {
  const busy = attachment.busy;
  const failed = attachment.key === ATTACHMENT_DISPLAY_KEY.FAILED_RETRYABLE
    || attachment.key === ATTACHMENT_DISPLAY_KEY.FAILED_TERMINAL;
  return (
    <div className={`sbw-attach-chip sbw-attach-${attachment.key}`} role="group" aria-label={`Attachment ${attachment.name}`}>
      <span className="sbw-attach-chip-media" aria-hidden="true">{attachment.mediaLabel}</span>
      <span className="sbw-attach-chip-main">
        <span className="sbw-attach-chip-name" title={attachment.name}>{attachment.name}</span>
        <span className="sbw-attach-chip-meta">
          {attachment.sizeLabel && <span className="sbw-attach-chip-size">{attachment.sizeLabel}</span>}
          <span className={`sbw-attach-chip-status sbw-attach-status-${attachment.key}`}>{attachment.statusLabel}</span>
        </span>
        {busy && (
          <span className="sbw-attach-chip-progress" role="progressbar"
            aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={attachment.indeterminate ? undefined : attachment.progressPercent ?? undefined}
            aria-label={attachment.indeterminate ? "Working" : `${attachment.progressPercent}%`}>
            <span
              className={`sbw-attach-chip-bar ${attachment.indeterminate ? "sbw-attach-chip-bar-indeterminate" : ""}`.trim()}
              style={attachment.indeterminate ? undefined : { width: `${attachment.progressPercent ?? 0}%` }}
            />
          </span>
        )}
        {failed && attachment.failureReason && (
          <span className="sbw-attach-chip-error">{attachment.failureReason}</span>
        )}
      </span>
      {attachment.key === ATTACHMENT_DISPLAY_KEY.FAILED_RETRYABLE && (
        <button type="button" className="sbw-attach-chip-retry" onClick={onRetry} aria-label={`Retry uploading ${attachment.name}`}>
          <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
      {canRemove && (
        <button type="button" className="sbw-attach-chip-remove" onClick={onRemove} aria-label={`Remove ${attachment.name}`}>
          <X size={14} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default function SwitchboardComposerFrame({
  composer = EMPTY_COMPOSER_SNAPSHOT,
  actions = {},
  channelName = "",
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const composingRef = useRef(false);
  const [rejectNote, setRejectNote] = useState(null);

  // CompositionEvent does not have to bubble. Bind at the textarea itself so
  // the Enter guard is synchronous even when the browser/IME emits a
  // non-bubbling composition event.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return undefined;
    const begin = () => { composingRef.current = true; };
    const end = () => { composingRef.current = false; };
    textarea.addEventListener("compositionstart", begin);
    textarea.addEventListener("compositionend", end);
    return () => {
      textarea.removeEventListener("compositionstart", begin);
      textarea.removeEventListener("compositionend", end);
    };
  }, []);

  const {
    draftText = "",
    writable = false,
    offline = false,
    sendControl = { available: false },
    retryControl = { available: false },
    attachControl = { available: false, reason: null },
    attachment = null,
    failure = null,
    delivery = null,
    postingLabel = null,
  } = composer || {};

  const canSend = sendControl.available === true;
  const canAttach = attachControl.available === true;
  const editable = writable && !offline;

  const retryAfterMs = failure?.retryAfterMs || 0;
  const retrySeconds = retryAfterMs > 0 ? Math.ceil(retryAfterMs / 1000) : 0;
  const canRetry = retryControl.available === true && retrySeconds === 0;

  const doSend = () => {
    if (!canSend) return;
    actions.send?.();
    // Keep focus in the composer for the next message (§11).
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => textareaRef.current?.focus());
    } else {
      textareaRef.current?.focus();
    }
  };

  const onKeyDown = (event) => {
    // Enter sends when valid and not composing; Shift+Enter inserts a newline.
    if (event.key === "Enter" && !event.shiftKey && !composingRef.current) {
      event.preventDefault();
      doSend();
    }
  };

  const onPickFiles = (event) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      setRejectNote(null);
      // selectFiles rejects locally-invalid files (type/size/count) — surface it.
      Promise.resolve(actions.selectFiles?.(files)).catch((error) => {
        setRejectNote(localAttachmentRejection(error));
      });
    }
    // Allow re-selecting the same file to fire change again.
    event.target.value = "";
  };

  const noteText = offline
    ? "Offline — reconnect to send."
    : postingLabel || null;

  return (
    <div
      className={`sbw-composer ${!editable ? "sbw-composer-locked" : ""}`.trim()}
      data-can-send={canSend ? "true" : "false"}
      data-phase={delivery?.key || "idle"}
    >
      {failure && (
        <div className={`sbw-composer-failed sbw-composer-failed-${failure.delivery}`} role="group">
          {/* Only the failure message is a live region. The Retry control is a
              sibling so its per-second countdown never becomes a live-region
              announcement loop (§11). */}
          <span
            className="sbw-composer-failed-msg"
            role="status"
            aria-live={delivery?.live === "assertive" ? "assertive" : "polite"}
          >
            <span className="sbw-composer-failed-tag">{delivery?.label || (failure.delivery === "unknown" ? "Delivery uncertain" : "Not sent")}</span>
            {failure.reason && <span className="sbw-composer-failed-body">{failure.reason}</span>}
          </span>
          {failure.retryable && (
            <button
              type="button"
              className="sbw-composer-retry"
              onClick={() => actions.retry?.()}
              disabled={!canRetry}
              aria-disabled={!canRetry}
              aria-label={retrySeconds > 0 ? `Retry available in ${retrySeconds} seconds` : "Retry the same message safely"}
            >
              {retrySeconds > 0 ? `Retry in ${retrySeconds}s` : "Retry"}
            </button>
          )}
        </div>
      )}

      {rejectNote && (
        <p className="sbw-composer-attach-reject" role="status">{rejectNote}</p>
      )}

      {attachment && (
        <AttachmentChip
          attachment={attachment}
          canRemove={attachment.canRemove}
          onRemove={() => actions.removeAttachment?.()}
          onRetry={() => actions.retryAttachment?.()}
        />
      )}

      <div className="sbw-composer-row">
        <span className="sbw-composer-attach">
          <button
            type="button"
            className="sbw-composer-attach-btn"
            aria-label={canAttach ? "Attach a file" : (attachControl.reason || "Attach — unavailable")}
            disabled={!canAttach}
            aria-disabled={!canAttach}
            onClick={() => fileInputRef.current?.click()}
          >
            <Paperclip size={16} strokeWidth={2} aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            className="sbw-visually-hidden"
            accept={ATTACH_ACCEPT}
            onChange={onPickFiles}
            tabIndex={-1}
            aria-hidden="true"
          />
        </span>

        <label className="sbw-composer-field">
          <span className="sbw-visually-hidden">Message {channelName}</span>
          <textarea
            ref={textareaRef}
            className="sbw-composer-input"
            rows={1}
            placeholder={editable ? `Message ${channelName || "this channel"}…` : "Sending unavailable"}
            disabled={!editable}
            aria-disabled={!editable}
            value={draftText}
            onChange={(event) => actions.changeDraft?.(event.target.value)}
            onKeyDown={onKeyDown}
          />
        </label>

        <button
          type="button"
          className="sbw-composer-send"
          aria-label="Send message"
          disabled={!canSend}
          aria-disabled={!canSend}
          onClick={doSend}
        >
          <Send size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      {noteText && (
        <p className="sbw-composer-note" role="note">{noteText}</p>
      )}
    </div>
  );
}
