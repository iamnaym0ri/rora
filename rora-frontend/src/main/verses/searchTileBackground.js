// What a search tile draws behind it (SearchVerseTile, list 03 A4): the
// loader's picture once ready, the URL itself when the loader cannot get it,
// nothing while it loads.
export function searchTileBackground(previewUrl, media) {
  if (!previewUrl) return "";
  if (media?.state === "ready" && media.url) return media.url;
  if (media?.state === "error" || media?.state === "unsupported") return previewUrl;
  return "";
}
