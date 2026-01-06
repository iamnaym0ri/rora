import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function AestheticDiscoveryBlock({ mode = "filter", data, ui }) {
  const { emitIntent, routeState } = useVerse();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  const uiConfig = useMemo(() => ({
    columns: 1,
    cardRadius: 14,
    showLabels: true,
    density: "compact", // compact is perfect for left rail
    variant: "rail",    // rail | masonry
    placeholder: "Search vibes…",
    ...ui,
  }), [ui]);

  const activeAestheticId =
    routeState?.aestheticFilter ||
    routeState?.aestheticId ||
    null;

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "AestheticDiscoveryBlock", payload, meta });
  };

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);

      const seed = [
        { id: "punk-grunge", label: "Punk Grunge", image: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2?auto=format&fit=crop&w=900&q=60" },
        { id: "soft-grunge", label: "Soft Grunge", image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=900&q=60" },
        { id: "industrial", label: "Industrial", image: "https://images.unsplash.com/photo-1621236501812-e8582b05958a?auto=format&fit=crop&w=900&q=60" },
        { id: "underground", label: "Underground", image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=900&q=60" },
        { id: "rust-core", label: "Rust Core", image: "https://images.unsplash.com/photo-1496307653780-42ee777d4833?auto=format&fit=crop&w=900&q=60" },
        { id: "band-merch", label: "Band Merch", image: "https://images.unsplash.com/photo-1521334884684-d80222895322?auto=format&fit=crop&w=900&q=60" },
      ];

      const resolved =
        Array.isArray(data?.items) && data.items.length > 0
          ? data.items
          : seed;

      if (active) {
        console.log("DISCOVER resolved len:", resolved.length, "data.items:", data?.items);
        setItems(resolved);
        setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [mode, data]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(it =>
      (it.label || "").toLowerCase().includes(s) ||
      (it.id || "").toLowerCase().includes(s)
    );
  }, [items, q]);

  const onPick = (id) => {
    if (!id) return;

    if (mode === "filter") {
      // Left rail: change the feed vibe
      handleIntent("SET_AESTHETIC_FILTER", { aestheticId: id });
    } else {
      // Explore: go deep
      handleIntent("FOCUS_AESTHETIC", { aestheticId: id });
    }
  };

  if (loading) {
    return (
      <div className="aesthetic-discovery loading">
        <div className="ad-skeleton">Loading vibes…</div>
      </div>
    );
  }

  const isRail = uiConfig.variant === "rail" || uiConfig.columns === 1;

  return (
    <div
      className={[
        "aesthetic-discovery",
        `density-${uiConfig.density}`,
        isRail ? "variant-rail" : "variant-masonry",
      ].join(" ")}
      style={{
        "--ad-radius": `${uiConfig.cardRadius}px`,
        ...(isRail ? {} : { columnCount: uiConfig.columns, columnGap: "1rem" }),
      }}
    >
      {/* Rail search (only when rail) */}
      {isRail && (
        <div className="ad-search">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={uiConfig.placeholder}
            aria-label="Search aesthetics"
          />
          {q && (
            <button type="button" className="ad-clear" onClick={() => setQ("")}>
              ×
            </button>
          )}
        </div>
      )}

      <div className={isRail ? "ad-rail" : "ad-masonry"}>
        {filtered.map(item => {
          const isActive = activeAestheticId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              className={`aesthetic-card ${isActive ? "is-active" : ""}`}
              onClick={() => onPick(item.id)}
              title={item.label}
            >
              <div className="ad-thumb">
                <img src={item.image} alt={item.label} loading="lazy" />
              </div>

              {uiConfig.showLabels && (
                <div className="aesthetic-label">
                  <span>{item.label}</span>
                  {isActive && <em className="ad-pill">Active</em>}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {isRail && filtered.length === 0 && (
        <div className="ad-empty">
          <p>No matches.</p>
          <span>Try another keyword.</span>
        </div>
      )}
    </div>
  );
}
