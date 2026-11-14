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

/**
 * Build deterministic Verse/content bundles. Without a seed (a cold open) the default Verse leads and the rest
 * follow by their newest post; with one (a pull to refresh) the groups follow the seed's shuffle instead.
 *
 * Each Verse/content group first contributes at most four items. When several
 * groups still have content they continue round-robin in four-item bundles. As
 * soon as one group is the only source left, its remaining items collapse into
 * one remainder bundle. This is the deliberate Aesthetic-heavy transition
 * behavior: show a representative handful, show other native content, then let
 * the currently dominant source continue without dozens of repetitive headers.
 */
export function buildJoinedVerseBundles(packets = [], options = {}) {
  const chunkSize = Math.max(3, Math.min(4, Number(options.chunkSize) || DEFAULT_CHUNK_SIZE));
  const preferredVerseId = numberId(options.preferredVerseId);
  const preferredVerseKey = text(options.preferredVerseKey).toLowerCase();
  const seed = feedSeed(options.seed);
  const seedWindow = Number(options.seedWindow) > 0 ? Number(options.seedWindow) : Infinity;
  const groupsByKey = new Map();

  let packetIndex = 0;
  for (const packet of Array.isArray(packets) ? packets : []) {
    if (!packet || typeof packet !== "object") continue;
    const key = joinedVerseBundleKey(packet);
    if (!groupsByKey.has(key)) {
      groupsByKey.set(key, { key, packets: [], cursor: 0, bundleIndex: 0, firstIndex: packetIndex });
    }
    groupsByKey.get(key).packets.push(packet);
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

  const bundles = [];
  const takeChunk = (group, remainder = false) => {
    const start = group.cursor;
    const end = remainder ? group.packets.length : Math.min(group.packets.length, start + chunkSize);
    const slice = group.packets.slice(start, end);
    group.cursor = end;
    if (!slice.length) return;
    bundles.push(bundleRecord(group, slice, group.bundleIndex, remainder));
    group.bundleIndex += 1;
  };

  // Representative pass: one native bundle from every Verse/content group.
  for (const group of groups) takeChunk(group);

  // Continued passes: alternate while diversity exists, then collapse the last
  // dominant source into a single remainder bundle.
  while (true) {
    const active = groups.filter((group) => group.cursor < group.packets.length);
    if (!active.length) break;
    if (active.length === 1) {
      takeChunk(active[0], true);
      break;
    }
    for (const group of active) takeChunk(group);
  }

  return bundles;
}

