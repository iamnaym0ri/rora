import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import { useSharedPostAvailability } from "../lib/sharedPostAvailability.js";

// A reply to a shared Verse post: its thumbnail and title or caption
// (sharedReplyPreview.js). `compact` is the quote above a reply in the chat.
// Nothing of the post shows until its read says it is still there
// (sharedPostAvailability.js): until then a neutral "Shared post" holds the
// thumbnail's place, and a post since deleted or held says so, as its card does.
export default function SharedReplyPreview({ preview, compact = false }) {
  const status = useSharedPostAvailability(preview?.target);
  if (!preview) return null;
  const className = `main-shared-reply is-${preview.kind}${compact ? " is-compact" : ""}`;
  if (status !== "available") {
    return (
      <span className={`${className} is-${status}`}>
        {status === "checking" && preview.thumb ? <span className="main-shared-reply-thumb is-placeholder" aria-hidden="true" /> : null}
        <span className="main-shared-reply-text">{status === "gone" ? "This post is no longer available." : "Shared post"}</span>
      </span>
    );
  }
  return (
    <span className={className}>
      {preview.thumb ? (
        <ProtectedImage className="main-shared-reply-thumb" src={preview.thumb} alt="" referrerPolicy="no-referrer" draggable={false} />
      ) : null}
      <span className="main-shared-reply-text">{preview.text}</span>
    </span>
  );
}
