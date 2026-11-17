import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { useReliableAction } from '../../platform/useReliableAction.js';
import useServiceReadRecovery from '../../platform/useServiceReadRecovery.js';
import { acknowledgedShare, mergeRecipients, normalizeRecipientQuery, refusedShare, shareDeliveryState } from '../feed/shareDelivery.js';
import ShareRecipientPicker from './ShareRecipientPicker.jsx';
import MultiShareRecipients from './MultiShareRecipients.jsx';
import ErrorToast from '../../platform/ErrorToast.jsx';

const recipientsEndpoint = '/rora/main/feed/share/recipients';

export default function VerseShareRecipients({ contentId, active, onSent, onSelectionChange }) {
  const [account, setAccount] = useState(nativeSessionBoundary.account());
  useEffect(() => nativeSessionBoundary.onReset(() => setAccount(nativeSessionBoundary.account())), []);
  const legacy = useReliableAction(`share:verse-post:${contentId}`, 'main_message', '/rora/main/feed/share', account);
  // Release 2.2.19c follow-up: a legacy single share the server refused sent nothing, so it has nothing to recover and
  // the sheet opens on the normal picker. An uncertain one is still shown for recovery.
  const legacyRefused = refusedShare(legacy.pending);
  const legacyRef = useRef(legacy);
  legacyRef.current = legacy;
  useEffect(() => { if (active && legacyRefused) legacyRef.current.clear(); }, [active, legacyRefused]);
  // Keep B4's saved operation recoverable before starting a new multi-send.
  return legacy.pending && !legacyRefused ? <Recipients key={`${account}:${contentId}`} {...{ account, contentId, active, onSent }} />
    : <MultiShareRecipients key={`${account}:${contentId}`} {...{ contentId, active, onSent, onSelectionChange }} />;
}

