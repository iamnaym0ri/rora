import { useMemo } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../index.css";

/**
 * AnimeSeriesHubBlock (anime)
 * One block per anime: summary + actions.
 *
 * Intents:
 * - OPEN_SERIES { seriesId }
 * - OPEN_SERIES_CHAT { seriesId }
 * - OPEN_SERIES_FEED { seriesId }
 */
export default function AnimeSeriesHubBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AnimeSeriesHubBlock", payload, meta });

  const series = useMemo(() => data?.series || null, [data?.series]);

  if (!series) {
    return (
      <div className="anime-series-hub">
        <h3>{ui?.title || "Series Hub"}</h3>
        <p className="muted">No series selected.</p>
      </div>
    );
  }

  return (
    <div className="anime-series-hub">
      <h3>{series.title}</h3>
      <p className="muted">{series.subtitle || "Live discussion • Clips • Breakdowns"}</p>

      <div className="series-actions">
        <button type="button" onClick={() => handleIntent("OPEN_SERIES_FEED", { seriesId: series.id })}>Feed</button>
        <button type="button" onClick={() => handleIntent("OPEN_SERIES_CHAT", { seriesId: series.id })}>Discuss</button>
        <button type="button" onClick={() => handleIntent("OPEN_SERIES", { seriesId: series.id })}>Open</button>
      </div>
    </div>
  );
}
