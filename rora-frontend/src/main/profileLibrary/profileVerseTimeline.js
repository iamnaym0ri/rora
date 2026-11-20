export const VERSE_POST_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const VERSE_POST_FOUR_WEEKS_MS = 4 * VERSE_POST_WEEK_MS;

function invalidTimeline() {
  return { inlineLabel: "", clusterKey: "", clusterLabel: "", dateTime: "" };
}

/**
 * Verse creation time has two presentation modes:
 * - younger than four weeks: compact relative age beside the card metadata;
 * - four weeks and older: exact calendar-date separator above its day cluster.
 */
export function versePostTimeline(value, now = Date.now()) {
  const date = new Date(value || "");
  const stamp = date.getTime();
  if (!Number.isFinite(stamp)) return invalidTimeline();

  const elapsedMs = Math.max(0, Number(now) - stamp);
  const seconds = Math.floor(elapsedMs / 1000);
  const dateTime = date.toISOString();

  if (elapsedMs < VERSE_POST_WEEK_MS) {
    let inlineLabel = `${seconds}s`;
    if (seconds >= 86400) inlineLabel = `${Math.floor(seconds / 86400)}d`;
    else if (seconds >= 3600) inlineLabel = `${Math.floor(seconds / 3600)}h`;
    else if (seconds >= 60) inlineLabel = `${Math.floor(seconds / 60)}m`;
    return { inlineLabel, clusterKey: "", clusterLabel: "", dateTime };
  }

  if (elapsedMs < VERSE_POST_FOUR_WEEKS_MS) {
    const weeks = Math.max(1, Math.floor(elapsedMs / VERSE_POST_WEEK_MS));
    return {
      inlineLabel: `${weeks} week${weeks === 1 ? "" : "s"} ago`,
      clusterKey: "",
      clusterLabel: "",
      dateTime,
    };
  }

  const clusterKey = [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
  return {
    inlineLabel: "",
    clusterKey: `date:${clusterKey}`,
    clusterLabel: date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
    dateTime,
  };
}

function verseStamp(verse) {
  const stamp = new Date(verse?.createdAt || "").getTime();
  return Number.isFinite(stamp) ? stamp : Number.NEGATIVE_INFINITY;
}

function newestFirst(left, right) {
  return verseStamp(right) - verseStamp(left)
    || Number(right?.verseId || 0) - Number(left?.verseId || 0);
}

/**
 * The profile's Verse posts in display order.
 *
 * Release 2.2.19k (owner, 19 Nov: P2): `isPinned(verse)` marks up to three pinned posts. They lead the list, newest
 * post first among them, as the list itself runs. A pinned post carries its date beside the card, never a date
 * separator, so an older pinned post does not head the newer posts under it; the first unpinned post shows its own.
 */
export function buildProfileVerseTimeline(verses = [], now = Date.now(), { isPinned = null } = {}) {
  const pinned = [];
  const rest = [];
  for (const verse of verses) (typeof isPinned === "function" && isPinned(verse) ? pinned : rest).push(verse);

  const pinnedRows = pinned.sort(newestFirst).map((verse) => {
    const timeline = versePostTimeline(verse?.createdAt, now);
    return {
      verse,
      pinned: true,
      showCluster: false,
      timeline: { ...timeline, inlineLabel: timeline.inlineLabel || timeline.clusterLabel, clusterKey: "", clusterLabel: "" },
    };
  });

  let previousClusterKey = "";
  const restRows = rest.sort(newestFirst).map((verse) => {
    const timeline = versePostTimeline(verse?.createdAt, now);
    const showCluster = !!timeline.clusterKey && timeline.clusterKey !== previousClusterKey;
    previousClusterKey = timeline.clusterKey;
    return { verse, timeline, showCluster, pinned: false };
  });

  return [...pinnedRows, ...restRows];
}
