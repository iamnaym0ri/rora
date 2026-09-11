import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

export default function RoomRulesOverlay({ room }) {
  const { emitIntent } = useVerse();

  const intent = (type, payload = {}) =>
    emitIntent({ type, from: "RoomRulesOverlay", payload });

  if (!room?.key) return null;

  return (
    <div className="v-roomGate">
      <div className="v-roomGate-top">
        <div className="v-roomGate-title">Enter {room.label}</div>
        <div className="v-roomGate-sub">{room.key}</div>
      </div>

      <div className="v-roomGate-body">
        <div className="v-roomGate-rule">• Be respectful</div>
        <div className="v-roomGate-rule">• No NSFW</div>
        <div className="v-roomGate-rule">• No spam / harassment</div>
        <div className="v-roomGate-rule">• Keep it on-theme</div>
      </div>

      <div className="v-roomGate-actions">
        <button type="button" className="v-roomGate-cancel" onClick={() => intent("CLOSE_OVERLAY")}>
          Cancel
        </button>
        <button
          type="button"
          className="v-roomGate-enter"
          onClick={() => intent("ENTER_CHAT_ROOM", { channelKey: room.key, label: room.label, verseType: room.verseType })}
        >
          I Understand
        </button>
      </div>
    </div>
  );
}
