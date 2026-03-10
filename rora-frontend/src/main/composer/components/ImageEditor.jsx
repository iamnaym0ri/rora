import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { imagePreviewStyle } from "../lib/mediaBake.js";
import TextOverlayLayer from "./TextOverlayLayer.jsx";

const FILTER_PRESETS = [
  { key: "original", label: "Original", filters: { brightness: 100, contrast: 100, saturation: 100, warmth: 0, blur: 0, hue: 0, grayscale: 0, sepia: 0 } },
  { key: "soft", label: "Soft", filters: { brightness: 108, contrast: 92, saturation: 92, warmth: 8, blur: 0.2, hue: 0, grayscale: 0, sepia: 6 } },
  { key: "vivid", label: "Vivid", filters: { brightness: 104, contrast: 116, saturation: 128, warmth: 4, blur: 0, hue: 2, grayscale: 0, sepia: 0 } },
  { key: "mono", label: "Mono", filters: { brightness: 96, contrast: 110, saturation: 0, warmth: -8, blur: 0, hue: 0, grayscale: 100, sepia: 0 } },
  { key: "cool", label: "Cool", filters: { brightness: 98, contrast: 104, saturation: 106, warmth: -16, blur: 0, hue: -8, grayscale: 0, sepia: 0 } },
  { key: "dream", label: "Dream", filters: { brightness: 106, contrast: 90, saturation: 116, warmth: 12, blur: 1.2, hue: 5, grayscale: 0, sepia: 10 } },
  { key: "neon", label: "Neon", filters: { brightness: 104, contrast: 122, saturation: 142, warmth: -4, blur: 0, hue: 14, grayscale: 0, sepia: 0 } },
  { key: "pastel", label: "Pastel", filters: { brightness: 112, contrast: 84, saturation: 84, warmth: 10, blur: 0.4, hue: 4, grayscale: 6, sepia: 8 } },
  { key: "noir", label: "Noir", filters: { brightness: 86, contrast: 128, saturation: 0, warmth: -10, blur: 0, hue: 0, grayscale: 100, sepia: 6 } },
  { key: "vintage", label: "Vintage", filters: { brightness: 96, contrast: 94, saturation: 86, warmth: 20, blur: 0, hue: -5, grayscale: 10, sepia: 32 } },
  { key: "gold", label: "Gold", filters: { brightness: 102, contrast: 106, saturation: 96, warmth: 24, blur: 0, hue: -10, grayscale: 0, sepia: 42 } },
  { key: "film", label: "Film", filters: { brightness: 98, contrast: 108, saturation: 94, warmth: 6, blur: 0.3, hue: 0, grayscale: 14, sepia: 20 } },
  { key: "mist", label: "Mist", filters: { brightness: 110, contrast: 82, saturation: 88, warmth: -4, blur: 1.5, hue: 0, grayscale: 0, sepia: 0 } },
  { key: "ember", label: "Ember", filters: { brightness: 100, contrast: 118, saturation: 120, warmth: 30, blur: 0, hue: -14, grayscale: 0, sepia: 22 } },
  { key: "midnight", label: "Midnight", filters: { brightness: 80, contrast: 116, saturation: 92, warmth: -24, blur: 0.4, hue: -18, grayscale: 8, sepia: 0 } },
  { key: "frost", label: "Frost", filters: { brightness: 102, contrast: 102, saturation: 88, warmth: -28, blur: 0, hue: 9, grayscale: 6, sepia: 0 } },
];

const CROP_ASPECTS = [
  { key: "free", label: "Free", ratio: null },
  { key: "square", label: "1:1", ratio: 1 },
  { key: "portrait", label: "4:5", ratio: 4 / 5 },
  { key: "landscape", label: "16:9", ratio: 16 / 9 },
  { key: "story", label: "9:16", ratio: 9 / 16 },
];

function clamp(value, min, max) {
  const next = Number(value);
  if (!Number.isFinite(next)) return min;
  return Math.max(min, Math.min(max, next));
}

