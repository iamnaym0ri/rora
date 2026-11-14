// Release 2.2.18 (owner item 22): a reload of the joined feed can show older or other posts.
// The contract (the server's half): GET /rora/main/feed/joined-verses takes an optional `seed`, a positive 31-bit
// integer. With a seed, page 1 is a fresh mix (recent posts weighted first, some older or unseen ones) and
// `nextCursor` carries the seed; without one the order is newest first, as before, so older apps see no change.
// The app sends no seed on a cold open (new posts are seen first), makes a new one on every pull to refresh, and
// sends that same one with every following page and every re-read, so cards never jump while scrolling.
export const FEED_SEED_MAX = 2 ** 31 - 1;

export function validFeedSeed(seed) {
  return Number.isSafeInteger(seed) && seed >= 1 && seed <= FEED_SEED_MAX;
}

export function newFeedSeed(random = Math.random, previous = null) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const seed = 1 + Math.floor(Math.min(Math.max(Number(random()) || 0, 0), 0.9999999999) * FEED_SEED_MAX);
    if (validFeedSeed(seed) && seed !== previous) return seed;
  }
  return previous === 1 ? 2 : 1;
}

export function joinedFeedParams({ limit, before = null, seed = null } = {}) {
  return { limit, ...(before ? { before } : {}), ...(validFeedSeed(seed) ? { seed } : {}) };
}
