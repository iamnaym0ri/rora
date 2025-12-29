import { useEffect, useState } from "react";
import axios from "../../axios";

export default function WatchlistBlock({
  verseId,
  variant = "list" // "list" | "compact"
}) {
  const [entries, setEntries] = useState([]);

  useEffect(() => {
    if (!verseId) return;

    axios.get(`/verses/anime/watchlist?verseId=${verseId}`)
      .then(res => setEntries(res.data.entries || []))
      .catch(console.error);
  }, [verseId]);

  return (
    <div className={`watchlist ${variant}`}>
      <h3>My Watchlist</h3>
      <p>Shounens • Isekais • Fantasy</p>
      {entries.map(entry => (
        <div key={entry.id}>
          <strong>{entry.title}</strong>
          <span>{entry.status}</span>
        </div>
      ))}
    </div>
  );
}
