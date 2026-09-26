import { CONTENT_TYPES, LIMITS, normalizeComposerType } from "./composerContracts.js";

const IMAGE_MIME_PREFIX = "image/";
const VIDEO_MIME_PREFIX = "video/";
// Mirrors the existing /content/create multipart contract; the server still verifies bytes.
const UPLOAD_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm"]);

export function toAssetId(file, index = 0) {
  const seed = `${file?.name || "file"}-${file?.size || 0}-${file?.lastModified || Date.now()}-${index}`;
  return `asset-${seed}`;
}

export function classifyFile(file) {
  if (!file) return "unknown";
  const mime = String(file.type || "").toLowerCase();
  const name = String(file.name || "").toLowerCase();

  if (mime.startsWith(IMAGE_MIME_PREFIX) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name)) {
    return "image";
  }
  if (mime.startsWith(VIDEO_MIME_PREFIX) || /\.(mp4|mov|webm|m4v|avi|mkv)$/i.test(name)) {
    return "video";
  }
  return "unknown";
}

export function isImageAsset(asset = {}) {
  return String(asset.kind || "") === "image";
}

export function isVideoAsset(asset = {}) {
  return String(asset.kind || "") === "video";
}

export function createMediaAsset(file, index = 0) {
  const kind = classifyFile(file);
  return {
    id: toAssetId(file, index),
    file,
    kind,
    name: String(file?.name || "file"),
    size: Number(file?.size || 0),
    previewUrl: URL.createObjectURL(file),
  };
}

export function revokeMediaAsset(asset = {}) {
  const url = String(asset.previewUrl || "").trim();
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // ignore
  }
}

export function revokeMediaAssets(list = []) {
  (Array.isArray(list) ? list : []).forEach((asset) => revokeMediaAsset(asset));
}

export function toAcceptString(contentType) {
  const type = normalizeComposerType(contentType);
  if (type === CONTENT_TYPES.TWEET || type === CONTENT_TYPES.POST) return [...UPLOAD_MIME].join(",");
  return "image/*";
}

export function normalizeIncomingAssets(contentType, currentAssets = [], files = []) {
  const type = normalizeComposerType(contentType);
  const next = [...(Array.isArray(currentAssets) ? currentAssets : [])];
  const errors = [];

  const incoming = Array.isArray(files)
    ? files
    : Array.from(files || []);

  for (let index = 0; index < incoming.length; index += 1) {
    const file = incoming[index];
    const kind = classifyFile(file);

    if (kind === "unknown" || !UPLOAD_MIME.has(String(file?.type || "").toLowerCase())) {
      errors.push(`${file?.name || "File"} is not a supported image/video.`);
      continue;
    }

    if (!file.size || file.size > LIMITS.maxMediaBytes) {
      errors.push(`${file?.name || "File"} must be no larger than 8 MB.`);
      continue;
    }

    if (type === CONTENT_TYPES.TWEET || type === CONTENT_TYPES.POST) {
      if (next.length >= LIMITS.maxMediaFiles) {
        errors.push(`You can attach up to ${LIMITS.maxMediaFiles} media files.`);
        continue;
      }
      next.push(createMediaAsset(file, next.length + index));
    }
  }

  return { nextAssets: next, errors };
}

export function bytesToSize(bytes = 0) {
  const value = Number(bytes || 0);
  if (!Number.isFinite(value) || value <= 0) return "0 B";
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB"];
  let next = value / 1024;
  let unitIndex = 0;
  while (next >= 1024 && unitIndex < units.length - 1) {
    next /= 1024;
    unitIndex += 1;
  }
  return `${next.toFixed(next >= 100 ? 0 : 1)} ${units[unitIndex]}`;
}

export function toFileList(filesLike) {
  if (Array.isArray(filesLike)) return filesLike;
  return Array.from(filesLike || []);
}
