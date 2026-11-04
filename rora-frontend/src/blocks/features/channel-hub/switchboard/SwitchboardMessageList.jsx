// Channel Hub Switchboard — stage message list (Phase 4A-R3A).
//
// Bounded message presentation over the shared ChatBlock runtime. Safe
// author/time/content; consecutive same-author messages group
// under one header. Restricted/removed messages render an authorless tombstone
// with no content. Sender-owned edit/delete controls call the same runtime
// actions used by every other recipe surface.
//
// Edit/delete/copy/reply/save go through the platform's one message-action
// menu (`MessageRow`), so this stage behaves like every other thread surface.
// Every message has the menu, a picture on its own too (owner, 24 Oct). Reply
// sets the composer's reply target, which the send carries. SAVE goes through
// the attachment's own byte route (the runtime's `attachmentContentUrl`),
// which checks access again on every read, so a save is the same read as an
// open; on a phone it is Main's export (share or save a copy to the gallery).
// Report stays absent: this presentation has no authoritative path for it.

import { useContext, useEffect, useRef, useState } from "react";
import { FileText, X, Check, RotateCcw, Reply } from "lucide-react";
import useDismissLayer from '../../../../platform/useDismissLayer.js';
import { VerseContext } from "../../../../verseContext.js";
import ImageViewer from "../../../../components/media/ImageViewer.jsx";
import MessageRow from "../../../../components/threadActions/MessageRow.jsx";
import { AvatarTile } from "./switchboardBits.jsx";
import { messageIsTombstone, formatActivityTime } from "./switchboardViewModel.js";
// Track A / A2a — outreach draft preview mode (null for every live Verse).
import { useDraftPreview } from "../../../../draftPreview/draftPreviewContext.js";
import DraftPlaceholder from "../../../../draftPreview/DraftPlaceholder.jsx";
import InfoLink from "../../../../pages/legal/InfoLink.jsx";

