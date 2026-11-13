import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../axios.jsx';
import toast from 'react-hot-toast';
import { useVerse, useVerseRuntime } from '../verseContext.js';
import { readTrackerResponse, trackerRevision } from './trackerResponse.js';
import { publishSharedTracker, sharedTrackerSnapshot } from './aestheticTrackerShared.js';

const empty = scope => ({ scope, tracker: null, stale: false, source: null,
  loading: true, refreshing: false, hasLoaded: false, error: '' });
const timezone = () => {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; }
  catch { return 'UTC'; }
};

// All three tracker views share request, failure and scope semantics. Nothing
// here persists a tracker: only the server's committed response updates context.
// Every committed response also goes into the shared tracker store, which the
// phone profile tag reads (2.2.17 item 14). `seed` (phone tracker) opens on the
// store's snapshot while the full read is in flight, so the screen and the tag
// show the same identity from the first frame. `load` resolves to `{ fresh }`.
export function useAestheticTracker({ verseType, verseId, detail = 1, seed = false }) {
  const runtime = useVerseRuntime();
  const { userSubAccount, patchUserSubAccount } = useVerse();
  const cached = userSubAccount?.acc_settings?.aesthetic_tracker || userSubAccount?.acc_settings?.aestheticTracker;
  const cachedRef = useRef(cached);
  cachedRef.current = cached;
  const cachedRevision = trackerRevision(cached);
  const subaccountId = runtime.subaccountId ?? userSubAccount?.id;
  const scope = JSON.stringify([runtime.userId, subaccountId, verseType, verseId]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const flight = useRef(null);
  const sequence = useRef(0);
  const seeded = () => {
    if (!seed) return null;
    const snapshot = sharedTrackerSnapshot({ subaccountId, verseType });
    return snapshot ? { status: snapshot.status || 'forming', snapshot, summary: null, details: null } : null;
  };
  const [state, setState] = useState(() => {
    const tracker = seeded();
    return tracker ? { ...empty(scope), tracker, loading: false } : empty(scope);
  });
  const stateRef = useRef(state);
  stateRef.current = state;
  const patchRef = useRef(patchUserSubAccount);
  patchRef.current = patchUserSubAccount;

  const load = useCallback(async ({ force = false, post = false, announce = false } = {}) => {
    if (scopeRef.current !== scope || flight.current?.scope === scope) return;
    const id = ++sequence.current;
    const controller = new AbortController();
    flight.current?.controller.abort();
    flight.current = { scope, controller };
    const live = () => sequence.current === id && scopeRef.current === scope && !controller.signal.aborted;
    const previous = (stateRef.current.scope === scope ? stateRef.current.tracker : null) || seeded();
    setState({ ...(stateRef.current.scope === scope ? stateRef.current : empty(scope)), scope, error: "", tracker: previous, loading: !previous, refreshing: Boolean(previous) || force });
    try {
      const params = { verseType, verseId, timezone: timezone() };
      const response = post
        ? await axios.post('/verses/aesthetic/tracker/refresh', params, { signal: controller.signal })
        : await axios.get('/verses/aesthetic/tracker', { params: { ...params, detail, forceRefresh: force ? 1 : 0 }, signal: controller.signal });
      if (!live()) return;
      const known = trackerRevision(cachedRef.current);
      const prior = trackerRevision(previous?.snapshot);
      const baseline = known != null && (prior == null || known > prior) ? { snapshot: cachedRef.current } : previous;
      const result = readTrackerResponse(response.data, baseline);
      setState({ ...result, scope, loading: false, refreshing: false, hasLoaded: true });
      if (result.tracker?.snapshot) publishSharedTracker({ subaccountId, verseType, snapshot: result.tracker.snapshot });
      if (result.fresh) {
        const snapshot = result.tracker.snapshot;
        patchRef.current?.(current => {
          if (!live() || String(current?.id) !== String(subaccountId)) return current;
          const cached = current.acc_settings?.aesthetic_tracker || current.acc_settings?.aestheticTracker;
          const oldRevision = trackerRevision(cached), nextRevision = trackerRevision(snapshot);
          if (oldRevision != null && (nextRevision == null || nextRevision < oldRevision)) return current;
          return { ...current, acc_settings: { ...current.acc_settings, aesthetic_tracker: snapshot } };
        });
        if (announce) toast.success('Tracker refreshed.');
      }
      return { fresh: Boolean(result.fresh) };
    } catch (error) {
      if (!live()) return;
      const denied = [401, 403, 404].includes(error?.response?.status);
      setState({ ...empty(scope), source: denied ? null : stateRef.current.source, tracker: denied ? null : previous, stale: true,
        loading: false, refreshing: false, hasLoaded: true,
        error: denied ? 'This tracker is not available.' : 'Could not refresh tracker. Try again.' });
      return { fresh: false };
    } finally {
      if (live()) flight.current = null;
    }
  // `seeded` reads the shared store by this scope's subaccount and verse type.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, subaccountId, verseType, verseId, detail]);

  useEffect(() => {
    void load();
    const requestSequence = sequence;
    return () => {
      ++requestSequence.current;
      flight.current?.controller.abort();
      flight.current = null;
    };
  }, [load]);

  useEffect(() => {
    // Another tracker surface refreshed this same persona. Read this surface's
    // detail level again instead of mixing old summary/details with a new core.
    const current = stateRef.current;
    if (current.scope === scope && current.hasLoaded && !current.error
      && cachedRevision != null && cachedRevision > (trackerRevision(current.tracker?.snapshot) ?? -1)) void load();
  }, [cachedRevision, scope, load]);

  return { ...(state.scope === scope ? state : empty(scope)), load };
}
