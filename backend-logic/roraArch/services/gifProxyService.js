/**
 * GIF Proxy Service
 *
 * Server-side GIPHY proxy with caching, rate limiting, and privacy protection.
 * The frontend NEVER calls GIPHY directly — all requests go through this service.
 *
 * Privacy guarantees:
 * - No user IP, User-Agent, Referer, or X-Forwarded-For forwarded to GIPHY
 * - No user identifiers appended to GIPHY query strings
 * - Search query text not logged in production
 */

import axios from "axios";
import { rateLimitKeyed } from "../../shared/rateLimit.js";
import { logger } from "../../shared/logger.js";
import { mediaError } from "../../shared/mediaErrors.js";
import { PICKER_GIF_RATINGS, providerGifReference } from "../contracts/providerGifReference.js";

// ─── Environment ────────────────────────────────────────────────────

const GIPHY_API_KEY = process.env.GIPHY_API_KEY || "";
const GIPHY_DEFAULT_RATING = process.env.GIPHY_DEFAULT_RATING || "pg";
const GIPHY_DEFAULT_LANG = process.env.GIPHY_DEFAULT_LANG || "en";
const GIPHY_HTTP_TIMEOUT_MS = Number(process.env.GIPHY_HTTP_TIMEOUT_MS) || 5000;
const GIPHY_CACHE_TTL_S = Number(process.env.GIPHY_CACHE_TTL_S) || 300;
const GIPHY_CACHE_MAX_ENTRIES = Number(process.env.GIPHY_CACHE_MAX_ENTRIES) || 2000;
const GIPHY_PROXY_ENABLED = (process.env.GIPHY_PROXY_ENABLED ?? "1") === "1";

const ALLOWED_RATINGS = new Set(["g", "pg", "pg-13"]);
const MAX_RATING = "pg-13";
const ALLOWED_PROVIDERS = new Set(["giphy"]);
const ALLOWED_MEDIA_TYPES = new Set(["gif", "sticker", "both"]);

// ─── In-Memory Cache (bounded, insertion-order eviction) ────────────

const cache = new Map();

function cacheKey(endpoint, params) {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return `giphy:${endpoint}:${sorted}`;
}

function cacheGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.payload;
}

function cacheSet(key, payload, ttlSeconds) {
  const ttl = Math.min(ttlSeconds, 600); // cap 10 min
  if (cache.size >= GIPHY_CACHE_MAX_ENTRIES) {
    // Evict oldest entry (first inserted)
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, {
    expiresAt: Date.now() + ttl * 1000,
    payload,
  });
}

// ─── Per-Session Rate Limiter (30 req/min, distributed) ─────────────

async function checkGifRateLimit(sessionId) {
  if (!sessionId) return true; // no session = allow (requireAuth should catch)
  const result = await rateLimitKeyed({ key: `gif:${sessionId}`, windowSec: 60, limit: 30 });
  return result.allowed;
}

// ─── GIPHY API Client ───────────────────────────────────────────────

const giphyClient = axios.create({
  timeout: GIPHY_HTTP_TIMEOUT_MS,
  headers: {
    "User-Agent": "RoraBackend/1.0",
  },
});

function getGiphyBaseUrl(endpoint, media) {
  const type = media === "sticker" ? "stickers" : "gifs";
  return `https://api.giphy.com/v1/${type}/${endpoint}`;
}

function normalizeGiphyItem(item) {
  const images = item.images || {};
  const original = images.original || {};
  const preview =
    images.fixed_width_downsampled || images.preview_gif || images.fixed_width_small || {};
  const mp4 = images.original_mp4 || {};

  const width = Number(original.width) || null;
  const height = Number(original.height) || null;

  return {
    id: item.id || null,
    url: original.url || null,
    previewUrl: preview.url || null,
    mp4Url: mp4.mp4 || null,
    width,
    height,
    aspect: width && height ? +(width / height).toFixed(3) : null,
    title: item.title || null,
    pageUrl: item.url || null,
  };
}

async function callGiphy(endpoint, params) {
  const url = getGiphyBaseUrl(endpoint, params._media);
  const { _media, ...queryParams } = params;

  const { data } = await giphyClient.get(url, {
    params: {
      api_key: GIPHY_API_KEY,
      ...queryParams,
    },
  });

  return data;
}

// ─── Route Handlers ─────────────────────────────────────────────────

