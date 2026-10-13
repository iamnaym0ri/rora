// A return target survives portal/ref replacement. Completion belongs to the
// measured node, not just to an attempted scrollTop assignment.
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
      // A temporarily short/hidden layout must not consume the target by
      // clamping it. Resize/ref notifications will retry when it can fit.
      if (list.scrollHeight - list.clientHeight < target) return false;
      list.scrollTop = target;
      if (getList() !== list || !measurable(list) || Math.abs(list.scrollTop - target) > 1) return false;
      restoredNode = list;
      return true;
    },
  };
}
