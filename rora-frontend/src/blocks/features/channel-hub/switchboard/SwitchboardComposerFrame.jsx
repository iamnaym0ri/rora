import { attachmentRules } from "../../../../main/messages/lib/attachmentTypes.js";
import NativeFileInput from "../../../../platform/NativeFileInput.jsx";
import HubUnknownChoice from '../runtime/send/HubUnknownChoice.jsx';
// Channel Hub Switchboard — composer frame (Phase 4A-R3A visual, R4B interaction).
//
// Presentation only. Every control and state is driven by the mapped reliable-
// composer view model (`composer`) and the typed `actions` callbacks that
// forward to the R4A controller. This component NEVER calls a transport,
// generates an action UUID, manages a parallel draft/history, or persists
// anything. Send/Retry/Attach are live only when controller/control truth says
// so; otherwise they are honestly unavailable with a calm explanation.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, ImagePlay, Plus, X, RotateCcw, Reply } from "lucide-react";
import GifPickerModal from "../../../../main/messages/components/GifPickerModal.jsx";
import useMobileViewport from "../../../../main/mobile/useMobileViewport.js";
import { EMPTY_COMPOSER_SNAPSHOT } from "../runtime/send/composerSession.js";
import { ATTACHMENT_DISPLAY_KEY } from "../runtime/send/composerPresentationAdapter.js";
import {
  channelComposerRequirement,
  channelComposerRequirementMet,
} from "./channelComposerRequirements.js";
// Track A / A2a — outreach draft preview mode (null for every live Verse).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";

// The controller rejects a locally-invalid file by throwing before staging; the
// composer surfaces that as a calm, honest local note rather than dropping it.
function localAttachmentRejection(error) {
  switch (error?.code) {
    case "attachment_type_unsupported": return "That file type isn't supported. Try an image, PDF, or text file.";
    case "attachment_too_large": return `That file is too large. The limit is ${attachmentRules("channelHub").maxBytes.toLocaleString("en-US")} bytes.`;
    case "attachment_empty": return "That file appears to be empty.";
    case "attachment_count_invalid": return "Only one file can be attached.";
    case "gif_download_failed": return "That GIF couldn't be attached. Try another one.";
    case "gif_selection_invalid": return "That GIF couldn't be selected.";
    case "gif_scope_changed": return "The channel changed before that GIF was ready. Select it again here.";
    default: return "That file can't be attached.";
  }
}

