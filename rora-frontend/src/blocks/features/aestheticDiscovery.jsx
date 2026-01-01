import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../verseContext.js";
import "../../index.css";

export default function AestheticDiscoveryBlock({ mode = "explore", data, ui }) {
  const { emitIntent } = useVerse();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const uiConfig = useMemo(() => ({
    columns: 3,
    cardRadius: "12px",
    showLabels: true,
    density: "normal",
    ...ui,
  }), [ui]);

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "AestheticDiscoveryBlock", payload, meta });
  };

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);

      const seed = [
        { id: "punk-grunge", label: "Punk Grunge", image: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2" },
        { id: "soft-grunge", label: "Soft Grunge", image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d" },
        { id: "industrial", label: "Industrial", image: "https://images.unsplash.com/photo-1520975916090-3105956dac38" },
        { id: "underground", label: "Underground", image: "https://images.unsplash.com/photo-1506157786151-b8491531f063" },
      ];

      const resolved = Array.isArray(data?.items) ? data.items : seed;

      if (active) {
        setItems(resolved);
        setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [mode, data]);

  if (loading) {
    return (
      <div className="aesthetic-discovery loading">
        <p>Loading aesthetics…</p>
      </div>
    );
  }

  return (
    <div
      className={`aesthetic-discovery ${mode} density-${uiConfig.density}`}
      style={{ columnCount: uiConfig.columns, columnGap: "1rem" }}
    >
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          className="aesthetic-card"
          style={{ borderRadius: uiConfig.cardRadius }}
          onClick={() => handleIntent("FOCUS_AESTHETIC", { aestheticId: item.id })}
        >
          <img src={item.image} alt={item.label} />
          {uiConfig.showLabels && <div className="aesthetic-label">{item.label}</div>}
        </button>
      ))}
    </div>
  );
}
