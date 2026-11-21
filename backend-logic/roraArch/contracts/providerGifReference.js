// REFINEMENT List 01 S4 (owner decision M1 + L1, 21 Nov 2026): a picker GIF in a direct message is a
// GIPHY reference, shown straight from GIPHY's CDN. Rora never fetches, scans or stores it.
//
// The reference is minted ONLY by the server (gifProxyService.resolvePickerGifReference: GIPHY by id, rating
// g/pg/y, CDN allowlist). It lives where the media-admission trigger never looks, so a GIF-only message is
// delivered at once:
//   Main DMs    main_messages.meta.providerGif   (a client-supplied value is stripped on every write)
//   Look Into   dm_messages.provider_gif         (migration REFINEMENT_2026-11-21_01; server writes only)
// Reads hand it to clients as one more `attachments` item, {type:'gif', …, url:<GIPHY CDN>}, which the installed
// clients (2.2.14 and 2.2.19p) already render as a plain image. Every read re-validates it, so a value that is
// not a GIPHY CDN reference (a malformed row, a value planted before this change) never reaches a client.
// Channel Hub GIFs are unchanged (re-hosted and scanned): old hub clients load attachments only from Rora.

/** GIPHY's media CDN only (not its web pages or API). */
const GIPHY_CDN_HOST = /^(?:media[0-9]?\.giphy\.com|i\.giphy\.com)$/;
const PROVIDER_ID = /^[A-Za-z0-9_-]{1,100}$/;
/** The picker searches at `pg`; GIPHY's ratings at or below it. */
export const PICKER_GIF_RATINGS = Object.freeze(new Set(["y", "g", "pg"]));
/** The server-only field on main_messages.meta. */
export const MAIN_PROVIDER_GIF_FIELD = "providerGif";

/** The URL as a string when it is https, credential-free, default-port and on GIPHY's CDN; else null. */
export function giphyCdnUrl(value) {
  if (typeof value !== "string" || !value || value.length > 2000) return null;
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.hash || (url.port && url.port !== "443")) return null;
  return GIPHY_CDN_HOST.test(url.hostname.toLowerCase()) ? url.href : null;
}

const dimension = (value) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n <= 10000 ? n : null;
};

/** A stored or freshly resolved reference, re-validated; null when it is not a GIPHY CDN reference. */
export function providerGifReference(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (value.provider !== "giphy" || !PROVIDER_ID.test(String(value.providerId || ""))) return null;
  const url = giphyCdnUrl(value.url);
  if (!url) return null;
  return Object.freeze({
    provider: "giphy",
    providerId: String(value.providerId),
    url,
    previewUrl: giphyCdnUrl(value.previewUrl),
    width: dimension(value.width),
    height: dimension(value.height),
  });
}

/** The attachment item clients render (the shape installed builds already show as an image). */
export function providerGifAttachment(value) {
  const ref = providerGifReference(value);
  return ref ? { type: "gif", name: "GIF", ...ref } : null;
}

/** `attachments` plus the GIF, when the stored reference is valid. Never mutates its input. */
export function withProviderGifAttachment(attachments, value) {
  const gif = providerGifAttachment(value);
  const list = Array.isArray(attachments) ? attachments : [];
  return gif ? [...list, gif] : list;
}
