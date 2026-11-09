// Owner 2026-11-09: the Aesthetic feed is a real two-column masonry. Each tile
// takes its media's own shape (clamped so no tile is extreme), tiles are placed
// in feed order into the shorter column, and a placed tile keeps its column
// when more posts load, so nothing jumps between columns.

export const DEFAULT_TILE_RATIO = 4 / 5;
const MIN_RATIO = 0.6; // tallest tile: 3:5
const MAX_RATIO = 1.25; // widest tile: 5:4, so the tag and caption leave room for the photo

export function clampTileRatio(width, height) {
  const w = Number(width), h = Number(height);
  if (!(w > 0) || !(h > 0)) return null;
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, w / h));
}

function parsedMedia(raw) {
  const media = raw?.media;
  if (typeof media !== 'string') return media;
  try { return JSON.parse(media); } catch { return null; }
}

// Dimensions the feed row already carries, when it carries any.
export function knownTileRatio(raw) {
  const media = parsedMedia(raw);
  const cover = Array.isArray(media) ? (media.find(entry => entry?.isCover) || media[0]) : media;
  const candidates = [raw, cover, raw?.metadata?.seedAsset, raw?.seedAsset];
  for (const entry of candidates) {
    const ratio = clampTileRatio(entry?.width, entry?.height);
    if (ratio) return ratio;
  }
  return null;
}

// True when `next` is `previous` with some tiles removed and new ones appended
// (a further page, a hidden post). False when the feed was replaced or reordered.
export function continuesFeed(previous, next) {
  const nextIds = new Set(next.map(item => item.id));
  const kept = previous.filter(item => nextIds.has(item.id));
  if (previous.length && !kept.length) return false;
  return kept.every((item, index) => next[index]?.id === item.id);
}

// `placed` (Map id -> column) is kept by the caller across renders and cleared
// when the feed is replaced. Only ids it has not seen are placed.
export function placeMasonry(items, ratioOf, placed, columnCount = 2) {
  const heights = Array(columnCount).fill(0);
  const columns = Array.from({ length: columnCount }, () => []);
  items.forEach((item, index) => {
    let column = placed.get(item.id);
    if (column === undefined || column >= columnCount) {
      column = heights.indexOf(Math.min(...heights));
      placed.set(item.id, column);
    }
    columns[column].push({ item, index });
    heights[column] += 1 / ratioOf(item);
  });
  return columns;
}
