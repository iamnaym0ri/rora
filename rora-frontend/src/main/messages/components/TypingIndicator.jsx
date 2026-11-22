import { useLayoutEffect, useRef, useState } from "react";
import { typingLabel } from "../lib/typingSignals.js";
import { changeBottom, rowEnteringNow, translateYOf } from "../lib/rowEntry.js";
import { prefersReducedMotion } from "../../../platform/motionPreference.js";
import { DEFAULT_PFP_URL, normalizeImageSource } from "../../utils/profileDefaults.js";

// "(avatar) {name} is typing" with three dots in a wave (release 2.2.19q, list
// 01 item 6). Refinement list 02 A3: no border; it is the list's last line, 10
// px below the last message, so it never covers it; the typer's small round
// avatar (as tall as the text, 16 px) sits left of the name, from the thread's
// participants, or Rora's black default avatar. Reduced motion: the dots pulse
// in place instead of moving (main.css).
//
// Refinement list 03 A1 (owner: "after some time it vanished but the space it
// occupied remained", then "an overly large gap between it and the last
// message"). The causes: its height grew and shrank from requestAnimationFrame
// while new rows glided on the compositor, following `scrollHeight` (which
// counts translated rows: the list scrolled past its end, a blank gap); and its
// 10 px was measured once, when it opened, from boxes still moving (a row
// gliding or rising in measured lower than its place: a gap up to that row's
// height too large, kept until it closed), and never again when a row arrived
// above it. Now:
//  - it takes no space at all unless it shows (height 0, nothing inside);
//  - it shows and goes like a row (rowEntry.changeBottom: laid out at once,
//    what is on screen glides on the compositor, the list held at its bottom);
//  - going, its words fade (140 ms), then its space closes; when the typer's
//    message arrives in the same commit, the message takes its place at once
//    (one glide, nothing drawn between);
//  - the 10 px is measured in layout (translations left out) and measured again
//    whenever the item above changes or changes size.
export const TYPING_GAP_PX = 10;
const LEAVE_FADE_MS = 140;

const transparent = (color) => !color || color === "transparent" || /^rgba\(.*,\s*0\)$/.test(color);

// How far `node` is drawn below its layout place: its own translate and its
// ancestors' up to (and including) `item`.
function shiftOf(node, item, cache) {
  let shift = 0;
  for (let el = node; el; el = el.parentElement) {
    if (!cache.has(el)) cache.set(el, translateYOf(el));
    shift += cache.get(el);
    if (el === item) break;
  }
  return shift;
}

// Not drawn at all: inside a closed <details> (the message's actions menu,
// whose popover still has a box below the row: on the A16 it put the line ~180
// px under one's own message, list 03 A1), or `display: none` above it.
function undrawn(el) {
  if (!el) return true;
  if (typeof el.checkVisibility === "function") return !el.checkVisibility();
  const closed = el.closest?.("details:not([open])");
  return Boolean(closed && !el.closest("summary"));
}

// Where the item above ends to the eye, in layout: its lowest line of text,
// picture, or bordered or filled box (not its padding or margin), with every
// translation (a glide, a bubble rising in) left out.
function visibleBottom(item) {
  let bottom = -Infinity;
  const cache = new Map();
  const consider = (rect, owner) => {
    if (!rect || !(rect.height > 0)) return;
    const end = rect.bottom - shiftOf(owner, item, cache);
    if (end > bottom) bottom = end;
  };
  const walker = document.createTreeWalker(item, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = item; node; node = walker.nextNode()) {
    if (node.nodeType === 3) {
      if (!node.textContent.trim() || undrawn(node.parentElement)) continue;
      const parentStyle = getComputedStyle(node.parentElement);
      if (parentStyle.visibility === "hidden") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      consider(range.getBoundingClientRect(), node.parentElement);
      continue;
    }
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || undrawn(node)) continue;
    // Faded out for good (an idle control), not fading in (a row entering).
    if (style.opacity === "0" && !(node.getAnimations?.() || []).length) continue;
    if (/^(img|video|svg|canvas)$/i.test(node.tagName) || parseFloat(style.borderBottomWidth) > 0 || !transparent(style.backgroundColor)) {
      consider(node.getBoundingClientRect(), node);
    }
  }
  return bottom;
}

const previousItem = (wrap) => {
  let previous = wrap.previousElementSibling;
  while (previous && previous.getBoundingClientRect().height === 0) previous = previous.previousElementSibling;
  return previous || null;
};

// The line sits exactly TYPING_GAP_PX under what shows of the item above,
// whatever that item's own padding and margin are (a message row, a call card,
// a post).
function placeUnderLastItem(wrap, line) {
  wrap.style.marginTop = "0px";
  line.style.paddingTop = "0px";
  const previous = previousItem(wrap);
  const seen = previous ? visibleBottom(previous) : -Infinity;
  if (!Number.isFinite(seen)) { line.style.paddingTop = `${TYPING_GAP_PX}px`; return previous; }
  const lineTop = line.getBoundingClientRect().top - translateYOf(wrap);
  const gap = lineTop - seen;
  if (gap <= TYPING_GAP_PX) line.style.paddingTop = `${TYPING_GAP_PX - gap}px`;
  // Larger (the item's bottom margin): a negative margin collapses with it.
  else wrap.style.marginTop = `${TYPING_GAP_PX - gap}px`;
  return previous;
}

