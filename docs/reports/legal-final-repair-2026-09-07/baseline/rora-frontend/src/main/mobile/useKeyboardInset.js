import { useEffect, useState } from "react";

function getKeyboardInset() {
  if (typeof window === "undefined" || !window.visualViewport) {
    return 0;
  }

  const visualViewport = window.visualViewport;
  const layoutHeight = window.innerHeight || document.documentElement?.clientHeight || 0;
  const viewportBottom = visualViewport.height + visualViewport.offsetTop;
  return Math.max(0, Math.round(layoutHeight - viewportBottom));
}

export default function useKeyboardInset({ enabled = true, targetRef = null } = {}) {
  const [keyboardInset, setKeyboardInset] = useState(0);

  useEffect(() => {
    const target = targetRef?.current;

    if (!enabled || typeof window === "undefined" || !window.visualViewport) {
      setKeyboardInset(0);
      target?.style?.setProperty("--mobile-keyboard-inset", "0px");
      return undefined;
    }

    let animationFrame = 0;
    const sync = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        const nextInset = getKeyboardInset();
        setKeyboardInset(nextInset);
        target?.style?.setProperty("--mobile-keyboard-inset", `${nextInset}px`);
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
      target?.style?.setProperty("--mobile-keyboard-inset", "0px");
    };
  }, [enabled, targetRef]);

  return {
    keyboardInset,
    keyboardOpen: keyboardInset > 80,
  };
}
