import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import { SendI } from "../../assets/svg.jsx";
import AestheticTrackerCard from "./aestheticTrackerCard.jsx";
import "../../verse.css";

function readTracker(userSubAccount) {
  const acc = userSubAccount?.acc_settings || {};
  return acc.aesthetic_tracker || acc.aestheticTracker || null;
}

function identityLabel(snapshot) {
  const identity = snapshot?.identity || null;
  if (!identity) return "Forming";
  if (Array.isArray(identity.blend) && identity.blend.length > 1) {
    return identity.blend.slice(0, 2).map((x) => x.label || x.id).join(" + ");
  }
  return identity.label || identity.primaryAestheticId || "Forming";
}

function resolveDisplayName(userSubAccount) {
  const pd = userSubAccount?.profiledata || userSubAccount?.profileData || {};
  return (
    pd?.name ||
    userSubAccount?.name ||
    pd?.username ||
    userSubAccount?.username ||
    "Your"
  );
}

export default function ChatLobbyBlock({ ui }) {
  const { emitIntent, verseName, routeState, userSubAccount, verseSettings } = useVerse();
  const tracker = readTracker(userSubAccount);
  const displayName = resolveDisplayName(userSubAccount);
  const showTrackerWidget = verseSettings?.tracker?.showWidget !== false;

  const lobbyConstants = useMemo(() => {
    const v = verseName || "verse";
    const identity = identityLabel(tracker);
    const trackerReady = tracker?.status === "ready";
    return {
      privateMessages: {
        key: "__pm__",
        label: "Private Messages",
        desc: null,
        kind: "pm",
      },
      globalRoom: {
        key: `${v}-global`,
        label: trackerReady ? `Global • ${identity}` : "Global • Forming",
        desc: trackerReady
          ? "Chat stream is filtered by your tracker assignment."
          : "Chat stream is in fallback mode while your tracker forms.",
        kind: "room",
      },
    };
  }, [tracker, verseName]);

  const rooms = useMemo(
    () => [lobbyConstants.globalRoom, lobbyConstants.privateMessages],
    [lobbyConstants]
  );

  const activeKey = routeState?.activeRoomKey || lobbyConstants.globalRoom.key;

  const intent = (type, payload = {}) => emitIntent({ type, from: "ChatLobbyBlock", payload });

  const onSelect = (room) => {
    if (room.kind === "pm") return intent("OPEN_PRIVATE_MESSAGES");
    return intent("OPEN_ROOM_GATE", { room });
  };

  return (
    <div className="v-lobby">
      <div className="v-lobby-head">
        <div>
          <div className="v-lobby-title">{ui?.title || "Global Chat"}</div>
          <div className="v-lobby-sub">
            {ui?.subtitle || "Your global stream follows your Aesthetic Tracker assignment."}
          </div>
        </div>
      </div>

      <div className="v-lobby-list">
        {rooms.map((room) => {
          const isActive = activeKey === room.key;
          return (
            <div key={room.key} className={`v-lobby-roomRow ${isActive ? "is-active" : ""}`}>
              <button type="button" className="v-lobby-roomMain" onClick={() => onSelect(room)}>
                <div className="v-lobby-roomTop">
                  <span className={`${room.label === "Private Messages" ? "v-lobby-roomName-pr" : "v-lobby-roomName"}`}>
                    {room.label}{room.label === "Private Messages" ? <SendI size={17} /> : ""}
                  </span>
                  <span className="v-lobby-roomKey">{room.key === "__pm__" ? "messages" : room.key}</span>
                </div>
                {room.desc ? <div className="v-lobby-roomDesc">{room.desc}</div> : null}
              </button>
            </div>
          );
        })}
      </div>

      {showTrackerWidget ? (
        <div className="v-lobby-trackerSlot">
          <div className="v-lobby-trackerSlot-title">{displayName}'s<br />Aesthetic Tracker</div>
          <AestheticTrackerCard variant="discover" />
        </div>
      ) : null}
    </div>
  );
}