export async function searchGifs(req, res) {
  if (!GIPHY_PROXY_ENABLED) {
    return res.status(503).json({ message: "GIF proxy disabled", code: "provider_disabled" });
  }
  if (!GIPHY_API_KEY) {
    return res.status(503).json({ message: "GIF provider not configured", code: "provider_not_configured" });
  }

  const sessionId = req.sessionID || req.session?.id;
  if (!(await checkGifRateLimit(sessionId))) {
    return res.status(429).json({ message: "Rate limit exceeded", code: "rate_limited" });
  }

  const q = String(req.query.q || "").trim();
  if (!q) {
    return res.status(400).json({ message: "q parameter is required", code: "missing_query" });
  }

  const limit = Math.max(1, Math.min(Number(req.query.limit) || 24, 50));
  const offset = Math.max(0, Number(req.query.pos) || 0);
  const media = ALLOWED_MEDIA_TYPES.has(req.query.media) ? req.query.media : "gif";
  const lang = String(req.query.lang || GIPHY_DEFAULT_LANG).slice(0, 5);

  let rating = String(req.query.rating || GIPHY_DEFAULT_RATING).toLowerCase();
  if (!ALLOWED_RATINGS.has(rating)) {
    if (rating === "r") {
      rating = MAX_RATING; // cap to pg-13 by policy
    } else {
      return res.status(400).json({ message: "Invalid rating", code: "invalid_rating" });
    }
  }

  const cacheParams = { q, limit, offset, rating, lang, media };
  const key = cacheKey("search", cacheParams);
  const cached = cacheGet(key);
  if (cached) {
    return res.json({ ...cached, cached: true, ttlSeconds: GIPHY_CACHE_TTL_S });
  }

  try {
    const mediaTypes = media === "both" ? ["gif", "sticker"] : [media];
    let allResults = [];
    let nextPos = null;

    for (const mt of mediaTypes) {
      const data = await callGiphy("search", {
        q,
        limit,
        offset,
        rating,
        lang,
        _media: mt,
      });

      const items = (data.data || []).map(normalizeGiphyItem);
      allResults.push(...items);

      const pagination = data.pagination || {};
      const totalCount = pagination.total_count || 0;
      const nextOffset = (pagination.offset || offset) + items.length;
      if (nextOffset < totalCount && items.length > 0) {
        nextPos = String(nextOffset);
      }
    }

    const payload = {
      provider: "giphy",
      query: { q, limit, pos: String(offset), rating, lang, media },
      nextPos,
      results: allResults.slice(0, limit),
    };

    cacheSet(key, payload, GIPHY_CACHE_TTL_S);

    return res.json({ ...payload, cached: false, ttlSeconds: GIPHY_CACHE_TTL_S });
  } catch (err) {
    logger.error({ err, context: "searchGifs" }, "GIF proxy search failed");
    if (err.code === "ECONNABORTED" || err.message?.includes("timeout")) {
      return res.status(502).json({ message: "GIF provider unavailable", code: "provider_unavailable" });
    }
    if (err.response?.status === 429) {
      return res.status(502).json({ message: "GIF provider rate limited", code: "provider_rate_limited" });
    }
    return res.status(502).json({ message: "GIF provider unavailable", code: "provider_unavailable" });
  }
}

