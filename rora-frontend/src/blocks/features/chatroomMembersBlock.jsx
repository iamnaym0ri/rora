import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse, useVerseBehavior, useVerseRuntime } from "../../verseContext.js";
import CardContain from "../../MainComponents/CardContain.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import "../../verse.css";

export default function ChatRoomMembersBlock({ data, behavior, ui }) {
  const { emitIntent, verseRooms } = useVerse();
  const runtime = useVerseRuntime();
  const chatPresencePolicy = useVerseBehavior("chat.presence");

  const verseType = behavior?.verseType || data?.verseType || runtime.verseType;
  const verseId = runtime.verseId;
  const accessibleRooms = useMemo(() => (
    Array.isArray(verseRooms)
      ? verseRooms.filter((entry) => entry && entry.status !== "archived")
      : []
  ), [verseRooms]);
  const requestedRoomId = Number(behavior?.room_id ?? data?.room_id ?? data?.room?.id);
  const requestedChannelKey = String(
    behavior?.channelKey ||
    data?.channelKey ||
    data?.room?.name ||
    ""
  ).trim();
  const room = useMemo(() => {
    if (data?.room) return data.room;
    if (Number.isFinite(requestedRoomId)) {
      return accessibleRooms.find((entry) => Number(entry?.id) === requestedRoomId) || null;
    }
    if (requestedChannelKey) {
      const requestedKey = requestedChannelKey.toLowerCase();
      const match = accessibleRooms.find((entry) => String(entry?.name || "").trim().toLowerCase() === requestedKey);
      if (match) return match;
    }
    if (runtime.mode === "self-verse" && accessibleRooms.length > 0) return accessibleRooms[0];
    return null;
  }, [accessibleRooms, data?.room, requestedChannelKey, requestedRoomId, runtime.mode]);
  const presenceKey = String(room?.name || requestedChannelKey || "").trim();
  const roomId = Number.isFinite(Number(room?.id)) ? Number(room.id) : null;
  const requestedChannelId = Number(behavior?.channel_id ?? data?.channel_id ?? data?.channel?.id);
  const channelId = Number.isFinite(requestedChannelId) && requestedChannelId > 0
    ? requestedChannelId
    : null;
  const pollMs = behavior?.pollMs ?? chatPresencePolicy?.pollMs ?? 3000;
  const heartbeatMs = behavior?.heartbeatMs ?? chatPresencePolicy?.heartbeatMs ?? 20000;
  const windowSec = behavior?.windowSec ?? 60;
  const limit = behavior?.limit ?? 80;

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  const openProfile = (subAccId) => {
    emitIntent({
      type: "OPEN_USER_OVERLAY",
      from: "ChatRoomMembersBlock",
      payload: { subAccId, verseType },
    });
  };

  const canRun = !!verseType && !!presenceKey;

  useEffect(() => {
    if (!canRun) return undefined;

    let alive = true;

    const beat = async () => {
      try {
        if (!alive || document.visibilityState !== "visible") return;
        await axios.post("/verses/chat/presence/heartbeat", {
          verseType,
          verseId,
          channelKey: presenceKey,
          room_id: roomId || undefined,
          channel_id: channelId || undefined,
        });
      } catch {
        // Presence is best-effort.
      }
    };

    void beat();
    const timer = setInterval(() => void beat(), heartbeatMs);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [canRun, channelId, heartbeatMs, presenceKey, roomId, verseId, verseType]);

  useEffect(() => {
    if (!canRun) return undefined;

    let alive = true;

    const fetchActive = async () => {
      try {
        if (!alive || document.visibilityState !== "visible") return;
        setLoading(true);
        const res = await axios.get("/verses/chat/active", {
          params: {
            verseType,
            verseId,
            channelKey: presenceKey,
            room_id: roomId || undefined,
            channel_id: channelId || undefined,
            windowSec,
            limit,
          },
        });
        if (!alive) return;
        setUsers(Array.isArray(res.data?.users) ? res.data.users : []);
      } catch {
        if (alive) setUsers([]);
      } finally {
        if (alive) setLoading(false);
      }
    };

    void fetchActive();
    const timer = setInterval(() => void fetchActive(), pollMs);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [canRun, channelId, limit, pollMs, presenceKey, roomId, verseId, verseType, windowSec]);

  const title = ui?.title || "Active";
  const subtitle = ui?.subtitle || `#${room?.name || presenceKey || "room"}`;

  return (
    <div className="v-roomMembers">
      <div className="v-roomMembers-head">
        <div className="v-roomMembers-title">{title}</div>
        <div className="v-roomMembers-sub">{subtitle}</div>
      </div>

      <div className="v-roomMembers-list">
        {loading && !users.length ? <LoadingState compact /> : null}
        {!loading && !users.length ? <div className="v-roomMembers-hint">No one active right now.</div> : null}

        {users.map((user) => {
          const profiledata = user.profiledata || {};
          const username = profiledata.username || "user";
          const name = profiledata.name || username;
          return (
            <button
              key={user.id}
              type="button"
              className="v-roomMembers-row"
              onClick={() => openProfile(user.id)}
            >
              <CardContain dataType="image" dimensions="3.5rem" shape="circle" upData={true} content={profiledata.pfp} />
              <div className="v-roomMembers-meta">
                <div className="v-roomMembers-name">{name}</div>
                <div className="v-roomMembers-handle">@{username}</div>
              </div>
              <div className="v-roomMembers-dot" title="Active" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
