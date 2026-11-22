import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { gliding } from "../lib/rowEntry.js";
import { anchorMoved, shouldLoadOlder } from "../lib/olderHistory.js";
import { readingAnchorOffset, readReadingAnchor, restoreReadingAnchor } from "../lib/readingAnchor.js";
import { advanceMessageArrivals } from "../lib/messageArrivals.js";
import { observeVideoFullscreen } from "../lib/videoFullscreen.js";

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
 * - `awayFromBottom` turns on once the reader leaves the latest-message threshold;
 *   `jumpToBottom` takes them back with one smooth scroll however far up they
 *   are, all the way to the latest message (owner, W-A), at once under Reduce
 *   Motion. While it runs, the button stays away and no older page is asked
 *   for.
 * - Coming back to a conversation (Back from a profile opened in it) puts the
 *   view where it was: `restoreRef` holds `{ key, fromBottom, anchor }` once.
 *   The anchor's message (readingAnchor.js) goes back where it sat and is held
 *   there while pictures settle, until the reader scrolls; the distance from
 *   the bottom stands in only when that message is not in the list, and says
 *   whether the reader was at the bottom (then they come back to it).
 * - Older messages load by themselves (olderHistory.js): within about a screen
 *   of the top, outside a settle window, `onReachTop` is asked for the next
 *   page while `canLoadOlder`. When it has landed (`loadingOlder` back to
 *   false) the message being read goes back where it sat and is held there
 *   while the new pictures settle, as after a restore. `loadOlder` asks the
 *   same way on request (a retry after a failed page).
 */
