import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { readingAnchorOffset, restoreReadingAnchor } from "../lib/readingAnchor.js";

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
 *   sent it; someone reading older messages keeps their place. Messages added
 *   above them ("Load older", a list restored or reread) are not new messages,
 *   even when the newest one is the reader's own.
 * - The same holds when the list itself gets shorter or taller (the keyboard,
 *   a reply bar, a draft growing to more lines).
 * - `awayFromBottom` turns on once the reader is more than about a screen up;
 *   `jumpToBottom` takes them straight back.
 * - Coming back to a conversation (Back from a profile opened in it) puts the
 *   view where it was: `restoreRef` holds `{ key, fromBottom, anchor }` once.
 *   The anchor's message (readingAnchor.js) goes back where it sat and is held
 *   there while pictures settle, until the reader scrolls; the distance from
 *   the bottom stands in only when that message is not in the list, and says
 *   whether the reader was at the bottom (then they come back to it).
 */
export default function useMessageScroll({ scrollerRef, conversationKey, ready, messageCount, lastMessageKey = null, lastMessageMine = false, restoreRef = null }) {
  const bottomRef = useRef(null);
  const atBottomRef = useRef(true);
  const settleUntilRef = useRef(0);
  // The distance from the bottom held while settling: 0 is the bottom itself.
  const holdFromBottomRef = useRef(0);
  // The message held in place while settling after a restore, or null.
  const holdAnchorRef = useRef(null);
  const previousCountRef = useRef(messageCount);
  const previousLastKeyRef = useRef(lastMessageKey);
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
      // The message being read, back where it sat, in a list that may have
      // come back longer or shorter than the one left.
      holdAnchorRef.current = restoreReadingAnchor(scroller, restore.anchor) ? restore.anchor : null;
      // Its messages appearing again are not new ones (the count effect below).
      previousCountRef.current = messageCount;
      const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      atBottomRef.current = distance <= AT_BOTTOM_PX;
      setAwayFromBottom(distance > Math.max(320, scroller.clientHeight * 0.6));
      return;
    }
    holdFromBottomRef.current = 0;
    holdAnchorRef.current = null;
    jumpToBottom();
    // restoreRef is a ref and messageCount the count at that moment: read when
    // the conversation opens, not triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationKey, ready, jumpToBottom]);

  // Pictures finishing inside the list (load does not bubble, so capture it).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !ready) return undefined;
    const keepAtBottom = () => {
      if (performance.now() < settleUntilRef.current) {
        if (holdAnchorRef.current) {
          // A held message that left the list (unsent meanwhile) holds nothing.
          if (!restoreReadingAnchor(scroller, holdAnchorRef.current)) settleUntilRef.current = 0;
          return;
        }
        scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight - holdFromBottomRef.current);
      } else if (atBottomRef.current) {
        scroller.scrollTop = scroller.scrollHeight;
      }
    };
    scroller.addEventListener("load", keepAtBottom, true);
    return () => scroller.removeEventListener("load", keepAtBottom, true);
  }, [scrollerRef, ready, conversationKey]);

  useEffect(() => {
    const grew = messageCount > previousCountRef.current;
    // Only a newest message that is new can be one just sent from here: rows
    // added above the reader leave the newest one as it was.
    const newestChanged = lastMessageKey !== previousLastKeyRef.current;
    previousCountRef.current = messageCount;
    previousLastKeyRef.current = lastMessageKey;
    if (!ready || !grew) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (atBottomRef.current || (lastMessageMine && newestChanged) || (performance.now() < settleUntilRef.current && holdFromBottomRef.current === 0)) {
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
    }
  }, [messageCount, lastMessageKey, lastMessageMine, ready, scrollerRef]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !ready) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      atBottomRef.current = distance <= AT_BOTTOM_PX;
      // The reader scrolled away from where the view is held: stop holding it.
      if (performance.now() < settleUntilRef.current) {
        const anchor = holdAnchorRef.current;
        const drift = anchor
          ? Math.abs((readingAnchorOffset(scroller, anchor) ?? Infinity) - anchor.offset)
          : (atBottomRef.current ? 0 : Math.abs(distance - holdFromBottomRef.current));
        if (drift > 24) settleUntilRef.current = 0;
      }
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
