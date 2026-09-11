import { useEffect, useRef, useState } from "react";
import { createChannelHubContextController } from "./contextController.js";
import { fetchChannelHubContext } from "./contextTransport.js";

// Deliberately unmounted in R5A. R5B may bind this hook inside the accepted
// Switchboard runtime after the integration gate is opened.
export function useChannelHubContextSystems({
  verseId,
  actorUserId,
  roomId,
  channelId,
  presentationKey,
} = {}) {
  const controllerRef = useRef(null);
  if (!controllerRef.current) {
    controllerRef.current = createChannelHubContextController({
      transport: fetchChannelHubContext,
    });
    // Binding a newly-created controller is synchronous and request-free. Do it
    // before the initial snapshot is captured so the subscription effect does
    // not have to publish a second, scope-only render immediately after mount.
    controllerRef.current.bind({ verseId, actorUserId, roomId, channelId, presentationKey });
  }
  const controller = controllerRef.current;
  const [snapshot, setSnapshot] = useState(() => controller.getSnapshot());

  useEffect(() => {
    controller.bind({ verseId, actorUserId, roomId, channelId, presentationKey });
    const unsubscribe = controller.subscribe(setSnapshot);
    controller.start();

    const onVisibility = () => {
      void controller.setVisible(document.visibilityState === "visible");
    };
    const onOnline = () => { void controller.setOnline(true); };
    const onOffline = () => { void controller.setOnline(false); };
    onVisibility();
    void controller.setOnline(typeof navigator === "undefined" ? true : navigator.onLine !== false);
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
  }, [actorUserId, channelId, controller, presentationKey, roomId, verseId]);

  return { ...snapshot, controller };
}
