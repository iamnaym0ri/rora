import { useEffect, useRef, useState } from 'react';
import { Check, X, RotateCcw, UserMinus } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { resolveChannelAccess, withdrawChannelAccess } from './channelAccessOperations.js';
import './channelTasks.css';

export default function ChannelAccessPage({ ctx }) {
  const { recipeState, recipeStateStatus, refreshRecipeState, verseRooms } = useVerse();
  const flight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [reconcile, setReconcile] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [settledRequests, setSettledRequests] = useState({});
  const [withdrawn, setWithdrawn] = useState({});
  const confirmRef = useRef(null);
  useEffect(() => { confirmRef.current?.focus(); }, [confirm]);
  if (!ctx.isOwner) return <div className="v-sheet-body">Only the owner can manage channel access.</div>;
  const channelName = id => verseRooms?.flatMap(room => room.channels || []).find(ch => Number(ch.id) === Number(id))?.name || `Channel ${id}`;
  const requests = recipeState?.access_requests || [];
  const grants = recipeState?.channel_grants || [];
  const loaded = Array.isArray(recipeState?.access_requests) && Array.isArray(recipeState?.channel_grants);
  const refresh = async () => {
    if (flight.current) return;
    flight.current = true; setBusy(true);
    try {
      const next = await refreshRecipeState();
      if (!Array.isArray(next?.access_requests) || !Array.isArray(next?.channel_grants)) throw new Error('unavailable');
      setReconcile(false); setSettledRequests({}); setWithdrawn({});
      setNotice('Access refreshed. Check the current requests and grants before making another change.');
    }
    catch { setNotice('Access could not be refreshed. Try again when the connection returns.'); }
    finally { flight.current = false; setBusy(false); }
  };
  const run = async (operation, item) => {
    if (flight.current || reconcile || !loaded) return;
    flight.current = true; setBusy(true); setConfirm(null);
    const result = operation === 'withdraw'
      ? await withdrawChannelAccess(axios, { verseId: ctx.verseId, channelId: item.channelId, userId: item.userId })
      : await resolveChannelAccess(axios, { verseId: ctx.verseId, requestId: item.id, status: operation });
    setNotice(result.message); setReconcile(Boolean(result.uncertain));
    (result.ok ? toast.success : toast.error)(result.message);
    if (result.ok) {
      if (operation === 'withdraw') setWithdrawn(prior => ({ ...prior, [item.id]: true }));
      else setSettledRequests(prior => ({ ...prior, [item.id]: operation }));
      try { await refreshRecipeState(); } catch { /* receipt remains authoritative */ }
    }
    flight.current = false; setBusy(false);
  };
  return <div className="v-sheet-body ch-tasks" data-role="channel-access-page">
    <p>Approve a request to admit that member to its channel. Their membership, role and mute still apply.</p>
    <button type="button" aria-label="Refresh channel access" disabled={busy} onClick={refresh}><RotateCcw size={20} /></button>
    {notice && <p role="status">{notice}</p>}
    {!loaded && <p role="status">{recipeStateStatus === 'loading' || recipeStateStatus === 'refreshing' ? 'Loading channel access…' : 'Channel access is temporarily unavailable. Refresh to check it.'}</p>}
    {loaded && <><h3>Requests</h3>
    {!requests.length && <p>No access requests yet.</p>}
    {requests.map(item => <article key={item.id}>
      <h4>{channelName(item.channel_id)}</h4><p>{item.username || item.display_name || `Member ${item.user_id}`}</p>
      {item.note && <p>{item.note}</p>}<p>{settledRequests[item.id] || item.status || 'pending'}</p>
      {(settledRequests[item.id] || item.status || 'pending') === 'pending' && <div className="ch-task-actions">
        <button type="button" aria-label={`Approve request ${item.id}`} disabled={busy || reconcile} onClick={() => setConfirm({ operation: 'approved', item })}><Check size={20} /></button>
        <button type="button" aria-label={`Deny request ${item.id}`} disabled={busy || reconcile} onClick={() => setConfirm({ operation: 'denied', item })}><X size={20} /></button>
      </div>}
    </article>)}
    <h3>Who has access</h3>
    {!grants.filter(item => !withdrawn[item.id]).length && <p>No individual channel grants.</p>}
    {grants.filter(item => !withdrawn[item.id]).map(item => <article key={item.id}>
      <h4>{channelName(item.channelId)}</h4><p>Member {item.userId}</p>
      <button type="button" aria-label={`Withdraw channel access for member ${item.userId}`} disabled={busy || reconcile} onClick={() => setConfirm({ operation: 'withdraw', item })}><UserMinus size={20} /></button>
    </article>)}
    </>}
    {confirm && <div ref={confirmRef} tabIndex={-1} role="group" aria-label="Confirm channel access change" className="ch-task-confirm">
      <p>{confirm.operation === 'approved' ? 'Admit this member to the channel?' : confirm.operation === 'withdraw' ? 'Withdraw this member’s grant? The channel’s usual permissions will apply again.' : 'Deny this request?'}</p>
      <button type="button" disabled={busy || reconcile || !loaded} onClick={() => run(confirm.operation, confirm.item)}>{confirm.operation === 'approved' ? 'Approve access' : confirm.operation === 'withdraw' ? 'Withdraw access' : 'Deny request'}</button>
      <button type="button" aria-label="Cancel access change" onClick={() => setConfirm(null)}><X size={20} /></button>
    </div>}
  </div>;
}
