import { useMemo, useState } from "react";
import { Copy, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { imagePreviewStyle } from "../lib/mediaBake.js";
import TextOverlayLayer from "./TextOverlayLayer.jsx";

function clamp(value, min, max) {
  const next = Number(value);
  if (!Number.isFinite(next)) return min;
  return Math.max(min, Math.min(max, next));
}

function filterSlider(label, value, min, max, step, onChange) {
  return (
    <label className="main-composer-range-row">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <small>{value}</small>
    </label>
  );
}

export default function ImageEditor({
  asset,
  edit,
  onEdit,
  onReset,
  onCopyToAll,
  onAddOverlay,
  onUpdateOverlay,
  onRemoveOverlay,
}) {
  const [selectedOverlayId, setSelectedOverlayId] = useState("");

  const overlays = Array.isArray(edit?.overlays) ? edit.overlays : [];
  const selectedOverlay = useMemo(
    () => overlays.find((row) => row.id === selectedOverlayId) || overlays[0] || null,
    [overlays, selectedOverlayId]
  );

  if (!asset) {
    return (
      <div className="main-composer-empty-state">
        <p>Select an image to edit.</p>
      </div>
    );
  }

  const previewStyle = imagePreviewStyle(edit);
  const cropRect = edit?.cropRect || { x: 0, y: 0, w: 1, h: 1 };

  return (
    <div className="main-composer-image-editor">
      <div className="main-composer-editor-preview">
        <img
          src={asset.previewUrl}
          alt={asset.name || "preview"}
          style={previewStyle}
        />
        <div
          className="main-composer-crop-frame"
          style={{
            left: `${cropRect.x * 100}%`,
            top: `${cropRect.y * 100}%`,
            width: `${cropRect.w * 100}%`,
            height: `${cropRect.h * 100}%`,
          }}
        />
        <TextOverlayLayer
          overlays={overlays}
          selectedOverlayId={selectedOverlay?.id || ""}
          onSelect={(overlayId) => setSelectedOverlayId(overlayId)}
          onMove={(overlayId, patch) => onUpdateOverlay?.(overlayId, patch)}
        />
      </div>

      <div className="main-composer-editor-controls">
        <div className="main-composer-editor-toolbar">
          <button type="button" className="main-composer-nav-btn" onClick={() => onEdit?.({
            ...edit,
            rotation: ((Number(edit?.rotation || 0) - 90) % 360 + 360) % 360,
          })}>
            <RotateCcw size={14} />
            <span>Rotate Left</span>
          </button>
          <button type="button" className="main-composer-nav-btn" onClick={() => onEdit?.({
            ...edit,
            rotation: ((Number(edit?.rotation || 0) + 90) % 360 + 360) % 360,
          })}>
            <RotateCw size={14} />
            <span>Rotate Right</span>
          </button>
          <button type="button" className="main-composer-nav-btn" onClick={onReset}>
            Reset
          </button>
          <button type="button" className="main-composer-nav-btn" onClick={onCopyToAll}>
            <Copy size={14} />
            <span>Copy To All</span>
          </button>
        </div>

        <div className="main-composer-control-grid">
          {filterSlider("Brightness", Number(edit?.filters?.brightness ?? 100), 0, 200, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), brightness: value },
          }))}
          {filterSlider("Contrast", Number(edit?.filters?.contrast ?? 100), 0, 200, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), contrast: value },
          }))}
          {filterSlider("Saturation", Number(edit?.filters?.saturation ?? 100), 0, 220, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), saturation: value },
          }))}
          {filterSlider("Warmth", Number(edit?.filters?.warmth ?? 0), -100, 100, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), warmth: value },
          }))}
          {filterSlider("Blur", Number(edit?.filters?.blur ?? 0), 0, 12, 0.1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), blur: value },
          }))}
        </div>

        <div className="main-composer-control-grid">
          {filterSlider("Crop X", Number(cropRect.x || 0), 0, 1, 0.01, (value) => onEdit?.({
            ...edit,
            cropRect: {
              ...cropRect,
              x: clamp(value, 0, Math.max(0, 1 - Number(cropRect.w || 1))),
            },
          }))}
          {filterSlider("Crop Y", Number(cropRect.y || 0), 0, 1, 0.01, (value) => onEdit?.({
            ...edit,
            cropRect: {
              ...cropRect,
              y: clamp(value, 0, Math.max(0, 1 - Number(cropRect.h || 1))),
            },
          }))}
          {filterSlider("Crop W", Number(cropRect.w || 1), 0.05, 1, 0.01, (value) => onEdit?.({
            ...edit,
            cropRect: {
              ...cropRect,
              w: clamp(value, 0.05, 1),
              x: clamp(cropRect.x, 0, 1 - clamp(value, 0.05, 1)),
            },
          }))}
          {filterSlider("Crop H", Number(cropRect.h || 1), 0.05, 1, 0.01, (value) => onEdit?.({
            ...edit,
            cropRect: {
              ...cropRect,
              h: clamp(value, 0.05, 1),
              y: clamp(cropRect.y, 0, 1 - clamp(value, 0.05, 1)),
            },
          }))}
        </div>

        <div className="main-composer-overlay-controls">
          <div className="main-composer-overlay-controls-head">
            <p>Text Overlays</p>
            <button type="button" className="main-composer-nav-btn" onClick={() => {
              const id = onAddOverlay?.({ text: "New text" });
              if (id) setSelectedOverlayId(id);
            }}>
              Add Overlay
            </button>
          </div>

          {selectedOverlay ? (
            <div className="main-composer-overlay-form">
              <label>
                <span>Text</span>
                <input
                  type="text"
                  value={selectedOverlay.text || ""}
                  maxLength={120}
                  onChange={(event) => onUpdateOverlay?.(selectedOverlay.id, { text: event.target.value })}
                />
              </label>
              <label>
                <span>Color</span>
                <input
                  type="color"
                  value={selectedOverlay.color || "#ffffff"}
                  onChange={(event) => onUpdateOverlay?.(selectedOverlay.id, { color: event.target.value })}
                />
              </label>
              <label>
                <span>Scale</span>
                <input
                  type="range"
                  min={0.4}
                  max={4}
                  step={0.05}
                  value={Number(selectedOverlay.scale || 1)}
                  onChange={(event) => onUpdateOverlay?.(selectedOverlay.id, { scale: Number(event.target.value) })}
                />
              </label>
              <button
                type="button"
                className="main-composer-nav-btn"
                onClick={() => {
                  onRemoveOverlay?.(selectedOverlay.id);
                  setSelectedOverlayId("");
                }}
              >
                <Trash2 size={14} />
                <span>Remove Overlay</span>
              </button>
            </div>
          ) : (
            <small>No overlay selected.</small>
          )}
        </div>
      </div>
    </div>
  );
}
