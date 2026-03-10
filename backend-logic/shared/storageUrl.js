/**
 * Storage URL Resolution Helper
 *
 * Resolves Supabase Storage object keys to full public URLs.
 * Used by verse metadata registry and any future asset pipelines.
 */

const BUCKET = "rora-media";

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
 * Resolve a verse assets object into full visual URLs.
 * @param {Object|null} assets - { heroPath, backgroundPath, searchGifPath, carouselPaths }
 * @returns {Object} { heroUrl, backgroundUrl, searchGifUrl, carouselUrls }
 */
export function resolveVerseVisuals(assets) {
  if (!assets || typeof assets !== "object") {
    return { heroUrl: null, backgroundUrl: null, searchGifUrl: null, carouselUrls: [] };
  }
  return {
    heroUrl: resolvePublicStorageUrl(assets.heroPath),
    backgroundUrl: resolvePublicStorageUrl(assets.backgroundPath),
    searchGifUrl: resolvePublicStorageUrl(assets.searchGifPath),
    carouselUrls: Array.isArray(assets.carouselPaths)
      ? assets.carouselPaths.map(resolvePublicStorageUrl).filter(Boolean)
      : [],
  };
}
