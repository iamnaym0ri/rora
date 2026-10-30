import { PARENT_LINK_ROOT, PARENT_LINK_RECOVERY, parentLinkSnapshot, parentLinkOperation,
  validParentLinkOperation, parentLinkPath, canParentLinkAction, parentLinkReceipt, parentLinkRefusal } from './parentLink.js';

const UNKNOWN = 'This change is not confirmed. Check its status before doing anything else.';
const initial = () => ({ snapshot: null, loading: true, busy: false, pending: null, retryAllowed: false, error: '', notice: '' });
// One account, one outstanding lifecycle operation. No private snapshots on disk,
// background replay or automatic mutation retries. All state and requests are fenced.
export function createParentLinkController({ account, api, store, ready = Promise.resolve(true), owns = () => true,
  emit = () => {}, changed = () => {}, newId = () => crypto.randomUUID() }) {
  let state = initial(), stopped = false, flight = null, region = '', invalidation = 0, refreshQueued = false;
  const current = () => !stopped && owns();
  const set = patch => { if (current()) { state = { ...state, ...patch }; emit(state); } };
  const read = async signal => {
    const version = invalidation;
    const response = await api.get(PARENT_LINK_ROOT, { signal, timeout: 15000, params: region ? { region } : {} });
    if (version !== invalidation) throw Error('Parent links changed during read');
    return parentLinkSnapshot(response.data, account);
  };
  const clear = async () => {
    if (!current()) return false;
    const saved = store.get(account, PARENT_LINK_RECOVERY);
    if (!state.pending || !validParentLinkOperation(saved, account) || JSON.stringify(saved) !== JSON.stringify(state.pending)) throw Error('Recovery changed');
    if (!await store.removeAndFlush(account, PARENT_LINK_RECOVERY)) throw Error('Recovery checkpoint failed');
    if (!current()) return false;
    set({ pending: null, retryAllowed: false }); return true;
  };
  const finish = async (signal, notice) => {
    // Clear private views immediately, including on end/expiry/denied actions.
    set({ snapshot: null, retryAllowed: false });
    if (!await clear()) return;
    changed();
    set({ notice });
    set({ snapshot: await read(signal) });
  };
  const recover = async signal => {
    const saved = store.get(account, PARENT_LINK_RECOVERY);
    if (!saved) { set({ pending: null, snapshot: await read(signal) }); return; }
    set({ pending: saved, retryAllowed: false, snapshot: null });
    if (!validParentLinkOperation(saved, account)) throw Error('Invalid recovery record');
    region = saved.body.region || region;
    let response;
    try { response = await api.get(`${PARENT_LINK_ROOT}/operations/${saved.id}`, { signal, timeout: 15000 }); }
    catch (error) {
      if (!current()) return;
      if (error?.response?.status !== 404 || error.response.data?.code !== 'parent_link_operation_not_found') throw error;
      const snapshot = await read(signal);
      if (!current()) return;
      const retryAllowed = canParentLinkAction(snapshot, saved.kind, saved.target);
      set({ snapshot, retryAllowed, notice: retryAllowed
        ? 'No completed request was found. You can retry the original request with the same confirmation.'
        : 'No completed request was found, and the current link state has changed. The saved request is kept. Check status again or contact support.' });
      return;
    }
    if (!current()) return;
    if (!parentLinkReceipt(response.data, saved, response.status, true)) throw Error('Unknown operation receipt');
    await finish(signal, 'Your original request completed. Current parent links are shown below.');
  };
  const run = async work => {
    if (!current() || flight) return;
    const abort = new AbortController(); flight = abort;
    set({ busy: true, error: '', retryAllowed: false });
    try { await ready; if (current()) await work(abort.signal); }
    catch { set({ snapshot: null, retryAllowed: false, error: state.pending ? UNKNOWN : "Couldn't load parent links. Refresh to try again." }); }
    finally { if (flight === abort) { flight = null; set({ busy: false, loading: false }); if (refreshQueued && current()) { refreshQueued = false; void run(recover); } } }
  };
  const dispatch = async (saved, signal) => {
    // Even explicit retry must durably retain the exact request before dispatch.
    if (!await store.flush()) { set({ error: "Couldn't save this request on your device. Check status before trying again." }); return; }
    if (!current()) return;
    let response;
    try { response = await api.post(parentLinkPath(saved), saved.body, { signal, timeout: 15000, headers: { 'Idempotency-Key': saved.id } }); }
    catch (error) {
      if (!current()) return;
      const refusal = parentLinkRefusal(error);
      if (refusal) { await finish(signal, refusal); return; }
      // Timeout, 5xx, conflict, auth errors and malformed replies are ambiguous.
      await recover(signal); return;
    }
    if (!current()) return;
    if (!parentLinkReceipt(response.data, saved, response.status)) { await recover(signal); return; }
    const notices = { invite: 'Invitation sent. Your parent must confirm before the link becomes active.',
      accept: 'Parent link accepted.', decline: 'Invitation declined.', cancel: 'Invitation cancelled.', end: 'Parent link ended.' };
    await finish(signal, notices[saved.kind]);
  };
  return {
    state: () => state,
    start: () => run(recover),
    invalidate({ linkId, kind } = {}) {
      if (!current()) return;
      invalidation++;
      if (kind === 'ended' && state.snapshot) {
        const snapshot = state.snapshot;
        set({ snapshot: { ...snapshot,
          asTeen: snapshot.asTeen?.link?.linkId === linkId ? { ...snapshot.asTeen, link: null } : snapshot.asTeen,
          asParent: snapshot.asParent ? { ...snapshot.asParent, links: snapshot.asParent.links.filter(row => row.linkId !== linkId) } : null }, retryAllowed: false });
      }
      if (flight) refreshQueued = true; else void run(recover);
    },
    refresh: declaredRegion => run(async signal => {
      if (declaredRegion && /^[A-Z]{2}$/.test(declaredRegion) && !state.pending) region = declaredRegion;
      set({ notice: '' }); await recover(signal);
    }),
    submit(kind, target, body) {
      if (body?.confirm !== true || state.loading || state.busy || state.pending || state.error || !canParentLinkAction(state.snapshot, kind, target)) return Promise.resolve();
      return run(async signal => {
        if (kind === 'end' && (store.get(account, `mutation:parent-link:controls:${target}`) || store.get(account, `mutation:parent-link:data:${target}`))) {
          set({ error: 'A parent request is still unconfirmed. Check its status before ending the link.' }); return;
        }
        if (store.get(account, PARENT_LINK_RECOVERY)) { await recover(signal); return; }
        const saved = parentLinkOperation(kind, target, { ...body, ...(kind === 'invite' && region ? { region } : {}) }, account, newId());
        if (!store.put(account, PARENT_LINK_RECOVERY, saved, 'mutation')) {
          set({ error: "Couldn't save this request on your device. Nothing was sent." }); return;
        }
        set({ pending: saved, notice: '' }); await dispatch(saved, signal);
      });
    },
    retry() {
      if (!state.retryAllowed || !state.pending) return Promise.resolve();
      return run(async signal => {
        // A new status read immediately precedes every explicitly requested retry.
        await recover(signal);
        if (!current() || !state.retryAllowed || !state.pending) return;
        const saved = store.get(account, PARENT_LINK_RECOVERY);
        if (!validParentLinkOperation(saved, account) || saved.id !== state.pending.id) throw Error('Recovery changed');
        set({ retryAllowed: false, notice: '' }); await dispatch(saved, signal);
      });
    },
    stop() { stopped = true; flight?.abort(); flight = null; state = initial(); emit(state); },
  };
}
