import { useEffect } from "react";

export default function useBodyScrollLock(active) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return undefined;

    const htmlNode = document.documentElement;
    const bodyNode = document.body;
    const previousHtmlOverflow = htmlNode.style.overflow;
    const previousBodyOverflow = bodyNode.style.overflow;
    const previousBodyTouchAction = bodyNode.style.touchAction;

    htmlNode.style.overflow = "hidden";
    bodyNode.style.overflow = "hidden";
    bodyNode.style.touchAction = "none";

    return () => {
      htmlNode.style.overflow = previousHtmlOverflow;
      bodyNode.style.overflow = previousBodyOverflow;
      bodyNode.style.touchAction = previousBodyTouchAction;
    };
  }, [active]);
}
