import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function AestheticGuidanceBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AestheticGuidanceBlock", payload, meta });

  const suggestions = useMemo(
    () => (Array.isArray(data?.suggestions) ? data.suggestions.filter(Boolean) : []),
    [data?.suggestions]
  );

  return (
    <div className="v-guidance">
      <div className="v-guidance-head">
        <div className="v-guidance-title">{ui?.title || "Guidance"}</div>
        <span className="v-guidance-badge">Curated</span>
      </div>

      <div className="v-guidance-sub muted">
        Ideas shaped by what you save and pin.
      </div>

      <div className="v-guidance-list">
        {!suggestions.length ? (
          <div className="v-guidance-empty">
            <strong>No guidance yet.</strong>
            <span>Suggestions will appear as your collection takes shape.</span>
          </div>
        ) : suggestions.map((s) => (
          <div key={s.id} className="v-guidance-card">
            <div className="v-guidance-card-top">
              <div className="v-guidance-card-title">{s.title}</div>
              {Array.isArray(s.tags) && s.tags.length > 0 && (
                <div className="v-guidance-tags">
                  {s.tags.slice(0, 3).map((t) => (
                    <span key={t} className="v-guidance-tag">{t}</span>
                  ))}
                </div>
              )}
            </div>

            {s.reason && <div className="v-guidance-reason muted">{s.reason}</div>}

            <div className="v-guidance-actions">
              {s.aestheticId && (
                <button
                  type="button"
                  className="v-guidance-btn ghost"
                  onClick={() => handleIntent("FOCUS_AESTHETIC", { aestheticId: s.aestheticId })}
                >
                  Explore
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
