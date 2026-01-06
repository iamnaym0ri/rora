import { useMemo, useState } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

/**
 * TechInterestProfilerBlock (tech)
 * Intents:
 * - SET_TECH_INTERESTS { interests: [] }
 */
export default function TechInterestProfilerBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "TechInterestProfilerBlock", payload, meta });

  const options = useMemo(() => ([
    "AI", "Software", "Hardware", "Security", "Networks", "Linux", "Data", "Robotics"
  ]), []);

  const [interests, setInterests] = useState(data?.interests || []);

  const toggle = (x) => setInterests(prev => prev.includes(x) ? prev.filter(i => i !== x) : [...prev, x]);

  const save = () => handleIntent("SET_TECH_INTERESTS", { interests });

  return (
    <div className="tech-profiler">
      <h3>{ui?.title || "Interest Profiler"}</h3>
      <p className="muted">Pick what you care about. We tune the difficulty and feed.</p>

      <div className="tag-grid">
        {options.map(o => (
          <button key={o} type="button" className={`tag ${interests.includes(o) ? "active" : ""}`} onClick={() => toggle(o)}>
            {o}
          </button>
        ))}
      </div>

      <button type="button" onClick={save}>Save</button>
    </div>
  );
}
