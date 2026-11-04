import { useEffect } from "react";
import { FileText, Hash, Image as ImageIcon, MessageCircle } from "lucide-react";
import LookIntoWorkPreview from './LookIntoWorkPreview.jsx';
import { dateKeyFromIso, formatDateHeading, formatMessageTime } from "../lib/cursorUtils.js";
import { isImageMime, isImageUrl, isVideoMime, isVideoUrl } from "../lib/messageNormalize.js";
import { lookIntoDisplayMedia } from '../lib/pendingMessageMedia.js';
import { useAttachmentAccess } from "../../../blocks/features/channel-hub/runtime/send/useAttachmentAccess.js";
import MessageRow from "../../../components/threadActions/MessageRow.jsx";
import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import ProtectedAvatar from "../../../components/media/ProtectedAvatar.jsx";
import ProtectedVideo from "../../../components/media/ProtectedVideo.jsx";
import { useUserModeration } from "../../moderation/userModerationContext.js";
import { REPORT_SUBJECT_TYPES } from "../../moderation/reportCatalog.js";
import { senderMediaView } from '../lib/admissionState.js';
import MediaRemoval from './MediaRemoval.jsx';
import { apiOrigin } from '../../../platform/nativeMedia.js';

function channelAttachmentSaveUrl(verseId, messageId, item) {
  const origin = apiOrigin(), attachmentId = item?.attachmentId || item?.id;
  return origin && Number.isSafeInteger(Number(verseId)) && Number(verseId) > 0 && messageId && attachmentId
    ? `${origin}/verses/${Number(verseId)}/channel-hub/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}/content` : '';
}

function isGif(item) {
  return String(item?.type || "").toLowerCase() === "gif";
}

function NativeSurfaceHeader({ target }) {
  if (target?.surfaceKind === "channel") {
    return (
      <section className="main-native-conversation-context is-channel">
        <span className="main-native-context-icon"><Hash size={19} /></span>
        <div>
          <span className="main-native-context-kicker">{target.roomName || "Channel Hub"}</span>
          <h4># {target.title || "Channel"}</h4>
          {target.subtitle ? <p>{target.subtitle}</p> : null}
        </div>
      </section>
    );
  }

  return <LookIntoWorkPreview target={target} />;
}

function ProtectedNativeImage({ verseId, messageId, item, attachmentAccess, onOpenImage, loadingOnError }) {
  const attachmentId = item?.attachmentId || item?.id;
  const preview = attachmentAccess?.previewState?.[attachmentId] || { status: "idle" };
  const accessReady = attachmentAccess?.ready === true;
  const loadPreview = attachmentAccess?.loadAttachmentPreview;
  const releasePreview = attachmentAccess?.releaseAttachmentPreview;

  useEffect(() => {
    if (accessReady && attachmentId && preview.status === "idle") {
      loadPreview?.(messageId, attachmentId);
    }
  }, [accessReady, attachmentId, loadPreview, messageId, preview.status]);

  useEffect(() => () => {
    if (attachmentId) releasePreview?.(attachmentId);
  }, [attachmentId, releasePreview]);

  if (preview.status === "ready" && preview.objectUrl) {
    return (
      <button
        type="button"
        className="main-chat-attachment-link is-image"
        onClick={() => onOpenImage?.({ ...item, url: preview.objectUrl, saveSrc: channelAttachmentSaveUrl(verseId, messageId, item), messageId, loadingOnError })}
      >
        <img src={preview.objectUrl} alt={item?.name || "attachment"} />
      </button>
    );
  }

  // The owner-only G1 byte route can still answer 404 while an object is not
  // ready. Keep its ordinary media frame; never turn this into a scan notice.
  if (loadingOnError && preview.status !== "ready") return (
    <button type="button" className="main-chat-attachment-link is-image" aria-label={item?.name || "attachment"}
      disabled={preview.status === "loading"} onClick={() => loadPreview?.(messageId, attachmentId)}>
      <span className="rora-media-inline" data-media-state="loading" style={{ display: 'block', width: 210, height: 128, maxWidth: '100%' }} />
    </button>
  );

  return (
    <button
      type="button"
      className="main-chat-attachment-link is-file"
      disabled={preview.status === "loading"}
      onClick={() => loadPreview?.(messageId, attachmentId)}
    >
      <ImageIcon size={14} />
      <span>{preview.status === "loading" ? "Loading image…" : "Load image"}</span>
    </button>
  );
}

