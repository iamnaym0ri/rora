import { useEffect, useMemo, useRef, useState } from "react";
import { fetchDockProjection } from "./dockTransport.js";
import { createLiveDockController } from "./liveDockController.js";

export function useLiveDock({
  verseId,
  actorUserId,
  primaryRoomId,
  primaryChannelId,
  eligible,
  wallGeneratedAt,
  wallLifecycle,
} = {}) {
  const controllerRef = useRef(null);
  if (!controllerRef.current) {
    controllerRef.current = createLiveDockController({ transport: fetchDockProjection });
  }
  const controller = controllerRef.current;
  const [snapshot, setSnapshot] = useState(() => controller.getSnapshot());

  useEffect(() => {
    const unsubscribe = controller.subscribe(setSnapshot);
    controller.bind({ verseId, actorUserId, primaryRoomId, primaryChannelId });
    return () => unsubscribe();
  }, [actorUserId, controller, primaryChannelId, primaryRoomId, verseId]);

  useEffect(() => {
    const transition = controller.setLifecycle({
      eligible,
      visible: wallLifecycle?.visible !== false,
      online: wallLifecycle?.online !== false,
    });
    if (transition.becameActive && wallGeneratedAt) {
      void controller.refresh({
        sharedGeneration: wallGeneratedAt,
        force: true,
        reason: "shared_lifecycle_resume",
      });
    }
  }, [
    controller,
    eligible,
    wallGeneratedAt,
    wallLifecycle?.online,
    wallLifecycle?.visible,
  ]);

  useEffect(() => {
    if (!wallGeneratedAt) return;
    void controller.refresh({
      sharedGeneration: wallGeneratedAt,
      reason: "shared_wall_refresh",
    });
  }, [controller, wallGeneratedAt]);

  useEffect(() => () => controller.stop(), [controller]);

  const actions = useMemo(() => ({
    select(target) {
      const accepted = controller.select(target);
      if (accepted && wallGeneratedAt) {
        void controller.refresh({
          sharedGeneration: wallGeneratedAt,
          force: true,
          reason: "selection",
        });
      }
      return accepted;
    },
    close(reason = "user") {
      controller.close(reason);
    },
  }), [controller, wallGeneratedAt]);

  return { ...snapshot, actions, controller };
}
