export const CALL_STATE_TOPIC = 'rora.call.state.v1';
export function readCallState(payload, topic, sender, room, previous = -1) {
  if (topic !== CALL_STATE_TOPIC || !sender?.sid || room?.remoteParticipants?.get(sender.identity) !== sender || payload?.byteLength > 256) return null;
  try {
    const value = JSON.parse(new TextDecoder().decode(payload));
    if (value.type !== 'rora.call.state' || value.version !== 1 || typeof value.deafened !== 'boolean' || !Number.isSafeInteger(value.seq) || value.seq < 0 || value.seq <= previous) return null;
    return { seq: value.seq, deafened: value.deafened };
  } catch { return null; }
}
export function encodeCallState(seq, deafened) {
  return new TextEncoder().encode(JSON.stringify({ type: 'rora.call.state', version: 1, seq, deafened }));
}
