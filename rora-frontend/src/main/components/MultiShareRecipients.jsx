import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { useReliableSubmissions } from '../../platform/useReliableAction.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { acknowledgedShare, mergeRecipients, normalizeRecipientQuery, shareDeliveryState } from '../feed/shareDelivery.js';
import ShareRecipientPicker from './ShareRecipientPicker.jsx';

export default function MultiShareRecipients({ contentId, contentType = 'verse_post', active, onSent }) {
  const account = nativeSessionBoundary.account();
  const [query, setQuery] = useState(''), [friends, setFriends] = useState([]), [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [cursor, setCursor] = useState(null);
  const [busy, setBusy] = useState(false);
  const flight = useRef(false), sequence = useRef(0), mounted = useRef(true);
  const actions = useReliableSubmissions(`share-multi:${contentType}:${contentId}`, 'main_message', '/rora/main/feed/share', account);
  const profile = contentType === 'profile', q = normalizeRecipientQuery(query);
  const load = useCallback(async (next = null, signal) => {
    const owns = recoveryOwner(account), version = ++sequence.current;
    setLoading(true); setError('');
    try {
      const { data } = await axios.get(profile ? '/rora/main/share/profile/recipients' : '/rora/main/feed/share/recipients',
        { params: { q, limit: 20, ...(next ? { cursor: next } : {}) }, signal });
      if (!owns() || !mounted.current || sequence.current !== version || signal?.aborted) return;
      const rows = profile ? data.users : data.friends;
      if (!Array.isArray(rows) || data.query !== q) throw new Error('Invalid recipients');
      setFriends(previous => mergeRecipients(next ? previous : [], rows));
      setCursor(!profile && data.hasMore ? data.nextCursor : null);
    } catch (failure) {
      if (!owns() || !mounted.current || sequence.current !== version || signal?.aborted) return;
      if ([401, 403, 404].includes(failure?.response?.status)) setFriends([]);
      setError('Could not load recipients. Try again.');
    } finally { if (owns() && mounted.current && sequence.current === version) setLoading(false); }
  }, [account, profile, q]);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    const timer = setTimeout(() => { if (active && account) void load(null, controller.signal); }, q ? 200 : 0);
    return () => { mounted.current = false; clearTimeout(timer); controller.abort(); };
  }, [load, account, active, q]);
  const deliver = async handles => {
    if (!active || flight.current) return;
    const owns = recoveryOwner(account);
    flight.current = true; setBusy(true); setError('');
    let sent = 0;
    try {
      for (const { handle, friend } of handles) {
        if (!owns()) break;
        try {
          if (!handle.get()) await handle.prepare({ friendId: friend.userId, contentId: String(contentId), contentType });
          const response = await handle.send(); // Existing rows always status-check before attempting again.
          const receipt = acknowledgedShare(response, handle.get());
          if (!receipt || !owns()) continue;
          if (!handle.clear()) continue;
          sent++;
          if (mounted.current) setSelected(previous => previous.filter(row => row.userId !== friend.userId));
          onSent?.({ ...receipt, friendId: friend.userId });
        } catch { /* Per-recipient durable row retains the exact ID and body. */ }
      }
      if (owns() && mounted.current) {
        if (sent === handles.length) confirmRora('Sent');
        else failRora(sent ? 'Some shares could not be sent.' : 'Could not confirm delivery. Your selection is kept.');
      }
    } finally { flight.current = false; if (owns() && mounted.current) setBusy(false); }
  };
  const pendingIds = new Set(actions.saved.map(({ row }) => Number(row.snapshot.fields.friendId)));
  return <>
    <ShareRecipientPicker {...{ friends, query, loading, error }} onQueryChange={setQuery} profile={profile}
      selectedIds={selected.map(row => row.userId)} unavailableIds={[...pendingIds]}
      onSend={friend => setSelected(previous => previous.some(row => row.userId === friend.userId)
        ? previous.filter(row => row.userId !== friend.userId) : [...previous, friend])}
      hasMore={Boolean(cursor)} onMore={() => load(cursor)} onRetry={() => load()} disabled={!active || !account || busy} />
    {selected.length ? <p className="main-share-selection-count">{selected.length} selected</p> : null}
    {actions.saved.map(({ scope, row }) => {
      const state = shareDeliveryState(row), id = Number(row.snapshot.fields.friendId);
      return <div className="main-share-delivery" key={row.id} role="status">
        <span>{friends.find(friend => friend.userId === id)?.displayName || `Recipient ${id}`}: {busy ? 'Sending…' : state.label}</span>
        {!busy && state.retry ? <button type="button" onClick={() => deliver([{ handle: actions.forScope(scope), friend: { userId: id } }])}>Retry</button> : null}
      </div>;
    })}
    <div className="main-share-send-island"><button type="button" disabled={busy || !active || !selected.some(row => !pendingIds.has(row.userId))}
      onClick={() => deliver(selected.filter(row => !pendingIds.has(row.userId)).map(friend => ({ friend, handle: actions.forSubmission(String(friend.userId)) })))}>{busy ? 'Sending…' : 'Send'}</button></div>
  </>;
}
