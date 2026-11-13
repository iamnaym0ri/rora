// Release 2.2.17 (owner items 13, 23, 25): which app notices show in the Rora island pill.
//   - every confirmation (success) and plain notice (blank) with words, wherever it came from: friend requests,
//     Settings changes, everything that used the fixed line or the line at the control;
//   - an error that has no tap behind it (it used to be the fixed line under the header).
// An error after a tap stays in place at what was tapped (owner rule: errors in place). A notice whose message is
// an element, not words, keeps its old placement.
export function islandNotice(item, placement, resolvedMessage) {
  if (!item || item.type === "loading") return false;
  if (typeof resolvedMessage !== "string" || !resolvedMessage.trim()) return false;
  if (item.type === "success" || item.type === "blank") return true;
  if (item.type === "error") return !placement?.path;
  return false;
}

/** The id of the newest visible island item (the one that stays). */
export function newestIslandId(items) {
  let newest = null;
  for (const item of items || []) {
    if (!item?.visible) continue;
    if (!newest || Number(item.createdAt) > Number(newest.createdAt)) newest = item;
  }
  return newest ? newest.id : null;
}
