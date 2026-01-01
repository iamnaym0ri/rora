import { useMemo } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../index.css";

/**
 * AnimeArtBlock (anime)
 * Gallery block.
 *
 * Intents:
 * - OPEN_ART_ITEM { artId }
 * - PIN_ART_ITEM { artId }
 */
export default function AnimeArtBlock({ data, ui }) {
  const { emitIntent } = useVerse();
  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "AnimeArtBlock", payload, meta });

  const items = useMemo(() => (
    data?.items || []
  ), [data?.items]);

  return (
    <div className="anime-art">
      <h3>{ui?.title || "Art"}</h3>

      {items.length === 0 ? (
        <p className="muted">No art yet.</p>
      ) : (
        <div className="art-grid">
          {items.map(a => (
            <div key={a.id} className="art-card">
              <button type="button" onClick={() => handleIntent("OPEN_ART_ITEM", { artId: a.id })}>
                <img src={a.image} alt="" />
              </button>
              <button type="button" onClick={() => handleIntent("PIN_ART_ITEM", { artId: a.id })}>
                Pin
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
