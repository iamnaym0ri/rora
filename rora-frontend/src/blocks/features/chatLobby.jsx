import { useMemo } from "react";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import { SendI } from "../../assets/svg.jsx";
import AestheticTrackerCard from "./aestheticTrackerCard.jsx";
import "../../verse.css";

function describeRoom(room) {
  if (!room) return "";
  if (room.is_private) {
    return room.topic || "Private room for invited members only.";
  }
  return room.topic || "Open room for everyone in this verse.";
}

export default function ChatLobbyBlock({ ui }) {
  const {
    emitIntent,
    routeState,
    verseRooms,
    verseSettings,
  } = useVerse();
  const runtime = useVerseRuntime();

  const verseType = runtime.verseType || (runtime.mode === "predefined" ? "aesthetics" : "");
  const showTrackerWidget =
    runtime.mode !== "self-verse" &&
    String(verseType).toLowerCase() === "aesthetics" &&
    verseSettings?.tracker?.showWidget !== false;

  const rooms = useMemo(
    () => (Array.isArray(verseRooms) ? verseRooms.filter((room) => room?.status !== "archived") : []),
    [verseRooms]
  );

  const activeRoomId = Number(routeState?.activeRoomId || 0) || null;
  const activeRoomKey = routeState?.activeRoomKey || null;

  const openRoom = (room) => {
    emitIntent({
      type: "ENTER_CHAT_ROOM",
      from: "ChatLobbyBlock",
      payload: { room },
    });
  };

  return (
    <div className="v-lobby">
      <div className="v-lobby-head">
        <div>
          <div className="v-lobby-title">{ui?.title || "Rooms"}</div>
          <div className="v-lobby-sub">
            {ui?.subtitle || "Step into the active rooms in this verse or move into private messages."}
          </div>
        </div>
      </div>

      <div className="v-lobby-list">
        {rooms.map((room) => {
          const isActive =
            (activeRoomId != null && Number(room?.id) === activeRoomId) ||
            (activeRoomKey && String(room?.name || "") === String(activeRoomKey || ""));
          return (
            <div key={room.id || room.name} className={`v-lobby-roomRow ${isActive ? "is-active" : ""}`}>
              <button type="button" className="v-lobby-roomMain" onClick={() => openRoom(room)}>
                <div className="v-lobby-roomTop">
                  <span className="v-lobby-roomName">
                    {room?.name || "room"}
                  </span>
                  <span className="v-lobby-roomKey">{room?.is_private ? "private" : "public"}</span>
                </div>
                <div className="v-lobby-roomDesc">{describeRoom(room)}</div>
              </button>
            </div>
          );
        })}

        <div className={`v-lobby-roomRow ${routeState?.chatMode === "dm" ? "is-active" : ""}`}>
          <button
            type="button"
            className="v-lobby-roomMain"
            onClick={() => emitIntent({ type: "OPEN_PRIVATE_MESSAGES", from: "ChatLobbyBlock" })}
          >
            <div className="v-lobby-roomTop">
              <span className="v-lobby-roomName-pr">
                Private Messages
                <SendI size={17} />
              </span>
              <span className="v-lobby-roomKey">messages</span>
            </div>
            <div className="v-lobby-roomDesc">Direct conversations and group threads.</div>
          </button>
        </div>

        {rooms.length === 0 ? (
          <div className="v-lobby-empty">No rooms are available yet.</div>
        ) : null}
      </div>

      {showTrackerWidget ? (
        <div className="v-lobby-trackerSlot">
          <div className="v-lobby-trackerSlot-title">Aesthetic Tracker</div>
          <AestheticTrackerCard variant="discover" />
        </div>
      ) : null}
    </div>
  );
}