function NativeMedia({ verseId, message, onOpenImage, attachmentAccess, loadingOnError }) {
  const media = lookIntoDisplayMedia(message);
  if (!media.length) return null;
  return (
    <div className={`main-chat-media${media.length > 1 ? " is-grouped-media" : ""}`} data-media-count={media.length}>
      {media.map((item, index) => {
        const key = `${message.id || message.messageId}-native-${index}`;
        const imageLike = isGif(item) || isImageMime(item?.type) || isImageUrl(item?.url);
        if (imageLike && !item?.url && (item?.attachmentId || item?.id)) {
          return (
            <ProtectedNativeImage
              key={key}
              verseId={verseId}
              messageId={message.messageId || message.id}
              item={item}
              attachmentAccess={attachmentAccess}
              onOpenImage={onOpenImage}
              loadingOnError={loadingOnError}
            />
          );
        }
        if (imageLike && item?.url) {
          return (
            <button
              key={key}
              type="button"
              className="main-chat-attachment-link is-image"
              onClick={() => onOpenImage?.({ ...item, messageId: message.messageId || message.id, loadingOnError })}
            >
              <ProtectedImage key={`${item.url}:${loadingOnError}`} src={item.url} loadingOnError={loadingOnError} alt={item?.name || "attachment"} referrerPolicy="no-referrer" />
            </button>
          );
        }
        if (item?.url && (isVideoMime(item?.type) || isVideoUrl(item?.url))) {
          return (
            <div key={key} className="main-chat-attachment-video">
              <ProtectedVideo key={`${item.url}:${loadingOnError}`} src={item.url} loadingOnError={loadingOnError} controls playsInline preload="metadata" aria-label={item?.name || "video"} />
            </div>
          );
        }
        if (item?.url) {
          return (
            <a key={key} href={item.url} target="_blank" rel="noopener noreferrer" className="main-chat-attachment-link is-file">
              <FileText size={14} />
              <span>{item?.name || "attachment"}</span>
            </a>
          );
        }
        if (item?.attachmentId || item?.id) {
          const attachmentId = item.attachmentId || item.id;
          const state = attachmentAccess?.accessState?.[attachmentId] || "idle";
          return (
            <button
              key={key}
              type="button"
              className="main-chat-attachment-link is-file"
              disabled={state === "loading"}
              onClick={() => attachmentAccess?.openAttachment?.(message.messageId || message.id, attachmentId)}
            >
              <FileText size={14} />
              <span>{state === "loading" ? "Opening…" : item?.name || "Open attachment"}</span>
            </button>
          );
        }
        // A selected local file has no canonical attachment ID yet.
        return message.pending ? <span key={key} className="main-chat-attachment-link is-file"><FileText size={14} /><span>{item?.name || 'Attachment'}</span></span> : null;
      })}
    </div>
  );
}

