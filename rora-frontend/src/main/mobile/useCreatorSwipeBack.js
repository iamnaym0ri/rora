import { useEffect, useRef } from 'react';
import { trackSidewaysSwipe, startsOnSideways, settleTranslate, clearTranslate } from './swipeGestures.js';

// Creator is itself a modal, so the page-level swipe registry deliberately
// ignores it. Dismiss this overlay through its host's existing close callback.
// `exclude` names what a swipe may not start on. Release 2.2.19f: Create Verse's
// Drafts page passes only its header controls, because its rows are buttons too.
const DEFAULT_EXCLUDE = 'button, a, .vs-mobileDrawer';
export default function useCreatorSwipeBack(ref, onClose, enabled, surfaceRef = ref, exclude = DEFAULT_EXCLUDE) {
  const latest = useRef(onClose); latest.current = onClose;
  useEffect(() => {
    const node = ref.current;
    if (!enabled || !node) return undefined;
    let retiring = false;
    const surface = surfaceRef.current || node;
    const stop = trackSidewaysSwipe(surface, {
      canStart: target => !retiring && !startsOnSideways(target, surface, exclude),
      onDrag: dx => { node.style.transition = 'none'; node.style.translate = `${Math.max(0, dx)}px 0`; },
      onRelease: (dx, speed) => {
        if (dx > Math.min(120, node.clientWidth * .3) || (dx > 40 && speed > .5)) {
          retiring = true;
          settleTranslate(node, window.innerWidth + 56, () => latest.current?.());
        } else settleTranslate(node, 0, () => clearTranslate(node));
      },
    });
    return () => { stop(); clearTranslate(node); };
  }, [enabled, exclude, ref, surfaceRef]);
}
