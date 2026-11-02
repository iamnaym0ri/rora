import { boundedStageTask } from '../../../platform/stageTransport.js';

function clamp(value, min, max) {
  const next = Number(value);
  if (!Number.isFinite(next)) return min;
  return Math.max(min, Math.min(max, next));
}

function toNumber(value, fallback = 0) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function createImageBitmapFromFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Failed to decode image."));
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildFilterString(filters = {}) {
  const brightness = clamp(toNumber(filters.brightness, 100), 0, 200);
  const contrast = clamp(toNumber(filters.contrast, 100), 0, 200);
  const saturation = clamp(toNumber(filters.saturation, 100), 0, 220);
  const blur = clamp(toNumber(filters.blur, 0), 0, 12);
  const hue = clamp(toNumber(filters.hue, 0), -180, 180);
  const grayscale = clamp(toNumber(filters.grayscale, 0), 0, 100);
  const sepia = clamp(toNumber(filters.sepia, 0), 0, 100);

  return [
    `brightness(${brightness}%)`,
    `contrast(${contrast}%)`,
    `saturate(${saturation}%)`,
    `hue-rotate(${hue}deg)`,
    `grayscale(${grayscale}%)`,
    `sepia(${sepia}%)`,
    `blur(${blur}px)`,
  ].join(" ");
}

function applyWarmthOverlay(ctx, width, height, warmth = 0) {
  const signed = clamp(toNumber(warmth, 0), -100, 100);
  if (Math.abs(signed) < 0.1) return;

  const strength = Math.min(Math.abs(signed) / 100, 1) * 0.22;
  if (signed > 0) {
    ctx.fillStyle = `rgba(255, 158, 68, ${strength})`;
  } else {
    ctx.fillStyle = `rgba(86, 148, 255, ${strength})`;
  }
  ctx.fillRect(0, 0, width, height);
}

function drawTextOverlays(ctx, overlays = [], width, height) {
  if (!Array.isArray(overlays) || overlays.length === 0) return;

  overlays.forEach((overlay) => {
    const text = String(overlay?.text || "").trim();
    if (!text) return;

    const x = clamp(toNumber(overlay?.x, 0.5), 0, 1) * width;
    const y = clamp(toNumber(overlay?.y, 0.5), 0, 1) * height;
    const scale = clamp(toNumber(overlay?.scale, 1), 0.4, 4);
    const weight = Number.isFinite(Number(overlay?.weight)) ? Number(overlay.weight) : 600;
    const align = ["left", "center", "right"].includes(overlay?.align) ? overlay.align : "center";
    const color = String(overlay?.color || "#ffffff");

    const fontSize = Math.round(Math.max(18, Math.min(width, height) * 0.045 * scale));
    ctx.save();
    ctx.font = `${weight} ${fontSize}px Sora, 'Space Grotesk', sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.shadowColor = "rgba(0,0,0,.45)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;

    const lines = text.split(/\n+/).slice(0, 5);
    lines.forEach((line, index) => {
      const lineY = y + index * (fontSize * 1.1);
      ctx.fillText(line, x, lineY);
    });
    ctx.restore();
  });
}

function normalizeCropRect(cropRect = {}) {
  return {
    x: clamp(toNumber(cropRect.x, 0), 0, 1),
    y: clamp(toNumber(cropRect.y, 0), 0, 1),
    w: clamp(toNumber(cropRect.w, 1), 0.05, 1),
    h: clamp(toNumber(cropRect.h, 1), 0.05, 1),
  };
}

function normalizeRotation(rotation = 0) {
  const raw = Math.round(toNumber(rotation, 0));
  const snapped = Math.round(raw / 90) * 90;
  const normalized = ((snapped % 360) + 360) % 360;
  return [0, 90, 180, 270].includes(normalized) ? normalized : 0;
}

function canvasToBlob(canvas, type = "image/jpeg", quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Unable to export edited image."));
        return;
      }
      resolve(blob);
    }, type, quality);
  });
}

export async function bakeImageFile(file, edit = {}, { outputType = "image/jpeg", quality = 0.92 } = {}) {
  const image = await createImageBitmapFromFile(file);
  const cropRect = normalizeCropRect(edit?.cropRect || {});
  const rotation = normalizeRotation(edit?.rotation || 0);
  const filters = edit?.filters || {};
  const overlays = Array.isArray(edit?.overlays) ? edit.overlays : [];

  const sx = Math.round(cropRect.x * image.naturalWidth);
  const sy = Math.round(cropRect.y * image.naturalHeight);
  const sw = Math.max(1, Math.round(cropRect.w * image.naturalWidth));
  const sh = Math.max(1, Math.round(cropRect.h * image.naturalHeight));

  const rotated = rotation === 90 || rotation === 270;
  const canvas = document.createElement("canvas");
  canvas.width = rotated ? sh : sw;
  canvas.height = rotated ? sw : sh;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Unable to open image editor context.");
  }

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.filter = buildFilterString(filters);
  ctx.drawImage(image, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();

  applyWarmthOverlay(ctx, canvas.width, canvas.height, filters?.warmth);
  drawTextOverlays(ctx, overlays, canvas.width, canvas.height);

  const blob = await canvasToBlob(canvas, outputType, quality);
  const nameBase = String(file?.name || "image")
    .replace(/\.[a-z0-9]+$/i, "")
    .slice(0, 48);
  const extension = outputType.includes("webp") ? "webp" : "jpg";
  return new File([blob], `${nameBase}-edited.${extension}`, {
    type: outputType,
    lastModified: Date.now(),
  });
}

export function imagePreviewStyle(edit = {}) {
  const filters = edit?.filters || {};
  const rotation = normalizeRotation(edit?.rotation || 0);
  return {
    filter: buildFilterString(filters),
    transform: `rotate(${rotation}deg)`,
  };
}

// The same edited bytes feed pick-time staging and Publish. Re-rendering an
// unchanged edit must not silently allocate another upload.
const bakedFiles = new WeakMap();
export function cachedBakeImageFile(file, edit) {
  let versions = bakedFiles.get(file);
  if (!versions) { versions = new Map(); bakedFiles.set(file, versions); }
  const key = JSON.stringify(edit);
  if (!versions.has(key)) {
    const pending = boundedStageTask(() => bakeImageFile(file, edit));
    versions.set(key, pending);
    void pending.catch(() => { versions.delete(key); });
    while (versions.size > 8) versions.delete(versions.keys().next().value);
  }
  return versions.get(key);
}
