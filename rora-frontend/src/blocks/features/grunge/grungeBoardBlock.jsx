import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

export default function GrungeBoardBlock({
  variant = "compact", // "compact" | "full"
  data,
  ui,
}) {
  const { emitIntent, routeState } = useVerse();

  const title = ui?.title || "Grunge Board";
  const subtitle = ui?.subtitle || "Pins • albums • fits • textures • raw takes";

  // If user came from AestheticDiscovery, you can pass this via routeState later:
  // nav("board", { boardFilter: { aestheticId } })
  const incomingFilter = routeState?.boardFilter || null;

  const [pins, setPins] = useState([]);

  const lanes = useMemo(
    () =>
      data?.lanes || [
        { id: "fits", label: "Fits" },
        { id: "bands", label: "Bands" },
        { id: "albums", label: "Albums" },
        { id: "textures", label: "Textures" },
        { id: "tattoos", label: "Tattoos" },
        { id: "photos", label: "Photos" },
      ],
    [data?.lanes]
  );

  const seedPins = useMemo(
    () => [
      { id: "p1", lane: "fits", image: "https://images.unsplash.com/photo-1520975916090-3105956dac38", label: "Layered black" },
      { id: "p2", lane: "bands", image: "https://images.unsplash.com/photo-1507874457470-272b3c8d8ee2", label: "Live show" },
      { id: "p3", lane: "albums", image: "https://images.unsplash.com/photo-1511379938547-c1f69419868d", label: "Vinyl mood" },
      { id: "p4", lane: "textures", image: "https://images.unsplash.com/photo-1506157786151-b8491531f063", label: "Concrete / night" },
      { id: "p5", lane: "photos", image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d", label: "Soft grunge" },
      { id: "p6", lane: "tattoos", image: "https://images.unsplash.com/photo-1520975869010-3f6c11e55f59", label: "Ink detail" },
      { id: "p7", lane: "textures", image: "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee", label: "Rust / grain" },
      { id: "p8", lane: "fits", image: "https://images.unsplash.com/photo-1520975732133-8e6d4f66b0f1", label: "Boots + denim" },
    ],
    []
  );

  useEffect(() => {
    const resolved = Array.isArray(data?.pins) ? data.pins : seedPins;
    setPins(resolved);
  }, [data?.pins, seedPins]);

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "GrungeBoardBlock", payload, meta });
  };

  const openBoard = (filter = null) => {
    handleIntent("OPEN_GRUNGE_BOARD", {
      variant,
      filter: filter || undefined,
    });
  };

  const previewPins = useMemo(() => {
    if (!incomingFilter) return pins.slice(0, 8);
    // naive preview filter example
    if (incomingFilter?.lane) return pins.filter(p => p.lane === incomingFilter.lane).slice(0, 8);
    return pins.slice(0, 8);
  }, [pins, incomingFilter]);

  return (
    <div className={`gr-board gr-board--${variant}`}>
      <div className="gr-board-top">
        <div className="gr-board-titlewrap">
          <div className="gr-board-title">{title}</div>
          <div className="gr-board-sub">{subtitle}</div>
        </div>

        <button
          type="button"
          className="gr-board-cta"
          onClick={() => openBoard(null)}
        >
          Enter
        </button>
      </div>

      <div className="gr-board-lanes">
        {lanes.map((l) => (
          <button
            key={l.id}
            type="button"
            className={`gr-lane ${incomingFilter?.lane === l.id ? "is-active" : ""}`}
            onClick={() => openBoard({ lane: l.id })}
          >
            {l.label}
          </button>
        ))}
      </div>

      <div className="gr-board-preview">
        {previewPins.map((p) => (
          <button
            key={p.id}
            type="button"
            className="gr-pin"
            onClick={() => openBoard({ lane: p.lane, pinId: p.id })}
            title={p.label}
          >
            <img className="gr-pin-img" src={p.image} alt={p.label || ""} loading="lazy" />
            <div className="gr-pin-fade" />
            <div className="gr-pin-label">{p.label}</div>
          </button>
        ))}
      </div>

      <div className="gr-board-foot">
        {incomingFilter ? (
          <div className="gr-board-foottext">
            Filtered view active. <span className="muted">Enter for the full board.</span>
          </div>
        ) : (
          <div className="gr-board-foottext">
            A living board of the verse. <span className="muted">Tap a lane to drill down.</span>
          </div>
        )}

        <button type="button" className="gr-board-secondary" onClick={() => openBoard(null)}>
          Full Board
        </button>
      </div>
    </div>
  );
}
