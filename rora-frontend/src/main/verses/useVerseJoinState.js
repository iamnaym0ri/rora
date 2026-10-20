import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';

const STATES = new Set(['member', 'joinable', 'requestable', 'requested', 'locked', 'in_development']);

// Requests have one server identity (viewer, Verse), not a new operation on
// retry. Always read it before a write and after an uncertain answer.
export default function useVerseJoinState(verseId, accountId) {
  const generation = nativeSessionBoundary.capture();
  const scope = `${generation}:${accountId || ''}:${verseId || ''}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const mounted = useRef(false);
  const revision = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const currentScope = useCallback(() => mounted.current && scopeRef.current === scope
    && nativeSessionBoundary.current(generation), [generation, scope]);
  const running = useRef(null);
  const [state, setState] = useState(null);
  const [busyScope, setBusyScope] = useState(null);
  const endpoint = `/rora/main/verses/${encodeURIComponent(verseId)}/join-request`;
  const read = useCallback(async () => {
    if (!verseId || !accountId) return null;
    const requestRevision = ++revision.current;
    const { data } = await axios.get(endpoint);
    if (!currentScope()) return null;
    if (!STATES.has(data?.joinState)) throw new Error('Could not check your request. Try again to check.');
    if (requestRevision === revision.current) setState({ ...data, scope });
    return data;
  }, [accountId, currentScope, endpoint, scope, verseId]);

  useEffect(() => {
    if (!verseId || !accountId) return undefined;
    let live = true;
    const refresh = () => {
      if (live && running.current !== scope && document.visibilityState !== 'hidden') void read().catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [accountId, read, scope, verseId]);

  const change = useCallback(async (action) => {
    if (running.current === scope) return null;
    running.current = scope;
    setBusyScope(scope);
    try {
      const current = await read();
      if (!current || !currentScope()) return null;
      if (action === 'request' && current.joinState !== 'requestable') return current;
      if (action === 'cancel' && current.joinState !== 'requested') return current;
      const { data } = action === 'cancel'
        ? await axios.delete(endpoint)
        : await axios.post(endpoint, {});
      if (!currentScope()) return null;
      revision.current += 1;
      if (action === 'request' && STATES.has(data?.joinState)) {
        setState({ ...data, scope });
        return data;
      }
      return await read();
    } catch (error) {
      if (!currentScope()) return null;
      // Reconcile only. Never repeat POST/DELETE in this attempt.
      const current = await read().catch(() => null);
      if (current?.joinState === 'member'
        || (action === 'request' && current?.joinState === 'requested')
        || (action === 'cancel' && current?.joinState === 'requestable')) return current;
      throw error;
    } finally {
      if (running.current === scope) running.current = null;
      if (currentScope()) setBusyScope(null);
    }
  }, [currentScope, endpoint, read, scope]);
  return { state: state?.scope === scope ? state : null, busy: busyScope === scope, read, change };
}