function MessageAttachment({
  messageId,
  attachment,
  saveSrc,
  onOpenAttachment,
  onLoadAttachmentPreview,
  onReleaseAttachmentPreview,
  accessStatus,
  preview,
  loadingOnError = false,
}) {
  const verse = useContext(VerseContext);
  const [fullOpen, setFullOpen] = useState(false);
  const isImage = attachment.mediaClass === "image";
  useEffect(() => { setFullOpen(false); }, [messageId, attachment.attachmentId, preview?.objectUrl, preview?.status, verse?.verseId]);
  const previewStatus = preview?.status || "idle";
  const previousLoading = useRef(loadingOnError);

  useEffect(() => {
    const released = previousLoading.current && !loadingOnError;
    previousLoading.current = loadingOnError;
    if (isImage && (previewStatus === "idle" || (released && previewStatus === "error" && preview?.notReady)) && typeof onLoadAttachmentPreview === "function") {
      onLoadAttachmentPreview(messageId, attachment.attachmentId);
    }
  }, [
    attachment.attachmentId,
    isImage,
    messageId,
    onLoadAttachmentPreview,
    previewStatus,
    preview?.notReady,
    loadingOnError,
  ]);

  useEffect(() => () => {
    if (typeof onReleaseAttachmentPreview === "function") {
      onReleaseAttachmentPreview(attachment.attachmentId);
    }
  }, [attachment.attachmentId, onReleaseAttachmentPreview]);

  if (isImage) {
    if (previewStatus === "ready" && preview?.objectUrl) {
      return (<>
        <button
          type="button"
          className="sbw-msg-media sbw-msg-media-image"
          onClick={() => setFullOpen(true)}
          aria-label={`Open ${attachment.name}`}
          disabled={accessStatus === "loading"}
        >
          <img src={preview.objectUrl} alt={attachment.name} />
        </button>
        {fullOpen && <ImageViewer key={`${verse?.verseId}:${messageId}:${attachment.attachmentId}`} src={preview.objectUrl} saveSrc={saveSrc || ""} verseId={verse?.verseId || 0}
          name={attachment.name || "Image"} type={attachment.mimeType || "image"} loadingOnError={loadingOnError} onClose={() => setFullOpen(false)} />}
      </>);
    }

    const waitingForBytes = loadingOnError && (previewStatus === "idle" || previewStatus === "loading" || preview?.notReady);
    return (
      <span className="sbw-msg-media sbw-msg-media-placeholder" aria-label={waitingForBytes ? attachment.name : undefined}>
        {!waitingForBytes && <>
        <span className="sbw-msg-media-label">
          {previewStatus === "loading" ? "Loading image…" : "Image preview unavailable"}
        </span>
        {previewStatus === "error" && typeof onLoadAttachmentPreview === "function" && (
          <button
            type="button"
            className="sbw-msg-attach-open"
            aria-label="Retry image preview"
            onClick={() => onLoadAttachmentPreview(messageId, attachment.attachmentId)}
          >
            <RotateCcw size={20} aria-hidden="true" />
          </button>
        )}
        </>}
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
  messageActions = null,
}) {
  const list = Array.isArray(messages) ? messages : [];
  const draftPreview = useDraftPreview();
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [deleteId, setDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [mutationError, setMutationError] = useState("");
  const [discardEdit, setDiscardEdit] = useState(false);
  const editFieldRef = useRef(null);
  const closeEdit = () => { setEditingId(null); setEditDraft(''); setDiscardEdit(false); };
  const keepEditing = () => {
    setDiscardEdit(false);
    requestAnimationFrame(() => editFieldRef.current?.focus());
  };
  const cancelEdit = () => {
    if (busyId) return;
    const original = list.find(message => String(message.id) === String(editingId));
    if (editDraft !== (original?.safeText || '')) { setDiscardEdit(true); return; }
    closeEdit();
  };
  const editingMessage = list.find(message => String(message.id) === String(editingId));
  useDismissLayer(Boolean(editingId && editingMessage?.author && !editingMessage.mediaView?.removed && !editingMessage.mediaView?.failed), () => discardEdit ? keepEditing() : cancelEdit());

  const saveEdit = async (message) => {
    const value = editDraft.trim();
    if (!value || !messageActions?.editMessage || busyId) return;
    setBusyId(String(message.id));
    setMutationError("");
    const ok = await messageActions.editMessage(message.id, value);
    if (ok) { setEditingId(null); setEditDraft(""); }
    else setMutationError("That edit could not be saved.");
    setBusyId(null);
  };

  const confirmDelete = async (message) => {
    if (!messageActions?.deleteMessage || busyId) return;
    setBusyId(String(message.id));
    setMutationError("");
    const ok = await messageActions.deleteMessage(message.id);
    if (ok) setDeleteId(null);
    else setMutationError("That message could not be deleted.");
    setBusyId(null);
  };
  if (list.length === 0) {
    if (emptyLabel === '') return null;
    return (
      <div className="sbw-msglist sbw-msglist-empty">
        {draftPreview
          ? <DraftPlaceholder kind="channel-hub-channel">{draftPreview.copy.channel}</DraftPlaceholder>
          : <p className="sbw-stage-empty-line">{emptyLabel}</p>}
      </div>
    );
  }

  return (
    <ol className="sbw-msglist">
      {list.map((m, i) => {
        const tomb = messageIsTombstone(m) || (m.isOwn && m.mediaView?.removed);
        const prev = list[i - 1];
        const grouped = !tomb
          && prev
          && !messageIsTombstone(prev)
          && !prev.mediaView?.removed
          && !prev.mediaView?.failed
          && prev.author?.subaccountId === m.author?.subaccountId;

        if (tomb) {
          return (
            <li key={m.id} className="sbw-msg sbw-msg-tomb" data-message-id={String(m.id)}>
              <span className="sbw-msg-tomb-mark" aria-hidden="true" />
              <span className="sbw-msg-tomb-text" role="status">This message was removed.{m.isOwn && m.mediaView?.guidelines ? <> <InfoLink to="/community-guidelines">Community guidelines</InfoLink></> : null}</span>
              <time className="sbw-msg-time" dateTime={m.createdAt}>{formatActivityTime(m.createdAt, nowMs)}</time>
            </li>
          );
        }

        // Terminal scan failure has no bytes to open/save and no reply/edit
        // actions. Unmounting MessageAttachment releases its local preview.
        if (m.isOwn && m.mediaView?.failed) {
          return <li key={m.id} className="sbw-msg" data-message-id={String(m.id)}>
            {messageActions?.failureControls ? messageActions.failureControls(m) : <p role="status">Not sent</p>}
          </li>;
        }

        const isEditing = String(editingId || "") === String(m.id);
        const isBusy = String(busyId || "") === String(m.id);
        // One attachment, or several shown as a two-column grid (Main's).
        const media = m.attachments || (m.attachment ? [m.attachment] : []);
        const saveable = media
          .map((item) => ({
            url: messageActions?.attachmentContentUrl?.(m.id, item.attachmentId) || "",
            name: item.name,
            type: item.mimeType || (item.mediaClass === "image" ? "image/*" : ""),
          }))
          .filter((item) => item.url);
        const canReply = typeof messageActions?.reply === "function" && !isEditing;
        const replySnippet = m.replyTo
          ? (m.replyTo.snippet === "[attachment]" ? "Attachment" : m.replyTo.snippet === "[message]" ? "" : m.replyTo.snippet)
          : "";

        return (
          <MessageRow
            as="li"
            key={m.id}
            rowAttrs={{ 'data-message-id': String(m.id) }}
            className={`sbw-msg ${grouped ? "sbw-msg-grouped" : ""}`.trim()}
            size="compact"
            showActions={!!messageActions}
            canEdit={Boolean(m.isOwn && m.safeText && !m.attachment && !isEditing)}
            canDelete={Boolean(m.isOwn && !isEditing)}
            messageText={m.safeText || ""}
            attachments={saveable}
            canReply={canReply}
            onReply={() => messageActions.reply(m.id)}
            // A swipe right is Back on the phone, so a reply swipes left, as
            // in Rora's phone DMs.
            replySwipe="left"
            triggerIcon="vertical"
            confirmingDelete={String(deleteId || "") === String(m.id)}
            busy={isBusy}
            deleteLabel="Delete message"
            onEdit={() => {
              setMutationError(""); setDeleteId(null); setEditingId(String(m.id)); setEditDraft(m.safeText);
            }}
            onRequestDelete={() => {
              setMutationError(""); setEditingId(null); setDeleteId(String(m.id));
            }}
            onConfirmDelete={() => void confirmDelete(m)}
            onCancelDelete={() => setDeleteId(null)}
          >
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
              {m.replyTo && (
                <button
                  type="button"
                  className="sbw-msg-reply"
                  aria-label={`Replying to ${m.replyTo.name || "a message"}. Show it`}
                  onClick={() => {
                    const target = typeof document !== "undefined"
                      ? document.querySelector(`[data-message-id="${CSS.escape(String(m.replyTo.messageId))}"]`)
                      : null;
                    target?.scrollIntoView({ block: "center", behavior: "smooth" });
                  }}
                >
                  <Reply size={12} aria-hidden="true" />
                  <span className="sbw-msg-reply-name">{m.replyTo.name || "a message"}</span>
                  {replySnippet && <span className="sbw-msg-reply-text">{replySnippet}</span>}
                </button>
              )}
              {String(editingId || "") === String(m.id) ? (
                <span className="sbw-msg-edit">
                  <input
                    ref={editFieldRef}
                    aria-label="Edit message"
                    value={editDraft}
                    maxLength={2000}
                    autoFocus
                    disabled={discardEdit || String(busyId || "") === String(m.id)}
                    onChange={(event) => setEditDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") { event.stopPropagation(); void cancelEdit(); }
                      if (event.key === "Enter") { event.preventDefault(); void saveEdit(m); }
                    }}
                  />
                  {discardEdit ? <span className="sbw-msg-edit-discard" role="group" aria-label="Discard unsaved edit?">
                    <span>Discard unsaved edit?</span>
                    <button type="button" autoFocus onClick={keepEditing}>Keep editing</button>
                    <button type="button" onClick={closeEdit}>Discard changes</button>
                  </span> : <>
                    <button type="button" aria-label="Cancel edit" onClick={cancelEdit}><X size={20} aria-hidden="true" /></button>
                    <button type="button" aria-label={String(busyId || '') === String(m.id) ? 'Saving message' : 'Save edit'} disabled={!editDraft.trim() || Boolean(busyId)} onClick={() => void saveEdit(m)}>
                      <Check size={20} aria-hidden="true" />
                    </button>
                  </>}
                </span>
              ) : m.safeText ? (
                <span className="sbw-msg-text">
                  {m.safeText}{m.editedAt ? <em className="sbw-msg-edited"> (edited)</em> : null}
                </span>
              ) : null}
              {media.length > 0 && (() => {
                const views = media.map((item) => (
                  <MessageAttachment
                    key={item.attachmentId}
                    messageId={m.id}
                    attachment={item}
                    saveSrc={messageActions?.attachmentContentUrl?.(m.id, item.attachmentId) || ""}
                    onOpenAttachment={onOpenAttachment}
                    onLoadAttachmentPreview={onLoadAttachmentPreview}
                    onReleaseAttachmentPreview={onReleaseAttachmentPreview}
                    accessStatus={accessState[item.attachmentId]}
                    preview={previewState[item.attachmentId]}
                    loadingOnError={Boolean(m.isOwn && m.mediaView?.loadingOnError)}
                  />
                ));
                return media.length > 1 ? <span className="sbw-msg-media-grid">{views}</span> : views;
              })()}
              {media.some((item) => accessState[item.attachmentId] === "error") && (
                <span className="sbw-msg-attach-error" role="status">Couldn't open — try again.</span>
              )}
              {mutationError && (
                String(editingId || "") === String(m.id)
                || String(deleteId || "") === String(m.id)
                || String(busyId || "") === String(m.id)
              ) ? <span className="sbw-msg-mutation-error" role="alert">{mutationError}</span> : null}
            </span>
          </MessageRow>
        );
      })}
    </ol>
  );
}
