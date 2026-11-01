import { senderMediaView } from '../main/messages/lib/admissionState.js';

export const ROOM_REMOVAL_UNKNOWN = 'Removal is not confirmed. Check the conversation before trying again.';
const unknown = () => Error(ROOM_REMOVAL_UNKNOWN);
const positive = value => Number.isSafeInteger(value) && value > 0;
export const nativeMessageUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value));

// Existing room history and owned UUID DELETE. Recovery separately uses the
// keyed room operation contract; this reader never writes.
export async function readFailedRoom({ http, target, sourceId, self, current }) {
  const { verseType, verseId, room_id, channel_id, channelKey } = target || {};
  if (!nativeMessageUuid(sourceId) || !positive(self) || typeof verseType !== 'string' || !verseType
    || (verseId != null && !positive(verseId)) || (room_id != null && !positive(room_id))
    || (channel_id != null && !positive(channel_id)) || (!room_id && !channelKey) || !current()) throw unknown();
  const query = { verseType, ...(verseId != null ? { verseId } : {}), ...(room_id ? { room_id } : {}),
    ...(channel_id ? { channel_id } : {}), ...(channelKey ? { channelKey } : {}) };
  const { data } = await http.get('/verses/chat/messages', { params: { ...query, limit: 100 },
    timeout: 15000, headers: { 'Cache-Control': 'no-store' } });
  if (!current() || !Array.isArray(data?.messages)) throw unknown();
  const row = data.messages.find(item => item.id === sourceId);
  if (!row || Number(row.sender_subaccount_id) !== self || !senderMediaView(row).failed || senderMediaView(row).removed) throw unknown();
  if (room_id) {
    if (data.routing?.room_id !== room_id || row.room_id !== room_id
      || (channel_id ? data.routing?.channel_id !== channel_id || row.channel_id !== channel_id : data.routing?.channel_id != null || row.channel_id != null)) throw unknown();
  } else if (data.routing?.requestedChannelKey !== channelKey || !data.routing?.resolvedChannelKey
    || row.channel_key !== data.routing.resolvedChannelKey) throw unknown();
  if (!current()) throw unknown();
  return { row, query };
}
export async function removeFailedRoom(args) {
  const { query } = await readFailedRoom(args);
  const { http, sourceId, current } = args;
  if (!current()) throw unknown();
  const result = await http.delete(`/verses/chat/messages/${sourceId}`, { data: query, timeout: 15000 });
  if (result.data?.ok !== true || result.data.deleted !== true || result.data.messageId !== sourceId) throw unknown();
  return current();
}
