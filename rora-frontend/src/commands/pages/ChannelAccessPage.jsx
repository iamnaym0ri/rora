import { useEffect, useRef, useState } from 'react';
import { Check, X, RotateCcw, UserMinus } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { resolveChannelAccess, withdrawChannelAccess } from './channelAccessOperations.js';
import useCommandRead from './useCommandRead.js';
import useCommandOperation from './useCommandOperation.js';
import { useCommandDecision } from './commandPageGuard.js';
import './channelTasks.css';

const memberName = item => item.member?.displayName?.trim() || 'Former member';
export default function ChannelAccessPage({ ctx }) {
  const { refreshRecipeState, verseRooms } = useVerse();
  const flight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(null);
  const confirmRef = useRef(null);
  const operation = useCommandOperation(`verse:${ctx.verseId}:access`);
  const access = useCommandRead(`verse:${ctx.verseId}:access`, async ({ signal }) => {
    const next = await refreshRecipeState({ quiet: true, propagateError: true, signal });
    if (!Array.isArray(next?.access_requests) || !Array.isArray(next?.channel_grants)) throw new Error('unavailable');
    return next;
  }, ctx.isOwner, busy);
  useCommandDecision(Boolean(confirm), () => { if (!busy) setConfirm(null); });
  useEffect(() => { confirmRef.current?.focus(); }, [confirm]);
  useEffect(() => {
    if (access.state === 'denied') { setConfirm(null); setNotice(''); }
    const pending = operation.current();
    if (!pending || !access.data || busy) return;
    const requests = access.data.access_requests;
    const grants = access.data.channel_grants;
    const request = requests.find(row => String(row.id) === String(pending.requestId));
    const confirmed = pending.kind === 'withdraw'
      ? !grants.some(row => String(row.channelId) === String(pending.channelId) && String(row.userId) === String(pending.userId))
      : request?.status === pending.status && (pending.status !== 'approved' || grants.some(row => String(row.accessRequestId) === String(pending.requestId)));
    if (confirmed) void operation.settle().then(ok => { if (ok && operation.live()) setNotice('The current access state is confirmed.'); });
  // Each successful read reconciles only the persisted resource, never replays a write.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access.data, access.state, busy]);
  if (!ctx.isOwner) return null;
  const channelName = id => verseRooms?.flatMap(room => room.channels || []).find(ch => Number(ch.id) === Number(id))?.name || 'Channel';
  const requests = access.data?.access_requests || [];
  const grants = access.data?.channel_grants || [];
  const run = async (kind, item) => {
    if (flight.current || operation.current() || access.state !== 'ready') return;
    flight.current = true; setBusy(true);
    const metadata = kind === 'withdraw' ? { kind, channelId: item.channelId, userId: item.userId }
      : { kind: 'request', requestId: item.id, status: kind };
    try {
      if (!await operation.begin(metadata)) {
        const message = 'This decision could not be saved on this device. No request was sent.';
        setConfirm(null); setNotice(message); failRora(message); return;
      }
      if (!operation.live()) return;
      const result = kind === 'withdraw'
        ? await withdrawChannelAccess(axios, { verseId: ctx.verseId, channelId: item.channelId, userId: item.userId })
        : await resolveChannelAccess(axios, { verseId: ctx.verseId, requestId: item.id, status: kind });
      if (!operation.live()) return;
      if (!result.uncertain) await operation.settle();
      setNotice(result.message); setConfirm(null);
      (result.ok ? confirmRora : failRora)(result.message);
      if (result.denied) access.deny(); else await access.load();
    } finally { flight.current = false; if (operation.live()) setBusy(false); }
  };
  return <div className="v-sheet-body ch-tasks" data-role="channel-access-page">
    <div inert={confirm ? true : undefined} aria-hidden={confirm ? true : undefined}>
      <h3>Channel access</h3>
      <p>Approve a request to admit that member to its channel. Their membership, role and mute still apply.</p>
      {(access.state === 'error' || operation.pending) && access.state !== 'denied' && <button type="button" aria-label="Retry channel access" disabled={busy} onClick={access.load}><RotateCcw size={20} /></button>}
      {notice && <p role="status">{notice}</p>}
      {operation.pending && <p role="status">A previous decision is awaiting confirmation. Check its current state before making another change.</p>}
      {access.state !== 'ready' && <p role="status">{access.state === 'loading' ? 'Loading channel access…' : access.state === 'denied' ? 'You no longer have access to this page.' : 'Channel access could not be checked. Try again.'}</p>}
      {access.data && <><h3>Requests</h3>
      {!requests.length && <p>No access requests yet.</p>}
      {requests.map(item => <article key={item.id}>
        <h4>{channelName(item.channel_id)}</h4><p className="ch-task-member">{memberName(item)}</p>
        {item.note && <p>{item.note}</p>}<p>{item.status || 'pending'}</p>
        {(item.status || 'pending') === 'pending' && <div className="ch-task-actions">
          <button type="button" aria-label={`Approve request ${item.id}`} disabled={busy || Boolean(operation.pending) || access.state !== 'ready'} onClick={() => setConfirm({ kind: 'approved', item })}><Check size={20} /></button>
          <button type="button" aria-label={`Deny request ${item.id}`} disabled={busy || Boolean(operation.pending) || access.state !== 'ready'} onClick={() => setConfirm({ kind: 'denied', item })}><X size={20} /></button>
        </div>}
      </article>)}
      <h3>Who has access</h3>
      {!grants.length && <p>No individual channel grants.</p>}
      {grants.map(item => <article key={item.id}>
        <h4>{channelName(item.channelId)}</h4><p className="ch-task-member">{memberName(item)}</p>
        <button type="button" aria-label={`Withdraw channel access for ${memberName(item)}`} disabled={busy || Boolean(operation.pending) || access.state !== 'ready'} onClick={() => setConfirm({ kind: 'withdraw', item })}><UserMinus size={20} /></button>
      </article>)}
      </>}
    </div>
    {confirm && <div ref={confirmRef} tabIndex={-1} role="group" aria-label="Confirm channel access change" className="ch-task-confirm">
      <p>{confirm.kind === 'approved' ? 'Admit this member to the channel?' : confirm.kind === 'withdraw' ? 'Withdraw this member’s grant? The channel’s usual permissions will apply again.' : 'Deny this request?'}</p>
      <button type="button" disabled={busy || Boolean(operation.pending) || access.state !== 'ready'} onClick={() => run(confirm.kind, confirm.item)}>{confirm.kind === 'approved' ? 'Approve access' : confirm.kind === 'withdraw' ? 'Withdraw access' : 'Deny request'}</button>
      <button type="button" aria-label="Cancel access change" disabled={busy} onClick={() => setConfirm(null)}><X size={20} /></button>
    </div>}
  </div>;
}
