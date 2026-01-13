import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import { XI } from "../../assets/svg.jsx";
import "../../verse.css";

export default function ChatLobbyBlock({ data, ui }) {
  const { emitIntent, verseName, routeState, userSubAccount } = useVerse();

  const joined = userSubAccount?.acc_settings?.chatrooms || [];

  const lobbyConstants = useMemo(() => {
    const v = verseName || "verse";
    return {
       privateMessages: {
        key: "__pm__", // special key, not a real chatroom
        label: "Private Messages",
        desc: null,
        kind: "pm",
      },  
      globalRoom: {
        key: `${v}-global`,
        label: "Global",
        desc: "Everyone in this verse.",
        kind: "room",
      },
    };
  }, [verseName]);

  const rooms = useMemo(() => {
    const seedMeta = {
      grunge: { label: "Grunge Aesthetic Room", desc: "Raw layers, worn textures, band tees, thrifted edge." },
      y2k: { label: "Y2K Aesthetic Room", desc: "Chrome pop, cyber-glam, low-rise nostalgia, loud accessories." },
      softgirl: { label: "Soft Girl Aesthetic Room", desc: "Pastels, cozy minimal makeup, cute silhouettes, gentle vibe." },
      scene: { label: "Scene Aesthetic Room", desc: "Neon chaos, heavy eyeliner, streaked hair, internet-era energy." },
      pink: { label: "Pink Aesthetic Room", desc: "Sweet, dreamy, playful—bows, blush tones, glossy charm." },
      goth: { label: "Goth Aesthetic Room", desc: "Dark romantic, lace + leather, cathedral energy, midnight mood." },
    };

    const joinedRooms = joined
      .filter((k) => k && k !== lobbyConstants.globalRoom.key) 
      .map((k) => ({
        key: k,
        label: seedMeta[k]?.label || k,
        desc: seedMeta[k]?.desc || "A room you joined.",
        kind: "room",
      }));

    return [lobbyConstants.globalRoom, lobbyConstants.privateMessages, ...joinedRooms];
  }, [joined, lobbyConstants]);

  const activeKey = routeState?.activeRoomKey || lobbyConstants.globalRoom.key;

  const intent = (type, payload = {}) =>
    emitIntent({ type, from: "ChatLobbyBlock", payload });

  const onSelect = (r) => {
    if (r.kind === "pm") return intent("OPEN_PRIVATE_MESSAGES");
    return intent("OPEN_ROOM_GATE", { room: r });
  };

  return (
    <div className="v-lobby">
      <div className="v-lobby-head">
        <div>
          <div className="v-lobby-title">{ui?.title || "Aesthetic ChatRooms"}</div>
          <div className="v-lobby-sub">{ui?.subtitle || "Pick a room → enter"}</div>
        </div>

        <button
          type="button"
          className="v-lobby-discover"
          onClick={() => intent("OPEN_DISCOVER_ROOMS")}
        >
          Discover
        </button>
      </div>

      <div className="v-lobby-list">
        {rooms.map((r) => {
          const isGlobal = r.key === lobbyConstants.globalRoom.key;
          const isPM = r.key === lobbyConstants.privateMessages.key;
          const isActive = activeKey === r.key;

          return (
            <div
              key={r.key}
              className={`v-lobby-roomRow ${isActive ? "is-active" : ""}`}
            >
              <button
                type="button"
                className="v-lobby-roomMain"
                onClick={() => onSelect(r)}
              >
                <div className="v-lobby-roomTop">
                  <span className="v-lobby-roomName">{r.label}</span>
                  <span className="v-lobby-roomKey">{r.key === "__pm__" ? "messages" : r.key}</span>
                </div>
                {r.desc && <div className="v-lobby-roomDesc">{r.desc}</div>}
              </button>

              {/* only joined rooms can be removed */}
              {!isGlobal && !isPM && (
                <button
                  type="button"
                  className="v-lobby-roomRemove"
                  onClick={() => intent("REMOVE_JOINED_ROOM", { roomKey: r.key })}
                  aria-label={`Remove ${r.label}`}
                  title="Remove room"
                >
                  <XI size={15} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
