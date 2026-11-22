/**
 * Storage URL Resolution Helper
 *
 * Resolves Supabase Storage object keys to full public URLs.
 * Used by verse metadata registry and any future asset pipelines.
 *
 * Cache-buster: appends ?v=<cacheBuster> to resolved URLs so replacing
 * a storage object with the same filename is reflected in clients immediately.
 */

import { projectStorageObject } from "../mediaArch/mediaProjection.js";

const BUCKET = "rora-media";
// Same bucket, named separately at the projection seam so the two uses do not
// silently share one constant if either ever becomes configurable.
const VERSE_VISUAL_BUCKET = process.env.SUPABASE_MEDIA_BUCKET || BUCKET;

/**
 * Derive the storage base URL from SUPABASE_URL env.
 * Format: https://<project>.supabase.co/storage/v1/object/public/rora-media/
 */
function getStorageBaseUrl() {
  const base = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  if (!base) return null;
  return `${base}/storage/v1/object/public/${BUCKET}`;
}

/**
 * Append a cache-buster query parameter to a URL.
 * @param {string|null} url
 * @param {string|number|null|undefined} cacheBuster
 * @returns {string|null}
 */
export function appendCacheBuster(url, cacheBuster) {
  if (!url || typeof url !== "string") return url;
  const normalized = normalizeCacheBuster(cacheBuster);
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encodeURIComponent(normalized)}`;
}

/**
 * Normalize a cacheBuster value to a safe string.
 * @param {string|number|null|undefined} value
 * @returns {string}
 */
function normalizeCacheBuster(value) {
  if (value == null) return "1";
  if (typeof value === "number" && Number.isFinite(value)) return String(Math.trunc(value));
  const trimmed = String(value).trim();
  return trimmed || "1";
}

/**
 * Resolve an object key to a full public URL.
 * @param {string|null|undefined} objectKey - Storage path relative to bucket root
 * @returns {string|null} Full public URL or null if key is empty
 *
 * @example
 * resolvePublicStorageUrl("verse/aesthetics/displayImages/AestheticHero.jpg")
 * // => "https://tsghh....supabase.co/storage/v1/object/public/rora-media/verse/aesthetics/displayImages/AestheticHero.jpg"
 */
export function resolvePublicStorageUrl(objectKey) {
  if (!objectKey || typeof objectKey !== "string") return null;
  const base = getStorageBaseUrl();
  if (!base) return null;
  const cleanKey = objectKey.replace(/^\/+/, "");
  return `${base}/${cleanKey}`;
}

/**
 * Resolve a verse assets object into full visual URLs with cache-buster.
 *
 * BROWSER-FACING, and the only function in this module that is: every caller
 * (verse metadata registry, main controller, seed-asset feed items) puts the
 * result straight into an API response. So the URLs are projected onto the Rora
 * media origin here.
 *
 * `resolvePublicStorageUrl` above is deliberately NOT projected. Its other
 * caller — seedAssetPromotionService — PERSISTS what it returns, and a
 * projected URL must never be written to a row.
 *
 * @param {Object|null} assets - { heroPath, backgroundPath, searchGifPath, carouselPaths, cacheBuster? }
 * @returns {Object} { heroUrl, backgroundUrl, searchGifUrl, carouselUrls }
 */
export function resolveVerseVisuals(assets) {
  if (!assets || typeof assets !== "object") {
    return { heroUrl: null, backgroundUrl: null, searchGifUrl: null, carouselUrls: [] };
  }

  const cb = assets.cacheBuster;

  // Projected from the object key rather than from a URL: these paths are
  // stored as keys, so the Rora media URL is derived directly and no Storage
  // URL is ever constructed on the way.
  // REFINEMENT List 02 S2: the cache-buster goes INTO the projection, so the
  // gateway signs it (`vs`) and the device may keep the bytes; a bump is a new
  // signed URL. The unprojected fallback keeps the plain `?v=`.
  const version = normalizeCacheBuster(cb);
  const browserUrl = (objectKey) =>
    projectStorageObject({ bucket: VERSE_VISUAL_BUCKET, objectKey, query: { v: version } })
    || appendCacheBuster(resolvePublicStorageUrl(objectKey), cb);

  const heroRaw = browserUrl(assets.heroPath);
  const bgRaw = browserUrl(assets.backgroundPath);
  const gifRaw = browserUrl(assets.searchGifPath);
  const carouselRaw = Array.isArray(assets.carouselPaths)
    ? assets.carouselPaths.map(browserUrl).filter(Boolean)
    : [];

  return {
    heroUrl: heroRaw || null,
    backgroundUrl: bgRaw || null,
    searchGifUrl: gifRaw || null,
    carouselUrls: carouselRaw,
  };
}
