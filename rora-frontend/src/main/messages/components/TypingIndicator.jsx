import { useLayoutEffect, useRef, useState } from "react";
import { typingLabel } from "../lib/typingSignals.js";
import { animateRowHeight } from "../lib/rowEntry.js";
import { DEFAULT_PFP_URL, normalizeImageSource } from "../../utils/profileDefaults.js";

// "(avatar) {name} is typing" with three dots in a wave (release 2.2.19q, list
// 01 item 6). Refinement list 02 A3: no border; it is the list's last line, 10
// px below the last message, so it never covers it; the typer's small round
// avatar (as tall as the text, 16 px) sits left of the name, from the thread's
// participants, or Rora's black default avatar. It grows in and out like a new
// message (rowEntry.js), and a list held at its bottom follows it. Reduced
// motion: the dots pulse in place instead of moving (main.css).
export const TYPING_GAP_PX = 10;

const transparent = (color) => !color || color === "transparent" || /^rgba\(.*,\s*0\)$/.test(color);

// Where the last item above ends to the eye: its lowest line of text, picture,
// or bordered or filled box (not its padding or margin).
function visibleBottom(root) {
  let bottom = -Infinity;
  const consider = (rect) => { if (rect && rect.height > 0 && rect.bottom > bottom) bottom = rect.bottom; };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = root; node; node = walker.nextNode()) {
    if (node.nodeType === 3) {
      if (!node.textContent.trim()) continue;
      const parentStyle = getComputedStyle(node.parentElement);
      if (parentStyle.visibility === "hidden" || parentStyle.opacity === "0") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      consider(range.getBoundingClientRect());
      continue;
    }
    const style = getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;
    if (/^(img|video|svg|canvas)$/i.test(node.tagName) || parseFloat(style.borderBottomWidth) > 0 || !transparent(style.backgroundColor)) {
      consider(node.getBoundingClientRect());
    }
  }
  return bottom;
}

// The line sits exactly TYPING_GAP_PX under what shows of the last item, whatever
// that item's own padding and margin are (a message row, a call card, a post).
function placeUnderLastItem(wrap, line) {
  wrap.style.marginTop = "0px";
  line.style.paddingTop = "0px";
  let previous = wrap.previousElementSibling;
  while (previous && previous.getBoundingClientRect().height === 0) previous = previous.previousElementSibling;
  if (!previous) { line.style.paddingTop = `${TYPING_GAP_PX}px`; return; }
  const seen = visibleBottom(previous);
  if (!Number.isFinite(seen)) { line.style.paddingTop = `${TYPING_GAP_PX}px`; return; }
  const gap = line.getBoundingClientRect().top - seen;
  if (gap <= TYPING_GAP_PX) line.style.paddingTop = `${TYPING_GAP_PX - gap}px`;
  // Larger (the item's bottom margin): a negative margin collapses with it.
  else wrap.style.marginTop = `${TYPING_GAP_PX - gap}px`;
}

export default function TypingIndicator({ typers, avatarFor, scrollerRef }) {
  const label = typingLabel(typers);
  const avatar = label ? normalizeImageSource(avatarFor?.(typers[0]?.userId)) || DEFAULT_PFP_URL : "";
  // The last line shown, kept while it shrinks away.
  const [shown, setShown] = useState(() => (label ? { label, avatar } : null));
  if (label && (shown?.label !== label || shown?.avatar !== avatar)) setShown({ label, avatar });
  const open = Boolean(label);
  const wrapRef = useRef(null);
  const lineRef = useRef(null);
  const openRef = useRef(false);
  const cancelRef = useRef(null);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const line = lineRef.current;
    if (!wrap || !line || open === openRef.current) return;
    openRef.current = open;
    const from = wrap.getBoundingClientRect().height;
    const cancel = cancelRef.current;
    cancelRef.current = null;
    cancel?.();
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (open) {
      wrap.style.height = "";
      placeUnderLastItem(wrap, line);
    }
    cancelRef.current = animateRowHeight(wrap, {
      from: open ? (cancel ? from : 0) : from,
      to: open ? line.offsetHeight : 0,
      scroller: scrollerRef?.current || null,
      duration: reduced ? 0 : undefined,
      onDone: () => {
        if (!openRef.current) {
          wrap.style.height = "0px";
          setShown(null);
        }
      },
    });
  }, [open, shown, scrollerRef]);

  useLayoutEffect(() => () => {
    const cancel = cancelRef.current;
    cancelRef.current = null;
    openRef.current = false;
    cancel?.();
  }, []);

  if (!shown) return null;
  return (
    <div ref={wrapRef} className="main-chat-typing" role="status" aria-live="polite">
      <div ref={lineRef} className="main-chat-typing-line">
        <span className="main-chat-typing-pill">
          <img className="main-chat-typing-avatar" src={shown.avatar} alt="" draggable={false} referrerPolicy="no-referrer"
            onError={(event) => { if (!event.currentTarget.src.endsWith(DEFAULT_PFP_URL)) event.currentTarget.src = DEFAULT_PFP_URL; }} />
          <span className="main-chat-typing-label">{open ? label : shown.label}</span>
          <span className="main-chat-typing-dots" aria-hidden="true"><i /><i /><i /></span>
        </span>
      </div>
    </div>
  );
}
