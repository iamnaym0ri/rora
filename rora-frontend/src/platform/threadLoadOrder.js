/**
 * The order of an open conversation's loads (MessagesSection).
 *
 * A full load replaces the list with the server's snapshot; a "since" load
 * adds what is newer than the cursor. They can overlap, and their answers can
 * land in either order. A full load that started BEFORE a since load knows
 * less than it: when it lands last it must not take away the rows that since
 * load brought, nor move the cursor back past them (8B round 3: a message
 * fetched by our own read's echo vanished under an older full load until the
 * next poll). A full load that started after a since load knows more, so its
 * snapshot wins, deletions included.
 *
 * Every load takes the next number when it starts. Rows a since load added
 * are remembered with its number; the cursor remembers the number that set it.
 */
export function createThreadLoadOrder() {
  let issued = 0;
  let cursorSetBy = 0;
  const addedBy = new Map();
  return {
    /** A load starts: its number. */
    start() { return ++issued; },
    /** A since load landed with these row ids. */
    added(load, ids) {
      for (const id of ids) addedBy.set(String(id), Math.max(load, addedBy.get(String(id)) || 0));
    },
    /**
     * A full load landed: of the rows on screen that its snapshot lacks, keep
     * those a since load that started after it brought. Everything older is
     * covered by the snapshot from here on.
     */
    keepAfterFull(load, rowsOnScreen, snapshotIds) {
      const inSnapshot = new Set([...snapshotIds].map(String));
      const kept = rowsOnScreen.filter((row) => !inSnapshot.has(String(row.id)) && (addedBy.get(String(row.id)) || 0) > load);
      for (const [id, by] of addedBy) if (by <= load || inSnapshot.has(id)) addedBy.delete(id);
      return kept;
    },
    /** Whether this load may set the cursor: never one that started before the load that set it last. */
    mayMoveCursor(load) {
      if (load < cursorSetBy) return false;
      cursorSetBy = load;
      return true;
    },
    /** Another conversation opened: nothing carries over. */
    reset() { addedBy.clear(); cursorSetBy = 0; },
  };
}
