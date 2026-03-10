import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import {
  makeFriendActivityKey,
  normalizeFriendActivityRow,
  normalizeFriendActivityRows,
  dedupeFriendActivityRows,
} from "../lib/activityNormalize.js";

function resolveSnapshotRows(activity = {}) {
  const primary = Array.isArray(activity?.friendsActivity?.recentActivity)
    ? activity.friendsActivity.recentActivity
    : [];

  if (primary.length > 0) {
    return {
      rows: normalizeFriendActivityRows(primary, 25),
      source: "friendsActivity",
    };
  }

  const legacy = Array.isArray(activity?.friendsActivityLegacy?.recentActivity)
    ? activity.friendsActivityLegacy.recentActivity
    : [];

  return {
    rows: normalizeFriendActivityRows(legacy, 25),
    source: legacy.length > 0 ? "friendsActivityLegacy" : "empty",
  };
}

function resolvePayloadActor(row = {}) {
  if (!row || typeof row !== "object") return null;
  const payload = row.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const actor = payload.actor;
  if (!actor || typeof actor !== "object" || Array.isArray(actor)) return null;
  return actor;
}

function shouldEnrichActorFromRealtime(row = {}) {
  const payloadActor = resolvePayloadActor(row);
  if (!payloadActor) return true;
  const username = String(payloadActor.username || "").trim();
  if (!username) return true;
  return username.toLowerCase() === "unknown";
}

export default function useFriendsActivity({ activity, isSelf }) {
  const snapshot = useMemo(
    () => resolveSnapshotRows(activity || {}),
    [activity?.friendsActivity, activity?.friendsActivityLegacy]
  );
  const [rows, setRows] = useState(snapshot.rows);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const actorCacheRef = useRef(new Map());
  const pendingActorFetchRef = useRef(new Set());

  useEffect(() => {
    setRows(snapshot.rows);
    setError("");
    setLoading(false);

    for (const row of snapshot.rows) {
      if (!row?.actorUserId) continue;
      actorCacheRef.current.set(Number(row.actorUserId), {
        username: row.username,
        displayName: row.displayName,
        avatar: row.avatar,
      });
    }
  }, [snapshot.rows]);

  const enrichActor = useCallback(async (actorUserId) => {
    const actorId = Number(actorUserId);
    if (!Number.isFinite(actorId) || actorId <= 0) return;

    if (pendingActorFetchRef.current.has(actorId)) return;
    pendingActorFetchRef.current.add(actorId);

    try {
      const res = await axios.post("/rora/main/pullUser", { identifier: String(actorId) });
      const user = res?.data?.fUser || null;
      if (!user) return;

      const nextActor = {
        username: String(user.username || "Unknown"),
        displayName: String(user.name || user.username || "Unknown"),
        avatar: String(user.pfp || ""),
      };

      actorCacheRef.current.set(actorId, nextActor);

      setRows((prev) => prev.map((row) => {
        if (Number(row.actorUserId) !== actorId) return row;
        return {
          ...row,
          username: row.username === "Unknown" ? nextActor.username : row.username,
          displayName: row.displayName === "Unknown" ? nextActor.displayName : row.displayName,
          avatar: row.avatar || nextActor.avatar,
        };
      }));
    } catch {
      // Non-fatal; keep placeholder actor copy.
    } finally {
      pendingActorFetchRef.current.delete(actorId);
    }
  }, []);

  const onRealtimeInsert = useCallback((payload) => {
    if (!isSelf) return;

    const candidate = normalizeFriendActivityRow(payload?.new || payload || {});
    const key = makeFriendActivityKey(candidate);
    if (!key) return;

    setRows((prev) => dedupeFriendActivityRows([candidate, ...(prev || [])], 25));

    if (candidate.actorUserId && shouldEnrichActorFromRealtime(candidate)) {
      void enrichActor(candidate.actorUserId);
    }
  }, [enrichActor, isSelf]);

  const refresh = useCallback(() => {
    setRows(snapshot.rows);
    setError("");
  }, [snapshot.rows]);

  return {
    rows,
    loading,
    error,
    source: snapshot.source,
    onRealtimeInsert,
    refresh,
  };
}
