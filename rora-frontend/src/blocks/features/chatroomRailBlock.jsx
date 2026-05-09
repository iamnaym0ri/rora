// PHASE 11UX — Channel Hub: chatroom rail (vertical strip of chatrooms).
// Renders a compact glyph-per-room list. Active room is read from
// routeState.activeRoomKey/activeRoomId; click emits ENTER_CHAT_ROOM.
// V1 scope: visual + room switching only. Unread badges and
// notification dots arrive in a follow-up pass.
import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function ChatroomRailBlock({ data, ui }) {
  const { emitIntent, routeState, verseRooms } = useVerse();

  const rooms = useMemo(() => {
    const live = Array.isArray(verseRooms)
      ? verseRooms.filter((r) => r && r.status !== "archived")
      : [];
    if (live.length) return live;
    return Array.isArray(data?.chatRooms) ? data.chatRooms : [];
  }, [verseRooms, data?.chatRooms]);

  const activeRoomKey = routeState?.activeRoomKey || null;
  const activeRoomId  = Number(routeState?.activeRoomId || 0) || null;

  const openRoom = (room) => {
    emitIntent({
      type: "ENTER_CHAT_ROOM",
      from: "ChatroomRailBlock",
      payload: { room },
    });
  };

  return (
    <div className="v-chatroom-rail" aria-label={ui?.title || "Rooms"}>
      {rooms.map((room) => {
        const id   = room?.id ?? room?.slug ?? room?.name;
        const name = room?.name || room?.slug || "room";
        const glyph = room?.glyph || String(name).slice(0, 1).toUpperCase();
        const accent = room?.accent || "var(--verse-accent, #7c5cff)";
        const isActive =
          (activeRoomId != null && Number(room?.id) === activeRoomId) ||
          (activeRoomKey && String(name) === String(activeRoomKey));
        return (
          <button
            key={id}
            type="button"
            className={`v-chatroom-rail-item ${isActive ? "is-active" : ""}`}
            onClick={() => openRoom(room)}
            title={name}
            style={{ "--rail-accent": accent }}
          >
            <span className="v-chatroom-rail-glyph">{glyph}</span>
          </button>
        );
      })}
    </div>
  );
}
