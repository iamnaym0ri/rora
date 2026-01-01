import FeedBlock from "./feedBlock.jsx";
import { useVerse } from "../../verseContext.js";

/**
 * AestheticFeedBlock (grunge)
 * Wraps FeedBlock with an aesthetic filter
 *
 * Intents emitted by FeedBlock plus:
 * - SET_AESTHETIC_FILTER { aestheticId }
 */
export default function AestheticFeedBlock({ aestheticId, data, ui, behavior }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AestheticFeedBlock", payload, meta });

  const filters = { ...(behavior?.filters || {}), aestheticId };

  return (
    <div className="aesthetic-feed-block">
      <div className="aesthetic-feed-top">
        <h3>{ui?.title || "Aesthetic Feed"}</h3>
        {aestheticId && (
          <button type="button" onClick={() => handleIntent("SET_AESTHETIC_FILTER", { aestheticId })}>
            Filtered
          </button>
        )}
      </div>

      <FeedBlock
        mode={behavior?.mode || "media"}
        data={data}
        ui={{ title: "", dense: true }}
        behavior={{ ...behavior, filters }}
      />
    </div>
  );
}
