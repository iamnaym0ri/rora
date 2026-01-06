import FeedBlock from "./feedBlock.jsx";
import { useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function AestheticFeedBlock({
  aestheticId: aestheticIdProp,
  data,
  ui,
  behavior,
}) {
  const { emitIntent, routeState } = useVerse();

  const activeAestheticId = aestheticIdProp ?? routeState?.aestheticFilter ?? null;

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AestheticFeedBlock", payload, meta });

  const filters = useMemo(() => {
    return {
      ...(behavior?.filters || {}),
      ...(activeAestheticId ? { aestheticId: activeAestheticId } : {}),
    };
  }, [behavior?.filters, activeAestheticId]);

  return (
    <div className="aesthetic-feed-block">
      <div className="af-toolbar">
        <div className="af-left">
          {activeAestheticId ? (
            <span className="af-chip" title={activeAestheticId}>
              <span className="af-chip-label">{activeAestheticId}</span>
              <button
                type="button"
                className="af-chip-x"
                onClick={() => handleIntent("SET_AESTHETIC_FILTER", { aestheticId: null })}
                aria-label="Clear aesthetic filter"
              >
                ×
              </button>
            </span>
          ) : (
            <span className="af-hint">Pick a vibe on the left to tune the stream.</span>
          )}
        </div>

        <div className="af-right">
          {/* keep if you still want quick board access */}
          <button type="button" className="af-btn" onClick={() => handleIntent("OPEN_GRUNGE_BOARD")}>
            Board
          </button>
        </div>
      </div>

      <FeedBlock
        mode={behavior?.mode || "media"}
        data={data}
        ui={{
          title: "",
          dense: true,
          variant: "masonry",
          card: "media",
        }}
        behavior={{ ...behavior, filters }}
      />
    </div>
  );
}
