import { CALL_TITLE_LIMIT } from './callTitle.js';
export const CALL_TITLE_TOPIC = 'rora.call.title.v1';
const encoder = new TextEncoder(), decoder = new TextDecoder();
const valid = value => value && Number.isSafeInteger(value.clock) && value.clock > 0
  && typeof value.author === 'string' && value.author.length <= 128
  && typeof value.title === 'string' && value.title === value.title.trim()
  && value.title.length > 0 && value.title.length <= CALL_TITLE_LIMIT && ![...value.title].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127);
const newer = (a, b) => !b || a.clock > b.clock || a.clock === b.clock && a.author > b.author;
// Room-local presentation only. Provider-bound sender identity; no roles,
// permission, persistent metadata or account identity comes from these packets.
export function createSharedCallTitle({ room, initial, changed = () => {} }) {
  let version = null, live = true;
  const send = (message, destinationIdentities) => room.localParticipant.publishData(encoder.encode(JSON.stringify(message)),
    { reliable: true, topic: CALL_TITLE_TOPIC, ...(destinationIdentities ? { destinationIdentities } : {}) });
  const sync = () => live && send({ type: 'request' }).catch(() => {});
  return {
    sync,
    async rename(title) {
      if (!live || room.state !== 'connected' || !room.localParticipant?.sid) throw Error('Call unavailable');
      const next = { title: String(title).trim(), clock: (version?.clock || 0) + 1, author: room.localParticipant.sid };
      if (!valid(next)) throw Error('Invalid call title');
      await send({ type: 'title', value: next });
      if (live && newer(next, version)) { version = next; changed(next.title); }
    },
    receive(bytes, sender, _kind, topic) {
      if (!live || topic !== CALL_TITLE_TOPIC || bytes?.byteLength > 512 || !sender?.sid
        || room.remoteParticipants.get(sender.identity) !== sender) return;
      let data; try { data = JSON.parse(decoder.decode(bytes)); } catch { return; }
      if (data.type === 'request') {
        if (version) void send({ type: 'snapshot', value: version }, [sender.identity]).catch(() => {});
        return;
      }
      if (!['title', 'snapshot'].includes(data.type) || !valid(data.value)) return;
      // Edits are bound to the current provider sender, snapshots relay the
      // winning presentation version so late joiners converge deterministically.
      if (data.type === 'title' && data.value.author !== sender.sid) return;
      if (newer(data.value, version)) { version = data.value; changed(version.title); }
    },
    get: () => version?.title || initial,
    dispose: () => { live = false; },
  };
}
