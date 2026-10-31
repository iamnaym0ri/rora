import { PARENT_LINK_ROOT, PARENT_LINK_RECOVERY } from './parentLink.js';
import { dataKey } from './parentData.js';
import { controlsKey, controlsPath, controlsSnapshot, controlsDraft, controlsPatch, controlsDirty,
  controlsOperation, validControlsOperation, recordedControls, controlsWriteReceipt, controlsRefusal, inactiveParentLink, usageSnapshot } from './parentControls.js';

const initial = () => ({ snapshot: null, draft: null, draftDirty: false, usage: null, usageError: '', pending: null, busy: false, loading: true, retryAllowed: false, error: '', notice: '' });
export function createParentControlsController({ account, link, api, store, ready = Promise.resolve(true), owns = () => true,
  emit = () => {}, changed = () => {}, invalidated = () => {}, newId = () => crypto.randomUUID() }) {
  const key = controlsKey(link.linkId), path = controlsPath(link.linkId);
  let state = initial(), flight = null, stopped = false, invalidation = 0, refreshQueued = false, draftBase = null;
  const current = () => !stopped && owns();
  const set = patch => {
    if (!current()) return;
    const next = { ...state, ...patch };
    // Hide failed-read authority, but retain the user's unsent edits across retry.
    next.draftDirty = next.draft ? (next.snapshot ? controlsDirty(next.snapshot, next.draft) : state.draftDirty) : false;
    state = next; emit(state);
  };
  const read = async (signal, replaceDraft = false) => {
    const version = invalidation;
    const [controlResult, usageResult] = await Promise.allSettled([
      api.get(path, { signal, timeout: 15000 }), api.get(path.replace(/\/controls$/, '/usage'), { signal, timeout: 15000, params: { days: 7 } }),
    ]);
    if (!current() || version !== invalidation) return;
    if (controlResult.status !== 'fulfilled') throw controlResult.reason;
    if (usageResult.status === 'rejected' && inactiveParentLink(usageResult.reason)) throw usageResult.reason;
    const snapshot = controlsSnapshot(controlResult.value.data, link.role);
    let usage = null;
    try { if (usageResult.status === 'fulfilled') usage = usageSnapshot(usageResult.value.data); } catch { /* unknown time stays unknown */ }
    const draft = controlsDraft(snapshot);
    let adjusted = false;
    if (!replaceDraft && state.draftDirty && draftBase) {
      for (const [path, value] of Object.entries(state.draft.controls)) {
        if (value === draftBase.controls[path]) continue;
        if (snapshot.controls[path] && (value === null || snapshot.controls[path].allowed.includes(value))) draft.controls[path] = value;
        else adjusted = true;
      }
      if (state.draft.dailyLimitMinutes !== draftBase.dailyLimitMinutes) draft.dailyLimitMinutes = state.draft.dailyLimitMinutes;
    }
    draftBase = controlsDraft(snapshot);
    set({ snapshot, usage, usageError: usage ? '' : "Couldn't load time use. No estimate is shown.",
      draft, ...(adjusted ? { notice: 'A draft choice is no longer available. Other edits are kept; review the saved controls.' } : {}) });
  };
  const clear = async () => {
    if (!current()) return false;
    const saved = store.get(account, key);
    if (!validControlsOperation(saved, link, account) || JSON.stringify(saved) !== JSON.stringify(state.pending)) throw Error('Recovery changed');
    if (!await store.removeAndFlush(account, key)) throw Error('Checkpoint failed');
    if (!current()) return false;
    set({ pending: null, retryAllowed: false }); return true;
  };
  const recover = async signal => {
    const saved = store.get(account, key);
    if (!saved) { await read(signal); return; }
    set({ pending: saved, snapshot: null, usage: null, retryAllowed: false });
    if (!validControlsOperation(saved, link, account)) throw Error('Invalid saved controls');
    let recorded = false;
    try {
      const response = await api.get(`${PARENT_LINK_ROOT}/operations/${saved.id}`, { signal, timeout: 15000 });
      if (!recordedControls(response.data, saved)) throw Error('Unknown recorded controls');
      recorded = true;
    } catch (error) {
      if (error?.response?.status !== 404 || error.response.data?.code !== 'parent_link_operation_not_found') throw error;
    }
    if (!current()) return;
    if (recorded) {
      // In contract .5 the controls, settings and receipt commit atomically.
      // A positive matching status ends recovery without a second write.
      if (!await clear()) return;
      set({ snapshot: null, usage: null, draft: null, notice: 'Parent controls saved.' });
      changed(link.linkId);
      await read(signal, true); return;
    }
    await read(signal);
    if (!current()) return;
    const baseline = controlsDraft(state.snapshot);
    set({ draft: { controls: { ...baseline.controls, ...saved.body.controls },
      dailyLimitMinutes: Object.hasOwn(saved.body, 'dailyLimitMinutes') ? saved.body.dailyLimitMinutes : baseline.dailyLimitMinutes } });
    set({ retryAllowed: link.role === 'parent', notice: 'No completed save was found. Review the current controls, then retry the original save if you still want it.' });
  };
  const run = async work => {
    if (!current() || flight) return;
    const abort = new AbortController(); flight = abort;
    set({ busy: true, error: '', retryAllowed: false });
    try { await ready; if (current()) await work(abort.signal); }
    catch (error) {
      if (current()) {
        set({ snapshot: null, usage: null, retryAllowed: false, error: inactiveParentLink(error)
          ? 'This link is no longer available. Its controls and time use have been cleared.'
          : state.pending ? 'This save is not confirmed. Check its status before changing controls again.' : "Couldn't load parent controls. Refresh to try again." });
        if (inactiveParentLink(error)) invalidated(link.linkId);
      }
    } finally { if (flight === abort) { flight = null; set({ busy: false, loading: false }); if (refreshQueued && current()) { refreshQueued = false; void run(recover); } } }
  };
  const dispatch = async (saved, signal) => {
    if (!await store.flush()) throw Error('Recovery not durable');
    if (!current() || store.get(account, PARENT_LINK_RECOVERY) || store.get(account, dataKey(link.linkId))) throw Error('Another change is pending');
    let response;
    try { response = await api.put(path, saved.body, { signal, timeout: 15000, headers: { 'Idempotency-Key': saved.id } }); }
    catch (error) {
      if (!current()) return;
      const refusal = controlsRefusal(error);
      if (refusal || inactiveParentLink(error)) {
        if (!await clear()) return;
        set({ usage: null, notice: refusal || 'This link is no longer active.' });
        if (inactiveParentLink(error)) { set({ snapshot: null }); invalidated(link.linkId); return; }
        await read(signal); return;
      }
      await recover(signal); return;
    }
    if (!current()) return;
    if (!controlsWriteReceipt(response, saved)) { await recover(signal); return; }
    if (!await clear()) return;
    set({ snapshot: null, usage: null, draft: null, notice: 'Parent controls saved.' });
    changed(link.linkId);
    await read(signal, true);
  };
  return {
    state: () => state,
    start: () => run(recover), refresh: () => run(recover),
    invalidate() {
      if (!current()) return;
      invalidation++; set({ snapshot: null, usage: null, retryAllowed: false });
      if (flight) refreshQueued = true; else void run(recover);
    },
    edit(path, value) {
      if (!current() || flight || state.pending || state.error || !state.snapshot || link.role !== 'parent') return;
      if (path === 'dailyLimitMinutes') set({ draft: { ...state.draft, dailyLimitMinutes: value } });
      else if (Object.hasOwn(state.snapshot.controls, path) && (value === null || state.snapshot.controls[path].allowed.includes(value)))
        set({ draft: { ...state.draft, controls: { ...state.draft.controls, [path]: value } } });
    },
    discard() { if (current() && !flight && !state.pending && state.snapshot) set({ draft: controlsDraft(state.snapshot), error: '', notice: '' }); },
    save(confirmed) {
      if (confirmed !== true || !current() || flight || state.pending || state.error || link.role !== 'parent' || !controlsDirty(state.snapshot, state.draft)) return Promise.resolve();
      return run(async signal => {
        if (store.get(account, key)) { await recover(signal); return; }
        if (store.get(account, PARENT_LINK_RECOVERY) || store.get(account, dataKey(link.linkId))) throw Error('Link change pending');
        const saved = controlsOperation(link, account, controlsPatch(state.snapshot, state.draft), newId());
        if (!store.put(account, key, saved, 'mutation')) throw Error('Recovery save failed');
        set({ pending: saved, notice: '' }); await dispatch(saved, signal);
      });
    },
    retry() {
      if (!state.pending || !state.retryAllowed) return Promise.resolve();
      return run(async signal => {
        await recover(signal);
        if (!current() || !state.retryAllowed || !state.pending) return;
        const saved = store.get(account, key);
        if (!validControlsOperation(saved, link, account) || JSON.stringify(saved) !== JSON.stringify(state.pending)) throw Error('Recovery changed');
        set({ retryAllowed: false, notice: '' }); await dispatch(saved, signal);
      });
    },
    stop() { stopped = true; flight?.abort(); flight = null; draftBase = null; state = initial(); emit(state); },
  };
}
