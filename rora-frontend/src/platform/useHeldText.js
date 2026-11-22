import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { nativeSessionBoundary } from './sessionBoundary.js';
import useBackgroundRefresh from '../components/discussion/useBackgroundRefresh.js';
import { readHeldTextPages, heldTextItems } from './heldText.js';

// Memory only. A new visit reads the caller's own held records from the server.
// `interval` (optional): the background reread's period; a caller with a doorbell for it
// (Main DMs, list 03 part 2) reads less often while the doorbell can ring.
export default function useHeldText(accountId, scope, enabled, onRemoved, noun = 'comments', projection = null, { interval } = {}) {
  const key = JSON.stringify([accountId, scope]);
  const [state, setState] = useState({ key, items: [], error: '', loading: false });
  const currentKey = useRef(key); currentKey.current = key;
  const latest = useRef({ state, onRemoved, projection }); latest.current = { state, onRemoved, projection };
  const flight = useRef(null), revision = useRef(0);
  const refresh = useCallback(async () => {
    if (!enabled || !scope || accountId == null || String(nativeSessionBoundary.account()) !== String(accountId) || flight.current) return;
    const run = { key, generation: nativeSessionBoundary.capture(), revision: revision.current, abort: new AbortController() };
    flight.current = run;
    const current = () => flight.current === run && currentKey.current === key && nativeSessionBoundary.current(run.generation);
    setState(previous => ({ ...(previous.key === key ? previous : { key, items: [] }), error: '', loading: true }));
    try {
      const query = latest.current.projection?.query || { surface: scope.surface, targetType: scope.target.type, targetId: scope.target.id };
      const data = await readHeldTextPages(axios, { ...query, ...scope.context }, { signal: run.abort.signal, current: () => current() && revision.current === run.revision });
      if (!current() || revision.current !== run.revision) return;
      const items = (latest.current.projection?.read || heldTextItems)(data, scope);
      const previous = latest.current.state;
      const removed = previous.key === key && previous.items.some(item => !items.some(next => next.heldId === item.heldId));
      setState({ key, items, error: '', loading: false });
      // A decision is not a delivery receipt. Re-read the authorized discussion;
      // never synthesize a released comment from the held text.
      if (removed) void latest.current.onRemoved?.();
    } catch (failure) {
      if (!current() || revision.current !== run.revision) return;
      setState(previous => ({ key, items: [401, 403].includes(failure?.response?.status) ? [] : previous.key === key ? previous.items : [],
        error: `Couldn’t check your ${noun} waiting for review. Try again.`, loading: false }));
    } finally {
      if (flight.current === run) { flight.current = null; if (currentKey.current === key) setState(previous => ({ ...previous, loading: false })); }
    }
  // Scope is represented by key; avoid restarting for equivalent object values.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, noun]);
  useEffect(() => {
    setState({ key, items: [], error: '', loading: false });
    const retire = () => { revision.current++; flight.current?.abort.abort(); flight.current = null; };
    const reset = () => { retire(); setState({ key, items: [], error: '', loading: false }); };
    const release = nativeSessionBoundary.onReset(reset);
    void refresh();
    return () => { release(); retire(); };
  }, [key, enabled, refresh]);
  useBackgroundRefresh(refresh, enabled && Boolean(scope), interval);
  const accept = item => {
    if (!enabled || !scope || currentKey.current !== key || String(nativeSessionBoundary.account()) !== String(accountId)) throw Error('The active account or review target changed.');
    const accepted = (latest.current.projection?.read || heldTextItems)({ ok: true, items: [item] }, scope);
    if (accepted.length !== 1) throw Error('The active account or review target changed.');
    revision.current++;
    setState(previous => ({ key, loading: false, error: '', items: [item, ...(previous.key === key ? previous.items : []).filter(row => row.heldId !== item.heldId)] }));
  };
  const visible = enabled && state.key === key && String(nativeSessionBoundary.account()) === String(accountId);
  return { ...(visible ? state : { items: [], error: '', loading: false }), accept, refresh };
}
