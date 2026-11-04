// Local arrivals while reading older messages, not the server's unread count.
// Keep only a timestamp boundary and its IDs: refreshes, prepends and bounded
// history windows must not manufacture arrivals or count an own-send receipt.
export function advanceMessageArrivals(previous, rows = []) {
  const valid = [...new Map(rows.filter(row => row.track !== false && row.key != null && row.key !== '' && Number.isFinite(row.time)).map(row => [row.key, row])).values()];
  let time = previous?.time ?? -Infinity;
  let keys = new Set(previous?.keys || []);
  let incoming = 0;
  for (const row of valid) {
    if (previous && (row.time > previous.time || (row.time === previous.time && !previous.keys.has(row.key)))) {
      if (!row.mine) incoming++;
    }
    if (row.time > time) { time = row.time; keys = new Set(); }
    if (row.time === time) keys.add(row.key);
  }
  return { boundary: { time, keys }, incoming };
}

export function messageArrivalRows(messages, { mainUserId, subaccountId } = {}) {
  return (messages || []).map(row => ({
    key: String(row.id ?? row.messageId ?? ''),
    time: Date.parse(row.createdAt),
    track: !row.pending,
    mine: Boolean(row.pending || row.isOwn)
      || (mainUserId != null && String(row.senderId) === String(mainUserId))
      || (subaccountId != null && String(row.senderSubaccountId) === String(subaccountId)),
  }));
}
