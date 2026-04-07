import DmThreadsBlock from "../dmThreadBlock.jsx";
import ChatBlock from "../chatBlock.jsx";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

export default function AestheticTabletMessagesBlock() {
  const { routeState, userSubAccount, verseName, verseRooms } = useVerse();

  const verseType = userSubAccount?.versetype || verseName || "aesthetics";
  const activeDmThreadId = routeState?.activeDmThreadId || null;
  const activeTitle = routeState?.activeDmThreadLabel || null;
  const activeRoomId = routeState?.activeRoomId || null;
  const activeRoomKey = routeState?.activeRoomKey || "__pm__";
  const activeRoomLabel = routeState?.activeRoomLabel || "Global chat";
  const activeRoom =
    routeState?.activeRoom ||
    (Array.isArray(verseRooms)
      ? verseRooms.find((room) => Number(room?.id) === Number(activeRoomId) || String(room?.name || "") === String(activeRoomKey || ""))
      : null);
  const roomOpen = (!!activeRoomId || (!!activeRoomKey && activeRoomKey !== "__pm__")) && !activeDmThreadId;
  const detailOpen = !!activeDmThreadId || roomOpen;

  return (
    <section className={`aest-tablet-section aest-tablet-section--messages${detailOpen ? " is-detailOpen" : ""}`}>
      <div className={`aest-tablet-messages${detailOpen ? " is-detailOpen" : ""}`}>
        {activeDmThreadId ? (
          <ChatBlock
            data={{ kind: "dm", threadId: activeDmThreadId, verseType }}
            ui={{
              title: activeTitle,
              showBack: true,
              backIntent: "dm",
              enableGroupMenu: true,
            }}
            behavior={{
              kind: "dm",
              threadId: activeDmThreadId,
              autoFetch: true,
              verseType,
              markReadOnOpen: true,
            }}
          />
        ) : roomOpen ? (
          <ChatBlock
            data={{ kind: "room", room: activeRoom, room_id: activeRoomId, channelKey: activeRoomKey, verseType }}
            ui={{
              title: activeRoomLabel || activeRoom?.name || "Room",
              showBack: true,
              backIntent: "room",
            }}
            behavior={{
              kind: "room",
              room_id: activeRoomId,
              channelKey: activeRoomKey,
              verseType,
              autoFetch: true,
              pollMs: 2500,
              heartbeatMs: 20000,
            }}
          />
        ) : (
          <DmThreadsBlock
            data={{ verseType }}
            ui={{ title: "Messages", subtitle: "Select a chat", hideCloseButton: true }}
          />
        )}
      </div>
    </section>
  );
}
