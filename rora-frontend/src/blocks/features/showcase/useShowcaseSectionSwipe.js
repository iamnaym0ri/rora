import { useEffect, useRef } from "react";
import { canStartSectionSwipe, sectionSwipeDecision, sectionSwipeOffset } from "../../../main/inbox/inboxSectionSwipe.js";
import { clearTranslate, overlayOpen, settleTranslate, startsOnSideways, trackSidewaysSwipe } from "../../../main/mobile/swipeGestures.js";
import { prefersReducedMotion } from "../../../platform/motionPreference.js";

// Swiping sideways on a section moves to the next or previous one, in the
// order of the layout's tabs (owner, 25 Oct: anShow, whose tabs sit at the
// top). Main's inbox gesture: a vertical start is let go so the page scrolls,
// a start near either screen edge is left to the phone's Back, anything that
// moves sideways itself keeps its swipe, and nothing happens under an open
// sheet. The page follows the finger, then the next section slides in or the
// page settles back. The tabs stay the way to get anywhere without swiping.
export default function useShowcaseSectionSwipe(ref, { enabled, keys, current, go }) {
  const latest = useRef({ keys, current, go });
  latest.current = { keys, current, go };
  useEffect(() => {
    const surface = ref.current;
    if (!enabled || !surface) return undefined;
    let drag = null;
    return trackSidewaysSwipe(surface, {
      canStart(target, touch) {
        drag = null;
        const { keys: order, current: section } = latest.current;
        const index = order.indexOf(section);
        if (index < 0 || overlayOpen()) return false;
        if (!canStartSectionSwipe({ clientX: touch.clientX, viewportWidth: window.innerWidth, count: order.length })) return false;
        if (startsOnSideways(target, surface)) return false;
        drag = { index, width: surface.clientWidth };
        return true;
      },
      onDrag(dx) {
        if (!drag) return;
        const offset = sectionSwipeOffset({ dx, index: drag.index, count: latest.current.keys.length, width: drag.width, reducedMotion: prefersReducedMotion() });
        surface.style.transition = "none";
        surface.style.translate = `${offset}px 0`;
      },
      onRelease(dx, speed) {
        if (!drag) return;
        const { index, width } = drag;
        drag = null;
        const { keys: order, go: open } = latest.current;
        const decision = sectionSwipeDecision({ dx, speed, index, count: order.length, width });
        if (decision.action === "cancel") {
          settleTranslate(surface, 0, () => clearTranslate(surface), 180);
          return;
        }
        const side = decision.action === "next" ? 1 : -1;
        const arrive = () => {
          open(order[decision.index]);
          window.requestAnimationFrame(() => {
            if (!surface.isConnected) return;
            if (prefersReducedMotion()) { clearTranslate(surface); return; }
            surface.style.transition = "none";
            surface.style.translate = `${side * width * 0.35}px 0`;
            window.requestAnimationFrame(() => settleTranslate(surface, 0, () => clearTranslate(surface), 180));
          });
        };
        if (prefersReducedMotion()) { clearTranslate(surface); arrive(); return; }
        settleTranslate(surface, -side * width, arrive, 140);
      },
    });
  }, [enabled, ref]);
}
