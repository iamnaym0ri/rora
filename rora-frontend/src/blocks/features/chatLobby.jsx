import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import { XI } from "../../assets/svg.jsx";
import "../../verse.css";

export default function ChatLobbyBlock({ data, ui }) {
  const { emitIntent, verseName, routeState, userSubAccount } = useVerse();

  // joined rooms live in acc_settings.chatrooms (jsonb)
  const joined = userSubAccount?.acc_settings?.chatrooms || [];

  const globalRoom = useMemo(
    () => ({
      key: `${verseName || "verse"}-global`,
      label: "Global",
      desc: "Everyone in this verse.",
    }),
    [verseName]
  );

  const rooms = useMemo(() => {
    const seedMeta = {
      "soft-grunge": { label: "Soft", desc: "Muted + gentle edge." },
      "industrial": { label: "Industrial", desc: "Steel, ash, black denim." },
      "underground": { label: "Underground", desc: "Night lights + chaos." },
      "scene": { label: "Scene", desc: "Loud, colorful, internet-era." },
      "pink": { label: "Pink", desc: "Cute, soft, dreamy." },
    };

    const joinedRooms = joined.map((k) => ({
      key: k,
      label: seedMeta[k]?.label || k,
      desc: seedMeta[k]?.desc || "A room you joined.",
    }));

    return [globalRoom, ...joinedRooms];
  }, [joined, globalRoom]);

  const activeRoom = routeState?.activeRoomKey || globalRoom.key;

  const handleIntent = (type, payload = {}) =>
    emitIntent({ type, from: "ChatLobbyBlock", payload });

  return (
    <div className="v-lobby">
      <div className="v-lobby-head">
        <div>
          <div className="v-lobby-title">{ui?.title || "Rooms"}</div>
          <div className="v-lobby-sub">{ui?.subtitle || "Pick a room → enter"}</div>
        </div>

        <button
          type="button"
          className="v-lobby-discover"
          onClick={() => handleIntent("OPEN_DISCOVER_ROOMS")}
        >
          Discover
        </button>
      </div>

      <div className="v-lobby-list">
        {rooms.map((r) => {
          const isGlobal = r.key === globalRoom.key;
          const isActive = activeRoom === r.key;

          return (
            <div
              key={r.key}
              className={`v-lobby-roomRow ${isActive ? "is-active" : ""}`}
            >
              <button
                type="button"
                className="v-lobby-roomMain"
                onClick={() => handleIntent("OPEN_ROOM_GATE", { room: r })}
              >
                <div className="v-lobby-roomTop">
                  <span className="v-lobby-roomName">{r.label}</span>
                  <span className="v-lobby-roomKey">{r.key}</span>
                </div>
                <div className="v-lobby-roomDesc">{r.desc}</div>
              </button>

              {!isGlobal && (
                <button
                  type="button"
                  className="v-lobby-roomRemove"
                  onClick={() => handleIntent("REMOVE_JOINED_ROOM", { roomKey: r.key })}
                  aria-label={`Remove ${r.label}`}
                  title="Remove room"
                >
                  <XI />
                </button>
              )}
            </div>
          );
        })}

        {rooms.length === 0 && (
          <div className="muted" style={{ padding: "10px" }}>
            No rooms configured.
          </div>
        )}
      </div>
    </div>
  );
}
