import axios from "../../../axios.jsx";

const DEFAULT_LIMIT = 24;
const DEFAULT_RATING = "pg";
const DEFAULT_LANG = "en";
const DEFAULT_MEDIA = "gif";
const PROVIDER = "giphy";

function clampLimit(limit) {
  const next = Number(limit);
  if (!Number.isFinite(next)) return DEFAULT_LIMIT;
  return Math.max(1, Math.min(next, 50));
}

function normalizePos(pos) {
  if (pos == null || pos === "") return null;
  const next = Number(pos);
  if (!Number.isFinite(next) || next < 0) return null;
  return String(Math.floor(next));
}

function normalizeGifItem(item) {
  if (!item || typeof item !== "object") return null;
  const providerId = String(item.id || item.providerId || "").trim();
  const url = String(item.url || "").trim();
  if (!providerId || !url) return null;

  const width = Number(item.width);
  const height = Number(item.height);
  return {
    type: "gif",
    provider: PROVIDER,
    providerId,
    url,
    previewUrl: item.previewUrl || null,
    width: Number.isFinite(width) && width > 0 ? width : null,
    height: Number.isFinite(height) && height > 0 ? height : null,
    title: item.title || null,
    pageUrl: item.pageUrl || null,
    mp4Url: item.mp4Url || null,
  };
}

function normalizeResponse(data) {
  const raw = Array.isArray(data?.results) ? data.results : [];
  return {
    provider: PROVIDER,
    nextPos: data?.nextPos != null ? String(data.nextPos) : null,
    results: raw.map(normalizeGifItem).filter(Boolean),
  };
}

export function mapGifProviderError(error, fallback = "GIF search failed.") {
  const status = Number(error?.response?.status || 0);
  const code = String(
    error?.response?.data?.code ||
    error?.code ||
    ""
  ).trim().toLowerCase();

  if (code === "err_canceled") {
    return { status, code, canceled: true, message: "Request canceled." };
  }

  if (code === "rate_limited" || status === 429) {
    return {
      status: 429,
      code: "rate_limited",
      message: "Too many GIF searches. Try again in a bit.",
      cooldownMs: 10_000,
    };
  }

  if (code === "provider_unavailable" || code === "provider_rate_limited") {
    return {
      status: status || 503,
      code: code || "provider_unavailable",
      message: "GIFs temporarily unavailable.",
    };
  }

  if (code === "provider_not_configured" || code === "provider_disabled") {
    return {
      status: status || 503,
      code,
      message: "GIFs unavailable.",
    };
  }

  if (code.startsWith("invalid_")) {
    return {
      status: status || 400,
      code,
      message: fallback,
    };
  }

  return {
    status: status || 500,
    code: code || "unknown_error",
    message: fallback,
  };
}

export async function fetchGifTrending({
  limit = DEFAULT_LIMIT,
  pos = null,
  rating = DEFAULT_RATING,
  media = DEFAULT_MEDIA,
  signal,
} = {}) {
  const safePos = normalizePos(pos);
  const response = await axios.get("/rora/main/gifs/trending", {
    params: {
      provider: PROVIDER,
      limit: clampLimit(limit),
      ...(safePos ? { pos: safePos } : {}),
      rating: String(rating || DEFAULT_RATING).toLowerCase(),
      media: media || DEFAULT_MEDIA,
    },
    signal,
  });

  return normalizeResponse(response.data || {});
}

export async function fetchGifSearch({
  q,
  limit = DEFAULT_LIMIT,
  pos = null,
  rating = DEFAULT_RATING,
  lang = DEFAULT_LANG,
  media = DEFAULT_MEDIA,
  signal,
} = {}) {
  const query = String(q || "").trim();
  if (!query) {
    return { provider: PROVIDER, nextPos: null, results: [] };
  }

  const safePos = normalizePos(pos);
  const response = await axios.get("/rora/main/gifs/search", {
    params: {
      provider: PROVIDER,
      q: query,
      limit: clampLimit(limit),
      ...(safePos ? { pos: safePos } : {}),
      rating: String(rating || DEFAULT_RATING).toLowerCase(),
      lang: String(lang || DEFAULT_LANG).slice(0, 5),
      media: media || DEFAULT_MEDIA,
    },
    signal,
  });

  return normalizeResponse(response.data || {});
}
