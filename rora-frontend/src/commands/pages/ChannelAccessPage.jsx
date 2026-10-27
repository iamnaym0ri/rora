import { useEffect, useRef, useState } from 'react';
import { Check, X, RotateCcw, UserMinus } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { resolveChannelAccess, withdrawChannelAccess } from './channelAccessOperations.js';
import { readGrantWithdrawal } from '../governanceContract.js';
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
    if (!Array.isArray(next?.access_requests)
      || (next?.channel_grants_available !== false && !Array.isArray(next?.channel_grants))) throw new Error('unavailable');
    const pending = operation.current();
    const recovery = pending?.kind === 'withdraw'
      ? await readGrantWithdrawal(axios, { verseId: ctx.verseId, channelId: pending.channelId, userId: pending.userId, actor: { role: 'owner' }, signal }) : null;
    return { ...next, recovery, recoveredOperation: pending };
  }, ctx.isOwner, busy);
  useCommandDecision(Boolean(confirm), () => { if (!busy) setConfirm(null); });
  useEffect(() => { confirmRef.current?.focus(); }, [confirm]);
  useEffect(() => {
    if (access.state === 'denied') { setConfirm(null); setNotice(''); }
    const pending = operation.current();
    if (!pending || !access.data || busy) return;
    const requests = access.data.access_requests;
    if (access.state !== 'ready' || JSON.stringify(access.data.recoveredOperation) !== JSON.stringify(pending)) return;
    const request = requests.find(row => String(row.id) === String(pending.requestId));
    const recovery = access.data.recovery;
    if (pending.kind === 'withdraw' && (!recovery || recovery.state === 'unknown')) {
      setNotice('Access couldn’t be confirmed. Check its status again.'); return;
    }
    const message = pending.kind === 'withdraw'
      ? recovery.state === 'revoked' ? 'Channel access is withdrawn.'
        : recovery.state === 'active' ? 'Channel access is still active. Withdrawal is not confirmed.'
          : recovery.state === 'denied' ? 'You no longer have permission to check access. Withdrawal is not confirmed.'
            : 'No grant exists for this person. Withdrawal is not confirmed.'
      : request?.status === pending.status ? `The request is now ${request.status}.`
        : request ? `The request is still ${request.status || 'pending'}. Review it before another decision.`
          : 'This request is not in the current list. Its outcome is unconfirmed; check the member’s access before another decision.';
    void operation.settle(pending.operationId).then(ok => { if (ok && operation.live()) setNotice(message); });
  // Each successful read reconciles only the persisted resource, never replays a write.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access.data, access.state, busy]);
  if (!ctx.isOwner) return null;
  const channelName = id => verseRooms?.flatMap(room => room.channels || []).find(ch => Number(ch.id) === Number(id))?.name || 'Channel';
  const requests = access.data?.access_requests || [];
  const grantsUnavailable = access.data?.channel_grants_available === false;
  const grants = grantsUnavailable ? [] : (access.data?.channel_grants || []);
  const run = async (kind, item) => {
    if (flight.current || operation.current() || access.state !== 'ready' || (kind === 'withdraw' && grantsUnavailable)) return;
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
          <button type="button" aria-label={`Approve request ${item.id}`} disabled={busy || Boolean(operation.pending) || access.state !== 'ready'} onClick={() => setConfirm({ kind: 'approved', item })}><Check size={20} aria-hidden="true" /> Approve</button>
          <button type="button" aria-label={`Deny request ${item.id}`} disabled={busy || Boolean(operation.pending) || access.state !== 'ready'} onClick={() => setConfirm({ kind: 'denied', item })}><X size={20} aria-hidden="true" /> Decline</button>
        </div>}
      </article>)}
      <h3>Who has access</h3>
      {grantsUnavailable ? <div role="status"><p>Channel access couldn’t be loaded. Current access is unknown.</p>
        <button type="button" disabled={busy || access.reading} onClick={access.load}>Try loading access again</button></div>
        : !grants.length && <p>{access.data.channel_grants_complete === false ? 'No grants in this part of the list.' : 'No individual channel grants.'}</p>}
      {!grantsUnavailable && access.data.channel_grants_complete === false && <p>Showing the most recent grants. Older grants may not appear here.</p>}
      {grants.map(item => <article key={item.id}>
        <h4>{channelName(item.channelId)}</h4><p className="ch-task-member">{memberName(item)}</p>
        <button type="button" aria-label={`Withdraw channel access for ${memberName(item)}`} disabled={busy || Boolean(operation.pending) || access.state !== 'ready'} onClick={() => setConfirm({ kind: 'withdraw', item })}><UserMinus size={20} aria-hidden="true" /> Withdraw access</button>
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