export default function LookIntoNativeConversation({
  target,
  messages = [],
  failureControls,
  recoveryRows,
  isPhone = false,
  selectedActionMessageId = null,
  onSelectedActionMessageChange,
  selfSubaccountId,
  onReply,
  onOpenImage,
  renderText,
  editingMessageId,
  editDraft,
  deleteConfirmMessageId,
  mutatingMessageId,
  onStartEdit,
  onEditDraftChange,
  onCancelEdit,
  onSaveEdit,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) {
  const discussion = target?.surfaceKind === "work_discussion";
  const { openReport } = useUserModeration();
  const attachmentAccess = useAttachmentAccess({
    verseId: target?.surfaceKind === "channel" ? Number(target?.verseId) || null : null,
  });
  let previousDateKey = "";

  return (
    <div
      className={`main-native-conversation is-${target?.surfaceKind || "unknown"} is-${target?.recipeKey || "recipe"}`}
      style={{ "--look-accent": target?.accentColor || "#8ea0b9" }}
    >
      <NativeSurfaceHeader target={target} />
      <div className="main-native-conversation-stream" aria-label={discussion ? "Work discussion" : "Channel messages"}>
        {messages.length === 0 ? (
          <div className="main-native-conversation-empty">
            <MessageCircle size={19} />
            <p>{discussion ? "No discussion replies yet." : "No channel messages yet."}</p>
          </div>
        ) : messages.map((message) => {
          const id = message.id || message.messageId;
          const mine = String(message.senderSubaccountId) === String(selfSubaccountId);
          const mediaView = !discussion && mine ? senderMediaView(message) : { removed: false, loadingOnError: false };
          const unavailable = mediaView.removed || mediaView.failed;
          const name = mine ? "You" : (message.senderDisplayName || "Unknown");
          // senderPfp is the native Verse persona projection. A missing or
          // withheld picture must never fall back to the viewer's Main profile.
          const avatar = message.senderPfp;
          const media = unavailable ? [] : lookIntoDisplayMedia(message);
          const hideBody = String(message.text || "").trim() === "[attachment]" && media.length > 0;
          const canManage = !unavailable && mine && (!discussion || message.canManage === true);
          const canEdit = canManage && !message.pending && media.length === 0 && String(message.text || "").trim();
          const isEditing = String(editingMessageId || "") === String(id);
          const isDeleteConfirming = String(deleteConfirmMessageId || "") === String(id);
          const isMutating = String(mutatingMessageId || "") === String(id);
          const dateKey = dateKeyFromIso(message.createdAt);
          const showDate = !!dateKey && dateKey !== previousDateKey;
          if (showDate) previousDateKey = dateKey;
          return (
            <div key={`native-${id}`} className="main-native-message-wrap">
              {showDate ? (
                <div className="main-chat-date-separator"><span>{formatDateHeading(message.createdAt)}</span></div>
              ) : null}
              <MessageRow
                as="article"
                rowAttrs={{ "data-message-id": message.pending ? undefined : id }}
                className={`main-native-message${mine ? " is-self" : ""}${discussion && Number(message.depth || 0) > 0 ? " is-discussion-reply" : ""}${message.pending && !message.sendAccepted ? " is-pending" : ""}`}
                selectable={isPhone}
                replySwipe={isPhone ? "left" : "right"}
                triggerIcon={isPhone ? "vertical" : undefined}
                selected={String(selectedActionMessageId || "") === String(id)}
                onSelectedChange={(next) => onSelectedActionMessageChange?.(next ? String(id) : null)}
                canReply={!unavailable && !message.pending && target?.capabilities?.canReply !== false}
                canEdit={Boolean(canEdit && !isEditing)}
                canDelete={canManage && !message.pending}
                messageText={hideBody || unavailable ? "" : message.text}
                attachments={target?.surfaceKind === 'channel' ? media.map(item => ({ ...item, url: item.url || channelAttachmentSaveUrl(target.verseId, id, item) })) : media}
                imageSaveVerseId={target?.verseId || 0}
                reportSubject={mine || message.pending ? null : {
                  subjectType: REPORT_SUBJECT_TYPES.VERSE_CHAT_MESSAGE,
                  subjectId: id,
                  originArchitecture: "verse",
                  verseType: target?.verseKey || null,
                  displayName: name,
                }}
                onReport={openReport}
                confirmingDelete={isDeleteConfirming}
                busy={isMutating}
                deleteLabel="Delete message"
                onReply={() => onReply?.(message)}
                onEdit={() => onStartEdit?.(message)}
                onRequestDelete={() => onRequestDelete?.(message)}
                onConfirmDelete={() => onConfirmDelete?.(message)}
                onCancelDelete={onCancelDelete}
              >
                <ProtectedAvatar key={`${target?.verseId}:${target?.workId || target?.channelId}:${message.senderSubaccountId}`}
                  src={avatar} alt={name} className="main-chat-row-avatar" referrerPolicy="no-referrer"
                  fallback={<span className="main-chat-row-avatar is-fallback">{String(name.charAt(0) || "U").toUpperCase()}</span>} />
                <div className="main-chat-row-body">
                  <div className="main-chat-row-meta">
                    <span className="main-chat-row-name">{name}</span>
                    <span className="main-chat-row-time">{formatMessageTime(message.createdAt)}</span>
                  </div>
                  {discussion && Number(message.depth || 0) > 0 ? <span className="main-native-reply-label">Reply</span> : null}
                  {mediaView.failed ? (failureControls?.({ id, safeText: String(message.text || '').trim() === '[attachment]' ? '' : message.text })
                    || <p role="status">Not sent</p>) : mediaView.removed ? <MediaRemoval guidelines={mediaView.guidelines} /> : isEditing ? (
                    <form className="main-chat-inline-edit" onSubmit={(event) => { event.preventDefault(); onSaveEdit?.(message); }}>
                      <textarea aria-label="Edit message" value={editDraft || ""} onChange={(event) => onEditDraftChange?.(event.target.value)} rows={2} maxLength={discussion ? 2000 : 5000} autoFocus />
                      <div className="main-chat-inline-edit-actions"><button type="submit" className="main-chat-inline-edit-save" disabled={isMutating || !String(editDraft || "").trim()}>{isMutating ? "Saving..." : "Save edit"}</button><button type="button" className="main-chat-inline-edit-cancel" onClick={onCancelEdit}>Cancel</button></div>
                    </form>
                  ) : (
                    <>
                      <NativeMedia verseId={target?.verseId} message={message} onOpenImage={onOpenImage} attachmentAccess={attachmentAccess} loadingOnError={mediaView.loadingOnError} />
                      {message.text && !hideBody ? (
                        <p className="main-chat-text">
                          {renderText ? renderText(message.text) : message.text}
                          {message.editedAt ? <span className="main-chat-row-edited is-inline">(edited)</span> : null}
                        </p>
                      ) : message.editedAt ? <span className="main-chat-row-edited is-inline">(edited)</span> : null}
                    </>
                  )}
                </div>
              </MessageRow>
            </div>
          );
        })}
        {recoveryRows}
      </div>
    </div>
  );
}
