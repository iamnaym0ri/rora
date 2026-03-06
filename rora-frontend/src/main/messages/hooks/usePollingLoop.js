import { useEffect, useState } from "react";

const DEFAULT_VISIBLE_MS = 15000;
const DEFAULT_HIDDEN_MS = 60000;

export default function usePollingLoop(
  callback,
  {
    enabled = true,
    visibleMs = DEFAULT_VISIBLE_MS,
    hiddenMs = DEFAULT_HIDDEN_MS,
    runImmediately = false,
  } = {}
) {
  const [isHidden, setIsHidden] = useState(typeof document !== "undefined" ? document.hidden : false);

  useEffect(() => {
    const onVisibility = () => setIsHidden(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    if (!enabled || typeof callback !== "function") return undefined;
    const intervalMs = isHidden ? hiddenMs : visibleMs;

    if (runImmediately) {
      callback({ isHidden });
    }

    const timer = setInterval(() => {
      callback({ isHidden });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [callback, enabled, hiddenMs, isHidden, runImmediately, visibleMs]);

  return { isHidden };
}
