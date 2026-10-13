// A return target survives portal/ref replacement. Completion belongs to the
// measured node, not just to an attempted scrollTop assignment.
const SCROLL_ROUNDING_TOLERANCE = 1;

export function createFriendsScrollRestore(snapshot) {
  const target = Math.max(0, Number(snapshot?.scrollTop) || 0);
  let cancelled = !snapshot;
  let restoredNode = null;
  const measurable = node => node?.isConnected && node.clientHeight > 0 && node.clientWidth > 0;
  return {
    cancel() { cancelled = true; },
    restore(getList) {
      if (cancelled) return false;
      if (!snapshot.current()) { cancelled = true; return false; }
      const list = getList();
      if (!measurable(list)) return false;
      if (list === restoredNode) return true;
      // Layout heights are integers, while scrollTop can be fractional. Allow
      // their rounding difference, then verify the browser's actual position.
      // Genuinely short layouts keep the target pending for a resize/ref retry.
      if (list.scrollHeight - list.clientHeight + SCROLL_ROUNDING_TOLERANCE < target) return false;
      list.scrollTop = target;
      const actual = list.scrollTop;
      if (getList() !== list || !measurable(list)
        || (target > 0 && actual <= 0)
        || Math.abs(actual - target) > SCROLL_ROUNDING_TOLERANCE) return false;
      restoredNode = list;
      return true;
    },
  };
}
