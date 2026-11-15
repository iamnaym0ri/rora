import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { useReliableSubmissions } from '../../platform/useReliableAction.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { deliverShares, mergeRecipients, normalizeRecipientQuery, recipientDeliveryState, refusedShare } from '../feed/shareDelivery.js';
import ShareRecipientPicker from './ShareRecipientPicker.jsx';

export default function MultiShareRecipients({ contentId, contentType = 'verse_post', active, onSent, onSelectionChange }) {
  const account = nativeSessionBoundary.account();
  const [query, setQuery] = useState(''), [friends, setFriends] = useState([]), [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [cursor, setCursor] = useState(null);
  const [busy, setBusy] = useState(false), [delivery, setDelivery] = useState({});
  const batch = useRef(new Set());
  const [sent, setSent] = useState(false);
  useEffect(() => { if (!sent) return undefined; const timer = setTimeout(() => setSent(false), 1400); return () => clearTimeout(timer); }, [sent]);
  const [known, setKnown] = useState({});
  useEffect(() => { onSelectionChange?.(selected.length); }, [selected.length, onSelectionChange]);
  const flight = useRef(false), sequence = useRef(0), mounted = useRef(true);
  const actions = useReliableSubmissions(`share-multi:${contentType}:${contentId}`, 'main_message', '/rora/main/feed/share', account);
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  // Release 2.2.19c follow-up: a share the server refused sent nothing, so when the sheet opens its record goes and the
  // recipient is an ordinary choice again (an earlier refusal used to leave a red X on them for good). Records whose
  // outcome is unknown stay: they may have been sent.
  useEffect(() => {
    if (!active || !account) return;
    for (const { scope, row } of actionsRef.current.saved) if (refusedShare(row)) actionsRef.current.forScope(scope).clear();
  }, [active, account]);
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
      setKnown(previous => ({ ...previous, ...Object.fromEntries(rows.map(row => [row.userId, row])) }));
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
    handles.forEach(({ friend }) => batch.current.add(friend.userId));
    const outcomes = { ...delivery };
    try {
      await deliverShares(handles, { contentId, contentType, owns,
        progress: (id, state) => {
          outcomes[id] = state;
          if (mounted.current) setDelivery(previous => ({ ...previous, [id]: state }));
        },
        onSent,
      });
      if (owns() && mounted.current) {
        const sent = [...batch.current].filter(id => outcomes[id]?.status === 'sent').length;
        if (sent === batch.current.size) { confirmRora('Sent'); setSent(true); }
        else failRora(`Sent to ${sent} of ${batch.current.size}. ${Object.values(outcomes).some(row => row.status === 'failed' && row.retry) ? 'Tap the red X to retry.' : 'Some recipients could not receive this share.'}`);
      }
    } finally { flight.current = false; if (owns() && mounted.current) setBusy(false); }
  };
  const pendingIds = new Set(actions.saved.map(({ row }) => Number(row.snapshot.fields.friendId)));
  const savedById = new Map(actions.saved.map(entry => [Number(entry.row.snapshot.fields.friendId), entry]));
  const states = { ...Object.fromEntries([...savedById].map(([id, { row }]) => [id, { status: 'failed', ...recipientDeliveryState(row) }])), ...delivery };
  // Keep selected and durable recipients available even after search/paging changes.
  const visible = mergeRecipients(friends, [...new Set([...selected.map(row => row.userId), ...pendingIds, ...batch.current])]
    .filter(id => !friends.some(row => row.userId === id))
    .map(id => known[id] || { userId: id, username: `recipient-${id}`, displayName: `Recipient ${id}` }));
  const retry = friend => {
    const saved = savedById.get(friend.userId);
    if (!states[friend.userId]?.retry) return;
    void deliver([{ friend, handle: saved ? actions.forScope(saved.scope) : actions.forSubmission(String(friend.userId)) }]);
  };
  return <>
    <ShareRecipientPicker {...{ query, loading, error }} friends={visible} onQueryChange={setQuery} profile={profile}
      selectedIds={selected.map(row => row.userId)} delivery={states} onRetryRecipient={retry}
      onSend={friend => {
        if (selected.some(row => row.userId === friend.userId)) setSelected(previous => previous.filter(row => row.userId !== friend.userId));
        else if (selected.length >= 10) failRora('You can share with up to 10 people at a time');
        else setSelected(previous => [...previous, friend]);
      }}
      hasMore={Boolean(cursor)} onMore={() => load(cursor)} onRetry={() => load()} disabled={!active || !account || busy} />
    <div className="main-share-send-island"><button type="button" disabled={busy || !active || !selected.some(row => !pendingIds.has(row.userId) && !states[row.userId])}
      onClick={() => void deliver(selected.filter(row => !pendingIds.has(row.userId) && !states[row.userId]).map(friend => ({ friend, handle: actions.forSubmission(String(friend.userId)) })))}>{sent ? 'Sent' : 'Send'}</button></div>
  </>;
}