function AttachmentChip({ attachment, canRemove, onRemove, onRetry }) {
  const busy = attachment.busy;
  const failed = attachment.key === ATTACHMENT_DISPLAY_KEY.FAILED_RETRYABLE
    || attachment.key === ATTACHMENT_DISPLAY_KEY.FAILED_TERMINAL;
  return (
    <div className={`sbw-attach-chip sbw-attach-${attachment.key}${attachment.previewUrl ? " has-preview" : ""}`} role="group" aria-label={`Attachment ${attachment.name}`}>
      {/* A picked image shows itself, as in Main's composer. */}
      {attachment.previewUrl
        ? <span className="sbw-attach-chip-thumb" aria-hidden="true"><img src={attachment.previewUrl} alt="" decoding="async" /></span>
        : <span className="sbw-attach-chip-media" aria-hidden="true">{attachment.mediaLabel}</span>}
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
  channelKind = "",
}) {
  const draftPreview = useDraftPreview();
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const composingRef = useRef(false);
  const [rejectNote, setRejectNote] = useState(null);
  const [gifPickerOpen, setGifPickerOpen] = useState(false);
  const { isPhone } = useMobileViewport();
  const [gifBusy, setGifBusy] = useState(false);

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
    storageNotice = null,
    writable = false,
    offline = false,
    sendControl = { available: false },
    retryControl = { available: false },
    attachControl = { available: false, reason: null },
    attachment = null,
    attachments = [],
    attachmentLimit = 1,
    failure = null,
    savedMessage = null,
    review = null,
    delivery = null,
    postingLabel = null,
    replyToMessageId = null,
    replyTarget = null,
  } = composer || {};

  // Every attachment of the draft, in the order picked (one until the server
  // takes five: channelHubAttachmentRelease.js). A sent one leaves the
  // composer: the message shows it now (owner, 24 Oct).
  const draftAttachments = attachments.length ? attachments : attachment ? [attachment] : [];
  const shownAttachments = draftAttachments.filter((item) => item.key !== ATTACHMENT_DISPLAY_KEY.COMMITTED);
  const keptAttachments = shownAttachments.length;
  const requirement = channelComposerRequirement(channelKind);
  const requirementMet = channelComposerRequirementMet({
    kind: channelKind,
    draftText,
    attachment: shownAttachments[0] || null,
    attachments: shownAttachments,
  });

  // Reply moves the keyboard to the composer, as in Main.
  useEffect(() => {
    if (replyToMessageId) textareaRef.current?.focus({ preventScroll: true });
  }, [replyToMessageId]);
  const canSend = sendControl.available === true && requirementMet;
  const canAttach = attachControl.available === true;
  const canPickGif = canAttach && typeof actions.selectGif === "function";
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
    if (event.key !== "Enter" || event.shiftKey || composingRef.current) return;
    // The default was suppressed for EVERY Enter, including the ones that could
    // not send — an unmet channel requirement, a settling prior action, a
    // read-only channel. The key then did nothing at all: no message, no
    // newline, no error. That is indistinguishable from a broken keyboard, and
    // it is exactly what "Enter isn't registering" describes. When a send is not
    // possible, Enter now falls through and inserts a newline like any other
    // textarea, and the composer's own note/placeholder remains the thing that
    // says why nothing was sent.
    if (!canSend) return;
    event.preventDefault();
    doSend();
  };

  const onPickFiles = (event) => {
    const picked = Array.from(event.target.files || []);
    if (picked.length > 0) {
      setRejectNote(null);
      if (requirement.key === "image" && picked.some((file) => !String(file?.type || "").toLowerCase().startsWith("image/"))) {
        setRejectNote(requirement.hint);
        event.target.value = "";
        return;
      }
      // Up to the message's limit; with one allowed, a pick replaces it. The
      // composer says what it left out, as Main's does.
      const room = attachmentLimit > 1 ? Math.max(0, attachmentLimit - keptAttachments) : 1;
      const files = picked.slice(0, room);
      if (files.length < picked.length) {
        setRejectNote(`Up to ${attachmentLimit} attachments per message; ${picked.length - files.length} left out.`);
      }
      if (!files.length) {
        event.target.value = "";
        return;
      }
      // selectFiles rejects locally-invalid files (type/size/count) — surface it.
      Promise.resolve(actions.selectFiles?.(files)).catch((error) => {
        setRejectNote(localAttachmentRejection(error));
      });
    }
    // Allow re-selecting the same file to fire change again.
    event.target.value = "";
  };

  const onSelectGif = (gif) => {
    if (!canPickGif || gifBusy) return;
    setRejectNote(null);
    setGifBusy(true);
    Promise.resolve(actions.selectGif(gif))
      .catch((error) => setRejectNote(localAttachmentRejection(error)))
      .finally(() => setGifBusy(false));
  };

  const noteText = offline
    ? "Offline — reconnect to send."
    : requirement.key === "image"
      ? requirement.hint
      : postingLabel || null;

  if (draftPreview) {
    // The composer's place in the stage, described — never a disabled control
    // that reads as a fault.
    return (
      <div className="sbw-composer sbw-composer-locked" data-draft-preview="true">
        <DraftPlaceholder kind="channel-hub-composer" compact>{draftPreview.copy.composer}</DraftPlaceholder>
      </div>
    );
  }

  return (
    <div
      className={`sbw-composer ${!editable ? "sbw-composer-locked" : ""}`.trim()}
      data-can-send={canSend ? "true" : "false"}
      data-requirement={requirement.key}
      data-phase={delivery?.key || "idle"}
    >
      {storageNotice && <p role="status" className="sbw-composer-note">{storageNotice}</p>}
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
            {failure.guidelines && <a href="/community-guidelines" target="_blank" rel="noopener noreferrer">Community guidelines (opens separately)</a>}
          </span>
          {failure.retryable && (
            <button
              type="button"
              className="sbw-composer-retry"
              onClick={() => actions.retry?.()}
              disabled={!canRetry}
              aria-disabled={!canRetry}
              aria-label={retrySeconds > 0 ? `Check available in ${retrySeconds} seconds` : retryControl.checkOnly ? "Check delivery" : "Retry the same message safely"}
            >
              {retrySeconds > 0 ? `Check in ${retrySeconds}s` : retryControl.checkOnly ? "Check delivery" : "Retry"}
            </button>
          )}
        </div>
      )}

      {(savedMessage || review?.items?.length > 0 || review?.error || review?.notice) && <section className="sbw-composer-review" aria-label="Your saved messages and review status">
        {review?.notice && <p role="status">{review.notice}</p>}
        {savedMessage && <article>
          <strong>{savedMessage.waiting ? 'Your message is waiting for review status' : 'Your saved message'}</strong>
          <p className="sbw-composer-review-text">{savedMessage.text}</p>
          {savedMessage.waiting && <p role="status">{savedMessage.message}</p>}
          {savedMessage.waiting && <a href="/community-guidelines" target="_blank" rel="noopener noreferrer">Community guidelines (opens separately)</a>}
          {savedMessage.canWithdraw && <button type="button" onClick={() => actions.withdrawReview?.()}>Withdraw from review</button>}
          {savedMessage.canRevise && <button type="button" onClick={() => actions.revise?.()}>Edit saved message</button>}
          {savedMessage.canDiscardUnknown && <HubUnknownChoice onDiscard={() => actions.discardUnknown?.()} />}
          {savedMessage.canDismiss && <button type="button" style={{ minHeight: 48, minWidth: 48 }} onClick={() => actions.dismissTerminal?.()}>Dismiss saved message</button>}
          {savedMessage.hasAttachments && <p>Keep this text. To send a revised message, select its attachments again.</p>}
          {!savedMessage.waiting && !failure?.ambiguous && draftText && <p>Your newer draft is kept. Clear or save it before editing this message.</p>}
        </article>}
        {review?.items?.filter(item => item.heldId !== savedMessage?.heldId).map(item => <article key={item.heldId}>
          <strong>Your message is waiting for review</strong>
          <p className="sbw-composer-review-text">{item.text}</p>
          <p>{item.unconfirmed ? 'Delivery could not be confirmed. Check the conversation before sending again.' : "This message can't be sent until it's reviewed."}</p>
          <a href="/community-guidelines" target="_blank" rel="noopener noreferrer">Community guidelines (opens separately)</a>
        </article>)}
        {review?.error && <p role="status">{review.error}</p>}
        <button type="button" disabled={review?.busy || !(review?.available || savedMessage?.canCheck)} onClick={() => actions.checkReview?.()}>
          {review?.busy ? 'Checking review status…' : 'Check review status'}
        </button>
      </section>}

      {rejectNote && (
        <p className="sbw-composer-attach-reject" role="status">{rejectNote}</p>
      )}

      {replyToMessageId && (
        <div className="sbw-composer-reply" role="group" aria-label="Reply">
          <Reply size={14} aria-hidden="true" />
          <span className="sbw-composer-reply-copy">
            <span className="sbw-composer-reply-name">Replying to {replyTarget?.name || "a message"}</span>
            {replyTarget?.snippet && <span className="sbw-composer-reply-text">{replyTarget.snippet}</span>}
          </span>
          <button type="button" className="sbw-composer-reply-cancel" aria-label="Cancel reply" onClick={() => actions.setReply?.(null)}>
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}

      {shownAttachments.length > 0 && (
        <div className={`sbw-attach-strip${shownAttachments.length > 1 ? " is-multiple" : ""}`}>
          {shownAttachments.map((item, index) => (
            <AttachmentChip
              key={item.id || index}
              attachment={item}
              canRemove={item.canRemove}
              onRemove={() => actions.removeAttachment?.(item.id)}
              onRetry={() => actions.retryAttachment?.(item.id)}
            />
          ))}
        </div>
      )}

      <div className="sbw-composer-row">
        <div className="sbw-composer-field">
          <textarea
            ref={textareaRef}
            className="sbw-composer-input"
            rows={1}
            aria-label={`Message ${channelName || "this channel"}`}
            placeholder={editable ? `Message ${channelName || "this channel"}…` : "Sending unavailable"}
            disabled={!editable}
            aria-disabled={!editable}
            value={draftText}
            onChange={(event) => actions.changeDraft?.(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <span className="sbw-composer-tools">
            <button
              type="button"
              className="sbw-composer-attach-btn"
              aria-label={canAttach ? "Attach a file" : (attachControl.reason || "Attach — unavailable")}
              disabled={!canAttach}
              aria-disabled={!canAttach}
              onClick={() => fileInputRef.current?.click()}
            >
              <Plus size={18} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sbw-composer-gif-btn"
              aria-label={canPickGif ? "Choose a GIF" : (attachControl.reason || "GIFs — unavailable")}
              disabled={!canPickGif || gifBusy}
              aria-disabled={!canPickGif || gifBusy}
              onClick={() => setGifPickerOpen((open) => !open)}
            >
              <ImagePlay size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
            <NativeFileInput
              ref={fileInputRef}
              type="file"
              multiple={attachmentLimit > 1}
              className="sbw-visually-hidden"
              accept={requirement.accept}
              onChange={onPickFiles}
              tabIndex={-1}
              aria-hidden="true"
            />
          </span>
          {/* Send rides INSIDE the field, opposite the attach tools, so the
              composer is one object rather than a box with a control parked
              beside it. It stays the last control in DOM order, which is also
              the order a keyboard reaches it. */}
          <button
            type="button"
            className="sbw-composer-send"
            aria-label="Send message"
            disabled={!canSend}
            aria-disabled={!canSend}
            onClick={doSend}
          >
            <ArrowUp size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {noteText && (
        <p className="sbw-composer-note" role="note">{noteText}</p>
      )}

      {/* On a phone the picker is a half sheet from the bottom, like a
          discussion (owner, 24 Oct). */}
      <GifPickerModal
        iconUtilities
        sheet={isPhone}
        open={gifPickerOpen}
        onClose={() => setGifPickerOpen(false)}
        enabled={canPickGif && !gifBusy}
        unavailableMessage={attachControl.reason || "GIFs unavailable for this channel."}
        onSelect={onSelectGif}
      />
    </div>
  );
}
