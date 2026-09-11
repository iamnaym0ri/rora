import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import LoadingState from "../../components/LoadingState.jsx";
import "../../verse.css";

/**
 * NewsBlock (core)
 * Intents:
 * - OPEN_NEWS_ITEM { itemId }
 * - OPEN_EXTERNAL { url }
 */
export default function NewsBlock({ verseId: verseIdProp, data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx } = useVerse();
  const verseId = verseIdProp || verseIdCtx;

  const [items, setItems] = useState(Array.isArray(data?.items) ? data.items : []);
  const [loading, setLoading] = useState(false);

  const cfg = useMemo(() => ({
    endpoint: "/verses/news",
    autoFetch: true,
    ...behavior,
  }), [behavior]);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "NewsBlock", payload, meta });

  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!verseId) return;
    if (Array.isArray(data?.items)) return;

    let cancelled = false;

    const fetch = async () => {
      try {
        setLoading(true);
        const res = await axios.get(cfg.endpoint, { params: { verseId } });
        if (!cancelled) setItems(res.data.items || []);
      } catch (e) {
        if (!cancelled) console.error("NewsBlock fetch failed:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetch();
    return () => { cancelled = true; };
  }, [verseId, cfg, data?.items]);

  return (
    <div className="news-block">
      <div className="news-topbar">
        <h3>{ui?.title || "News"}</h3>
      </div>

      {loading && <LoadingState compact />}

      {!loading && items.length === 0 && <p className="muted">No updates yet.</p>}

      {!loading && items.map(it => (
        <div key={it.id} className="news-item">
          <button type="button" onClick={() => handleIntent("OPEN_NEWS_ITEM", { itemId: it.id })}>
            <strong>{it.title}</strong>
          </button>
          {it.source && <span className="muted">{it.source}</span>}
          {it.url && (
            <button type="button" onClick={() => handleIntent("OPEN_EXTERNAL", { url: it.url })}>
              Open
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
