import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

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
      { id: "s1", title: "Add symbols: chains + rust + cigarettes", reason: "Matches your pinned mood", tags: ["symbols", "texture"] },
      { id: "s2", title: "Try: Soft Grunge → Underground bridge", reason: "High overlap with your saves", tags: ["location", "mood"] },
      { id: "s3", title: "Palette: charcoal + off-white + nicotine", reason: "Your feed is drifting bright", tags: ["palette"] },
    ]
  ), [data?.suggestions]);

  return (
    <div className="v-guidance">
      <div className="v-guidance-head">
        <div className="v-guidance-title">{ui?.title || "Guidance"}</div>
        <span className="v-guidance-badge">AI later</span>
      </div>

      <div className="v-guidance-sub muted">
        Surgical nudges based on what you save + pin.
      </div>

      <div className="v-guidance-list">
        {suggestions.map((s) => (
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
              <button
                type="button"
                className="v-guidance-btn primary"
                onClick={() => handleIntent("APPLY_AESTHETIC_SUGGESTION", { suggestionId: s.id })}
              >
                Apply
              </button>

              {s.aestheticId && (
                <button
                  type="button"
                  className="v-guidance-btn ghost"
                  onClick={() => handleIntent("FOCUS_AESTHETIC", { aestheticId: s.aestheticId })}
                >
                  View
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
