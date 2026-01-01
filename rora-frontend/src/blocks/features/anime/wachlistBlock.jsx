import { useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";

/**
 * Intents emitted:
 * - OPEN_WATCHLIST {}
 * - OPEN_WATCH_ENTRY { entryId }
 * - WATCHLIST_UPDATE_STATUS { entryId, status }
 */
export default function WatchlistBlock({ verseId, variant = "list" }) {
  const { emitIntent } = useVerse();
  const [entries, setEntries] = useState([]);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "WatchlistBlock", payload, meta }
  );

  useEffect(() => {
    if (!verseId) return;

    axios
      .get(`/verses/anime/watchlist?verseId=${verseId}`)
      .then(res => setEntries(res.data.entries || []))
      .catch(console.error);
  }, [verseId]);

  const updateStatus = async (entryId, status) => {
    handleIntent("WATCHLIST_UPDATE_STATUS", { entryId, status });

    // keep local call for now
    try {
      await axios.post(`/verses/anime/watchlist/status`, { verseId, entryId, status });
      setEntries(prev => prev.map(e => (e.id === entryId ? { ...e, status } : e)));
    } catch (e) {
      console.error("Failed to update status", e);
    }
  };

  return (
    <div className={`watchlist ${variant}`}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <h3>My Watchlist</h3>
        <button type="button" onClick={() => handleIntent("OPEN_WATCHLIST")}>Open</button>
      </div>

      <p>Shounens • Isekais • Fantasy</p>

      {entries.map(entry => (
        <div key={entry.id} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
          <button type="button" onClick={() => handleIntent("OPEN_WATCH_ENTRY", { entryId: entry.id })}>
            <strong>{entry.title}</strong>
          </button>

          <select value={entry.status || "planned"} onChange={(e) => updateStatus(entry.id, e.target.value)}>
            <option value="planned">planned</option>
            <option value="watching">watching</option>
            <option value="completed">completed</option>
            <option value="dropped">dropped</option>
          </select>
        </div>
      ))}
    </div>
  );
}
