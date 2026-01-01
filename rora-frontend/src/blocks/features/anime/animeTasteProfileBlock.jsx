import { useMemo, useState } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../index.css";

/**
 * AnimeTasteProfilerBlock (anime)
 * Lightweight onboarding: Top 3 + tone tags.
 *
 * Intents:
 * - SET_ANIME_TASTE { top3: [..], tags: [..] }
 */
export default function AnimeTasteProfilerBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AnimeTasteProfilerBlock", payload, meta });

  const defaultTags = useMemo(() => ([
    "shounen", "seinen", "romance", "horror", "mecha", "isekai", "slice-of-life"
  ]), []);

  const [top3, setTop3] = useState(data?.top3 || ["", "", ""]);
  const [tags, setTags] = useState(data?.tags || []);

  const toggleTag = (t) => {
    setTags(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  };

  const save = () => {
    const cleaned = top3.map(s => s.trim()).filter(Boolean).slice(0, 3);
    handleIntent("SET_ANIME_TASTE", { top3: cleaned, tags });
  };

  return (
    <div className="anime-profiler">
      <h3>{ui?.title || "Taste Profiler"}</h3>
      <p className="muted">Drop your Top 3. This shapes your feed.</p>

      <div className="top3">
        {top3.map((v, i) => (
          <input
            key={i}
            value={v}
            placeholder={`Top ${i + 1}`}
            onChange={(e) => {
              const next = [...top3];
              next[i] = e.target.value;
              setTop3(next);
            }}
          />
        ))}
      </div>

      <div className="tag-grid">
        {defaultTags.map(t => (
          <button
            key={t}
            type="button"
            className={`tag ${tags.includes(t) ? "active" : ""}`}
            onClick={() => toggleTag(t)}
          >
            {t}
          </button>
        ))}
      </div>

      <button type="button" onClick={save}>Save</button>
    </div>
  );
}
