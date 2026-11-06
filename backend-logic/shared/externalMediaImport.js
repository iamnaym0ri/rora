// EXTERNAL MEDIA INTO ADMISSION (contract §1, row "External URL")
// ============================================================================
// A GIF chosen from Rora's GIF search arrives as a provider URL. It may enter a
// conversation only by being fetched from an allowlisted provider host into a
// staged private object, and then admitted like any other image. Any other URL
// is refused as `external_media_unverified`: an unverified link never bypasses
// admission, and a recipient never loads third-party bytes Rora did not screen.
import { fetchPublicAsset } from "./publicAssetFetch.js";
import https from "node:https";
import crypto from "node:crypto";
import { mediaError } from "./mediaErrors.js";

// Internal provenance only: multipart properties, JSON flags and copied file
// objects cannot mint this identity. Recheck the original bytes at staging.
const verifiedFiles = new WeakMap();
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
export function verifiedProviderGifSource(file) {
  const source = file && typeof file === 'object' ? verifiedFiles.get(file) : null;
  if (!source || !Buffer.isBuffer(file.buffer) || source.sourceSha256 !== digest(file.buffer)
      || source.mime !== file.mimetype) return null;
  return source;
}

// Provider CDN hosts only (not the provider's web pages or API hosts).
export const GIF_PROVIDER_HOSTS = Object.freeze({
  giphy: Object.freeze([/^media[0-9]?\.giphy\.com$/, /^i\.giphy\.com$/]),
  tenor: Object.freeze([/^media[0-9]?\.tenor\.com$/, /^c\.tenor\.com$/]),
});

export function isAllowlistedGifHost(hostname, provider) {
  const rules = GIF_PROVIDER_HOSTS[String(provider || "").toLowerCase()];
  const host = String(hostname || "").toLowerCase();
  return Boolean(rules && rules.some((rule) => rule.test(host)));
}

/** The provider URL as a URL when it is https, credential-free and on an allowlisted host; else null. */
export function allowlistedGifUrl(value, provider) {
  let url;
  try { url = new URL(String(value || "")); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.hash || (url.port && url.port !== "443")) return null;
  return isAllowlistedGifHost(url.hostname, provider) ? url : null;
}

function sniffImageMime(bytes) {
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6))) return "image/gif";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * Fetch a provider GIF into memory as an upload-shaped file. Every hop
 * (including redirects) must stay on the provider's allowlisted hosts and on a
 * public address (fetchPublicAsset pins the validated DNS answer).
 */
export async function fetchAllowlistedGif({ url, provider }, { fetchAsset = fetchPublicAsset, maxBytes = 12 * 1024 * 1024, timeoutMs = 10_000, verifiedPath = null } = {}) {
  const start = allowlistedGifUrl(url, provider);
  if (!start) throw mediaError("external_media_unverified");
  const guardedRequest = (target, options, callback) => {
    if (!allowlistedGifUrl(target.href, provider) || (verifiedPath && target.pathname !== verifiedPath)) {
      throw mediaError("external_media_unverified");
    }
    return https.request(target, options, callback);
  };
  let response;
  try {
    response = await fetchAsset(start.href, { maxBytes, timeoutMs, request: guardedRequest, headers: { Accept: "image/gif,image/webp" } });
  } catch (error) {
    if (error?.code === "external_media_unverified" || error?.code === "external_asset_destination_denied") throw mediaError("external_media_unverified", { cause: error });
    if (/external_asset_size_limit/.test(String(error?.message))) throw mediaError("file_too_large", { cause: error, source: "provider" });
    throw mediaError("media_upload_transient", { cause: error, reason: "provider_fetch_failed" });
  }
  if (response.status >= 500 || response.status === 408 || response.status === 429) {
    throw mediaError("media_upload_transient", { reason: "provider_fetch_failed" });
  }
  if (response.status !== 200) throw mediaError("external_media_unverified");
  const buffer = Buffer.from(await response.arrayBuffer());
  const mimetype = sniffImageMime(buffer);
  if (!mimetype) throw mediaError("invalid_media_bytes");
  return { buffer, mimetype, originalname: mimetype === "image/gif" ? "gif.gif" : "gif.webp", size: buffer.length };
}

async function resolveProvider(descriptor) {
  return (await import('../roraArch/services/gifProxyService.js')).resolveConfiguredGif(descriptor);
}

// GIPHY may put one v1.<base64url metadata> segment immediately after /media/.
// Its search/by-ID tracking differs. Remove ONLY that segment for comparison;
// the item ID and the entire remaining rendition/file path must still agree.
// This is never a fetch URL: downloads keep the untouched by-ID URL and guard.
function giphyResourcePath(url, providerId) {
  const path = url.pathname.replace(/^\/media\/v1\.[A-Za-z0-9_-]+\//, '/media/');
  const prefix = `/media/${providerId}/`;
  return path.startsWith(prefix) && path.length > prefix.length ? path : null;
}

/**
 * W-10 prerequisite: server-verified provider identity, then bounded private
 * import. Query parameters supplied by the client are never fetched; provider
 * tracking parameters may differ between search and by-ID responses. The
 * item/rendition/file path must agree after removing only GIPHY's tracking
 * prefix on allowlisted provider origins. A same-host redirect to another
 * resource is refused too. Provenance grants no screening exemption:
 * stageUpload still runs L1, then records a durable binding to the stored bytes.
 */
export async function fetchVerifiedProviderGif({ url, provider, providerId }, { resolveGif = resolveProvider, ...fetchOptions } = {}) {
  const requested = allowlistedGifUrl(url, provider);
  if (!requested || provider !== 'giphy' || !/^[A-Za-z0-9_-]{1,100}$/.test(String(providerId || ''))) {
    throw mediaError('external_media_unverified');
  }
  const item = await resolveGif({ provider, providerId });
  const canonical = allowlistedGifUrl(item?.url, provider);
  const canonicalPath = canonical && giphyResourcePath(canonical, providerId);
  if (!canonicalPath || item?.id !== providerId || canonicalPath !== giphyResourcePath(requested, providerId)) {
    throw mediaError('external_media_unverified');
  }
  const file = await fetchAllowlistedGif({ url: canonical.href, provider }, { ...fetchOptions, verifiedPath: canonical.pathname });
  verifiedFiles.set(file, Object.freeze({ provider, providerId, sourceSha256: digest(file.buffer), mime: file.mimetype }));
  return file;
}
