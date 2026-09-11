import axios from "axios";

function toTagStrings(tags = []) {
  return [...new Set(
    (Array.isArray(tags) ? tags : [])
      .map((tag) => {
        if (typeof tag === "string") return tag.trim();
        if (tag && typeof tag === "object") return String(tag.name || tag.label || "").trim();
        return "";
      })
      .filter(Boolean)
  )];
}

function buildAttribution({ title, creator, license }) {
  const titlePart = title ? `"${title}"` : "Image";
  const creatorPart = creator ? ` by ${creator}` : "";
  const licensePart = license ? ` (${license})` : "";
  return `${titlePart}${creatorPart}${licensePart} via Openverse`;
}

function normalizeOpenverseResult(result, querySeed) {
  const sourceAssetId = String(result?.id || "").trim();
  if (!sourceAssetId) return null;

  const title = String(result?.title || "").trim();
  const creator = String(result?.creator || "").trim();
  const licenseType = [result?.license, result?.license_version].filter(Boolean).join(" ").trim() || null;
  const tagsRaw = toTagStrings(result?.tags).concat(String(querySeed || "").trim()).filter(Boolean);

  return {
    verseType: "aesthetics",
    sourcePlatform: "openverse",
    sourceAssetId,
    sourceUrl: String(result?.url || "").trim() || null,
    sourcePageUrl: String(result?.foreign_landing_url || result?.detail_url || "").trim() || null,
    creatorName: creator || null,
    creatorUrl: String(result?.creator_url || "").trim() || null,
    licenseType,
    licenseUrl: String(result?.license_url || "").trim() || null,
    attributionText: String(result?.attribution || "").trim() || buildAttribution({ title, creator, license: licenseType }),
    canStoreBinary: false,
    hotlinkOnly: true,
    imageUrl: String(result?.url || "").trim(),
    thumbUrl: String(result?.thumbnail || "").trim() || null,
    width: Number.isFinite(Number(result?.width)) ? Number(result.width) : null,
    height: Number.isFinite(Number(result?.height)) ? Number(result.height) : null,
    captionRaw: title || null,
    tagsRaw,
    sourcePayload: result || {},
  };
}

export async function fetchOpenverseAssets({
  querySeed,
  limit = 10,
  baseUrl = "https://api.openverse.org/v1/images/",
}) {
  const endpoint = String(baseUrl || "").trim().replace(/\/+$/, "") || "https://api.openverse.org/v1/images";
  const response = await axios.get(endpoint, {
    params: {
      q: querySeed,
      page_size: Math.max(1, Math.min(Number(limit) || 10, 80)),
      mature: false,
    },
    timeout: 30000,
  });

  const rows = Array.isArray(response?.data?.results) ? response.data.results : [];
  return rows
    .map((row) => normalizeOpenverseResult(row, querySeed))
    .filter((row) => row && row.imageUrl);
}
