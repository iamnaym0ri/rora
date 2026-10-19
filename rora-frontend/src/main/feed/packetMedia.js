import { resolveMediaUrl } from '../../blocks/features/showcase/showcaseMedia.js';

export function getPacketAction(packet, key) {
  const actions = Array.isArray(packet?.payload?.actions) ? packet.payload.actions : [];
  return actions.find((action) => String(action?.key || "").toLowerCase() === String(key || "").toLowerCase()) || null;
}

export function isVideoMedia(item = {}) {
  if (String(item?.kind || "").toLowerCase() === "video") return true;
  const url = String(item?.url || "").toLowerCase();
  return /(\.mp4|\.webm|\.ogg|\.mov|\.m4v)(\?|#|$)/i.test(url);
}

export function normalizeMediaItem(raw, index = 0) {
  if (!raw || typeof raw !== "object") {
    return { key: `media-${index}`, kind: "image", url: "" };
  }
  const url = resolveMediaUrl(String(raw.url || raw.src || "").trim());
  const kind = String(raw.kind || raw.type || "image").toLowerCase() === "video" ? "video" : "image";
  return {
    key: `media-${index}-${url || "empty"}`,
    kind,
    url,
    width: Number(raw.w || raw.width || 0) || null,
    height: Number(raw.h || raw.height || 0) || null,
  };
}

export function isTileEligible(packet) {
  const mp = packet?.payload?.mediaPresentation;
  if (!mp || typeof mp !== "object") return false;
  const kind = String(mp.contentKind || "").toLowerCase();
  if (!["image", "slideshow"].includes(kind)) return false;
  const mediaItems = Array.isArray(mp.mediaItems) ? mp.mediaItems : [];
  return mediaItems.length > 0;
}

export function normalizeVerseKey(raw) {
  const key = String(raw || "").trim().toLowerCase();
  return key === "aesthetic" ? "aesthetics" : key;
}
