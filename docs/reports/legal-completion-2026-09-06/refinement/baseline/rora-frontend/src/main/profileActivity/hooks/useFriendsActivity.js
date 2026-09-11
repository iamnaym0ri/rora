import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import {
  makeFriendActivityKey,
  normalizeFriendActivityRow,
  normalizeFriendActivityRows,
  dedupeFriendActivityRows,
} from "../lib/activityNormalize.js";

function normalizeHandle(value = "") {
  return String(value || "").replace(/^@/, "").trim().toLowerCase();
}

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
  const pendingHandleFetchRef = useRef(new Set());
  const attemptedActorIdFetchRef = useRef(new Set());
  const attemptedHandleFetchRef = useRef(new Set());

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
        actorUserId: Number(row.actorUserId),
      });
    }
  }, [snapshot.rows]);

  const enrichActor = useCallback(async (actorUserId) => {
    const actorId = Number(actorUserId);
    if (!Number.isFinite(actorId) || actorId <= 0) return;

    if (attemptedActorIdFetchRef.current.has(actorId)) return;
    if (pendingActorFetchRef.current.has(actorId)) return;
    attemptedActorIdFetchRef.current.add(actorId);
    pendingActorFetchRef.current.add(actorId);

    try {
      const res = await axios.post("/rora/main/pullUser", { identifier: String(actorId) });
      const user = res?.data?.fUser || null;
      if (!user) return;

      const nextActor = {
        username: String(user.username || "Unknown"),
        displayName: String(user.name || user.username || "Unknown"),
        avatar: String(user.pfp || user.profilePicture || user.profile_picture || user.avatar || ""),
        actorUserId: Number.isFinite(Number(user.id)) ? Number(user.id) : actorId,
      };

      actorCacheRef.current.set(actorId, nextActor);

      setRows((prev) => prev.map((row) => {
        if (Number(row.actorUserId) !== actorId) return row;
        return {
          ...row,
          username: row.username === "Unknown" ? nextActor.username : row.username,
          displayName: row.displayName === "Unknown" ? nextActor.displayName : row.displayName,
          avatar: row.avatar || nextActor.avatar,
          actorUserId: row.actorUserId || nextActor.actorUserId,
        };
      }));
    } catch {
      // Non-fatal; keep placeholder actor copy.
    } finally {
      pendingActorFetchRef.current.delete(actorId);
    }
  }, []);

  const enrichActorByHandle = useCallback(async (username) => {
    const handleKey = normalizeHandle(username);
    if (!handleKey || handleKey === "unknown") return;
    if (attemptedHandleFetchRef.current.has(handleKey)) return;
    if (pendingHandleFetchRef.current.has(handleKey)) return;

    attemptedHandleFetchRef.current.add(handleKey);
    pendingHandleFetchRef.current.add(handleKey);

    try {
      const res = await axios.post("/rora/main/pullUser", { identifier: handleKey });
      const user = res?.data?.fUser || null;
      if (!user) return;

      const resolvedId = Number(user.id);
      const actorUserId = Number.isFinite(resolvedId) && resolvedId > 0 ? resolvedId : null;
      const nextActor = {
        username: String(user.username || username || "Unknown"),
        displayName: String(user.name || user.username || username || "Unknown"),
        avatar: String(user.pfp || user.profilePicture || user.profile_picture || user.avatar || ""),
        actorUserId,
      };

      if (actorUserId) actorCacheRef.current.set(actorUserId, nextActor);

      setRows((prev) => prev.map((row) => {
        const rowHandle = normalizeHandle(row.username);
        if (rowHandle !== handleKey) return row;
        return {
          ...row,
          username: row.username === "Unknown" ? nextActor.username : row.username,
          displayName: row.displayName === "Unknown" ? nextActor.displayName : row.displayName,
          avatar: row.avatar || nextActor.avatar,
          actorUserId: row.actorUserId || nextActor.actorUserId,
        };
      }));
    } catch {
      // Non-fatal; keep placeholder actor copy.
    } finally {
      pendingHandleFetchRef.current.delete(handleKey);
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
    } else if (!candidate.avatar && candidate.username && candidate.username !== "Unknown") {
      void enrichActorByHandle(candidate.username);
    }
  }, [enrichActor, enrichActorByHandle, isSelf]);

  useEffect(() => {
    for (const row of rows || []) {
      const actorId = Number(row?.actorUserId);
      const username = String(row?.username || "").trim();
      const hasAvatar = String(row?.avatar || "").trim().length > 0;
      const displayName = String(row?.displayName || "").trim().toLowerCase();

      if (!hasAvatar || !displayName || displayName === "unknown") {
        if (Number.isFinite(actorId) && actorId > 0) {
          void enrichActor(actorId);
          continue;
        }
        if (username && username.toLowerCase() !== "unknown") {
          void enrichActorByHandle(username);
        }
      }
    }
  }, [enrichActor, enrichActorByHandle, rows]);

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
