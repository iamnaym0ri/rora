import ProtectedImage from "../../../components/media/ProtectedImage.jsx";

// A reply to a shared Verse post: its thumbnail and title or caption
// (sharedReplyPreview.js). `compact` is the quote above a reply in the chat.
export default function SharedReplyPreview({ preview, compact = false }) {
  if (!preview) return null;
  return (
    <span className={`main-shared-reply is-${preview.kind}${compact ? " is-compact" : ""}`}>
      {preview.thumb ? (
        <ProtectedImage className="main-shared-reply-thumb" src={preview.thumb} alt="" referrerPolicy="no-referrer" draggable={false} />
      ) : null}
      <span className="main-shared-reply-text">{preview.text}</span>
    </span>
  );
}
