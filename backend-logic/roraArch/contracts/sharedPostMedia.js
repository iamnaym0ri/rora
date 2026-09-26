function parseMaybeJson(value) {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return value; }
}
function firstNonEmptyString(...values) { return values.find(value => typeof value === "string" && value.trim())?.trim() || ""; }

function isVideoShareUrl(url = "") {
  return /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(String(url || "").trim());
}

export function collectSharedPostMedia(value, assumedType = "") {
  const parsed = parseMaybeJson(value);
  if (!parsed) return [];
  if (typeof parsed === "string") {
    const url = parsed.trim();
    if (!url) return [];
    return [{ url, type: assumedType || (isVideoShareUrl(url) ? "video" : "image") }];
  }
  if (Array.isArray(parsed)) {
    return parsed.flatMap((item) => collectSharedPostMedia(item, assumedType));
  }
  if (typeof parsed !== "object") return [];

  const directUrl = firstNonEmptyString(
    parsed.url,
    parsed.src,
    parsed.publicUrl,
    parsed.public_url,
    parsed.mediaUrl,
    parsed.media_url,
    parsed.image,
    parsed.image_url,
    parsed.href,
    parsed.fileUrl,
    parsed.file_url,
    parsed.path
  );
  const nested = [
    ...collectSharedPostMedia(parsed.visualMedia, "image"),
    ...collectSharedPostMedia(parsed.mediaUrls, assumedType),
    ...collectSharedPostMedia(parsed.media_urls, assumedType),
    ...collectSharedPostMedia(parsed.previewImages, "image"),
    ...collectSharedPostMedia(parsed.images, "image"),
    ...(parsed.media === parsed ? [] : collectSharedPostMedia(parsed.media, assumedType)),
    ...collectSharedPostMedia(parsed.items, assumedType),
  ];

  const own = directUrl
    ? [{
        ...parsed,
        url: directUrl,
        type: parsed.type || parsed.kind || parsed.mediaType || parsed.media_type || assumedType || (isVideoShareUrl(directUrl) ? "video" : "image"),
      }]
    : [];

  const seen = new Set();
  return [...own, ...nested].filter((item) => {
    const url = String(item?.url || "").trim();
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}
