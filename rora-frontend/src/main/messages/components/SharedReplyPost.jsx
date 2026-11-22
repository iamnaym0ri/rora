import { useEffect, useLayoutEffect, useRef, useState } from "react";
import SharedPostCard from "./SharedPostCard.jsx";
import SharedReplyPreview from "./SharedReplyPreview.jsx";
import { useSharedPostAvailability } from "../lib/sharedPostAvailability.js";

const noop = () => {};
// The chat's card is `min(100%, 420px)` of the row, never under 220 px (main.css).
const cardWidth = (rowWidth) => Math.max(220, Math.min(rowWidth, 420));

// A reply to a shared post shows the post (refinement list 02 A5; owner: "how it
// appears originally in chat is how it will appear in the reply message … 50%
// smaller … the same but static"). The very card the chat shows for that post,
// laid out at the card's own width and drawn at half its size (`zoom: .5`):
// static, with no inner controls (inert), no video playback and no carousel
// swipe. A tap on it is a tap on the quote, as before. Until the post's read
// says it is still there (the cached read the card itself uses), and when it is
// gone or not ours to see, the quote's words show instead (SharedReplyPreview).
export default function SharedReplyPost({ preview, sharedContent, threadId, messageId }) {
  const status = useSharedPostAvailability(preview?.target);
  const frameRef = useRef(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const row = frame?.closest(".main-chat-row-body");
    if (!row) return undefined;
    const measure = () => setWidth(cardWidth(row.clientWidth));
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [status]);

  // No playback: a video inside (a muted autoplay tile) is stopped whenever it starts.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const stop = (event) => { if (event.target instanceof HTMLMediaElement) event.target.pause(); };
    const stopAll = () => frame.querySelectorAll("video").forEach((video) => { video.autoplay = false; video.pause(); });
    stopAll();
    frame.addEventListener("play", stop, true);
    const observer = typeof MutationObserver === "function" ? new MutationObserver(stopAll) : null;
    observer?.observe(frame, { childList: true, subtree: true });
    return () => {
      frame.removeEventListener("play", stop, true);
      observer?.disconnect();
    };
  }, [status]);

  if (status !== "available") return <SharedReplyPreview preview={preview} compact />;
  return (
    <div ref={frameRef} className="main-chat-reply-post" inert="" aria-hidden="true" data-reply-post-width={width || undefined}
      style={width ? { width: `${width}px` } : undefined}>
      <SharedPostCard sharedContent={sharedContent} threadId={threadId} messageId={messageId}
        onOpenPost={noop} onOpenAuthor={noop} conversationReturn={noop} />
    </div>
  );
}
