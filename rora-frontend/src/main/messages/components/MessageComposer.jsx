import NativeFileInput from "../../../platform/NativeFileInput.jsx";
import { ImagePlay, Paperclip, ArrowUp, X as XIcon } from "lucide-react";
import AttachmentPicker from "./AttachmentPicker.jsx";
import SharedReplyPreview from "./SharedReplyPreview.jsx";
import { attachmentAccept as acceptFor } from "../lib/attachmentTypes.js";
import { unusableFileMessage } from '../../../platform/mediaRefusal.js';

export default function MessageComposer({
  activeMode,
  composerCanReply,
  composerCanSendMedia,
  activeSending,
  canSendNow,
  replyContext,
  onClearReply,
  composerText,
  onChangeComposerText,
  onSelectionChange,
  onSend,
  onKeyDown,
  fileInputRef,
  composerInputRef,
  onPickComposerFiles,
  // Where a photo goes back to if Android ends the app while the camera is
  // open (NativeFileInput); none where the conversation cannot be reopened.
  cameraReturn = null,
  // The send surface's own types (attachmentTypes.js), so the picker offers
  // only what the server takes; a DM's when not given.
  attachmentAccept = acceptFor("chat"),
  onRemoveComposerFile,
  onReorderComposerFiles,
  composerFiles,
  gifEnabled,
  selectedGif,
  onRemoveSelectedGif,
  onToggleGifPicker,
  attachmentsNotice,
  fileRefusal = '',
  onRemoveRefusedFiles,
  gifStatusMessage,
  placeholder = "",
}) {
  return (
    <footer className="main-chat-compose">
      {activeMode === "lookInto" && !composerCanReply ? (
        <p className="main-chat-compose-disabled">This verse does not allow cross-verse replies.</p>
      ) : null}

      {replyContext ? (
        <div className="main-chat-replybar">
          <div className="main-chat-replybar-meta">
            <div className="main-chat-replybar-top">
              Replying to <span>{replyContext.authorName || "Message"}</span>
            </div>
            {replyContext.preview
              ? <div className="main-chat-replybar-snippet is-shared-post"><SharedReplyPreview preview={replyContext.preview} /></div>
              : <div className="main-chat-replybar-snippet">{replyContext.snippet || "Reply"}</div>}
          </div>
          <button
            type="button"
            className="main-chat-replybar-close"
            aria-label="Cancel reply"
            onClick={onClearReply}
          >
            <XIcon size={12} />
          </button>
        </div>
      ) : null}

      {attachmentsNotice ? <p className="main-chat-compose-note">{attachmentsNotice}</p> : null}
      {fileRefusal ? <div role="status" className="main-chat-compose-note">
        <p>{unusableFileMessage(fileRefusal)}</p>
        <button className="main-inline-btn" type="button" onClick={onRemoveRefusedFiles}>Remove refused files</button>
      </div> : null}
      {gifStatusMessage ? <p className="main-chat-compose-note">{gifStatusMessage}</p> : null}

      {selectedGif ? (
        <div className="main-chat-compose-gif">
          <img src={selectedGif.previewUrl || selectedGif.url} alt={selectedGif.title || "GIF"} />
          <span>{selectedGif.title || "Selected GIF"}</span>
          <button type="button" className="main-gif-close-btn" aria-label="Remove selected GIF" onClick={onRemoveSelectedGif}>
            <XIcon size={12} strokeWidth={2.4} color="#f4f7ff" />
          </button>
        </div>
      ) : null}

      <AttachmentPicker
        files={composerFiles}
        onRemove={onRemoveComposerFile}
        onReorder={onReorderComposerFiles}
        sending={activeSending}
      />

      <div className="main-chat-compose-row">
        <button
          type="button"
          className="main-chat-attach-btn"
          aria-label="Attach image or file"
          title={composerCanSendMedia ? "Attach image or file" : "Media is disabled in this verse"}
          onClick={() => fileInputRef.current?.click()}
          disabled={!composerCanSendMedia || activeSending || Boolean(fileRefusal)}
        >
          <Paperclip size={15} />
        </button>
        <NativeFileInput
          ref={fileInputRef}
          className="main-chat-attach-input"
          type="file"
          multiple
          accept={attachmentAccept}
          onChange={onPickComposerFiles}
          cameraReturn={cameraReturn}
        />

        <button
          type="button"
          className="main-chat-attach-btn"
          aria-label="Open GIF picker"
          title={!gifEnabled ? "GIFs unavailable right now" : (composerCanSendMedia ? "Open GIF picker" : "Media is disabled in this verse")}
          onClick={onToggleGifPicker}
          disabled={!gifEnabled || !composerCanReply || !composerCanSendMedia || activeSending || Boolean(fileRefusal)}
        >
          <ImagePlay size={15} />
        </button>

        {/* The send button sits inside the field, which takes the row's
            remaining width (owner, 6 Nov). */}
        <div className="main-chat-compose-field">
        <textarea
          ref={composerInputRef}
          aria-label="Message"
          value={composerText}
          onSelect={e => onSelectionChange?.(e.target.selectionStart)}
          onChange={(e) => onChangeComposerText?.(e.target.value)}
          rows={1}
          wrap="off"
          className="main-chat-compose-textarea"
          placeholder={composerCanReply ? (placeholder || "start yapping") : "Replying disabled for this verse"}
          disabled={!composerCanReply || activeSending}
          onKeyDown={onKeyDown}
        />

        <button
          type="button"
          className="main-chat-send-btn"
          onClick={onSend}
          disabled={!canSendNow}
          aria-label="Send message"
        >
          <ArrowUp size={15} />
        </button>
        </div>
      </div>

    </footer>
  );
}
