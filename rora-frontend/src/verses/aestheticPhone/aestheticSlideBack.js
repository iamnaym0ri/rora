import { animateSwipeBack, swipeBackFinishing } from "../../main/mobile/swipeGestures.js";

// Release 2.2.18 (owner item 13: "add the same smooth UX like a slideshow when going back, and any place where the
// back swiping right functionality is implemented"). In the Aesthetic Verse the left-edge swipe moves the whole
// Verse page and the page before it returns from the left (verseNav registers the runtime with useSwipeBack). A back
// arrow or Android's Back now plays that same slide before closing. A finished swipe reaches the same close through
// the native back stack, after it has already slid the page off, so then it only closes; a second press while a
// slide runs is ignored (animateSwipeBack).
export function slideAestheticBack(close, from = null) {
  if (typeof close !== "function") return;
  if (swipeBackFinishing()) {
    close();
    return;
  }
  animateSwipeBack({
    element: () => from?.closest?.(".rora-verse-runtime")
      || (typeof document !== "undefined" ? document.querySelector(".rora-verse-runtime.is-phone") : null),
    back: close,
    stays: true,
  });
}
