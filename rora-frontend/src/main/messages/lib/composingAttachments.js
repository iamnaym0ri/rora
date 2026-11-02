import { stageTransport, stageFailure } from '../../../platform/stageTransport.js';
import { describeAttachment, sameAttachmentSource, MAIN_STAGE_LIMITS } from './mainAttachmentActions.js';
import { unusableFileError } from '../../../platform/mediaRefusal.js';

const fail = () => Object.assign(Error('The attachment outcome is not confirmed. Your draft is kept.'), { code: 'attachment_reconciliation_required' });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const composingAttachmentKey = scope => `draft-media:${scope}`;
// A composing operation is separate from the immutable submission journal.
// Only the slot allocation is fixed at pick time. Text/reply/order freeze at Send.
export function createComposingAttachments({ store, boundary, http, uuid = () => crypto.randomUUID(), now = Date.now }) {
  http = stageTransport(http);
  const queues = new Map();
  function context(account, scope, target) {
    const generation = boundary.capture(), key = composingAttachmentKey(scope);
    const current = () => boundary.current(generation) && String(boundary.account()) === String(account);
    const guard = () => { if (!current()) throw fail(); };
    const save = async row => {
      guard();
      if (!store.put(account, key, row, 'draft') || !await store.flush()) throw fail();
      guard();
    };
    const route = (row, slot) => target.verseKey
      ? `/rora/main/messages/look-into/${encodeURIComponent(target.verseKey)}/threads/${target.threadId}/uploads/${row.id}/${slot}`
      : `/rora/main/messages/threads/${target.threadId}/uploads/${row.id}/${slot}`;
    return { key, guard, save, route };
  }
  async function select(account, scope, target, files, onRefusal = () => {}, rolled = false) {
    const { key, guard, save, route } = context(account, scope, target);
    guard();
    if (!files.length || files.length > MAIN_STAGE_LIMITS.maxFiles) return;
    let row = store.get(account, key);
    if (row && (JSON.stringify(row.target) !== JSON.stringify(target) || !UUID.test(row.id))) throw fail();
    if (!row) { row = { id: uuid(), target, slots: [], at: now() }; await save(row); }
    const sources = [];
    for (const file of files) { sources.push(await describeAttachment(file)); guard(); }
    // Slots are immutable, including slots removed from the display. Exhaustion
    // rolls the entire composing set into a new operation, never reuses a slot.
    const available = [...row.slots];
    const missing = sources.filter(source => { const i = available.findIndex(ref => sameAttachmentSource(source, ref.source)); if (i < 0) return true; available.splice(i, 1); return false; });
    if (row.slots.length + missing.length > MAIN_STAGE_LIMITS.maxFiles || now() - row.at >= 86400000) {
      row = { id: uuid(), target, slots: [], at: now() }; await save(row);
    }
    const selected = new Set();
    for (let index = 0; index < files.length; index++) {
      guard();
      const source = sources[index];
      let ref = row.slots.find(item => !selected.has(item.slot) && sameAttachmentSource(item.source, source));
      if (!ref) { ref = { slot: row.slots.length, source }; row.slots.push(ref); await save(row); }
      selected.add(ref.slot);
      if (ref.refused) { onRefusal(files[index], ref.refused); continue; }
      const path = route(row, ref.slot), params = target.verseId == null ? {} : { verseId: target.verseId };
      try {
        // Also after reload: a bare 404/timeout is unknown, never an upload.
        let stage = (await http.post(`${path}/status`, { source }, { params, timeout: MAIN_STAGE_LIMITS.readTimeoutMs, headers: { 'Cache-Control': 'no-store' } })).data;
        guard();
        if (stage?.state === 'absent') {
          if (ref.attempted || http.stageInFlight(path)) throw stageFailure(!http.stageInFlight(path));
          ref.attempted = true; await save(row);
          const form = new FormData(); form.append('source', JSON.stringify(source)); form.append('attachment', files[index], source.name);
          stage = (await http.post(path, form, { params, timeout: MAIN_STAGE_LIMITS.uploadTimeoutMs })).data;
          guard();
        }
        if (stage?.state !== 'stored' || stage.attachment?.slot !== ref.slot || !sameAttachmentSource(stage.attachment?.source, source)
          || !(Date.parse(stage.expiresAt) > now())) throw fail();
        ref.stored = true; await save(row);
      } catch (error) {
        guard();
        if (!rolled && error?.response?.data?.code === 'media_upload_expired') {
          row.at = 0; await save(row);
          return select(account, scope, target, files, onRefusal, true);
        }
        if (unusableFileError(error)) {
          ref.refused = error.response.data.code; await save(row); onRefusal(files[index], ref.refused);
        } else throw error;
      }
    }
    return row;
  }
  return {
    select(account, scope, target, files, onRefusal) {
      const key = `${account}:${scope}`, prior = queues.get(key) || Promise.resolve();
      const next = prior.catch(() => {}).then(() => select(account, scope, target, files, onRefusal));
      queues.set(key, next);
      void next.finally(() => { if (queues.get(key) === next) queues.delete(key); }).catch(() => {});
      return next;
    },
    async snapshot(account, scope, target, files) {
      // Wait for upload bookkeeping, not the server's invisible prescreen.
      await queues.get(`${account}:${scope}`)?.catch(() => {});
      const { key, guard } = context(account, scope, target); guard();
      const row = store.get(account, key);
      if (!row) return null; // Old draft, not yet picked through this controller.
      if (JSON.stringify(row.target) !== JSON.stringify(target) || !UUID.test(row.id)) throw fail();
      const refs = [], selected = new Set();
      for (const file of files) {
        const source = await describeAttachment(file); guard();
        const ref = row.slots.find(item => !selected.has(item.slot) && sameAttachmentSource(item.source, source));
        if (!ref || ref.refused) throw fail();
        selected.add(ref.slot); refs.push({ slot: ref.slot, source });
      }
      return { id: row.id, refs };
    },
    async consumed(account, scope, id) {
      const key = composingAttachmentKey(scope);
      if (String(boundary.account()) !== String(account) || store.get(account, key)?.id !== id) return;
      if (!await store.removeAndFlush(account, key)) throw fail();
    },
  };
}
