import { useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import { XI } from "../../assets/svg.jsx";
import "../../verse.css";

export default function DiscoverRoomsBlock({ data, ui }) {
  const { emitIntent, userSubAccount } = useVerse();

  const joined = userSubAccount?.acc_settings?.chatrooms || [];

const available = useMemo(
  () =>
    data?.availableRooms || [
      { key: "grunge", label: "Grunge Aesthetic Chatroom", desc: "Raw layers, worn textures, thrifted edge." },
      { key: "y2k", label: "The Y2K Aesthetic Chatroom", desc: "Chrome pop, cyber-glam, nostalgic overload." },
      { key: "softgirl", label: "The Soft Girl Aesthetic Chatroom", desc: "Pastels, cozy fits, gentle vibe." },
      { key: "scene", label: "The Scene Aesthetic Chatroom", desc: "Neon chaos, heavy eyeliner, internet-era energy." },
      { key: "pink", label: "The Pink Aesthetic Chatroom", desc: "Sweet, dreamy, playful—bows + blush tones." },
      { key: "goth", label: "The Goth Aesthetic Chatroom", desc: "Dark romantic, lace + leather, midnight mood." },
    ],
  [data]
);

  const [picked, setPicked] = useState(() => {
    // preselect already joined (optional)
    return new Set(joined);
  });

  const toggle = (k) => {
    setPicked((prev) => {
      const n = new Set(prev);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  };

  const handleIntent = (type, payload = {}) => emitIntent({ type, from: "DiscoverRoomsBlock", payload });

  const onSave = () => {
    handleIntent("SAVE_JOINED_ROOMS", { rooms: Array.from(picked) });
  };

  return (
    <div className="v-discoverRooms">
      <div className="v-discoverRooms-head">
        <div>
          <div className="v-discoverRooms-title">{ui?.title || "Discover Rooms"}</div>
          <div className="v-discoverRooms-sub">{ui?.subtitle || "Select rooms to add"}</div>
        </div>

        <button type="button" className="v-discoverRooms-close" onClick={() => handleIntent("CLOSE_DISCOVER_ROOMS")}>
          <XI size={20} />
        </button>
      </div>

      <div className="v-discoverRooms-grid">
        {available.map((r) => {
          const isOn = picked.has(r.key);
          return (
            <button
              key={r.key}
              type="button"
              className={`v-roomCard ${isOn ? "is-on" : ""}`}
              onClick={() => toggle(r.key)}
            >
              <div className="v-roomCard-top">
                <span className="v-roomCard-name">{r.label}</span>
                <span className="v-roomCard-key">{r.key}</span>
              </div>
              <div className="v-roomCard-desc">{r.desc}</div>
              <div className="v-roomCard-state">{isOn ? "Selected" : "Tap to select"}</div>
            </button>
          );
        })}
      </div>

      <div className="v-discoverRooms-foot">
        <button type="button" className="v-discoverRooms-save" onClick={onSave}>
          Add Selected
        </button>
      </div>
    </div>
  );
}
