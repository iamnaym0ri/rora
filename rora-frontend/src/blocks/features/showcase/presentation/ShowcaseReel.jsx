import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { prefersReducedMotion } from "../../../../platform/motionPreference.js";

// < and > circles over a sideways row on a phone: they step one item and
// show which way there is more (owner, 25 Oct). A circle goes once its end is
// reached; a row that fits has none. `reelRef` is the row that scrolls; its
// items are its `.track`'s children, or its own. With `anchor` (a selector
// inside an item) the circles sit at the middle of the shown item's anchor,
// such as its picture, instead of the row's middle.
const reelItems = (reel) => [...(reel.querySelector(":scope > .track") || reel).children].filter((item) => item.getClientRects().length);

export function ShowcaseReelSteps({ reelRef, enabled = true, itemLabel = "work", anchor = "" }) {
  const [ends, setEnds] = useState({ start: true, end: true, top: null });
  useEffect(() => {
    const reel = reelRef.current;
    if (!enabled || !reel) return undefined;
    const measure = () => {
      const max = reel.scrollWidth - reel.clientWidth;
      let top = null;
      if (anchor && reel.parentElement) {
        const left = reel.getBoundingClientRect().left;
        const shown = reelItems(reel).reduce((best, item) => (!best
          || Math.abs(item.getBoundingClientRect().left - left) < Math.abs(best.getBoundingClientRect().left - left) ? item : best), null);
        const target = shown?.querySelector(anchor);
        if (target) {
          const box = target.getBoundingClientRect();
          top = Math.round(box.top + box.height / 2 - reel.parentElement.getBoundingClientRect().top);
        }
      }
      const next = { start: reel.scrollLeft <= 2, end: reel.scrollLeft >= max - 2, top };
      setEnds((prev) => (prev.start === next.start && prev.end === next.end && prev.top === next.top ? prev : next));
    };
    measure();
    reel.addEventListener("scroll", measure, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(reel);
    const track = reel.querySelector(":scope > .track") || reel;
    if (track !== reel) observer?.observe(track);
    // The row's works change under the same row (a series opened, more loaded).
    const children = typeof MutationObserver === "function" ? new MutationObserver(() => {
      for (const item of reelItems(reel)) observer?.observe(item);
      measure();
    }) : null;
    children?.observe(track, { childList: true });
    for (const item of reelItems(reel)) observer?.observe(item);
    return () => { reel.removeEventListener("scroll", measure); observer?.disconnect(); children?.disconnect(); };
  }, [enabled, reelRef, anchor]);
  if (!enabled) return null;
  const step = (direction) => {
    const reel = reelRef.current;
    if (!reel) return;
    const style = getComputedStyle(reel);
    const start = reel.getBoundingClientRect().left + (parseFloat(style.scrollPaddingLeft) || parseFloat(style.paddingLeft) || 0);
    const offsets = reelItems(reel).map((item) => item.getBoundingClientRect().left - start);
    const distance = direction > 0 ? offsets.find((offset) => offset > 4) : offsets.reverse().find((offset) => offset < -4);
    if (distance === undefined) return;
    reel.scrollBy({ left: distance, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };
  const place = ends.top == null ? undefined : { top: `${ends.top}px` };
  return <>
    {!ends.start && <button type="button" className="sw-reel-step is-prev" style={place} aria-label={`Previous ${itemLabel}`} onClick={() => step(-1)}>
      <ChevronLeft size={22} aria-hidden="true" />
    </button>}
    {!ends.end && <button type="button" className="sw-reel-step is-next" style={place} aria-label={`Next ${itemLabel}`} onClick={() => step(1)}>
      <ChevronRight size={22} aria-hidden="true" />
    </button>}
  </>;
}

// The sideways reel of works or series. On a phone it is one slide at a
// time, filling the page, with the step circles over its middle.
export default function ShowcaseReel({ phone = false, className = "sw-reel", role, rows, label, itemLabel = "work", children }) {
  const ref = useRef(null);
  const reel = <div ref={ref} className={className} data-role={role} tabIndex={0} role="group" data-rows={rows} aria-label={label}>
    <div className="track">{children}</div>
  </div>;
  if (!phone) return reel;
  return <div className="sw-reel-frame">
    {reel}
    <ShowcaseReelSteps reelRef={ref} itemLabel={itemLabel} />
  </div>;
}
