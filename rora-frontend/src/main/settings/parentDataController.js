import { PARENT_LINK_ROOT, PARENT_LINK_RECOVERY } from './parentLink.js';
import { controlsKey, inactiveParentLink } from './parentControls.js';
import { dataKey, dataPath, parentDataSnapshot, deleteOperation, validDeleteOperation, deleteReceipt, parentEventsPage } from './parentData.js';

const UNKNOWN = 'Deletion is not confirmed. The original request is kept. Check status; do not submit another deletion.';
const initial = () => ({ busy: false, data: null, events: null, nextCursor: null, pending: null, result: null, error: '', notice: '' });
export function createParentDataController({ account, link, api, store, ready = Promise.resolve(), owns = () => true,
  emit = () => {}, invalidated = () => {}, changed = () => {}, exportData, newId = () => crypto.randomUUID() }) {
  const key = dataKey(link.linkId), path = dataPath(link.linkId);
  let state = initial(), flight = null, stopped = false, viewEpoch = 0;
  const cursors = new Set();
  const current = () => !stopped && owns();
  const set = patch => { if (current()) { state = { ...state, ...patch }; emit(state); } };
  const hide = () => { viewEpoch++; cursors.clear(); set({ data: null, events: null, nextCursor: null }); };
  const run = async work => {
    if (!current() || flight) return;
    const controller = new AbortController(); flight = controller;
    set({ busy: true, error: '', notice: '' });
    try { await ready; if (current()) await work(controller.signal); }
    catch (error) {
      if (current()) {
        hide(); set({ error: state.pending ? UNKNOWN : inactiveParentLink(error) ? 'This parent link is no longer available. Its data view has been cleared.' : "Couldn't complete this action. No new data is shown." });
        if (inactiveParentLink(error)) invalidated(link.linkId);
      }
    } finally { if (flight === controller) { flight = null; set({ busy: false }); } }
  };
  const clearPending = async () => {
    if (!current()) return;
    const saved = store.get(account, key);
    if (!validDeleteOperation(saved, account, link) || JSON.stringify(saved) !== JSON.stringify(state.pending)) throw Error('Recovery changed');
    if (!await store.removeAndFlush(account, key)) throw Error('Checkpoint failed');
    if (!current()) return;
    hide(); set({ pending: null }); return true;
  };
  const settle = async result => {
    if (!await clearPending()) return;
    set({ result, notice: 'The deletion request completed. Review the result below.' }); changed(link.linkId);
  };
  const recover = async signal => {
    const saved = store.get(account, key);
    if (!saved) return;
    hide(); set({ pending: saved, result: null });
    if (!validDeleteOperation(saved, account, link)) throw Error('Invalid deletion record');
    // #1377 R2: absence is UNKNOWN, including pre-atomic server writes. Never
    // clear the request or offer a blind retry/new UUID after a 404.
    const response = await api.get(`${PARENT_LINK_ROOT}/operations/${saved.id}`, { signal, timeout: 15000 });
    if (current()) await settle(deleteReceipt(response, saved, true));
  };
  const parent = () => current() && link.role === 'parent' && Number(account) === link.parent.userId;
  return {
    state: () => state,
    start: () => run(recover),
    check: () => run(recover),
    hide,
    invalidate() { hide(); if (!state.pending) flight?.abort(); },
    review: () => run(async signal => {
      if (!parent() || state.pending) return;
      hide(); const epoch = viewEpoch;
      const response = await api.get(path, { signal, timeout: 15000 });
      if (!current() || epoch !== viewEpoch) return;
      set({ data: parentDataSnapshot(response.data, link), notice: 'Data review recorded. Both accounts can see this in link activity.' });
    }),
    download: () => run(async signal => {
      if (!parent() || state.pending) return;
      hide(); const epoch = viewEpoch;
      const response = await api.get(`${path}/download`, { signal, timeout: 15000 });
      const valid = () => current() && epoch === viewEpoch && !signal.aborted;
      if (!valid()) return;
      const snapshot = parentDataSnapshot(response.data, link);
      const outcome = await exportData(snapshot, { signal, owns: valid });
      if (valid()) set({ notice: outcome === 'download_requested' ? 'Download requested. Check your browser downloads.' : 'Export sheet closed. A saved copy is managed outside Rora.' });
    }),
    events: (more = false) => run(async signal => {
      const cursor = more ? state.nextCursor : null;
      if (more && (!cursor || cursors.has(cursor))) return;
      if (!more) { cursors.clear(); set({ events: null, nextCursor: null }); }
      const epoch = viewEpoch;
      const response = await api.get(`${PARENT_LINK_ROOT}/links/${link.linkId}/events`, { signal, timeout: 15000, params: { limit: 100, ...(cursor ? { cursor } : {}) } });
      if (!current() || epoch !== viewEpoch) return;
      const page = parentEventsPage(response.data);
      if (page.nextCursor && (page.nextCursor === cursor || cursors.has(page.nextCursor))) throw Error('Repeated event cursor');
      const merged = new Map((more ? state.events || [] : []).map(row => [row.id, row]));
      for (const row of page.events) {
        if (merged.has(row.id) && JSON.stringify(merged.get(row.id)) !== JSON.stringify(row)) throw Error('Conflicting event');
        merged.set(row.id, row);
      }
      if (cursor) cursors.add(cursor);
      set({ events: [...merged.values()], nextCursor: page.nextCursor });
    }),
    delete(scopes, confirmed) {
      if (!parent() || confirmed !== true || flight || state.pending) return Promise.resolve();
      return run(async signal => {
        if (store.get(account, key)) { await recover(signal); return; }
        if (store.get(account, PARENT_LINK_RECOVERY) || store.get(account, controlsKey(link.linkId))) throw Error('Another request pending');
        const saved = deleteOperation(account, link, scopes, newId());
        if (!store.put(account, key, saved, 'mutation')) throw Error('Recovery save failed');
        hide(); set({ pending: saved, result: null });
        if (!await store.flush()) throw Error('Recovery not durable');
        if (!current()) return;
        let response;
        try { response = await api.post(`${path}/delete`, saved.body, { signal, timeout: 15000, headers: { 'Idempotency-Key': saved.id } }); }
        catch (error) {
          if (!current()) return;
          if (error?.response?.status === 409 && error.response.data?.code === 'data_deletion_unavailable') {
            // A definite refusal is distinct from a 503/lost acknowledgement.
            if (await clearPending()) set({ error: "This data can't be deleted right now. Contact rora-contact@rorasocial.com." });
            return;
          }
          await recover(signal); return;
        }
        if (!current()) return;
        let result;
        try { result = deleteReceipt(response, saved); } catch { await recover(signal); return; }
        await settle(result);
      });
    },
    stop() { stopped = true; viewEpoch++; flight?.abort(); flight = null; state = initial(); emit(state); },
  };
}
