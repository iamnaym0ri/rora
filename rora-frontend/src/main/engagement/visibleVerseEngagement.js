// Check the painted controls and each clipping scroll ancestor, not merely a
// mounted card. Hidden/inert backgrounds do not poll while a modal owns focus.
export function visibleVerseEngagement(node) {
  if (!node?.isConnected || !node.getClientRects().length || node.closest('[inert], [hidden], [aria-hidden="true"]')) return false;
  let { top, bottom, left, right } = node.getBoundingClientRect();
  top = Math.max(0, top); bottom = Math.min(innerHeight, bottom);
  left = Math.max(0, left); right = Math.min(innerWidth, right);
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    const rect = parent.getBoundingClientRect();
    if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) { top = Math.max(top, rect.top); bottom = Math.min(bottom, rect.bottom); }
    if (/(auto|scroll|hidden|clip)/.test(style.overflowX)) { left = Math.max(left, rect.left); right = Math.min(right, rect.right); }
  }
  return bottom > top && right > left;
}
