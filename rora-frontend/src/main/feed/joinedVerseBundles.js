const DEFAULT_CHUNK_SIZE = 4;

function text(value) {
  return String(value == null ? "" : value).trim();
}

function numberId(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function packetTime(packet) {
  const value = new Date(packet?.meta?.createdAt || 0).getTime();
  return Number.isFinite(value) ? value : 0;
}

export function getPacketFeedPresentation(packet = {}) {
  const declared = packet?.payload?.extra?.feedPresentation;
  const contentKind = text(
    declared?.contentKind
    || packet?.content?.contentKind
    || packet?.content?.contentType
    || "verse_post"
  ).toLowerCase();
  const recipeKey = text(
    declared?.recipeKey
    || packet?.verse?.recipeKey
    || packet?.nav?.params?.recipeKey
  ).toLowerCase() || null;

  return {
    recipeKey,
    contentKind,
    rendererId: text(declared?.rendererId) || null,
    bundleLabel: text(declared?.bundleLabel) || "Verse posts",
    itemLabel: text(declared?.itemLabel) || "post",
    layout: text(declared?.layout).toLowerCase() || "grid",
  };
}

export function getPacketVerseIdentity(packet = {}) {
  const verseId = numberId(
    packet?.verse?.verseId
    ?? packet?.nav?.params?.verseId
    ?? packet?.payload?.extra?.verseId
  );
  const verseKey = text(packet?.verse?.slug || packet?.nav?.verseKey || packet?.verse?.verseKey).toLowerCase();
  return {
    verseId,
    verseKey,
    verseName: text(packet?.verse?.verseName) || "Verse",
    isSelfVerse: packet?.verse?.isSelfVerse === true || verseId != null,
  };
}

export function joinedVerseBundleKey(packet = {}) {
  const identity = getPacketVerseIdentity(packet);
  const presentation = getPacketFeedPresentation(packet);
  const verseScope = identity.verseId != null ? `v:${identity.verseId}` : `k:${identity.verseKey || "unknown"}`;
  return `${verseScope}|${presentation.contentKind}`;
}

function feedSeed(value) {
  const seed = Number(value);
  return Number.isSafeInteger(seed) && seed >= 1 && seed <= 2 ** 31 - 1 ? seed : null;
}

// A small seeded generator (mulberry32): the same seed always gives the same numbers.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Release 2.2.19 (owner item 11): with a seed (a pull to refresh), the Verse/content groups are shuffled by it.
// Sorted by key first, so the order depends only on the seed and which groups there are: a re-read with the same
// seed gives the same order. Groups first seen after the first page (`seedWindow` packets) keep their place after
// it, so loading more never moves a bundle already on screen.
function seededGroupOrder(groups, seed, seedWindow) {
  const firstPage = groups.filter((group) => group.firstIndex < seedWindow).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const later = groups.filter((group) => group.firstIndex >= seedWindow).sort((a, b) => a.firstIndex - b.firstIndex);
  const random = seededRandom(seed);
  for (let index = firstPage.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [firstPage[index], firstPage[swap]] = [firstPage[swap], firstPage[index]];
  }
  return [...firstPage, ...later];
}

function bundleRecord(group, packets, index, remainder) {
  const first = packets[0] || group.packets[0];
  return {
    bundleId: `${group.key}:${remainder ? "remainder" : index}`,
    bundleKey: group.key,
    verse: getPacketVerseIdentity(first),
    presentation: getPacketFeedPresentation(first),
    packets,
    isRemainder: remainder === true,
    newestAt: packets.reduce((max, packet) => Math.max(max, packetTime(packet)), 0),
  };
}

// The Verse a packet belongs to: the unit of the 2.2.19k variety rule.
function verseScopeOf(packet) {
  const identity = getPacketVerseIdentity(packet);
  return identity.verseId != null ? `v:${identity.verseId}` : `k:${identity.verseKey || "unknown"}`;
}

function recipeOf(packet) {
  return getPacketFeedPresentation(packet).recipeKey || "other";
}

function packetKey(packet) {
  const id = packet?.packetId;
  return id == null ? null : String(id);
}

/**
 * Build deterministic Verse/content bundles. Without a seed (a cold open) the default Verse leads and the rest
 * follow by their newest post; with one (a pull to refresh) the groups follow the seed's shuffle instead.
 *
 * Release 2.2.19k (owner, 19 Nov: "no bundle of the same type (a bundle of post coming from the same verse) will be
 * shown more than one time at a row ... UNLESS variety runs out ... i want to have two uniqe bundles before the user
 * can see a bundle from the same verse again ie: reader, aesthetic, showcase, reader"):
 *   - a bundle is followed by bundles of OTHER Verses: two other Verses come between two bundles of one Verse;
 *   - only when what is loaded can't satisfy that does it step down, one step at a time: one other Verse between
 *     (alternation), then back to back (one Verse is all that's left, whose remaining posts collapse into one
 *     remainder bundle per content group, as before);
 *   - among the Verses that qualify, a recipe that isn't one of the last two bundles' recipes comes first (the
 *     owner's example cycles reader, aesthetic, showcase), then the group that has had the fewest bundles (each
 *     group shows one representative bundle before any shows a second), then the group order above.
 * Each bundle holds at most four posts (chunkSize 3 or 4), except a remainder.
 *
 * `options.keep` (the bundles already on screen: [{ bundleId, packetIds, isRemainder }]) are re-emitted first and
 * unchanged, from the current packet objects, so loading more never moves or regroups a bundle already shown; new
 * bundles follow them and respect the last two of them. A kept post that is gone is dropped from its bundle.
 */
export function buildJoinedVerseBundles(packets = [], options = {}) {
  const chunkSize = Math.max(3, Math.min(4, Number(options.chunkSize) || DEFAULT_CHUNK_SIZE));
  const preferredVerseId = numberId(options.preferredVerseId);
  const preferredVerseKey = text(options.preferredVerseKey).toLowerCase();
  const seed = feedSeed(options.seed);
  const seedWindow = Number(options.seedWindow) > 0 ? Number(options.seedWindow) : Infinity;
  const groupsByKey = new Map();
  const packetsById = new Map();

  let packetIndex = 0;
  for (const packet of Array.isArray(packets) ? packets : []) {
    if (!packet || typeof packet !== "object") continue;
    const key = joinedVerseBundleKey(packet);
    if (!groupsByKey.has(key)) {
      groupsByKey.set(key, {
        key, packets: [], cursor: 0, bundleIndex: 0, turns: 0, firstIndex: packetIndex,
        verseScope: verseScopeOf(packet), recipe: recipeOf(packet),
      });
    }
    groupsByKey.get(key).packets.push(packet);
    const id = packetKey(packet);
    if (id != null && !packetsById.has(id)) packetsById.set(id, packet);
    packetIndex += 1;
  }

  const groups = seed != null ? seededGroupOrder([...groupsByKey.values()], seed, seedWindow) : [...groupsByKey.values()].sort((left, right) => {
    const leftIdentity = getPacketVerseIdentity(left.packets[0]);
    const rightIdentity = getPacketVerseIdentity(right.packets[0]);
    const leftPreferred = preferredVerseId != null
      ? leftIdentity.verseId === preferredVerseId
      : !!preferredVerseKey && leftIdentity.verseKey === preferredVerseKey;
    const rightPreferred = preferredVerseId != null
      ? rightIdentity.verseId === preferredVerseId
      : !!preferredVerseKey && rightIdentity.verseKey === preferredVerseKey;
    if (leftPreferred !== rightPreferred) return leftPreferred ? -1 : 1;
    return packetTime(right.packets[0]) - packetTime(left.packets[0]);
  });
  const groupOrder = new Map(groups.map((group, index) => [group, index]));

  const bundles = [];
  const usedBundleIds = new Set();
  const uniqueBundleId = (id) => {
    let candidate = id;
    for (let n = 2; usedBundleIds.has(candidate); n += 1) candidate = `${id}:${n}`;
    usedBundleIds.add(candidate);
    return candidate;
  };

  // Bundles already on screen stay as they are.
  const usedPackets = new Set();
  for (const kept of Array.isArray(options.keep) ? options.keep : []) {
    const slice = [];
    for (const rawId of Array.isArray(kept?.packetIds) ? kept.packetIds : []) {
      const id = String(rawId);
      const packet = packetsById.get(id);
      if (!packet || usedPackets.has(id)) continue;
      usedPackets.add(id);
      slice.push(packet);
    }
    if (!slice.length) continue;
    const group = groupsByKey.get(joinedVerseBundleKey(slice[0]));
    const record = bundleRecord(group, slice, group.bundleIndex, kept?.isRemainder === true);
    record.bundleId = uniqueBundleId(text(kept?.bundleId) || record.bundleId);
    bundles.push(record);
    group.bundleIndex += 1;
    group.turns += 1;
  }
  if (usedPackets.size) {
    for (const group of groups) group.packets = group.packets.filter((packet) => !usedPackets.has(packetKey(packet)));
  }

  const takeChunk = (group, remainder = false) => {
    const start = group.cursor;
    const end = remainder ? group.packets.length : Math.min(group.packets.length, start + chunkSize);
    const slice = group.packets.slice(start, end);
    group.cursor = end;
    if (!slice.length) return;
    const record = bundleRecord(group, slice, group.bundleIndex, remainder);
    record.bundleId = uniqueBundleId(record.bundleId);
    bundles.push(record);
    group.bundleIndex += 1;
    group.turns += 1;
  };

  const recent = bundles.slice(-2).map((bundle) => ({ verse: verseScopeOf(bundle.packets[0]), recipe: recipeOf(bundle.packets[0]) }));
  const firstMatching = (pool, rules) => {
    for (const rule of rules) {
      const matched = pool.filter(rule);
      if (matched.length) return matched;
    }
    return pool;
  };

  while (true) {
    const active = groups.filter((group) => group.cursor < group.packets.length);
    if (!active.length) break;
    if (new Set(active.map((group) => group.verseScope)).size === 1) {
      // Variety has run out: one Verse is all that's left.
      for (const group of active) takeChunk(group, true);
      break;
    }
    const last = recent[recent.length - 1];
    const previous = recent[recent.length - 2];
    const qualifying = firstMatching(active, [
      (group) => group.verseScope !== last?.verse && group.verseScope !== previous?.verse,
      (group) => group.verseScope !== last?.verse,
    ]);
    const preferred = firstMatching(qualifying, [
      (group) => group.recipe !== last?.recipe && group.recipe !== previous?.recipe,
      (group) => group.recipe !== last?.recipe,
    ]);
    const next = [...preferred].sort((left, right) => left.turns - right.turns || groupOrder.get(left) - groupOrder.get(right))[0];
    takeChunk(next);
    recent.push({ verse: next.verseScope, recipe: next.recipe });
    if (recent.length > 2) recent.shift();
  }

  return bundles;
}

/** What to pass back as `options.keep` on the next build: the bundles on screen, by post id. */
export function keptJoinedVerseBundles(bundles = []) {
  return (Array.isArray(bundles) ? bundles : []).map((bundle) => ({
    bundleId: bundle.bundleId,
    packetIds: (bundle.packets || []).map(packetKey).filter((id) => id != null),
    isRemainder: bundle.isRemainder === true,
  }));
}
