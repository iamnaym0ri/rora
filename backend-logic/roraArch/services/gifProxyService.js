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

// ─── Per-Session Rate Limiter (30 req/min) ──────────────────────────

const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;

function checkRateLimit(sessionId) {
  if (!sessionId) return true; // no session = allow (requireAuth should catch)
  const now = Date.now();
  let bucket = rateLimitMap.get(sessionId);

  if (!bucket || now - bucket.windowStart > RATE_LIMIT_WINDOW_MS) {
    bucket = { windowStart: now, count: 0 };
    rateLimitMap.set(sessionId, bucket);
  }

  bucket.count++;
  if (bucket.count > RATE_LIMIT_MAX) return false;
  return true;
}

// Periodic cleanup of stale rate limit entries (every 5 min)
setInterval(() => {
  const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS * 2;
  for (const [key, bucket] of rateLimitMap) {
    if (bucket.windowStart < cutoff) rateLimitMap.delete(key);
  }
}, 300_000).unref();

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
  if (!checkRateLimit(sessionId)) {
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
    console.error("[gifProxy.search] error:", err.code || err.message);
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
  if (!checkRateLimit(sessionId)) {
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
    console.error("[gifProxy.trending] error:", err.code || err.message);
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
  if (!checkRateLimit(sessionId)) {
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
    console.error("[gifProxy.getById] error:", err.code || err.message);
    if (err.response?.status === 404) {
      return res.status(404).json({ message: "GIF not found", code: "not_found" });
    }
    return res.status(502).json({ message: "GIF provider unavailable", code: "provider_unavailable" });
  }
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
