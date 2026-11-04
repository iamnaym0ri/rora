// Board totals are independent of the (possibly truncated) preview items.
export function boardItemCount(board) {
  for (const key of ['itemCount', 'item_count', 'count']) {
    if (Object.hasOwn(board || {}, key)) {
      const value = board[key];
      return Number.isSafeInteger(value) && value >= 0 ? value : null;
    }
  }
  if (board?.countsUnavailable === true) return null;
  // Older local board projections have no explicit total at all.
  return Array.isArray(board?.items) ? board.items.length : null;
}

export function boardCountLabel(board, format = String) {
  const count = boardItemCount(board);
  return count == null ? '—' : format(count);
}

export function boardIsEmpty(board) {
  return board?.countsUnavailable !== true && boardItemCount(board) === 0;
}

export function adjustBoardItemCount(board, delta) {
  const count = boardItemCount(board);
  return count == null ? null : Math.max(0, count + delta);
}

// Call only within the same viewer/Verse scope. Keep the new response's rows,
// identity and privacy; retain only a known count for the exact same board.
export function preserveBoardCount(next, previous) {
  if (!next || next.id == null || String(next.id) !== String(previous?.id)) return next;
  const known = boardItemCount(previous);
  return boardItemCount(next) == null && known != null
    ? { ...next, itemCount: known, countsUnavailable: true }
    : next;
}

export function preserveBoardCounts(next, previous = []) {
  const known = new Map(previous.map(board => [String(board.id), board]));
  return next.map(board => preserveBoardCount(board, known.get(String(board.id))));
}
