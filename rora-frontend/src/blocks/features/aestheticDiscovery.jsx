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
      { id: "punk-grunge",  label: "Punk Grunge",  image: starIcon },
      { id: "soft-grunge",  label: "Soft Grunge",  image: starIcon },
      { id: "industrial",   label: "Industrial",   image: starIcon },
      { id: "underground",  label: "Underground",  image: starIcon },
      { id: "rust-core",    label: "Rust Core",    image: starIcon },
      { id: "band-merch",   label: "Band Merch",   image: starIcon },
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
