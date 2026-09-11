import { useMemo } from "react";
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

  const pins = useMemo(() => (Array.isArray(data?.pins) ? data.pins : []), [data?.pins]);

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
        {!previewPins.length ? (
          <div className="gr-board-empty">
            <strong>No pins yet.</strong>
            <span>Saved Verse items will collect here.</span>
          </div>
        ) : previewPins.map((p) => (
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