export default function useMessageScroll({
  scrollerRef,
  conversationKey,
  ready,
  messageCount,
  arrivalRows = null,
  accountKey = null,
  historyView = false,
  lastMessageKey = null,
  lastMessageMine = false,
  restoreRef = null,
  canLoadOlder = false,
  loadingOlder = false,
  onReachTop = null,
}) {
  const bottomRef = useRef(null);
  const atBottomRef = useRef(true);
  // A jump to the bottom under way (jumpToBottom), until it ends or the reader takes over.
  const jumpRef = useRef(null);
  // An explicit latest destination survives later media layout until the
  // reader takes control. It never keeps an old reading anchor alive.
  const followLatestRef = useRef(false);
  const settleUntilRef = useRef(0);
  // The distance from the bottom held while settling: 0 is the bottom itself.
  const holdFromBottomRef = useRef(0);
  // The message held in place while settling after a restore, or null.
  const holdAnchorRef = useRef(null);
  // Native video controls can resize/scroll the underlying WebView. Those
  // changes do not transfer the reader's position or latest-follow ownership.
  const fullscreenRef = useRef(null);
  const previousCountRef = useRef(messageCount);
  const previousLastKeyRef = useRef(lastMessageKey);
  const [awayFromBottom, setAwayFromBottom] = useState(false);
  const [newMessageCount, setNewMessageCount] = useState(0);
  const arrivalsRef = useRef(null);
  // An older page asked for and not landed yet: `{ key, anchor, began }`.
  const olderAskRef = useRef(null);
  const canLoadOlderRef = useRef(canLoadOlder);
  const loadingOlderRef = useRef(loadingOlder);
  const onReachTopRef = useRef(onReachTop);
  const conversationKeyRef = useRef(conversationKey);
  useLayoutEffect(() => {
    canLoadOlderRef.current = canLoadOlder && ready;
    loadingOlderRef.current = loadingOlder;
    onReachTopRef.current = onReachTop;
    conversationKeyRef.current = conversationKey;
  });

  // The message being read back where it sat, only if it moved: where the
  // browser anchored by itself (Chrome), nothing is scrolled again. False when
  // the message is not in the list.
  const keepAnchor = useCallback((scroller, anchor) => {
    const offset = readingAnchorOffset(scroller, anchor);
    if (offset == null) return false;
    if (anchorMoved(offset, anchor)) restoreReadingAnchor(scroller, anchor);
    return true;
  }, []);

  // The page asked for has landed (or failed): the message being read goes
  // back where it sat, then is held there while the page's pictures decode,
  // until the reader scrolls.
  const landOlder = useCallback(() => {
    const ask = olderAskRef.current;
    olderAskRef.current = null;
    const scroller = scrollerRef.current;
    if (fullscreenRef.current || !ask || !scroller || !ask.anchor || ask.key !== conversationKeyRef.current) return;
    if (!keepAnchor(scroller, ask.anchor)) return;
    holdAnchorRef.current = ask.anchor;
    // Held where the reader is, not at the bottom: a hold distance of 0 would
    // let the rows just added pull the view down (the count effect below).
    holdFromBottomRef.current = Math.max(1, scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight);
    settleUntilRef.current = performance.now() + SETTLE_MS;
  }, [scrollerRef, keepAnchor]);

  // Asks for the next older page, remembering the message being read.
  // `onReachTop` answers false when it cannot ask, otherwise the load's promise.
  const loadOlder = useCallback(() => {
    const scroller = scrollerRef.current;
    if (fullscreenRef.current || !scroller || olderAskRef.current || typeof onReachTopRef.current !== "function") return false;
    const ask = { key: conversationKeyRef.current, anchor: readReadingAnchor(scroller), began: false };
    olderAskRef.current = ask;
    const asked = onReachTopRef.current();
    if (asked === false) {
      olderAskRef.current = null;
      return false;
    }
    // Normally the commit that ends the load lands the page (the layout effect
    // below). Should "loading" never have reached the screen on its own (the
    // start and the end in one commit), the load's end still lands it.
    Promise.resolve(asked).finally(() => {
      if (olderAskRef.current !== ask) return;
      ask.began = true;
      window.requestAnimationFrame(() => {
        if (olderAskRef.current === ask && !loadingOlderRef.current) landOlder();
      });
    });
    return true;
  }, [scrollerRef, landOlder]);

  const jumpToBottom = useCallback((options = {}) => {
    const scroller = scrollerRef.current;
    if (!scroller || fullscreenRef.current) return;
    // A new row is gliding in at the bottom (rowEntry.js): the list is there.
    if (gliding() && !options.instant) {
      setNewMessageCount(0);
      followLatestRef.current = true;
      atBottomRef.current = true;
      setAwayFromBottom(false);
      return;
    }
    jumpRef.current?.cancel?.();
    setNewMessageCount(0);
    // An explicit destination takes ownership from Back/older-page restore.
    // Cancel before either motion path; late layout must not pull it back.
    settleUntilRef.current = 0;
    holdAnchorRef.current = null;
    holdFromBottomRef.current = 0;
    olderAskRef.current = null;
    followLatestRef.current = true;
    setAwayFromBottom(false);
    const reduceMotion = typeof window.matchMedia === "function"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || options.instant) {
      scroller.scrollTop = scroller.scrollHeight;
      atBottomRef.current = true;
      return;
    }
    const jump = { done: false };
    jumpRef.current = jump;
    let timer = 0;
    const stop = () => {
      jump.done = true;
      window.clearTimeout(timer);
      scroller.removeEventListener("scrollend", finish);
      scroller.removeEventListener("touchstart", abandon);
      scroller.removeEventListener("wheel", abandon);
      if (jumpRef.current === jump) jumpRef.current = null;
    };
    // Pictures settling on the way can make the list taller than when the
    // scroll began: the end of the scroll checks, and goes on to the bottom.
    function finish() {
      if (jump.done) return;
      stop();
      if (!gliding() && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 2) scroller.scrollTop = scroller.scrollHeight;
      atBottomRef.current = true;
    }
    // The reader taking the list mid-way keeps it where they take it.
    function abandon() {
      if (!jump.done) stop();
    }
    jump.cancel = stop;
    // `scrollend` where the engine has it; a long scroll is over well within this.
    timer = window.setTimeout(finish, 1500);
    scroller.addEventListener("scrollend", finish);
    scroller.addEventListener("touchstart", abandon, { passive: true });
    scroller.addEventListener("wheel", abandon, { passive: true });
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
  }, [scrollerRef]);

  useLayoutEffect(() => {
    fullscreenRef.current = null;
    arrivalsRef.current = advanceMessageArrivals(null, arrivalRows || []).boundary;
    setNewMessageCount(0);
    setAwayFromBottom(false);
    if (!ready) return;
    followLatestRef.current = false;
    settleUntilRef.current = performance.now() + SETTLE_MS;
    // A page asked for in the conversation left behind lands nowhere here.
    olderAskRef.current = null;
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
      setAwayFromBottom(distance > AT_BOTTOM_PX);
      return;
    }
    holdFromBottomRef.current = 0;
    holdAnchorRef.current = null;
    jumpToBottom({ instant: true });
    // Opening at the latest still follows pictures as they decode.
    settleUntilRef.current = performance.now() + SETTLE_MS;
    // restoreRef is a ref and messageCount the count at that moment: read when
    // the conversation opens, not triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationKey, accountKey, ready, jumpToBottom]);

  // A late smooth-scroll timer must never move a replaced or unmounted list.
  useLayoutEffect(() => () => { jumpRef.current?.cancel?.(); }, [conversationKey, accountKey, ready]);

  // Own Send opts into following before its pending row is committed. This
  // also covers durable media rows outside the canonical message array.
  useLayoutEffect(() => {
    if (ready && followLatestRef.current && !jumpRef.current && !fullscreenRef.current && scrollerRef.current && !gliding()) {
      scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
    }
  });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!ready || !scroller) return undefined;
    const dispose = observeVideoFullscreen(scroller, {
      enter(video) {
        if (jumpRef.current) {
          jumpRef.current.cancel?.();
          scroller.scrollTo({ top: scroller.scrollTop, behavior: "instant" });
        }
        const row = video.closest("[data-message-id]");
        const anchor = row ? {
          messageId: row.getAttribute("data-message-id"),
          offset: Math.round(row.getBoundingClientRect().top - scroller.getBoundingClientRect().top),
        } : readReadingAnchor(scroller);
        fullscreenRef.current = {
          video,
          key: conversationKey,
          anchor,
          fromBottom: Math.max(0, scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight),
          lastKey: previousLastKeyRef.current,
        };
        olderAskRef.current = null;
      },
      leave(video) {
        const saved = fullscreenRef.current;
        if (!saved || saved.video !== video) return;
        fullscreenRef.current = null;
        if (saved.key !== conversationKeyRef.current || !scroller.contains(video)) return;
        // Return to latest only if the watched video still belongs to that
        // same latest position. Arrivals while watching must not hide it.
        const latest = saved.fromBottom <= AT_BOTTOM_PX && saved.lastKey === previousLastKeyRef.current;
        followLatestRef.current = latest;
        holdAnchorRef.current = null;
        if (latest) scroller.scrollTop = scroller.scrollHeight;
        else {
          scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight - saved.fromBottom);
          if (restoreReadingAnchor(scroller, saved.anchor)) holdAnchorRef.current = saved.anchor;
        }
        holdFromBottomRef.current = latest ? 0 : Math.max(1, scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight);
        // Reuse the existing layout-settle hold, released by a real list
        // gesture/explicit Jump. It is not a native-animation timing claim.
        settleUntilRef.current = performance.now() + SETTLE_MS;
        atBottomRef.current = latest;
        setAwayFromBottom(!latest && holdFromBottomRef.current > AT_BOTTOM_PX);
      },
    });
    return () => { dispose(); fullscreenRef.current = null; };
  }, [scrollerRef, ready, conversationKey]);

  // Pictures finishing inside the list (load does not bubble, so capture it).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !ready) return undefined;
    const keepAtBottom = () => {
      if (fullscreenRef.current || gliding()) return;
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

  // A restored media row can begin shorter than it was before the detour.
  // Observe its late layout, including changes after React handles load:
  // the scroller itself need not resize, and WebKit need not emit scroll.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!ready || !scroller || typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(() => {
      if (fullscreenRef.current || gliding()) return;
      if (performance.now() < settleUntilRef.current && holdAnchorRef.current) {
        keepAnchor(scroller, holdAnchorRef.current);
      } else if (followLatestRef.current && !jumpRef.current) {
        // A load event can precede React's final media dimensions. Follow the
        // resulting row resize, including after the initial settle interval.
        scroller.scrollTop = scroller.scrollHeight;
        atBottomRef.current = true;
      }
    });
    scroller.querySelectorAll("[data-message-id]").forEach((row) => observer.observe(row));
    return () => observer.disconnect();
  }, [scrollerRef, ready, conversationKey, messageCount, keepAnchor]);

  // An older page has landed above the reader: put back before paint, so
  // nothing is seen moving.
  useLayoutEffect(() => {
    const ask = olderAskRef.current;
    if (!ask) return;
    if (loadingOlder) {
      ask.began = true;
      return;
    }
    if (ask.began) landOlder();
  }, [messageCount, loadingOlder, landOlder]);

  useEffect(() => {
    const grew = messageCount > previousCountRef.current;
    const newestChanged = lastMessageKey !== previousLastKeyRef.current;
    previousCountRef.current = messageCount;
    previousLastKeyRef.current = lastMessageKey;
    const arrivals = arrivalRows ? advanceMessageArrivals(arrivalsRef.current, arrivalRows) : null;
    if (arrivals && !historyView) arrivalsRef.current = arrivals.boundary;
    if (!ready || historyView) return;
    const incoming = arrivals ? arrivals.incoming : grew && newestChanged && !lastMessageMine ? 1 : 0;
    if (incoming && (fullscreenRef.current || !atBottomRef.current)) setNewMessageCount(count => count + incoming);
    const scroller = scrollerRef.current;
    if (!scroller || fullscreenRef.current) return;
    if ((incoming || (!arrivalRows && grew && newestChanged && lastMessageMine)) && (atBottomRef.current || (!arrivalRows && lastMessageMine))) {
      jumpToBottom();
    }
  }, [messageCount, lastMessageKey, lastMessageMine, ready, scrollerRef, arrivalRows, historyView, jumpToBottom]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !ready) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      if (fullscreenRef.current) return;
      // Gliding (rowEntry.js): at the bottom, whatever the translated rows add.
      if (gliding()) {
        atBottomRef.current = true;
        setAwayFromBottom(false);
        return;
      }
      // Chrome's own anchoring can move a partially hidden media row when
      // its decoded height returns. That scroll is layout, not a reader gesture.
      if (performance.now() < settleUntilRef.current && holdAnchorRef.current) {
        keepAnchor(scroller, holdAnchorRef.current);
      } else if (followLatestRef.current && !jumpRef.current) {
        scroller.scrollTop = scroller.scrollHeight;
      }
      const distance = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      atBottomRef.current = distance <= AT_BOTTOM_PX;
      if (atBottomRef.current) setNewMessageCount(0);
      // On the way down after the button, it stays away and nothing older loads.
      const jumping = Boolean(jumpRef.current && !jumpRef.current.done);
      setAwayFromBottom(!jumping && distance > AT_BOTTOM_PX);
      if (!jumping && shouldLoadOlder({
        canLoadOlder: canLoadOlderRef.current,
        asking: Boolean(olderAskRef.current),
        settling: performance.now() < settleUntilRef.current,
        scrollTop: scroller.scrollTop,
        clientHeight: scroller.clientHeight,
      })) loadOlder();
    };
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(read); };
    const takeOver = () => {
      if (fullscreenRef.current) return;
      jumpRef.current?.cancel?.();
      scroller.scrollTo({ top: scroller.scrollTop, behavior: "instant" });
      settleUntilRef.current = 0;
      holdAnchorRef.current = null;
      followLatestRef.current = false;
    };
    const onKeyDown = (event) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) takeOver();
    };
    // A list that changes height scrolls nothing by itself: without this, the
    // keyboard opening on the iPhone hid the latest messages under the composer.
    let height = scroller.clientHeight;
    const onResize = () => {
      if (scroller.clientHeight === height) return;
      height = scroller.clientHeight;
      if (fullscreenRef.current) return;
      if (atBottomRef.current && !gliding()) scroller.scrollTop = scroller.scrollHeight;
      onScroll();
    };
    const resizes = typeof ResizeObserver === "function" ? new ResizeObserver(onResize) : null;
    resizes?.observe(scroller);
    scroller.addEventListener("scroll", onScroll, { passive: true });
    scroller.addEventListener("touchstart", takeOver, { passive: true });
    scroller.addEventListener("pointerdown", takeOver, { passive: true });
    scroller.addEventListener("wheel", takeOver, { passive: true });
    scroller.addEventListener("keydown", onKeyDown);
    return () => {
      resizes?.disconnect();
      scroller.removeEventListener("scroll", onScroll);
      scroller.removeEventListener("touchstart", takeOver);
      scroller.removeEventListener("pointerdown", takeOver);
      scroller.removeEventListener("wheel", takeOver);
      scroller.removeEventListener("keydown", onKeyDown);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [scrollerRef, ready, conversationKey, loadOlder, keepAnchor]);

  return { bottomRef, awayFromBottom, newMessageCount, jumpToBottom, loadOlder };
}
