import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse, useVerseBehavior, useVerseRuntime } from "../../verseContext.js";
import CardContain from "../../MainComponents/CardContain.jsx";
import LoadingState from "../../components/LoadingState.jsx";
import { subscribeToVersePresence } from "../../main/lib/roraRealtimeAdapter.js";
import "../../verse.css";

export default function ChatRoomMembersBlock({ data, behavior, ui }) {
  const { emitIntent, verseRooms } = useVerse();
  const runtime = useVerseRuntime();
  const chatPresencePolicy = useVerseBehavior("chat.presence");

  const verseType = runtime.verseType || behavior?.verseType || data?.verseType;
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

    // Realtime first, polling as the floor.
    //
    // This polled /verses/chat/active every 3 seconds per open room, which is a
    // request every 3s per viewer whether or not anyone came or went. Presence
    // rows are written by a heartbeat, so a room-scoped gateway doorbell tells
    // us when the authoritative active set may have changed.
    //
    // The interval is NOT removed, only slowed to a heartbeat of its own once
    // realtime is live. Presence has a decay dimension polling handles for free:
    // a member who closes the tab stops heartbeating but emits no row change, so
    // nothing would ever tell us they went idle. A slow sweep expires them.
    //
    // If realtime never subscribes, the fast poll stays exactly as it was, so
    // the worst case is today's behaviour rather than a silently frozen list.
    let realtimeLive = false;
    let timer = setInterval(() => void fetchActive(), pollMs);
    const retune = (ms) => {
      clearInterval(timer);
      timer = setInterval(() => void fetchActive(), ms);
    };

    let subscription = null;
    let debounce = null;
    const onPresenceChange = () => {
      // SUBSCRIBED IS NOT PROOF OF DELIVERY — stand the poll down on the first
      // event that actually ARRIVES, never on subscription status.
      //
      // Keyed on delivery, this stays self-correcting: a successful subscription
      // status alone never changes the polling floor.
      if (!realtimeLive) {
        realtimeLive = true;
        retune(Math.max(pollMs * 10, 30000));
      }
      // A room filling up emits a row per arrival. Coalesce, or a busy room
      // trades one poll every 3s for twenty fetches in one second.
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => void fetchActive(), 250);
    };

    const numericVerseId = Number(verseId);
    const canSubscribe = Number.isFinite(numericVerseId)
      && numericVerseId > 0
      && (channelId || roomId);
    if (canSubscribe) {
      subscription = subscribeToVersePresence({
        verseId: numericVerseId,
        roomId,
        channelId,
        onChange: onPresenceChange,
        onStatus: (status) => {
          // Never speeds up on SUBSCRIBED — see onPresenceChange. It only ever
          // slows back down when delivery has stopped.
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            if (realtimeLive) {
              realtimeLive = false;
              retune(pollMs);
            }
          }
        },
      });
    }

    return () => {
      alive = false;
      clearInterval(timer);
      if (debounce) clearTimeout(debounce);
      try { subscription?.unsubscribe?.(); } catch { /* already gone */ }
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