export async function trendingGifs(req, res) {
  if (!GIPHY_PROXY_ENABLED) {
    return res.status(503).json({ message: "GIF proxy disabled", code: "provider_disabled" });
  }
  if (!GIPHY_API_KEY) {
    return res.status(503).json({ message: "GIF provider not configured", code: "provider_not_configured" });
  }

  const sessionId = req.sessionID || req.session?.id;
  if (!(await checkGifRateLimit(sessionId))) {
    return res.status(429).json({ message: "Rate limit exceeded", code: "rate_limited" });
  }

  const limit = Math.max(1, Math.min(Number(req.query.limit) || 24, 50));
  const offset = Math.max(0, Number(req.query.pos) || 0);
  const media = ALLOWED_MEDIA_TYPES.has(req.query.media) ? req.query.media : "gif";

  let rating = String(req.query.rating || GIPHY_DEFAULT_RATING).toLowerCase();
  if (!ALLOWED_RATINGS.has(rating)) {
    if (rating === "r") {
      rating = MAX_RATING;
    } else {
      return res.status(400).json({ message: "Invalid rating", code: "invalid_rating" });
    }
  }

  const cacheParams = { limit, offset, rating, media };
  const key = cacheKey("trending", cacheParams);
  const cached = cacheGet(key);
  if (cached) {
    return res.json({ ...cached, cached: true, ttlSeconds: GIPHY_CACHE_TTL_S });
  }

  try {
    const data = await callGiphy("trending", {
      limit,
      offset,
      rating,
      _media: media,
    });

    const items = (data.data || []).map(normalizeGiphyItem);
    const pagination = data.pagination || {};
    const totalCount = pagination.total_count || 0;
    const nextOffset = (pagination.offset || offset) + items.length;
    const nextPos = nextOffset < totalCount && items.length > 0 ? String(nextOffset) : null;

    const payload = {
      provider: "giphy",
      query: { q: null, limit, pos: String(offset), rating, lang: null, media },
      nextPos,
      results: items,
    };

    cacheSet(key, payload, GIPHY_CACHE_TTL_S);

    return res.json({ ...payload, cached: false, ttlSeconds: GIPHY_CACHE_TTL_S });
  } catch (err) {
    logger.error({ err, context: "trendingGifs" }, "GIF proxy trending lookup failed");
    if (err.code === "ECONNABORTED" || err.message?.includes("timeout")) {
      return res.status(502).json({ message: "GIF provider unavailable", code: "provider_unavailable" });
    }
    return res.status(502).json({ message: "GIF provider unavailable", code: "provider_unavailable" });
  }
}

export async function getGifById(req, res) {
  if (!GIPHY_PROXY_ENABLED) {
    return res.status(503).json({ message: "GIF proxy disabled", code: "provider_disabled" });
  }
  if (!GIPHY_API_KEY) {
    return res.status(503).json({ message: "GIF provider not configured", code: "provider_not_configured" });
  }

  const sessionId = req.sessionID || req.session?.id;
  if (!(await checkGifRateLimit(sessionId))) {
    return res.status(429).json({ message: "Rate limit exceeded", code: "rate_limited" });
  }

  const gifId = String(req.params.id || "").trim();
  if (!gifId) {
    return res.status(400).json({ message: "GIF ID is required", code: "missing_id" });
  }

  const key = cacheKey("byId", { id: gifId });
  const cached = cacheGet(key);
  if (cached) {
    return res.json({ ...cached, cached: true });
  }

  try {
    const { data } = await giphyClient.get(`https://api.giphy.com/v1/gifs/${encodeURIComponent(gifId)}`, {
      params: { api_key: GIPHY_API_KEY },
    });

    if (!data?.data) {
      return res.status(404).json({ message: "GIF not found", code: "not_found" });
    }

    const item = normalizeGiphyItem(data.data);
    const payload = { provider: "giphy", item };

    cacheSet(key, payload, GIPHY_CACHE_TTL_S);

    return res.json({ ...payload, cached: false });
  } catch (err) {
    logger.error({ err, context: "getGifById" }, "GIF proxy get-by-id failed");
    if (err.response?.status === 404) {
      return res.status(404).json({ message: "GIF not found", code: "not_found" });
    }
    return res.status(502).json({ message: "GIF provider unavailable", code: "provider_unavailable" });
  }
}

// W-10: a client-supplied CDN URL is not provider identity. Resolve the ID
// through the configured proxy before importing any bytes. This returns only
// the provider's original rendition; callers still validate its CDN URL and
// run mandatory known-content admission. No request/user headers are forwarded.
export async function resolveConfiguredGif({ provider, providerId }) {
  if (provider !== "giphy" || !/^[A-Za-z0-9_-]{1,100}$/.test(String(providerId || ""))) {
    throw mediaError("external_media_unverified");
  }
  if (!GIPHY_PROXY_ENABLED || !GIPHY_API_KEY) {
    throw mediaError("media_upload_transient", { reason: "provider_unavailable" });
  }
  const key = cacheKey("byId", { id: providerId });
  const cached = cacheGet(key);
  if (cached?.provider === provider && cached.item?.id === providerId && cached.item?.url) return cached.item;
  let data;
  try {
    ({ data } = await giphyClient.get(`https://api.giphy.com/v1/gifs/${encodeURIComponent(providerId)}`, {
      params: { api_key: GIPHY_API_KEY }, maxRedirects: 0, maxContentLength: 512 * 1024,
    }));
  } catch (error) {
    // Axios errors carry the API key in config. Never log, return or retain it
    // as a cause; the public error is typed and contains no provider details.
    if (error?.response?.status === 404) throw mediaError("external_media_unverified");
    throw mediaError("media_upload_transient", { reason: "provider_unavailable" });
  }
  if (data?.data?.id !== providerId || typeof data.data?.images?.original?.url !== "string") {
    throw mediaError("external_media_unverified");
  }
  const item = normalizeGiphyItem(data.data);
  cacheSet(key, { provider, item }, GIPHY_CACHE_TTL_S);
  return item;
}

