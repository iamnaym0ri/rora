import { describeAttachment, sameAttachmentSource } from '../main/messages/lib/mainAttachmentActions.js';

export const COMPOSER_STAGE_VERSION = 'composer-stage-2026-11-01.2';
export const composerStageKey = scope => `composer-stage:${scope}`;
const failed = () => Error('Attachment delivery is not confirmed. Your draft is kept.');
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Durable slot identities belong to a composing draft. A submission freezes
// its own exact refs in the existing surface journal before it sends anything.
export function createComposerStages({ store, boundary, http, uuid = () => crypto.randomUUID(), now = Date.now }) {
  const queues = new Map();
  function context(account, scope, target) {
    const generation = boundary.capture(), key = composerStageKey(scope);
    const guard = () => { if (!boundary.current(generation) || String(boundary.account()) !== String(account)) throw failed(); };
    const save = async row => { guard(); if (!store.put(account, key, row, 'draft') || !await store.flush()) throw failed(); guard(); };
    const load = () => {
      guard(); const row = store.get(account, key);
      if (row && (JSON.stringify(row.target) !== JSON.stringify(target) || !uuidPattern.test(row.id))) throw failed();
      return row;
    };
    return { key, guard, save, load };
  }
  const path = (target, id, slot) => ({
    main_post: '/rora/main/content', verse_post: '/verses/aesthetic/posts', verse_room: '/verses/chat',
  }[target.kind] + `/uploads/${id}/${slot}`);
  async function ensure(account, scope, target, files) {
    const { guard, save, load } = context(account, scope, target);
    const max = target.kind === 'verse_room' ? 1 : 6;
    if (!['main_post', 'verse_post', 'verse_room'].includes(target.kind) || files.length > max) throw failed();
    let row = load();
    if (row?.submitted) throw Error('Publication is not confirmed. Check the saved post before sending again.');
    if (!files.length) return null;
    const sources = await Promise.all(files.map(describeAttachment)); guard();
    if (!row) row = { id: uuid(), target, slots: [], at: now() };
    const available = [...row.slots];
    const missing = sources.filter(source => {
      const i = available.findIndex(ref => sameAttachmentSource(source, ref.source));
      if (i < 0) return true; available.splice(i, 1); return false;
    });
    // Changed bytes get a fresh slot, or a new operation after exhaustion.
    if (row.slots.length + missing.length > max || now() - row.at >= 86400000) row = { id: uuid(), target, slots: [], at: now() };
    const selected = new Set(), items = [];
    for (const [index, source] of sources.entries()) {
      let ref = row.slots.find(item => !selected.has(item.slot) && sameAttachmentSource(item.source, source));
      if (!ref) { ref = { slot: row.slots.length, source }; row.slots.push(ref); await save(row); }
      selected.add(ref.slot); items.push({ slot: ref.slot, source });
      if (ref.refused) throw Object.assign(failed(), { response: ref.refused });
      const route = path(target, row.id, ref.slot);
      const params = target.kind === 'main_post' ? {} : { verseType: target.verseType, verseId: target.verseId };
      try {
        // A timeout, untyped 404, published slot or unknown response cannot
        // authorize a second upload. Only an explicit typed absence can.
        let result = (await http.post(`${route}/status`, { source }, { params, timeout: 30000, headers: { 'Cache-Control': 'no-store' } })).data;
        guard();
        if (result?.contract === COMPOSER_STAGE_VERSION && result.state === 'absent') {
          const form = new FormData(); form.append('source', JSON.stringify(source)); form.append('file', files[index], source.name);
          result = (await http.post(route, form, { params, timeout: 240000 })).data; guard();
        }
        if (result?.contract !== COMPOSER_STAGE_VERSION || result.state !== 'stored' || result.media?.slot !== ref.slot
          || !sameAttachmentSource(result.media?.source, source) || !(Date.parse(result.expiresAt) > now())) throw failed();
        ref.stored = true; await save(row);
      } catch (error) {
        guard();
        if ([400, 403, 409, 410, 413, 415, 422].includes(error?.response?.status)) {
          ref.refused = { status: error.response.status, data: { code: error.response.data?.code } }; await save(row);
        }
        throw error;
      }
    }
    return { operationId: row.id, items };
  }
  const select = (account, scope, target, files) => {
    const key = `${account}:${scope}`, previous = queues.get(key) || Promise.resolve();
    const next = previous.catch(() => {}).then(() => ensure(account, scope, target, files));
    queues.set(key, next);
    void next.finally(() => { if (queues.get(key) === next) queues.delete(key); }).catch(() => {});
    return next;
  };
  return {
    select,
    async freeze(account, scope, target, id) {
      const { load, save } = context(account, scope, target); const row = load();
      if (!row || row.id !== id || row.submitted) throw failed();
      row.submitted = true; await save(row);
    },
    async refused(account, scope, target, id) {
      const { load, save } = context(account, scope, target); const row = load();
      if (!row || row.id !== id) throw failed();
      row.submitted = false; await save(row);
    },
    async consumed(account, scope, target, id) {
      const { key, load, guard } = context(account, scope, target); const row = load();
      if (row?.id !== id) throw failed();
      if (!await store.removeAndFlush(account, key)) throw failed(); guard();
    },
  };
}