function Recipients({ account, contentId, active, onSent }) {
  const [query, setQuery] = useState('');
  const [friends, setFriends] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deliveryError, setDeliveryError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const sequence = useRef(0), controller = useRef(null), mounted = useRef(true), flight = useRef(false), checked = useRef(null), recoveryGeneration = useRef(0);
  const live = useRef({ active, onSent, friends });
  live.current = { active, onSent, friends };
  const action = useReliableAction(`share:verse-post:${contentId}`, 'main_message', '/rora/main/feed/share', account);
  const actions = useRef(action); actions.current = action;
  const owner = useCallback(() => { const owns = recoveryOwner(account); return () => owns() && mounted.current; }, [account]);
  const normalizedQuery = normalizeRecipientQuery(query);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; sequence.current += 1; controller.current?.abort(); }; }, []);

  const load = useCallback(async (nextCursor = null) => {
    const owns = owner(), version = ++sequence.current;
    controller.current?.abort(); controller.current = new AbortController();
    setLoading(true); setError('');
    if (!nextCursor) { setFriends([]); setCursor(null); }
    try {
      const { data } = await axios.get(recipientsEndpoint, { params: { q: normalizedQuery, limit: 20, ...(nextCursor ? { cursor: nextCursor } : {}) }, signal: controller.current.signal });
      if (!owns() || version !== sequence.current) return;
      if (!Array.isArray(data?.friends) || data.query !== normalizedQuery || data.hasMore && !data.nextCursor) throw Error('Friends could not be refreshed.');
      setFriends(previous => mergeRecipients(nextCursor ? previous : [], data.friends));
      setCursor(data.hasMore ? data.nextCursor : null);
    } catch (failure) {
      if (!owns() || version !== sequence.current) return;
      if ([401, 403, 404].includes(failure?.response?.status)) { setFriends([]); setCursor(null); }
      setError('Friends could not be loaded. Try again.');
    } finally { if (owns() && version === sequence.current) setLoading(false); }
  }, [normalizedQuery, owner]);
  useEffect(() => {
    if (active && account) void load();
    return () => { sequence.current += 1; controller.current?.abort(); };
  }, [load, active, account]);
  useServiceReadRecovery(recipientsEndpoint, () => load(), active);

  const acknowledge = useCallback(response => {
    const pending = actions.current.saved();
    const receipt = acknowledgedShare(response, pending);
    if (!receipt) return false;
    const friendId = Number(pending.snapshot.fields.friendId);
    const friend = live.current.friends.find(row => row.userId === friendId);
    // Only this matched commitment releases the slot. Never describe a
    // cancelled chooser or malformed success body as a delivered share.
    if (!actions.current.clear()) return false;
    setDeliveryError('');
    if (live.current.active) live.current.onSent?.({ ...receipt, friendId, displayName: friend?.username });
    return true;
  }, []);

  const check = useCallback(async () => {
    const owns = owner();
    try {
      const response = await actions.current.check();
      return owns() && acknowledge(response);
    } catch { return false; }
  }, [owner, acknowledge]);

  const pending = action.pending;
  useEffect(() => {
    checked.current = null; recoveryGeneration.current += 1; setChecking(false);
    return () => { recoveryGeneration.current += 1; };
  }, [active]);
  useEffect(() => {
    if (!active || busy || flight.current || !pending || !pending.attempts || ['sending', 'failed'].includes(pending.state)) return undefined;
    const key = `${pending.id}:${pending.stopped ? 'stopped' : 'active'}`;
    if (checked.current === key) return undefined;
    checked.current = key;
    const owns = owner(), generation = recoveryGeneration.current;
    setChecking(true);
    void (async () => {
      // Two read-only checks per visit/outcome, never automatic submission.
      for (const delay of [0, 900]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        if (generation !== recoveryGeneration.current || !owns() || actions.current.saved()?.id !== pending.id) break;
        if (await check()) break;
      }
      if (generation === recoveryGeneration.current && owns()) setChecking(false);
    })();
    // Journal changes during the check must not cancel that same check.
    // Its lifetime is bounded by the active visit and operation identity.
    return undefined;
  }, [active, busy, pending, check, owner]);

  const send = async friend => {
    if (!active || flight.current || actions.current.saved() || !/^[1-9]\d*$/.test(String(contentId)) || !friends.some(row => row.userId === friend.userId)) return;
    const owns = owner(); if (!owns()) return;
    flight.current = true; setBusy(true); setDeliveryError('');
    try {
      const response = await actions.current.submit({ friendId: friend.userId, contentId: String(contentId), contentType: 'verse_post' });
      if (owns() && !acknowledge(response)) setDeliveryError('Delivery could not be confirmed. Your saved share is kept.');
    } catch { if (owns() && !actions.current.saved()) setDeliveryError('This device could not save the share safely. Nothing was sent.'); }
    finally { flight.current = false; if (owns()) setBusy(false); }
  };
  const retry = async () => {
    if (!active || flight.current || !shareDeliveryState(actions.current.saved())?.retry) return;
    const owns = owner(); flight.current = true; setBusy(true);
    try { const response = await actions.current.retry(); if (owns()) acknowledge(response); }
    catch { /* The journal retains the original body, operation and outcome. */ }
    finally { flight.current = false; checked.current = null; if (owns()) setBusy(false); }
  };
  const stop = async () => {
    const owns = owner();
    try {
      await actions.current.stop();
      const saved = actions.current.saved();
      if (owns() && (saved?.state === 'failed' || !saved?.attempts)) actions.current.clear();
    } catch { if (owns()) setDeliveryError('Could not save the stop on this device. The saved delivery information is kept.'); }
  };
  const state = shareDeliveryState(pending);
  return <>
    <ShareRecipientPicker {...{ friends, query, loading, error }} onQueryChange={setQuery} hasMore={Boolean(cursor)} onMore={() => load(cursor)} onRetry={() => load()} onSend={send}
      pendingId={busy ? Number(pending?.snapshot?.fields?.friendId) : null} disabled={!active || !account || busy || Boolean(pending)} />
    <ErrorToast message={deliveryError} id="verse-share-delivery-error" />
    {pending ? <div className="main-share-delivery" role="status" aria-live="polite">
      <span>{busy ? 'Sending share…' : state.label}</span>
      {!busy && state.retry ? <button type="button" disabled={checking} onClick={retry}>Tap to retry sending</button> : null}
      {!busy && pending.attempts > 0 && !pending.committedUnavailable && pending.state !== 'failed' ? <button type="button" disabled={checking} onClick={() => { setChecking(true); void check().finally(() => { if (mounted.current) setChecking(false); }); }}>Refresh</button> : null}
      {!pending.stopped ? <button type="button" onClick={stop}>{pending.state === 'failed' ? 'Dismiss' : 'Cancel'}</button> : null}
      {pending.committedUnavailable ? <button type="button" onClick={() => actions.current.clear()}>Close</button> : null}
    </div> : null}
  </>;
}
