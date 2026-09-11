import { useState } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css"
/**
 * TechLevelGateBlock (tech)
 * Intents:
 * - SET_TECH_LEVEL { level: "beginner"|"intermediate"|"advanced" }
 */
export default function TechLevelGateBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "TechLevelGateBlock", payload, meta });

  const [level, setLevel] = useState(data?.level || "beginner");

  const choose = (l) => {
    setLevel(l);
    handleIntent("SET_TECH_LEVEL", { level: l });
  };

  return (
    <div className="tech-gate">
      <h3>{ui?.title || "Level"}</h3>
      <p className="muted">No intimidation. Just precision.</p>

      <div className="level-row">
        {["beginner", "intermediate", "advanced"].map(l => (
          <button key={l} type="button" className={`pill ${level === l ? "active" : ""}`} onClick={() => choose(l)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
