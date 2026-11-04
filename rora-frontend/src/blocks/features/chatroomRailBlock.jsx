import { roomCreationAllowed } from "../../verses/roomCreationCapability.js";
// PHASE 11UX v2 — Channel Hub: chatroom rail.
// Vertical glyph-per-room strip on the far left. Active room read from
// routeState; click emits ENTER_CHAT_ROOM. Adds:
//
//   - `+ new chatroom` dashed slot (owner-only)               — P1-14
//   - `SVC ●` support-state dot at the foot (recipe contract  — P0a-10)
//   - Iron-red lock glyph on private/locked rooms            — P1-21
//
// Owner-create remains an intent. Backend wiring lands with the channel
// CRUD endpoints (Cluster B); the surface ships today so the contract
// is visible.
import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

function pickGlyph(room) {
  const glyph = room?.glyph;
  if (typeof glyph === "string" && glyph.trim().length) return glyph.trim().slice(0, 1).toUpperCase();
  const name = room?.name || room?.slug;
  if (!name) return "R";
  return String(name).trim().slice(0, 1).toUpperCase();
}

export default function ChatroomRailBlock({ data, ui }) {
  const { emitIntent, routeState, verseRooms, currentUserRole, rawPayload, verseManifest, recipeState } = useVerse();
  const isOwner = String(currentUserRole || "").toLowerCase() === "owner";

  const canCreateRooms = isOwner && roomCreationAllowed(rawPayload?.verse?.capabilities, recipeState?.capabilities);

  const rooms = useMemo(() => {
    const live = Array.isArray(verseRooms)
      ? verseRooms.filter((r) => r && r.status !== "archived")
      : [];
    if (live.length) return live;
    return Array.isArray(data?.chatRooms) ? data.chatRooms : [];
  }, [verseRooms, data?.chatRooms]);

  // PHASE 11UX Phase 3 — Room-level unread rollup. A room is "unread"
  // when any of its live channels is unread. Channels with no live id
  // are starter-fallback rows and can't carry unread state.
  const unreadRoomIds = useMemo(() => {
    const reads = Array.isArray(recipeState?.reads) ? recipeState.reads : [];
    const latest = Array.isArray(recipeState?.latest_message_at) ? recipeState.latest_message_at : [];
    const readBy = new Map();
    for (const r of reads) readBy.set(Number(r.channel_id), r.last_read_at);
    const unreadChannelIds = new Set();
    for (const l of latest) {
      const cid = Number(l.channel_id);
      const last = l.last_msg_at;
      if (!last) continue;
      const readAt = readBy.get(cid);
      if (!readAt || new Date(last).getTime() > new Date(readAt).getTime()) {
        unreadChannelIds.add(cid);
      }
    }
    const out = new Set();
    for (const room of (Array.isArray(verseRooms) ? verseRooms : [])) {
      const channels = Array.isArray(room?.channels) ? room.channels : [];
      if (channels.some((c) => c && c.id != null && unreadChannelIds.has(Number(c.id)))) {
        out.add(Number(room.id));
      }
    }
    return out;
  }, [recipeState?.reads, recipeState?.latest_message_at, verseRooms]);

  const activeRoomKey = routeState?.activeRoomKey || null;
  const activeRoomId  = Number(routeState?.activeRoomId || 0) || null;

  const supportState = useMemo(() => {
    const runtime = rawPayload?.verse?.supportState
      || verseManifest?.runtime?.supportState
      || { chat: "ok", presence: "ok" };
    return runtime;
  }, [rawPayload?.verse?.supportState, verseManifest?.runtime?.supportState]);
  const supportDotClass = (() => {
    const chat = String(supportState?.chat || "ok").toLowerCase();
    if (chat === "ok")           return "is-ok";
    if (chat === "degraded")     return "is-degraded";
    if (chat === "down")         return "is-down";
    return "is-ok";
  })();
  const supportDotTitle = (() => {
    const chat = String(supportState?.chat || "ok").toLowerCase();
    if (chat === "ok")           return "Service: healthy";
    if (chat === "degraded")     return "Service: catching up";
    if (chat === "down")         return "Service: temporarily unavailable";
    return "Service: healthy";
  })();

  const openRoom = (room) => {
    emitIntent({
      type: "ENTER_CHAT_ROOM",
      from: "ChatroomRailBlock",
      payload: { room },
    });
  };

  const openCreateChatroom = () => {
    if (!canCreateRooms) return;
    emitIntent({
      type: "OPEN_CHATROOM_CREATE_SHEET",
      from: "ChatroomRailBlock",
      payload: {},
    });
  };

  return (
    <div className="v-chatroom-rail" aria-label={ui?.title || "Rooms"} data-role="chatroom-rail">
      <div className="v-chatroom-rail-rooms">
        {rooms.map((room) => {
          const id = room?.id ?? room?.slug ?? room?.name;
          const name = room?.name || room?.slug || "room";
          const glyph = pickGlyph(room);
          const isActive =
            (activeRoomId != null && Number(room?.id) === activeRoomId) ||
            (activeRoomKey && String(name) === String(activeRoomKey));
          const locked = room?.isPrivate === true
            || room?.is_private === true
            || (room?.rolePolicy && room.rolePolicy !== "public");
          const hasUnread = !isActive && room?.id != null && unreadRoomIds.has(Number(room.id));
          return (
            <button
              key={id}
              type="button"
              className={`v-chatroom-rail-item ${isActive ? "is-active" : ""} ${locked ? "is-locked" : ""} ${hasUnread ? "has-unread" : ""}`}
              onClick={() => openRoom(room)}
              title={locked ? `${name} (private)` : name}
              data-role="chatroom-rail-item"
              data-unread={hasUnread ? "true" : "false"}
            >
              <span className="v-chatroom-rail-glyph">{glyph}</span>
              {locked && (
                <span className="v-chatroom-rail-lock" aria-hidden="true" />
              )}
              {hasUnread && (
                <span className="v-chatroom-rail-unread-dot" aria-label="unread" />
              )}
            </button>
          );
        })}

        {canCreateRooms && (
          <button
            type="button"
            className="v-chatroom-rail-add"
            data-role="chatroom-rail-add"
            onClick={openCreateChatroom}
            title="New chatroom"
            aria-label="New chatroom"
          >
            +
          </button>
        )}
      </div>

      <div className="v-chatroom-rail-foot">
        <span
          className={`v-chatroom-rail-svc ${supportDotClass}`}
          data-role="support-state-dot"
          data-state={supportState?.chat || "ok"}
          title={supportDotTitle}
          aria-label={supportDotTitle}
        />
      </div>
    </div>
  );
}
