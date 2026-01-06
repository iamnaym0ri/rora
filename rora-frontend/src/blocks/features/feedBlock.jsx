import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function FeedBlock({ verseId: verseIdProp, mode = "default", data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx, routeState } = useVerse();
  const verseId = verseIdProp || verseIdCtx;

  const initialItems = useMemo(() => (Array.isArray(data?.items) ? data.items : []), [data?.items]);
  const [items, setItems] = useState(initialItems);
  const [loading, setLoading] = useState(false);

  // focus support (optional later: scroll-to / highlight)
  const focusItemType = routeState?.focusItem?.itemType || null;
  const focusItemId = routeState?.focusItem?.itemId || null;

  const cfg = useMemo(
    () => ({
      autoFetch: true,
      endpoint: "/verses/feed",
      filters: {},
      ...(behavior || {}),
    }),
    [behavior]
  );

  const uiCfg = useMemo(
    () => ({
      title: ui?.title ?? "Feed",
      dense: ui?.dense ?? false,
      variant: ui?.variant || (mode === "media" ? "masonry" : "list"), // masonry | list
      card: ui?.card || (mode === "media" ? "media" : "default"),     // media | default
    }),
    [ui, mode]
  );

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "FeedBlock", payload, meta });

  useEffect(() => {
    if (Array.isArray(data?.items)) setItems(data.items);
  }, [data?.items]);

  const seed = useMemo(() => {
    if (mode !== "media") return [];
    const aestheticId = cfg.filters?.aestheticId;

    const base = [
      {
        id: "g1",
        type: "pin",
        caption: "Rust + chains + flash",
        image: "https://images.unsplash.com/photo-1520975958225-8fbf1b1a4c8a?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "rust-core",
        userHandle: "void",
      },
      {
        id: "g2",
        type: "pin",
        caption: "Soft grunge silhouette",
        image: "https://images.unsplash.com/photo-1520975661595-6453be3f7070?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "soft-grunge",
        userHandle: "dust",
      },
      {
        id: "g3",
        type: "pin",
        caption: "Industrial concrete + black denim",
        image: "https://images.unsplash.com/photo-1520975916090-3105956dac38?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "industrial",
        userHandle: "grain",
      },
      {
        id: "g4",
        type: "pin",
        caption: "Underground lights",
        image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "underground",
        userHandle: "smoke",
      },
      {
        id: "g5",
        type: "pin",
        caption: "Band merch + distortion",
        image: "https://images.unsplash.com/photo-1521334884684-d80222895322?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "band-merch",
        userHandle: "amp",
      },
      {
        id: "g6",
        type: "pin",
        caption: "Punk stage heat",
        image: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "punk-grunge",
        userHandle: "riot",
      },
      {
        id: "g7",
        type: "pin",
        caption: "Texture: grain + steel",
        image: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "industrial",
        userHandle: "metal",
      },
      {
        id: "g8",
        type: "pin",
        caption: "Night alley glow",
        image: "https://images.unsplash.com/photo-1496307653780-42ee777d4833?auto=format&fit=crop&w=1200&q=60",
        aestheticId: "underground",
        userHandle: "neon",
      },
    ];

    // expand to stress-test scrolling
    const expanded = Array.from({ length: 48 }, (_, i) => {
      const b = base[i % base.length];
      return {
        ...b,
        id: `${b.id}-${i}`,
        // small variation so it doesn't feel identical
        caption: `${b.caption}`,
        // makes URLs unique so browser won't "cheat" cache in weird ways
        image: `${b.image}&seed=${i}`,
      };
    });

    const list = aestheticId
      ? expanded.filter((x) => x.aestheticId === aestheticId)
      : expanded;

    return list;
  }, [mode, cfg.filters]);


  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!verseId) return;

    // If parent supplies items, skip fetch
    if (Array.isArray(data?.items)) return;

    let cancelled = false;

    const fetch = async () => {
      try {
        setLoading(true);

        const res = await axios.get(cfg.endpoint, {
          params: { verseId, mode, ...cfg.filters },
        });

        if (!cancelled) setItems(res.data.items || []);
      } catch (e) {
        if (!cancelled) {
          console.error("FeedBlock fetch failed:", e);
          if (seed.length) setItems(seed);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetch();
    return () => { cancelled = true; };
  }, [verseId, mode, cfg.autoFetch, cfg.endpoint, cfg.filters, data?.items, seed]);

  return (
    <div className={`feed-block mode-${mode} variant-${uiCfg.variant} ${uiCfg.dense ? "dense" : ""}`}>
      {uiCfg.title ? (
        <div className="feed-header">
          <h3>{uiCfg.title}</h3>
        </div>
      ) : null}

      {loading && (
        <div className="feed-skeleton">
          <div className="sk-row" />
          <div className="sk-row" />
          <div className="sk-row" />
        </div>
      )}

      {!loading && items.length === 0 && (
        <div className="feed-empty">
          <p>Nothing here yet.</p>
          <span>This feed will fill as people post and curate.</span>
        </div>
      )}

      {!loading && (
        <div className="feed-scroll">
          <div className="feed-list">
            {items.map((it) => (
              <FeedCard
                key={it.id}
                item={it}
                card={uiCfg.card}
                focused={Boolean(focusItemId && it.id === focusItemId)}
                onOpen={() => handleIntent("OPEN_FEED_ITEM", { itemType: it.type, itemId: it.id })}
                onProfile={() => it.userId && handleIntent("OPEN_PROFILE", { userId: it.userId })}
                onAesthetic={() => it.aestheticId && handleIntent("FOCUS_AESTHETIC", { aestheticId: it.aestheticId })}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FeedCard({ item, card = "default", focused = false, onOpen, onProfile, onAesthetic }) {
  const isMedia = card === "media";

  return (
    <article
      className={`feed-card card-${card} type-${item.type} ${focused ? "is-focused" : ""}`}
      onClick={onOpen}
      role="button"
      tabIndex={0}
    >
      {isMedia && item.image ? (
        <div className="fc-media">
          <img className="fc-img" src={item.image} alt={item.caption || ""} loading="lazy" />
          <div className="fc-overlay">
            <div className="fc-meta">
              {item.userHandle && (
                <button
                  type="button"
                  className="fc-user"
                  onClick={(e) => { e.stopPropagation(); onProfile?.(); }}
                >
                  @{item.userHandle}
                </button>
              )}
              {item.aestheticId && (
                <button
                  type="button"
                  className="fc-aesthetic"
                  onClick={(e) => { e.stopPropagation(); onAesthetic?.(); }}
                >
                  {item.aestheticId}
                </button>
              )}
            </div>

            {item.caption && <div className="fc-caption">{item.caption}</div>}
          </div>
        </div>
      ) : (
        <>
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
          </div>
        </>
      )}
    </article>
  );
}
