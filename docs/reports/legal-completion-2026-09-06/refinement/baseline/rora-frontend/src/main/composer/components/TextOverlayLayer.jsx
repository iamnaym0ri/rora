import { useEffect, useMemo, useRef, useState } from "react";

function clamp01(value) {
  const next = Number(value);
  if (!Number.isFinite(next)) return 0;
  return Math.max(0, Math.min(1, next));
}

export default function TextOverlayLayer({
  overlays = [],
  selectedOverlayId,
  onSelect,
  onMove,
}) {
  const wrapRef = useRef(null);
  const [drag, setDrag] = useState(null);

  useEffect(() => {
    if (!drag?.overlayId) return undefined;

    const handlePointerMove = (event) => {
      if (!wrapRef.current) return;
      const rect = wrapRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const x = clamp01((event.clientX - rect.left - drag.offsetX) / rect.width);
      const y = clamp01((event.clientY - rect.top - drag.offsetY) / rect.height);
      onMove?.(drag.overlayId, { x, y });
    };

    const handlePointerUp = () => setDrag(null);

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [drag, onMove]);

  const overlayRows = useMemo(() => (Array.isArray(overlays) ? overlays : []), [overlays]);

  return (
    <div ref={wrapRef} className="main-composer-overlay-layer">
      {overlayRows.map((overlay) => (
        <button
          key={overlay.id}
          type="button"
          className={`main-composer-overlay-item${selectedOverlayId === overlay.id ? " is-active" : ""}`}
          style={{
            left: `${clamp01(overlay.x ?? 0.5) * 100}%`,
            top: `${clamp01(overlay.y ?? 0.5) * 100}%`,
            color: overlay.color || "#fff",
            fontWeight: Number(overlay.weight || 700),
            transform: `translate(-50%, -50%) scale(${Number(overlay.scale || 1)})`,
            textAlign: overlay.align || "center",
          }}
          onPointerDown={(event) => {
            event.preventDefault();
            onSelect?.(overlay.id);
            const targetRect = event.currentTarget.getBoundingClientRect();
            setDrag({
              overlayId: overlay.id,
              offsetX: event.clientX - targetRect.left - targetRect.width / 2,
              offsetY: event.clientY - targetRect.top - targetRect.height / 2,
            });
          }}
          onClick={() => onSelect?.(overlay.id)}
        >
          {overlay.text || "Text"}
        </button>
      ))}
    </div>
  );
}
