import { flushSync } from "react-dom";

// One vocabulary for "the content in front of you changes": a browser view
// transition when the visitor allows motion and the browser supports it, an
// immediate update otherwise. Elements that should morph rather than fade
// carry a `view-transition-name`.
export function transitionView(motion, update) {
  if (
    motion &&
    typeof document !== "undefined" &&
    typeof document.startViewTransition === "function"
  ) {
    return document.startViewTransition(() => flushSync(update));
  }
  update();
  return null;
}

export function rectOf(target) {
  const el = target?.closest?.("button, a") || target;
  if (!el?.getBoundingClientRect) return null;
  const { left, top, width, height } = el.getBoundingClientRect();
  return width && height ? { left, top, width, height } : null;
}
