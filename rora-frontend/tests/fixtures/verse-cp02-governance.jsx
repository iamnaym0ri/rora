import { useState } from 'react';
import axios from '../../src/axios.jsx';
import { reportChangePayload, reportChangeResult, sendReportChange, readGrantWithdrawal } from '../../src/commands/governanceContract.js';
import useCommandOperation from '../../src/commands/pages/useCommandOperation.js';
import { CommandTaskState as State } from '../../src/commands/pages/CommandTaskPage.jsx';

// Isolated prototype composition. The imported boundary is production source;
// the only transport is the prototype's in-memory adapter, never a real account.
export function FixtureReportDecision({ report, scope, allowed, onDirtyChange, onFinished }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const operation = useCommandOperation(`fixture:${scope}:report:${report.id}`);
  const apply = async (result, id) => {
    setMessage(result.outcome.message);
    if (result.outcome.outcomeState === 'uncertain') await operation.checkpoint({ ...operation.current(), phase: 'uncertain' });
    else await operation.settle(id);
    if (result.finished) { onDirtyChange(false); onFinished(result); }
  };
  const submit = async () => {
    if (busy || operation.current() || !allowed) return;
    setBusy(true);
    const change = { status: 'resolved', note };
    const submitted = { operationId: crypto.randomUUID(), phase: 'submitting', body: reportChangePayload(report, change) };
    try {
      if (!await operation.begin(submitted)) { setMessage('No request was sent. Try again.'); return; }
      await apply(await sendReportChange(axios, { verseId: 71, report, change }), submitted.operationId);
    } finally { setBusy(false); }
  };
  const recover = async () => {
    if (busy || !operation.current()) return;
    setBusy(true);
    try {
      const response = await axios.get(`/verses/71/moderation/reports/${report.id}`);
      const result = reportChangeResult(report.id, { response });
      if (result.finished) await apply(result, operation.current().operationId);
      else setMessage('The report has no final decision yet. Your submitted change is still unconfirmed.');
    } catch { setMessage('Status couldn’t be loaded. Your submitted change is still unconfirmed.'); }
    finally { setBusy(false); }
  };
  if (!allowed) return <State state="denied" title="Review and decide permissions are both required.">A Decide reports permission alone does not allow report access or decisions.</State>;
  return <>
    <p>Resolve this report after reviewing the concern. This decision keeps the content unchanged.</p>
    <label>Decision note<textarea value={note} maxLength={2000} onChange={event => { setNote(event.target.value); onDirtyChange(true); }} /></label>
    <div className="v-command-panel-control-surface-foot"><button className="v-command-panel-control-submit" disabled={busy || Boolean(operation.pending)} onClick={submit}>Resolve report</button></div>
    {message && <State state={operation.pending ? 'uncertain' : 'error'} title={message} />}
    {operation.pending && <button disabled={busy} onClick={recover}>Check status</button>}
  </>;
}

export function FixtureGrantRecovery({ scope }) {
  const operation = useCommandOperation(`fixture:${scope}:withdraw`);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState('active');
  const target = { verseId: 71, channelId: 1004, userId: 11, actor: { role: 'owner' } };
  const withdraw = async () => {
    if (busy || operation.current()) return;
    setBusy(true);
    const submitted = { operationId: crypto.randomUUID(), phase: 'submitting', ...target };
    try {
      if (!await operation.begin(submitted)) return;
      await axios.delete('/verses/71/channels/1004/grants/11');
      await operation.settle(submitted.operationId); setState('revoked');
    } catch { await operation.checkpoint({ ...submitted, phase: 'uncertain' }); setState('unknown'); }
    finally { setBusy(false); }
  };
  const recover = async () => {
    if (busy || !operation.current()) return;
    setBusy(true);
    try {
      const result = await readGrantWithdrawal(axios, target);
      setState(result.state);
      if (['active', 'revoked', 'none'].includes(result.state)) await operation.settle(operation.current().operationId);
    } finally { setBusy(false); }
  };
  const shown = operation.pending ? 'unknown' : state;
  return <><p>Jordan’s access to Field notes</p><State state={shown} title={{ active: 'Channel access is active.', revoked: 'Channel access is withdrawn.', none: 'No grant exists for this person.', unknown: 'Withdrawal not confirmed.', denied: 'You no longer have access to this status.' }[shown]} />
    {shown === 'active' && <button className="v-command-panel-control-submit" onClick={withdraw} disabled={busy}>Withdraw channel access</button>}
    {operation.pending && <><p>Check the saved access before taking another action.</p>{state === 'unknown' && <p role="status">The last status read did not confirm the outcome.</p>}<button onClick={recover} disabled={busy}>Check access status</button></>}
  </>;
}
