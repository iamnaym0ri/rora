import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

// Within this distance of the bottom a reader is "at the latest message":
// new messages scroll in for them.
const AT_BOTTOM_PX = 120;
// While a conversation settles (pictures decoding, late layout) its view stays
// at the bottom unless the reader scrolls away first.
const SETTLE_MS = 2000;

/**
 * Where an open conversation's list sits (owner, 8B: DMs always begin at the
 * very bottom, and a down button brings a reader who scrolled up back there in
 * one press).
 *
 * - Opening a conversation, or its list first appearing, puts the view at the
 *   bottom before it is painted, with no visible scroll, and holds it there
 *   while pictures load.
 * - A new message follows the reader down only if they were at the bottom or
 *   sent it; someone reading older messages keeps their place.
 * - The same holds when the list itself gets shorter or taller (the keyboard,
 *   a reply bar, a draft growing to more lines).
 * - `awayFromBottom` turns on once the reader is more than about a screen up;
 *   `jumpToBottom` takes them straight back.
 * - Coming back to a conversation (Back from a profile opened in it) puts the
 *   view where it was: `restoreRef` holds `{ key, fromBottom }` once, and that
 *   distance from the bottom is held while pictures settle, until the reader
 *   scrolls.
 */
export default function useMessageScroll({ scrollerRef, conversationKey, ready, messageCount, lastMessageMine = false, restoreRef = null }) {
  const bottomRef = useRef(null);
  const atBottomRef = useRef(true);
  const settleUntilRef = useRef(0);
  // The distance from the bottom held while settling: 0 is the bottom itself.
  const holdFromBottomRef = useRef(0);
  const [awayFromBottom, setAwayFromBottom] = useState(false);

  const jumpToBottom = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
    atBottomRef.current = true;
    setAwayFromBottom(false);
  }, [scrollerRef]);

  useLayoutEffect(() => {
    if (!ready) return;
    settleUntilRef.current = performance.now() + SETTLE_MS;
    const restore = restoreRef?.current;
    const scroller = scrollerRef.current;
    if (restore && restore.key === conversationKey && restore.fromBottom > AT_BOTTOM_PX && scroller) {
      restoreRef.current = null;
      holdFromBottomRef.current = restore.fromBottom;
      scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight - restore.fromBottom);
      atBottomRef.current = false;
      setAwayFromBottom(restore.fromBottom > Math.max(320, scroller.clientHeight * 0.6));
      return;
    }
    holdFromBottomRef.current = 0;
    jumpToBottom();
    // restoreRef is a ref: read when the conversation opens, not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationKey, ready, jumpToBottom]);

  // Pictures finishing inside the list (load does not bubble, so capture it).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !ready) return undefined;
    const keepAtBottom = () => {
      if (performance.now() < settleUntilRef.current) {
        scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight - holdFromBottomRef.current);
      } else if (atBottomRef.current) {
        scroller.scrollTop = scroller.scrollHeight;
      }
    };
    scroller.addEventListener("load", keepAtBottom, true);
    return () => scroller.removeEventListener("load", keepAtBottom, true);
  }, [scrollerRef, ready, conversationKey]);

  const previousCountRef = useRef(messageCount);
  useEffect(() => {
    const grew = messageCount > previousCountRef.current;
    previousCountRef.current = messageCount;
    if (!ready || !grew) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (atBottomRef.current || lastMessageMine || (performance.now() < settleUntilRef.current && holdFromBottomRef.current === 0)) {
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
    }
  }, [messageCount, lastMessageMine, ready, scrollerRef]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !ready) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      atBottomRef.current = distance <= AT_BOTTOM_PX;
      // The reader scrolled away from where the view is held: stop holding it.
      if (!atBottomRef.current && Math.abs(distance - holdFromBottomRef.current) > 24) settleUntilRef.current = 0;
      setAwayFromBottom(distance > Math.max(320, scroller.clientHeight * 0.6));
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(read); };
    // A list that changes height scrolls nothing by itself: without this, the
    // keyboard opening on the iPhone hid the latest messages under the composer.
    let height = scroller.clientHeight;
    const onResize = () => {
      if (scroller.clientHeight === height) return;
      height = scroller.clientHeight;
      if (atBottomRef.current) scroller.scrollTop = scroller.scrollHeight;
      onScroll();
    };
    const resizes = typeof ResizeObserver === "function" ? new ResizeObserver(onResize) : null;
    resizes?.observe(scroller);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      resizes?.disconnect();
      scroller.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [scrollerRef, ready, conversationKey]);

  return { bottomRef, awayFromBottom, jumpToBottom };
}
