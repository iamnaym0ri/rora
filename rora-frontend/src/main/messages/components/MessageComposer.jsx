import { Loader2, Paperclip, SendHorizontal, Smile, Sticker, X as XIcon } from "lucide-react";
import AttachmentPicker from "./AttachmentPicker.jsx";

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
  onSend,
  onKeyDown,
  fileInputRef,
  composerInputRef,
  onPickComposerFiles,
  onRemoveComposerFile,
  composerFiles,
  uploadPercent,
  gifEnabled,
  selectedGif,
  onRemoveSelectedGif,
  emojiOpen,
  onToggleEmoji,
  onAppendEmoji,
  onToggleGifPicker,
  attachmentsNotice,
  gifStatusMessage,
  emojiSet = [],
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
            <div className="main-chat-replybar-snippet">{replyContext.snippet || "Reply"}</div>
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
        uploadPercent={uploadPercent}
      />

      <div className="main-chat-compose-row">
        <button
          type="button"
          className="main-chat-attach-btn"
          aria-label="Attach image or file"
          title={composerCanSendMedia ? "Attach image or file" : "Media is disabled in this verse"}
          onClick={() => fileInputRef.current?.click()}
          disabled={!composerCanSendMedia || activeSending}
        >
          <Paperclip size={15} />
        </button>
        <input
          ref={fileInputRef}
          className="main-chat-attach-input"
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar,application/*,text/*"
          onChange={onPickComposerFiles}
        />

        <button
          type="button"
          className="main-chat-attach-btn"
          aria-label="Insert emoji"
          title="Insert emoji"
          onClick={onToggleEmoji}
          disabled={!composerCanReply || activeSending}
        >
          <Smile size={15} />
        </button>

        <button
          type="button"
          className="main-chat-attach-btn"
          aria-label="Open GIF picker"
          title={!gifEnabled ? "GIFs unavailable right now" : (composerCanSendMedia ? "Open GIF picker" : "Media is disabled in this verse")}
          onClick={onToggleGifPicker}
          disabled={!gifEnabled || !composerCanReply || !composerCanSendMedia || activeSending}
        >
          <Sticker size={15} />
        </button>

        <textarea
          ref={composerInputRef}
          value={composerText}
          onChange={(e) => onChangeComposerText?.(e.target.value)}
          rows={1}
          className="main-chat-compose-textarea"
          placeholder={composerCanReply ? "start yapping" : "Replying disabled for this verse"}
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
          {activeSending ? <Loader2 size={15} className="spin" /> : <SendHorizontal size={15} />}
        </button>
      </div>

      {emojiOpen ? (
        <div className="main-emoji-picker">
          {emojiSet.map((emoji) => (
            <button key={emoji} type="button" onClick={() => onAppendEmoji?.(emoji)}>{emoji}</button>
          ))}
        </div>
      ) : null}
    </footer>
  );
}