// REFINEMENT List 01 S4: the reference a direct message stores for a picker GIF. The client's URL is never
// trusted: the id is resolved through GIPHY, and only GIPHY's own CDN URLs, at the picker's rating or below
// (g, pg, y), are kept (contracts/providerGifReference.js). An unknown, unrated or over-rated id, a malformed
// answer or an unreachable provider is the transient send error; nothing is fetched beyond the API answer.
export async function resolvePickerGifReference({ provider, providerId }, { client = giphyClient } = {}) {
  if (provider !== "giphy" || !/^[A-Za-z0-9_-]{1,100}$/.test(String(providerId || ""))) {
    throw mediaError("external_media_unverified");
  }
  if (!GIPHY_PROXY_ENABLED || !GIPHY_API_KEY) {
    throw mediaError("media_upload_transient", { reason: "provider_unavailable" });
  }
  const key = cacheKey("pickerReference", { id: providerId });
  const cached = cacheGet(key);
  if (cached?.providerId === providerId) return cached;
  let data;
  try {
    ({ data } = await client.get(`https://api.giphy.com/v1/gifs/${encodeURIComponent(providerId)}`, {
      params: { api_key: GIPHY_API_KEY }, maxRedirects: 0, maxContentLength: 512 * 1024,
    }));
  } catch (error) {
    // Axios errors carry the API key in config: never log, return or retain the cause.
    throw mediaError("media_upload_transient", { reason: error?.response?.status === 404 ? "gif_unavailable" : "provider_unavailable" });
  }
  const item = data?.data;
  if (!item || item.id !== providerId) throw mediaError("media_upload_transient", { reason: "gif_unavailable" });
  if (!PICKER_GIF_RATINGS.has(String(item.rating || "").toLowerCase())) {
    throw mediaError("media_upload_transient", { reason: "gif_unavailable" });
  }
  const normalized = normalizeGiphyItem(item);
  const reference = providerGifReference({ provider, providerId, url: normalized.url, previewUrl: normalized.previewUrl,
    width: normalized.width, height: normalized.height });
  if (!reference) throw mediaError("media_upload_transient", { reason: "gif_unavailable" });
  cacheSet(key, reference, GIPHY_CACHE_TTL_S);
  return reference;
}

// ─── GIF Metadata Validation (shared by messaging services) ─────────

const VALID_GIF_PROVIDERS = new Set(["giphy", "tenor"]);

export function parseAndValidateGif(rawGif) {
  if (!rawGif) return { gif: null, error: null };

  let parsed;
  if (typeof rawGif === "string") {
    try {
      parsed = JSON.parse(rawGif);
    } catch {
      return { gif: null, error: { message: "Invalid gif payload", code: "invalid_gif" } };
    }
  } else if (typeof rawGif === "object" && !Array.isArray(rawGif)) {
    parsed = rawGif;
  } else {
    return { gif: null, error: { message: "Invalid gif payload", code: "invalid_gif" } };
  }

  if (!parsed.url) {
    return { gif: null, error: { message: "GIF url is required", code: "invalid_gif" } };
  }
  if (!parsed.provider || !VALID_GIF_PROVIDERS.has(parsed.provider)) {
    return { gif: null, error: { message: "GIF provider must be giphy or tenor", code: "invalid_gif" } };
  }
  if (!parsed.providerId && !parsed.id) {
    return { gif: null, error: { message: "GIF providerId is required", code: "invalid_gif" } };
  }

  return {
    gif: {
      type: "gif",
      url: String(parsed.url),
      provider: parsed.provider,
      providerId: String(parsed.providerId || parsed.id),
      width: Number(parsed.width) || null,
      height: Number(parsed.height) || null,
      previewUrl: parsed.previewUrl || null,
    },
    error: null,
  };
}
