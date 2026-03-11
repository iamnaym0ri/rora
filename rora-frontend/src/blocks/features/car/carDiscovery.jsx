import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../../verseContext.js";
import LoadingState from "../../../components/LoadingState.jsx";
import "../../../verse.css";

export default function CarDiscoveryBlock({ mode = "explore", data, ui }) {
  const { emitIntent } = useVerse();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const uiConfig = useMemo(() => ({
    columns: 3,
    cardRadius: "14px",
    showLabels: true,
    density: "normal",
    ...ui,
  }), [ui]);

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "CarDiscoveryBlock", payload, meta });
  };

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);

      const seed = [
        {
          id: "jdm",
          label: "JDM",
          image: "https://images.unsplash.com/photo-1503376780353-7e6692767b70"
        },
        {
          id: "muscle",
          label: "Muscle",
          image: "https://images.unsplash.com/photo-1504215680853-026ed2a45def"
        },
        {
          id: "supercar",
          label: "Supercars",
          image: "https://images.unsplash.com/photo-1503736334956-4c8f8e92946d"
        },
        {
          id: "drift",
          label: "Drift",
          image: "https://images.unsplash.com/photo-1511910849309-0dffb878f8a2"
        },
        {
          id: "offroad",
          label: "Offroad",
          image: "https://images.unsplash.com/photo-1502877338535-766e1452684a"
        },
        {
          id: "track",
          label: "Track",
          image: "https://images.unsplash.com/photo-1542362567-b07e54358753"
        },
        {
          id: "stance",
          label: "Stance",
          image: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7"
        },
        {
          id: "classic",
          label: "Classics",
          image: "https://images.unsplash.com/photo-1519681393784-d120267933ba"
        }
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
      <div className="car-discovery loading">
        <LoadingState />
      </div>
    );
  }

  return (
    <div
      className={`car-discovery density-${uiConfig.density}`}
      style={{ columnCount: uiConfig.columns, columnGap: "1rem" }}
    >
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          className="car-card"
          style={{ borderRadius: uiConfig.cardRadius }}
          onClick={() =>
            handleIntent("OPEN_FEED_ITEM", {
              itemType: "carLane",
              itemId: item.id,
              label: item.label
            })
          }
        >
          <img src={item.image} alt={item.label} />
          {uiConfig.showLabels && <div className="car-label">{item.label}</div>}
        </button>
      ))}
    </div>
  );
}
