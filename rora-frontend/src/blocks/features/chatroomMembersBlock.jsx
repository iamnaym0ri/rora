import { useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function ChatRoomMembersBlock({ data, behavior, ui }) {
  const { emitIntent, userSubAccount, verseName } = useVerse();

  const verseType = behavior?.verseType || data?.verseType || userSubAccount?.versetype || verseName;
  const channelKey = behavior?.channelKey || data?.channelKey;
  const pollMs = behavior?.pollMs ?? 3000;
  const heartbeatMs = behavior?.heartbeatMs ?? 20000;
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

  const canRun = !!verseType && !!channelKey;

  // Heartbeat
  useEffect(() => {
    if (!canRun) return;

    let alive = true;

    const beat = async () => {
      try {
        if (!alive) return;
        // avoid spamming when tab hidden
        if (document.visibilityState !== "visible") return;

        await axios.post("/verses/chat/presence/heartbeat", { verseType, channelKey });
      } catch (e) {
        // keep quiet; presence is best-effort
      }
    };

    beat(); // immediate beat on enter
    const t = setInterval(beat, heartbeatMs);

    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [canRun, verseType, channelKey, heartbeatMs]);

  // Poll active users
  useEffect(() => {
    if (!canRun) return;

    let alive = true;

    const fetchActive = async () => {
      try {
        if (!alive) return;
        if (document.visibilityState !== "visible") return;

        setLoading(true);
        const res = await axios.get("/verses/chat/active", {
          params: { verseType, channelKey, windowSec, limit },
        });

        const rows = Array.isArray(res.data?.users) ? res.data.users : [];
        if (alive) setUsers(rows);
      } catch (e) {
        if (alive) setUsers([]);
      } finally {
        if (alive) setLoading(false);
      }
    };

    fetchActive();
    const t = setInterval(fetchActive, pollMs);

    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [canRun, verseType, channelKey, windowSec, limit, pollMs]);

  const title = ui?.title || "Active";
  const subtitle = ui?.subtitle || `#${channelKey || "room"}`;

  return (
    <div className="v-roomMembers">
      <div className="v-roomMembers-head">
        <div className="v-roomMembers-title">{title}</div>
        <div className="v-roomMembers-sub">{subtitle}</div>
      </div>

      <div className="v-roomMembers-list">
        {loading && !users.length ? <div className="v-roomMembers-hint">Loading…</div> : null}
        {!loading && !users.length ? <div className="v-roomMembers-hint">No one active.</div> : null}

        {users.map((u) => {
          const pd = u.profiledata || {};
          const username = pd.username || "user";
          const name = pd.name || username;
          const pfp = pd.pfp;

          return (
            <button
              key={u.id}
              type="button"
              className="v-roomMembers-row"
              onClick={() => openProfile(u.id)}
            >
              <div className="v-roomMembers-avatar">
                {pfp ? <img src={pfp} alt="" /> : <div className="v-roomMembers-avatarFallback">{name[0]}</div>}
              </div>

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
