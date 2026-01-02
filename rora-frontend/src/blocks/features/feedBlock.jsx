import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../index.css";

/**
 * FeedBlock (core)
 * Purpose: universal feed for a verse (posts, clips, longform, pins, etc.)
 *
 * Props:
 * - verseId (optional; will fallback to context.verseId)
 * - mode: "default" | "media" | "longform"
 * - data: { items?: [] } (optional)
 * - ui: { dense?: boolean, title?: string }
 * - behavior: { autoFetch?: boolean, endpoint?: string, filters?: object }
 *
 * Intents:
 * - OPEN_FEED_ITEM { itemType, itemId }
 * - OPEN_PROFILE { userId }
 * - FOCUS_AESTHETIC { aestheticId }
 * - OPEN_SERIES { seriesId }
 */
export default function FeedBlock({ verseId: verseIdProp, mode = "default", data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx, routeState } = useVerse();
  const verseId = verseIdProp || verseIdCtx;

  // If payload pre-provides items we can render instantly
  const initialItems = useMemo(
    () => (Array.isArray(data?.items) ? data.items : []),
    [data?.items]
  );

  const [items, setItems] = useState(initialItems);
  const [loading, setLoading] = useState(false);

  // ---- Focus / filtering from VerseNav routeState ----
  const focusItemType = routeState?.focusItem?.itemType || null;
  const focusItemId = routeState?.focusItem?.itemId || null;
  const focusLabel = routeState?.focusItem?.label || null;

  // Example: carDiscovery emits { itemType:"carLane", itemId:"jdm" }
  const lane = focusItemType === "carLane" ? focusItemId : null;

  // ---- Config ----
  const cfg = useMemo(
    () => ({
      autoFetch: true,
      endpoint: "/verses/feed",
      filters: {},
      ...(behavior || {})
    }),
    [behavior]
  );

  const uiCfg = useMemo(
    () => ({
      title: ui?.title || "Feed",
      dense: ui?.dense ?? false
    }),
    [ui]
  );

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "FeedBlock", payload, meta });

  // Keep state in sync if parent later injects items
  useEffect(() => {
    if (Array.isArray(data?.items)) {
      setItems(data.items);
    }
  }, [data?.items]);

  // ---- Fetch ----
  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!verseId) return;

    // If parent supplied items, we skip fetching
    if (Array.isArray(data?.items)) return;

    let cancelled = false;

    const fetch = async () => {
      try {
        setLoading(true);

        const res = await axios.get(cfg.endpoint, {
          params: {
            verseId,
            mode,
            ...cfg.filters,
            ...(lane ? { lane } : {})
          }
        });

        if (!cancelled) setItems(res.data.items || []);
      } catch (e) {
        if (!cancelled) console.error("FeedBlock fetch failed:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetch();

    return () => {
      cancelled = true;
    };
  }, [ verseId, mode, cfg.autoFetch, cfg.endpoint, cfg.filters, data?.items, lane ]);

  return (
    <div className={`feed-block mode-${mode} ${uiCfg.dense ? "dense" : ""}`}>
      <div className="feed-header">
        <h3>{uiCfg.title}</h3>
      </div>

      {loading && <div className="feed-empty"><p>Loading…</p></div>}

      {!loading && items.length === 0 && (
        <div className="feed-empty">
          <p>Nothing here yet.</p>
          <span>This feed will fill as people post and curate.</span>
        </div>
      )}

      {!loading && items.map((it) => (
        <FeedCard
          key={it.id}
          item={it}
          mode={mode}
          onOpen={() => handleIntent("OPEN_FEED_ITEM", { itemType: it.type, itemId: it.id })}
          onProfile={() => it.userId && handleIntent("OPEN_PROFILE", { userId: it.userId })}
          onAesthetic={() => it.aestheticId && handleIntent("FOCUS_AESTHETIC", { aestheticId: it.aestheticId })}
          onSeries={() => it.seriesId && handleIntent("OPEN_SERIES", { seriesId: it.seriesId })}
        />
      ))}
    </div>
  );
}

function FeedCard({ item, mode, onOpen, onProfile, onAesthetic, onSeries }) {
  return (
    <div className={`feed-card type-${item.type}`} onClick={onOpen} role="button" tabIndex={0}>
      <div className="feed-card-top">
        {item.userHandle && (
          <button type="button" className="feed-user" onClick={(e) => { e.stopPropagation(); onProfile?.(); }}>
            @{item.userHandle}
          </button>
        )}

        {item.tag && <span className="feed-tag">{item.tag}</span>}
      </div>

      <div className="feed-card-body">
        <h4 className="feed-title">{item.title || item.caption || "Untitled"}</h4>
        {item.preview && <p className="feed-preview">{item.preview}</p>}

        {item.image && <img className="feed-image" src={item.image} alt="" />}
        {mode === "media" && item.videoThumb && <img className="feed-image" src={item.videoThumb} alt="" />}
      </div>

      <div className="feed-card-actions">
        {item.aestheticId && (
          <button type="button" onClick={(e) => { e.stopPropagation(); onAesthetic?.(); }}>
            Aesthetic
          </button>
        )}
        {item.seriesId && (
          <button type="button" onClick={(e) => { e.stopPropagation(); onSeries?.(); }}>
            Series
          </button>
        )}
      </div>
    </div>
  );
}
