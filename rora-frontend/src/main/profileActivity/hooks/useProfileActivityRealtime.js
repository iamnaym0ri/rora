import { useEffect, useMemo, useState } from "react";
import {
  getProfileRealtimeDebugSnapshot,
  getProfileRealtimeEnabled,
  subscribeToProfileActivityInserts,
} from "../lib/realtimeProfileAdapter.js";

export default function useProfileActivityRealtime({
  isSelf,
  onFriendInsert,
  onConnectorInsert,
  onVerseInsert,
  enabledOverride,
}) {
  const [statusMap, setStatusMap] = useState({ friend: "idle", connector: "idle", verse: "idle" });
  const [reason, setReason] = useState("idle");

  const enabled = useMemo(() => {
    if (typeof enabledOverride === "boolean") return enabledOverride;
    return getProfileRealtimeEnabled();
  }, [enabledOverride]);

  useEffect(() => {
    if (!isSelf) {
      setReason("not_self");
      return undefined;
    }

    const subscription = subscribeToProfileActivityInserts({
      enabled,
      onFriendInsert,
      onConnectorInsert,
      onVerseInsert,
      onStatus: ({ kind, status }) => {
        if (!kind) return;
        setStatusMap((prev) => ({ ...prev, [kind]: String(status || "") }));
      },
    });

    setReason(subscription.reason || "idle");

    return () => {
      subscription.unsubscribe?.();
    };
  }, [enabled, isSelf, onConnectorInsert, onFriendInsert, onVerseInsert]);

  return {
    enabled,
    reason,
    statusMap,
    debug: getProfileRealtimeDebugSnapshot(),
  };
}
