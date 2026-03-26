import axios from "axios";

const PEXELS_LICENSE_URL = "https://www.pexels.com/license/";

function normalizeAltTags(altText, querySeed) {
  const base = String(altText || "")
    .toLowerCase()
    .replace(/[^\w\s-]+/g, " ")
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);

  return [...new Set([...base, String(querySeed || "").trim()].filter(Boolean))];
}

function normalizePexelsPhoto(photo, querySeed) {
  const sourceAssetId = String(photo?.id || "").trim();
  if (!sourceAssetId) return null;

  const creatorName = String(photo?.photographer || "").trim();
  const imageUrl =
    String(
      photo?.src?.large2x ||
      photo?.src?.large ||
      photo?.src?.medium ||
      photo?.src?.original ||
      ""
    ).trim();

  if (!imageUrl) return null;

  const altText = String(photo?.alt || "").trim();

  return {
    verseType: "aesthetics",
    sourcePlatform: "pexels",
    sourceAssetId,
    sourceUrl: String(photo?.src?.original || imageUrl).trim() || imageUrl,
    sourcePageUrl: String(photo?.url || "").trim() || null,
    creatorName: creatorName || null,
    creatorUrl: String(photo?.photographer_url || "").trim() || null,
    licenseType: "pexels-license",
    licenseUrl: PEXELS_LICENSE_URL,
    attributionText: creatorName ? `Photo by ${creatorName} on Pexels` : "Photo from Pexels",
    canStoreBinary: false,
    hotlinkOnly: true,
    imageUrl,
    thumbUrl: String(photo?.src?.medium || photo?.src?.small || imageUrl).trim() || null,
    width: Number.isFinite(Number(photo?.width)) ? Number(photo.width) : null,
    height: Number.isFinite(Number(photo?.height)) ? Number(photo.height) : null,
    captionRaw: altText || null,
    tagsRaw: normalizeAltTags(altText, querySeed),
    sourcePayload: photo || {},
  };
}

export async function fetchPexelsAssets({
  querySeed,
  limit = 10,
  apiKey,
  baseUrl = "https://api.pexels.com/v1/search",
}) {
  if (!String(apiKey || "").trim()) {
    throw new Error("PEXELS_API_KEY is required to fetch from Pexels");
  }

  const endpoint = String(baseUrl || "").trim().replace(/\/+$/, "") || "https://api.pexels.com/v1/search";
  const response = await axios.get(endpoint, {
    headers: { Authorization: apiKey },
    params: {
      query: querySeed,
      per_page: Math.max(1, Math.min(Number(limit) || 10, 80)),
    },
    timeout: 30000,
  });

  const rows = Array.isArray(response?.data?.photos) ? response.data.photos : [];
  return rows
    .map((row) => normalizePexelsPhoto(row, querySeed))
    .filter(Boolean);
}
