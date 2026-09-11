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

// Channel Hub reuses the same picker/provider result but its reliable composer
// accepts verified private attachments, not Main's GIF metadata field. Convert
// the selected provider asset into a browser File so it enters the existing
// stage/inspect/commit lifecycle instead of creating a parallel send path.
export async function downloadGifAsFile(gif, {
  fetchImpl = globalThis.fetch,
  FileImpl = globalThis.File,
} = {}) {
  const normalized = normalizeGifItem(gif);
  const url = String(normalized?.url || "");
  if (
    !normalized
    || normalized.provider !== PROVIDER
    || !/^https:\/\//i.test(url)
    || typeof fetchImpl !== "function"
    || typeof FileImpl !== "function"
  ) {
    const error = new TypeError("GIF selection is invalid");
    error.code = "gif_selection_invalid";
    throw error;
  }

  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    const error = new Error("GIF download failed");
    error.code = "gif_download_failed";
    throw error;
  }
  if (!response?.ok) {
    const error = new Error("GIF download failed");
    error.code = "gif_download_failed";
    throw error;
  }

  const blob = await response.blob();
  const mimeType = String(blob?.type || "").trim().toLowerCase();
  if (!new Set(["image/gif", "image/jpeg", "image/png", "image/webp"]).has(mimeType)) {
    const error = new TypeError("GIF media type is unsupported");
    error.code = "attachment_type_unsupported";
    throw error;
  }
  const safeId = normalized.providerId.replace(/[^a-z0-9_-]/gi, "").slice(0, 80) || "selection";
  const extension = mimeType === "image/gif"
    ? "gif"
    : mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";
  return new FileImpl([blob], `giphy-${safeId}.${extension}`, { type: mimeType });
}
