import { useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import { XI } from "../../assets/svg.jsx";
import "../../verse.css";

export default function DiscoverRoomsBlock({ data, ui }) {
  const { emitIntent, userSubAccount } = useVerse();

  const joined = userSubAccount?.acc_settings?.chatrooms || [];

  const available = useMemo(() => (
    data?.availableRooms || [
      { key: "scene", label: "Scene", desc: "Bright, loud, iconic." },
      { key: "pink", label: "Pink", desc: "Cute, soft, dreamy." },
      { key: "industrial", label: "Industrial", desc: "Steel, ash, grit." },
      { key: "underground", label: "Underground", desc: "Night energy." },
      { key: "soft-grunge", label: "Soft", desc: "Muted edge." },
    ]
  ), [data]);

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
          <XI />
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
