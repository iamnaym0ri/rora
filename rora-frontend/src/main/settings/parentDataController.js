import { PARENT_LINK_ROOT, PARENT_LINK_RECOVERY } from './parentLink.js';
import { controlsKey, inactiveParentLink } from './parentControls.js';
import { dataKey, dataPath, parentDataSnapshot, deleteOperation, validDeleteOperation, deleteReceipt, parentEventsPage } from './parentData.js';

const UNKNOWN = 'Deletion is not confirmed. The original request is kept. Check status before retrying the original deletion; do not submit a new deletion.';
const initial = () => ({ busy: false, data: null, events: null, nextCursor: null, pending: null, retryAllowed: false, result: null, error: '', notice: '' });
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
    set({ busy: true, retryAllowed: false, error: '', notice: '' });
    try { await ready; if (current()) await work(controller.signal); }
    catch (error) {
      if (current()) {
        hide(); set({ retryAllowed: false, error: state.pending ? UNKNOWN : inactiveParentLink(error) ? 'This parent link is no longer available. Its data view has been cleared.' : "Couldn't complete this action. No new data is shown." });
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
    hide(); set({ pending: null, retryAllowed: false }); return true;
  };
  const settle = async result => {
    if (!await clearPending()) return;
    set({ result, notice: 'The deletion request completed. Review the result below.' }); changed(link.linkId);
  };
  const recover = async signal => {
    const saved = store.get(account, key);
    if (!saved) return;
    hide(); set({ pending: saved, retryAllowed: false, result: null });
    if (!validDeleteOperation(saved, account, link)) throw Error('Invalid deletion record');
    // A missing receipt is still unknown: the original request may be in transit.
    // Only an explicit, status-first retry of the identical saved request is safe.
    let response;
    try { response = await api.get(`${PARENT_LINK_ROOT}/operations/${saved.id}`, { signal, timeout: 15000 }); }
    catch (error) {
      if (error?.response?.status !== 404 || error.response.data?.code !== 'parent_link_operation_not_found') throw error;
      set({ retryAllowed: parent(), error: UNKNOWN }); return;
    }
    if (current()) await settle(deleteReceipt(response, saved, true));
  };
  const parent = () => current() && link.role === 'parent' && Number(account) === link.parent.userId;
  const dispatch = async (saved, signal) => {
    if (!await store.flush()) throw Error('Recovery not durable');
    if (!current()) return;
    if (!validDeleteOperation(saved, account, link) || JSON.stringify(store.get(account, key)) !== JSON.stringify(saved)
      || JSON.stringify(state.pending) !== JSON.stringify(saved)) throw Error('Recovery changed');
    if (store.get(account, PARENT_LINK_RECOVERY) || store.get(account, controlsKey(link.linkId))) throw Error('Another request pending');
    let response;
    try { response = await api.post(`${path}/delete`, saved.body, { signal, timeout: 15000, headers: { 'Idempotency-Key': saved.id } }); }
    catch (error) {
      if (!current()) return;
      const unavailable = error?.response?.status === 409 && error.response.data?.code === 'data_deletion_unavailable';
      if (unavailable || inactiveParentLink(error)) {
        // These exact write refusals end recovery without claiming deletion.
        // A refusal from the status endpoint does not settle anything.
        if (!await clearPending()) return;
        set({ error: unavailable ? "This data can't be deleted right now. Contact rora-contact@rorasocial.com."
          : 'This parent link is no longer available. The deletion request was refused.' });
        if (inactiveParentLink(error)) invalidated(link.linkId);
        return;
      }
      await recover(signal); return;
    }
    if (!current()) return;
    let result;
    try { result = deleteReceipt(response, saved); } catch { await recover(signal); return; }
    await settle(result);
  };
  return {
    state: () => state,
    start: () => run(recover),
    check: () => run(recover),
    hide,
    invalidate() { hide(); set({ retryAllowed: false }); if (!state.pending) flight?.abort(); },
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
        await dispatch(saved, signal);
      });
    },
    retry() {
      if (!parent() || !state.pending || !state.retryAllowed) return Promise.resolve();
      return run(async signal => {
        await recover(signal);
        if (!current() || !state.retryAllowed || !state.pending) return;
        const saved = store.get(account, key);
        set({ retryAllowed: false, error: '' });
        await dispatch(saved, signal);
      });
    },
    stop() { stopped = true; viewEpoch++; flight?.abort(); flight = null; state = initial(); emit(state); },
  };
}