function filterSlider(label, value, min, max, step, onChange, ariaLabel = "") {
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
        aria-label={ariaLabel || label}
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
  const [cropDragging, setCropDragging] = useState(false);
  const [cropAspectMode, setCropAspectMode] = useState("free");
  const previewRef = useRef(null);
  const cropDragRef = useRef(null);
  const lastFreeCropRectRef = useRef({ x: 0, y: 0, w: 1, h: 1 });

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
  const filters = edit?.filters || {};
  const cropZoom = clamp(1 / Math.max(Number(cropRect.w || 1), Number(cropRect.h || 1)), 1, 4);
  const cropRatio = Number(cropRect.w || 1) / Math.max(Number(cropRect.h || 1), 0.001);

  const detectedAspectKey = useMemo(() => {
    const exact = CROP_ASPECTS.find((entry) => entry.ratio && Math.abs(entry.ratio - cropRatio) <= 0.03);
    return exact?.key || "free";
  }, [cropRatio]);

  const activeAspectKey = cropAspectMode === "free"
    ? "free"
    : detectedAspectKey === "free"
      ? cropAspectMode
      : detectedAspectKey;

  const updateCropRect = useCallback((updater) => {
    onEdit?.((current) => {
      const base = current || edit || {};
      const currentCrop = base.cropRect || { x: 0, y: 0, w: 1, h: 1 };
      const nextCandidate = typeof updater === "function"
        ? updater(currentCrop)
        : { ...currentCrop, ...(updater || {}) };
      const nextW = clamp(Number(nextCandidate.w ?? currentCrop.w), 0.05, 1);
      const nextH = clamp(Number(nextCandidate.h ?? currentCrop.h), 0.05, 1);
      const nextX = clamp(Number(nextCandidate.x ?? currentCrop.x), 0, 1 - nextW);
      const nextY = clamp(Number(nextCandidate.y ?? currentCrop.y), 0, 1 - nextH);
      return {
        ...base,
        cropRect: { x: nextX, y: nextY, w: nextW, h: nextH },
      };
    });
  }, [edit, onEdit]);

  const handleCropMove = useCallback((event) => {
    const state = cropDragRef.current;
    if (!state) return;
    const dx = (event.clientX - state.startX) / state.width;
    const dy = (event.clientY - state.startY) / state.height;
    const nextX = clamp(state.originX + dx, 0, 1 - state.w);
    const nextY = clamp(state.originY + dy, 0, 1 - state.h);
    updateCropRect((currentCrop) => ({
      ...currentCrop,
      x: nextX,
      y: nextY,
      w: state.w,
      h: state.h,
    }));
  }, [updateCropRect]);

  const stopCropDrag = useCallback(() => {
    cropDragRef.current = null;
    setCropDragging(false);
    window.removeEventListener("pointermove", handleCropMove);
    window.removeEventListener("pointerup", stopCropDrag);
    window.removeEventListener("pointercancel", stopCropDrag);
  }, [handleCropMove]);

  const beginCropDrag = useCallback((event) => {
    if (!previewRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const rect = previewRef.current.getBoundingClientRect();
    cropDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
      originX: Number(cropRect.x || 0),
      originY: Number(cropRect.y || 0),
      w: clamp(Number(cropRect.w || 1), 0.05, 1),
      h: clamp(Number(cropRect.h || 1), 0.05, 1),
    };
    setCropDragging(true);
    window.addEventListener("pointermove", handleCropMove);
    window.addEventListener("pointerup", stopCropDrag);
    window.addEventListener("pointercancel", stopCropDrag);
  }, [cropRect.h, cropRect.w, cropRect.x, cropRect.y, handleCropMove, stopCropDrag]);

  useEffect(() => () => stopCropDrag(), [stopCropDrag]);

  const applyFilterPreset = (preset) => {
    if (!preset?.filters) return;
    onEdit?.({
      ...edit,
      filters: {
        ...filters,
        ...preset.filters,
      },
    });
  };

  const applyCropZoom = (zoomValue) => {
    const zoom = clamp(zoomValue, 1, 4);
    updateCropRect((currentCrop) => {
      const modeRatio = CROP_ASPECTS.find((entry) => entry.key === cropAspectMode)?.ratio || null;
      const ratio = Number.isFinite(modeRatio)
        ? modeRatio
        : Math.max(0.2, Number(currentCrop.w || 1) / Math.max(Number(currentCrop.h || 1), 0.001));
      let nextW = clamp(1 / zoom, 0.2, 1);
      let nextH = clamp(nextW / ratio, 0.2, 1);
      if (nextH > 1) {
        nextH = 1;
        nextW = clamp(nextH * ratio, 0.2, 1);
      }
      if (nextW > 1) {
        nextW = 1;
        nextH = clamp(nextW / ratio, 0.2, 1);
      }
      return {
        ...currentCrop,
        w: nextW,
        h: nextH,
        x: clamp(Number(currentCrop.x || 0), 0, 1 - nextW),
        y: clamp(Number(currentCrop.y || 0), 0, 1 - nextH),
      };
    });
  };

  const applyCropAspect = (ratio) => {
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    updateCropRect((currentCrop) => {
      const area = clamp(Number(currentCrop.w || 1) * Number(currentCrop.h || 1), 0.04, 1);
      let nextW = Math.sqrt(area * ratio);
      let nextH = nextW / ratio;
      if (nextW > 1) {
        nextW = 1;
        nextH = 1 / ratio;
      }
      if (nextH > 1) {
        nextH = 1;
        nextW = ratio;
      }
      nextW = clamp(nextW, 0.2, 1);
      nextH = clamp(nextH, 0.2, 1);
      return {
        ...currentCrop,
        w: nextW,
        h: nextH,
        x: clamp(Number(currentCrop.x || 0), 0, 1 - nextW),
        y: clamp(Number(currentCrop.y || 0), 0, 1 - nextH),
      };
    });
  };

  useEffect(() => {
    if (cropAspectMode !== "free") return;
    lastFreeCropRectRef.current = {
      x: clamp(Number(cropRect.x || 0), 0, 1),
      y: clamp(Number(cropRect.y || 0), 0, 1),
      w: clamp(Number(cropRect.w || 1), 0.05, 1),
      h: clamp(Number(cropRect.h || 1), 0.05, 1),
    };
  }, [cropAspectMode, cropRect.h, cropRect.w, cropRect.x, cropRect.y]);

  return (
    <div className="main-composer-image-editor">
      <div className="main-composer-editor-preview" ref={previewRef}>
        <img
          src={asset.previewUrl}
          alt={asset.name || "preview"}
          style={previewStyle}
        />
        <div
          className={`main-composer-crop-frame${cropDragging ? " is-dragging" : ""}`}
          style={{
            left: `${cropRect.x * 100}%`,
            top: `${cropRect.y * 100}%`,
            width: `${cropRect.w * 100}%`,
            height: `${cropRect.h * 100}%`,
          }}
          onPointerDown={beginCropDrag}
          title="Drag crop box to reposition visible area."
        />
        <TextOverlayLayer
          overlays={overlays}
          selectedOverlayId={selectedOverlay?.id || ""}
          onSelect={(overlayId) => setSelectedOverlayId(overlayId)}
          onMove={(overlayId, patch) => onUpdateOverlay?.(overlayId, patch)}
        />
        <div className="main-composer-filter-rail" role="tablist" aria-label="Filter presets">
          {FILTER_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className="main-composer-filter-chip"
              onClick={() => applyFilterPreset(preset)}
              title={`Apply ${preset.label} filter`}
            >
              {preset.label}
            </button>
          ))}
        </div>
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
          }), "Adjust brightness to make the image lighter or darker.")}
          {filterSlider("Contrast", Number(edit?.filters?.contrast ?? 100), 0, 200, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), contrast: value },
          }), "Adjust contrast to increase or reduce visual depth.")}
          {filterSlider("Saturation", Number(edit?.filters?.saturation ?? 100), 0, 220, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), saturation: value },
          }), "Adjust saturation to control color intensity.")}
          {filterSlider("Warmth", Number(edit?.filters?.warmth ?? 0), -100, 100, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), warmth: value },
          }), "Adjust warmth to shift tones cooler or warmer.")}
          {filterSlider("Blur", Number(edit?.filters?.blur ?? 0), 0, 12, 0.1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), blur: value },
          }), "Adjust blur to soften or sharpen details.")}
        </div>

        <div className="main-composer-control-grid">
          {filterSlider("Crop Zoom", Number(cropZoom.toFixed(2)), 1, 4, 0.01, applyCropZoom, "Zoom into crop and then drag the crop frame to position it.")}
          <div className="main-composer-aspect-row" role="group" aria-label="Crop aspect ratio">
            {CROP_ASPECTS.map((option) => (
              <button
                key={option.key}
                type="button"
                className={`main-composer-aspect-chip${activeAspectKey === option.key ? " is-active" : ""}`}
                onClick={() => {
                  if (!option.ratio) {
                    setCropAspectMode("free");
                    updateCropRect({
                      ...lastFreeCropRectRef.current,
                    });
                    return;
                  }
                  if (cropAspectMode === "free") {
                    lastFreeCropRectRef.current = {
                      x: clamp(Number(cropRect.x || 0), 0, 1),
                      y: clamp(Number(cropRect.y || 0), 0, 1),
                      w: clamp(Number(cropRect.w || 1), 0.05, 1),
                      h: clamp(Number(cropRect.h || 1), 0.05, 1),
                    };
                  }
                  setCropAspectMode(option.key);
                  applyCropAspect(option.ratio);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
          {filterSlider("Hue Shift", Number(edit?.filters?.hue ?? 0), -180, 180, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), hue: value },
          }), "Shift all colors around the spectrum wheel.")}
          {filterSlider("Grayscale", Number(edit?.filters?.grayscale ?? 0), 0, 100, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), grayscale: value },
          }), "Reduce color for a monochrome look.")}
          {filterSlider("Sepia", Number(edit?.filters?.sepia ?? 0), 0, 100, 1, (value) => onEdit?.({
            ...edit,
            filters: { ...(edit?.filters || {}), sepia: value },
          }), "Add warm film-like tones to the image.")}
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
                  aria-label="Adjust overlay size to make text larger or smaller."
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
