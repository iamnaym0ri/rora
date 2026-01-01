import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../index.css";

/**
 * AestheticGuidanceBlock (grunge)
 * AI later. For now: shows curated suggestions and emits intent when user applies.
 *
 * Intents:
 * - APPLY_AESTHETIC_SUGGESTION { suggestionId }
 * - FOCUS_AESTHETIC { aestheticId } (optional)
 */
export default function AestheticGuidanceBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AestheticGuidanceBlock", payload, meta });

  const suggestions = useMemo(() => (
    data?.suggestions || [
      { id: "s1", title: "Add symbols: chains + rust + cigarettes", reason: "Matches your pinned mood" },
      { id: "s2", title: "Try: Soft Grunge → Underground bridge", reason: "High overlap with your saves" },
    ]
  ), [data?.suggestions]);

  return (
    <div className="guidance-block">
      <h3>{ui?.title || "Guidance"}</h3>
      <p className="muted">Not AI yet. Still surgical.</p>

      {suggestions.map(s => (
        <div key={s.id} className="guidance-item">
          <strong>{s.title}</strong>
          <p className="muted">{s.reason}</p>
          <button type="button" onClick={() => handleIntent("APPLY_AESTHETIC_SUGGESTION", { suggestionId: s.id })}>
            Apply
          </button>
        </div>
      ))}
    </div>
  );
}
