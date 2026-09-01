import { useEffect, useState } from "react";
import { subscribeToProfileActivity } from "../../lib/roraRealtimeAdapter.js";

export default function useProfileActivityRealtime({
  isSelf,
  onChanged,
  enabledOverride,
}) {
  const [statusMap, setStatusMap] = useState({ friend: "idle", connector: "idle", verse: "idle" });
  const [reason, setReason] = useState("idle");
  const enabled = enabledOverride !== false;

  useEffect(() => {
    if (!isSelf) {
      setReason("not_self");
      return undefined;
    }
    if (!enabled) {
      setReason("disabled");
      return undefined;
    }

    const subscription = subscribeToProfileActivity({
      onChanged,
      onStatus: (status) => {
        const next = String(status || "");
        setStatusMap({ friend: next, connector: next, verse: next });
      },
    });

    setReason(subscription.reason || "idle");

    return () => {
      subscription.unsubscribe?.();
    };
  }, [enabled, isSelf, onChanged]);

  return {
    enabled,
    reason,
    statusMap,
  };
}
