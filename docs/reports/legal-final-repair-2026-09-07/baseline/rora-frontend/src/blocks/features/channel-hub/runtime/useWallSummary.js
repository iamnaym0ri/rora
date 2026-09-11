import { useEffect, useRef, useState } from "react";
import { createWallSummaryController } from "./wallSummaryController.js";
import { fetchWallSummary } from "./wallSummaryTransport.js";

export function useWallSummary({ verseId, actorUserId } = {}) {
  const controllerRef = useRef(null);
  if (!controllerRef.current) {
    controllerRef.current = createWallSummaryController({ transport: fetchWallSummary });
  }
  const controller = controllerRef.current;
  const [snapshot, setSnapshot] = useState(() => controller.getSnapshot());

  useEffect(() => {
    controller.bind({ verseId, actorUserId });
    const unsubscribe = controller.subscribe(setSnapshot);
    controller.start();

    const onVisibility = () => controller.setVisible(document.visibilityState === "visible");
    const onOnline = () => controller.setOnline(true);
    const onOffline = () => controller.setOnline(false);
    onVisibility();
    controller.setOnline(typeof navigator === "undefined" ? true : navigator.onLine !== false);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      unsubscribe();
      controller.stop();
    };
  }, [actorUserId, controller, verseId]);

  return { ...snapshot, controller };
}