export default function TypingIndicator({ typers, avatarFor, scrollerRef }) {
  const label = typingLabel(typers);
  const avatar = label ? normalizeImageSource(avatarFor?.(typers[0]?.userId)) || DEFAULT_PFP_URL : "";
  const open = Boolean(label);
  // What the line shows: kept while its words fade out.
  const [shown, setShown] = useState(() => (label ? { label, avatar } : null));
  if (label && (shown?.label !== label || shown?.avatar !== avatar)) setShown({ label, avatar });
  const wrapRef = useRef(null);
  const lineRef = useRef(null);
  // "hidden" | "open" | "leaving"
  const phaseRef = useRef("hidden");
  const fadeRef = useRef(null);
  const placedRef = useRef({ previous: null, observer: null });
  const siblingRef = useRef(null);
  const mountedRef = useRef(false);

  const scroller = () => scrollerRef?.current || null;
  const reduced = () => prefersReducedMotion();

  // Measured again when the item above is another one (a row arrived) or
  // changes size (a picture, a "Seen" line); the list held at its bottom stays.
  const place = (wrap, line, { instant = false } = {}) => {
    const placed = placedRef.current;
    let previous = null;
    changeBottom(scroller(), () => { previous = placeUnderLastItem(wrap, line); }, { reduced: instant || reduced() });
    if (placed.previous !== previous) {
      placed.observer?.disconnect();
      placed.observer = null;
      placed.previous = previous;
      if (previous && typeof ResizeObserver === "function") {
        let first = true;
        placed.observer = new ResizeObserver(() => {
          if (first) { first = false; return; }
          if (phaseRef.current !== "open" || !wrapRef.current || !lineRef.current) return;
          changeBottom(scroller(), () => placeUnderLastItem(wrapRef.current, lineRef.current), { reduced: reduced() });
        });
        placed.observer.observe(previous);
      }
    }
  };
  const unobserve = () => {
    placedRef.current.observer?.disconnect();
    placedRef.current = { previous: null, observer: null };
  };

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const line = lineRef.current;
    if (!wrap) return;
    const phase = phaseRef.current;
    if (open) {
      if (phase === "leaving") {
        // Back before its words had gone: they come back, nothing moves.
        fadeRef.current?.cancel?.();
        fadeRef.current = null;
        phaseRef.current = "open";
        return;
      }
      if (phase === "hidden" && line) {
        phaseRef.current = "open";
        wrap.style.height = "";
        siblingRef.current = wrap.previousElementSibling;
        // Already typing when the conversation opens: there at once.
        place(wrap, line, { instant: !mountedRef.current });
        mountedRef.current = true;
        return;
      }
      // Open: a row may have arrived above it.
      if (line && siblingRef.current !== wrap.previousElementSibling) {
        siblingRef.current = wrap.previousElementSibling;
        if (placedRef.current.previous !== previousItem(wrap)) place(wrap, line);
      }
      return;
    }
    mountedRef.current = true;
    if (phase !== "open") return;
    const close = () => {
      fadeRef.current = null;
      phaseRef.current = "hidden";
      unobserve();
      changeBottom(scroller(), () => {
        wrap.style.height = "0px";
        wrap.style.marginTop = "0px";
      }, { reduced: reduced() });
      setShown(null);
    };
    // The typer's message arrived in this very commit: it takes the line's place.
    if (rowEnteringNow() || reduced() || !line?.animate) { close(); return; }
    phaseRef.current = "leaving";
    const fade = line.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVE_FADE_MS, easing: "ease-out", fill: "forwards" });
    fadeRef.current = fade;
    fade.finished?.then(() => {
      if (fadeRef.current !== fade || phaseRef.current !== "leaving") return;
      close();
      fade.cancel();
    }).catch(() => {});
  });

  useLayoutEffect(() => () => {
    fadeRef.current?.cancel?.();
    fadeRef.current = null;
    placedRef.current.observer?.disconnect();
  }, []);

  return (
    <div ref={wrapRef} className="main-chat-typing" role="status" aria-live="polite" style={{ height: "0px" }}>
      {shown ? (
        <div ref={lineRef} className="main-chat-typing-line">
          <span className="main-chat-typing-pill">
            <img className="main-chat-typing-avatar" src={shown.avatar} alt="" draggable={false} referrerPolicy="no-referrer"
              onError={(event) => { if (!event.currentTarget.src.endsWith(DEFAULT_PFP_URL)) event.currentTarget.src = DEFAULT_PFP_URL; }} />
            <span className="main-chat-typing-label">{open ? label : shown.label}</span>
            <span className="main-chat-typing-dots" aria-hidden="true"><i /><i /><i /></span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
