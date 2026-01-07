import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import starIcon from "../../assets/star.png";
import "../../verse.css";

export default function AestheticDiscoveryBlock({ mode = "filter", data, ui }) {
  const { emitIntent, routeState } = useVerse();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const cfg = useMemo(
    () => ({
      columns: 1,
      cardRadius: 14,
      showLabels: true,
      density: "compact", // compact | spacious
      variant: "rail",    // rail | masonry
      placeholder: "Search vibes…",
      ...ui,
    }),
    [ui]
  );

  const activeAestheticId =
    routeState?.aestheticFilter ??
    routeState?.aestheticId ??
    null;

 const seed = useMemo(
    () => ([
      // punk crowd / stage energy
      {
        id: "punk-grunge",
        label: "Punk Grunge",
        image: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2?auto=format&fit=crop&w=240&h=240&q=60",
      },

      // muted outfit / soft tones
      {
        id: "soft-grunge",
        label: "Soft Grunge",
        image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=240&h=240&q=60",
      },

      // concrete / steel / industrial vibe
      {
        id: "industrial",
        label: "Industrial",
        image: "https://images.unsplash.com/photo-1520975916090-3105956dac38?auto=format&fit=crop&w=240&h=240&q=60",
      },

      // night / neon / underground
      {
        id: "underground",
        label: "Underground",
        image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=240&h=240&q=60",
      },

      // rust / grit / texture
      {
        id: "rust-core",
        label: "Rust Core",
        image: "https://images.unsplash.com/photo-1496307653780-42ee777d4833?auto=format&fit=crop&w=240&h=240&q=60",
      },

      // band merch / show culture
      {
        id: "band-merch",
        label: "Band Merch",
        image: "https://images.unsplash.com/photo-1521334884684-d80222895322?auto=format&fit=crop&w=240&h=240&q=60",
      },
    ]),
    []
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);

    const supplied =
      Array.isArray(data?.items) && data.items.length > 0
        ? data.items
        : null;

    const resolved = supplied ?? seed;

    if (alive) {
      setItems(resolved);
      setLoading(false);
    }

    return () => { alive = false; };
  }, [data, seed]);

  const filtered = useMemo(() => {
    const s = query.trim().toLowerCase();
    if (!s) return items;

    return items.filter((it) => {
      const a = (it.label || "").toLowerCase();
      const b = (it.id || "").toLowerCase();
      return a.includes(s) || b.includes(s);
    });
  }, [items, query]);

  const isRail = cfg.variant === "rail" || cfg.columns === 1;

  const pick = (aestheticId) => {
    if (!aestheticId) return;

    const type = mode === "filter" ? "SET_AESTHETIC_FILTER" : "FOCUS_AESTHETIC";
    emitIntent({
      type,
      from: "AestheticDiscoveryBlock",
      payload: { aestheticId },
      meta: {},
    });
  };

  if (loading) {
    return (
      <div className="aest-disc aest-disc--loading">
        <div className="aest-disc__skeleton">Loading vibes…</div>
      </div>
    );
  }

  return (
    <div
      className={[
        "aest-disc",
        `aest-disc--${isRail ? "rail" : "masonry"}`,
        `aest-disc--${cfg.density}`,
      ].join(" ")}
      style={{
        "--aest-disc-radius": `${cfg.cardRadius}px`,
        "--aest-disc-cols": String(cfg.columns || 1),
      }}
    >
      {isRail && (
        <div className="aest-disc__search">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={cfg.placeholder}
            aria-label="Search aesthetics"
          />
          {query ? (
            <button
              type="button"
              className="aest-disc__clear"
              onClick={() => setQuery("")}
              aria-label="Clear search"
            >
              ×
            </button>
          ) : null}
        </div>
      )}

      <div className="aest-disc__list" role="list">
        {filtered.map((item) => {
          const isActive = activeAestheticId === item.id;

          return (
            <button
              key={item.id}
              type="button"
              className={`aest-disc__card ${isActive ? "is-active" : ""}`}
              onClick={() => pick(item.id)}
              title={item.label}
              aria-pressed={isActive}
            >
              <span className="aest-disc__thumb" aria-hidden="true">
                <img
                  src={item.image}
                  alt=""
                  loading="lazy"
                  draggable={false}
                />
              </span>

              {cfg.showLabels ? (
                <span className="aest-disc__label">
                  <span className="aest-disc__labelText">{item.label}</span>
                  {isActive ? <em className="aest-disc__pill">Active</em> : null}
                </span>
              ) : null}
            </button>
          );
        })}

        {isRail && filtered.length === 0 ? (
          <div className="aest-disc__empty">
            <p>No matches.</p>
            <span>Try another keyword.</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
