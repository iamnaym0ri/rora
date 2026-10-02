import { useEffect, useState } from "react";
import { nativeKeyboardCover, nativeKeyboardReports, onNativeKeyboard } from "../../platform/nativeKeyboard.js";

// The layout viewport's height. iOS keeps it when the keyboard opens and moves
// only the visual viewport, but its `innerHeight` shrinks as the visual
// viewport scrolls, so it can't stand in for the layout height there.
function getLayoutHeight(visualViewport) {
  return Math.max(
    document.documentElement?.clientHeight || 0,
    (window.innerHeight || 0) + (visualViewport?.offsetTop || 0),
  );
}

function readViewport() {
  if (typeof window === "undefined" || !window.visualViewport) {
    return { inset: 0, keyboard: 0, top: 0, height: 0 };
  }

  const visualViewport = window.visualViewport;
  const layoutHeight = getLayoutHeight(visualViewport);
  const viewportBottom = visualViewport.height + visualViewport.offsetTop;
  return {
    // How much of the layout's bottom the keyboard covers.
    inset: Math.max(0, Math.round(layoutHeight - viewportBottom)),
    // How tall the keyboard is, wherever iOS has scrolled the visible area
    // (a pinch zoom shrinks the visible area too, so measure at scale 1).
    keyboard: Math.max(0, Math.round(layoutHeight - visualViewport.height * (visualViewport.scale || 1))),
    top: Math.round(visualViewport.offsetTop),
    height: Math.round(visualViewport.height),
  };
}

/*
 * Publishes the keyboard's effect on `targetRef`:
 *   --mobile-keyboard-inset   how much of the layout's bottom the keyboard covers
 *   --mobile-visible-top      where the visible area starts in the layout
 *   --mobile-visible-height   how tall the visible area is
 * The last two let a surface sit exactly in the visible area while iOS has the
 * visual viewport scrolled (it scrolls it to keep a focused field in view).
 */
export default function useKeyboardInset({ enabled = true, targetRef = null } = {}) {
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const target = targetRef?.current;
    const clear = () => {
      target?.style?.setProperty("--mobile-keyboard-inset", "0px");
      target?.style?.removeProperty("--mobile-visible-top");
      target?.style?.removeProperty("--mobile-visible-height");
    };

    // Android: the app is never resized for the keyboard (MainActivity), so the
    // viewport cannot show it; the app reports how much it covers instead, and
    // the visible area is the page above it.
    if (enabled && typeof window !== "undefined" && nativeKeyboardReports()) {
      const apply = (covered) => {
        setKeyboardInset(covered);
        setKeyboardHeight(covered);
        target?.style?.setProperty("--mobile-keyboard-inset", `${covered}px`);
        target?.style?.setProperty("--mobile-visible-top", "0px");
        target?.style?.setProperty("--mobile-visible-height", `${Math.max(0, window.innerHeight - covered)}px`);
      };
      apply(nativeKeyboardCover());
      const stop = onNativeKeyboard(apply);
      return () => {
        stop();
        clear();
      };
    }

    if (!enabled || typeof window === "undefined" || !window.visualViewport) {
      setKeyboardInset(0);
      setKeyboardHeight(0);
      clear();
      return undefined;
    }

    let animationFrame = 0;
    const sync = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        const next = readViewport();
        setKeyboardInset(next.inset);
        setKeyboardHeight(next.keyboard);
        target?.style?.setProperty("--mobile-keyboard-inset", `${next.inset}px`);
        target?.style?.setProperty("--mobile-visible-top", `${next.top}px`);
        target?.style?.setProperty("--mobile-visible-height", `${next.height}px`);
      });
    };

    sync();
    window.visualViewport.addEventListener("resize", sync);
    window.visualViewport.addEventListener("scroll", sync);
    window.addEventListener("orientationchange", sync);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.visualViewport.removeEventListener("resize", sync);
      window.visualViewport.removeEventListener("scroll", sync);
      window.removeEventListener("orientationchange", sync);
      clear();
    };
  }, [enabled, targetRef]);

  return {
    keyboardInset,
    keyboardOpen: keyboardHeight > 80,
  };
}
