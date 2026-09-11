// Pure Reader participation policies. Kept transport/database-free so TTL,
// deduplication and bounded copy can be proved with controlled time.

export const READER_PRESENCE_TTL_MS = 70_000;

export function summarizeReaderPresence({
  rows,
  profileMap,
  allowedChannelKeys,
  currentSubaccountId,
  nowMs = Date.now(),
}) {
  const allowed = new Set((allowedChannelKeys || []).map(String));
  const cutoff = Number(nowMs) - READER_PRESENCE_TTL_MS;
  const newest = [...(rows || [])]
    .filter((row) => allowed.has(String(row?.channel_key || "")))
    .filter((row) => Number(row?.subaccount_id) !== Number(currentSubaccountId))
    .filter((row) => Number.isFinite(Date.parse(row?.last_seen_at))
      && Date.parse(row.last_seen_at) >= cutoff)
    .sort((left, right) => Date.parse(right.last_seen_at) - Date.parse(left.last_seen_at));
  const seenByChannel = new Map();
  const membersByChannel = new Map();
  for (const row of newest) {
    const channelKey = String(row.channel_key);
    const subaccountId = Number(row.subaccount_id);
    const member = profileMap?.get(subaccountId);
    if (!member) continue;
    if (!seenByChannel.has(channelKey)) seenByChannel.set(channelKey, new Set());
    if (seenByChannel.get(channelKey).has(subaccountId)) continue;
    seenByChannel.get(channelKey).add(subaccountId);
    if (!membersByChannel.has(channelKey)) membersByChannel.set(channelKey, []);
    membersByChannel.get(channelKey).push({
      subaccountId: member.subaccountId,
      displayName: member.displayName,
      avatar: member.avatar,
    });
  }
  return new Map([...membersByChannel].map(([channelKey, members]) => [channelKey, {
    total: members.length,
    members: members.slice(0, 2),
  }]));
}
