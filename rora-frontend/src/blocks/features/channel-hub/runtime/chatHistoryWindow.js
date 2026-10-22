// The shared chat owner holds one bounded window. While reading older pages,
// head refreshes update known rows only; they never jump the reader to today.
export function mergeChatWindow(current, incoming, { earlier = false, older = false } = {}) {
  if (older && !earlier) {
    const updates = new Map(incoming.map(row => [String(row.id), row]));
    return current.map(row => updates.get(String(row.id)) || row);
  }
  const merged = [...new Map((earlier ? [...incoming, ...current] : [...current, ...incoming])
    .map(row => [String(row.id), row])).values()];
  return earlier ? merged.slice(0, 100) : merged.slice(-100);
}

export function chatPageCursor(data) {
  return data?.hasMore === true && typeof data.nextCursor === 'string' && data.nextCursor
    ? data.nextCursor : null;
}
