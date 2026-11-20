// Release 2.2.19k.1 (laptop notes 6, owner 19 Nov: "If sharing a post then that the post image needs to show on that
// square"): the picture of a post in a built-in (name-keyed) Verse, for its link preview.
//
// Most of those posts are filled from licensed providers (the Pexels feed), so their picture lives on the provider's
// image host, not in Rora's storage. The preview browser only reaches Rora's own origins and only decodes bytes Rora
// wrote, so such a picture is fetched here, from the provider's own image host only, bounded in time and size, and
// re-encoded before the render page draws it (GET /api/share/preview-media/post/<id>/picture). Nothing is stored; a
// short memory cache keeps one capture from fetching the same picture twice.
import sharp from "sharp";
import { KNOWN_PROVIDER_HOSTS } from "../mediaArch/mediaContract.js";
import { fetchSourceImage } from "./sharePreviewImage.js";

/** The providers' image hosts (mediaContract's provider list without the page-only www.pexels.com). */
export const PROVIDER_PICTURE_HOSTS = Object.freeze(KNOWN_PROVIDER_HOSTS.filter((host) => host !== "www.pexels.com"));

/** The URL when it is an https picture on a provider's image host, else null. */
export function providerPictureUrl(url) {
  try {
    const target = new URL(String(url || ""));
    if (target.protocol !== "https:" || target.username || target.password || target.port) return null;
    return PROVIDER_PICTURE_HOSTS.includes(target.hostname) ? target.toString() : null;
  } catch {
    return null;
  }
}

const EDGE = 1600; // the largest frame is 1200 px wide; a little room for the page's cover crop
const CACHE_MS = 15 * 60 * 1000;
const CACHE_MAX = 24;
const cache = new Map(); // url -> { at, bytes }
const inFlight = new Map(); // url -> Promise

export function resetProviderPictureCache() {
  cache.clear();
  inFlight.clear();
}

async function fetchAndEncode(url, fetchImpl) {
  const origins = new Set([new URL(url).origin]);
  const source = await fetchSourceImage(url, { fetchImpl, origins });
  if (!source) return null;
  try {
    return await sharp(source, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: EDGE, height: EDGE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#000000" })
      .jpeg({ quality: 88 })
      .toBuffer();
  } catch {
    return null;
  }
}

/** The picture re-encoded as JPEG, or null (not a provider picture, unavailable, too large or not an image). */
export async function providerPictureJpeg(url, { fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  const target = providerPictureUrl(url);
  if (!target) return null;
  const hit = cache.get(target);
  if (hit && now() - hit.at < CACHE_MS) return hit.bytes;
  if (inFlight.has(target)) return inFlight.get(target);
  const pending = fetchAndEncode(target, fetchImpl).then((bytes) => {
    if (bytes) {
      cache.delete(target);
      cache.set(target, { at: now(), bytes });
      while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    }
    return bytes;
  }).finally(() => inFlight.delete(target));
  inFlight.set(target, pending);
  return pending;
}
