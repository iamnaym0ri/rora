import { useEffect, useRef, useState } from 'react';
import { Check, X, Eye, Flag, ChevronDown, RotateCcw } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { can, VERSE_CAPABILITY, VERSE_ROLE } from '../verseAuthority.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { reportStatusMessage, canDecideReport, reportChangePayload, mergeReportDecision } from '../governanceContract.js';
import { createControlRecovery } from '../controlRecovery.js';
import { commandOutcome } from '../commandOutcome.js';
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow } from './CommandTaskPage.jsx';
import useCommandRead from './useCommandRead.js';
import useCommandOperation from './useCommandOperation.js';
import { useCommandDecision, useCommandPageBack } from './commandPageGuard.js';
import './channelTasks.css';

const transitions = {
  open: ['reviewing', 'resolved', 'dismissed', 'escalated'],
  reviewing: ['resolved', 'dismissed', 'escalated'],
  escalated: ['resolved', 'dismissed'],
};
const labels = { reviewing: 'Review report', resolved: 'Resolve report', dismissed: 'Dismiss report', escalated: 'Escalate report' };
const glyphs = { reviewing: Eye, resolved: Check, dismissed: X, escalated: Flag };
const reasonLabel = reason => ({ spam: 'Spam', harassment: 'Harassment', hate: 'Hate', sexual_content: 'Sexual content', violence: 'Violence', scam: 'Scam or fraud', off_topic: 'Off-topic', other: 'Other' }[reason] || 'Report');

function reportTargetLabel(row) {
  const target = row.target_summary;
  if (!target) return 'Target details couldn’t be loaded';
  if (target.gone) return 'Content no longer available';
  if (target.held) return 'Content awaiting review';
  return target.displayName || target.title || target.name || target.excerpt || { member: 'Member', message: 'Message', post: 'Work', resource: 'Resource', verse: 'This Verse', channel: 'Channel' }[target.kind] || 'Reported content';
}

export default function ModerationReportsPage({ actor, initialPage = 'reports', allowRestricted = false }) {
  const { verseId, userId, rawPayload } = useVerse();
  const owner = actor.role === VERSE_ROLE.OWNER;
  const allowed = can(actor, VERSE_CAPABILITY.MODERATION_REVIEW);
  const [page, setPage] = useState(initialPage === 'restricted' && owner && allowRestricted ? 'restricted' : 'reports');
  const [selected, setSelected] = useState(null);
  const [canRetry, setCanRetry] = useState(false);
  const decide = canDecideReport(actor);
  const [filter, setFilter] = useState('open');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [notes, setNotes, draft] = useDurableDraft(`verse:${verseId}:report-notes`, {});
  const operation = useCommandOperation(`verse:${verseId}:report-decision`);
  const pages = useRef(1);
  const flight = useRef(false);
  const confirmRef = useRef(null);
  const changePage = value => { pages.current = 1; setPage(value); };
  useCommandDecision(Boolean(confirm), () => { if (!busy) setConfirm(null); });
  useCommandPageBack(Boolean(selected) && !confirm, () => { setSelected(null); setNotice(''); });
  useEffect(() => { confirmRef.current?.focus({ preventScroll: false }); }, [confirm]);
  useEffect(() => { pages.current = 1; setSelected(null); setPage(initialPage === 'restricted' && owner && allowRestricted ? 'restricted' : 'reports'); }, [initialPage, owner, allowRestricted]);
  const queue = useCommandRead(`verse:${verseId}:moderation:${page}:${filter}:${selected?.id || ''}`, async ({ signal }) => {
    let items = [], cursor;
    for (let index = 0; index < pages.current; index += 1) {
      const { data } = await axios.get(`/verses/${verseId}/${page === 'reports' ? 'moderation/reports' : 'channels/restricted'}`,
        { signal, roraLocalVerseRead: true, params: page === 'reports' ? { status: filter || undefined, limit: 25, cursor } : undefined });
      const rows = data?.[page === 'reports' ? 'reports' : 'channels'];
      if (data?.available === false || !Array.isArray(rows)) throw new Error('unavailable');
      items.push(...rows); cursor = data.nextCursor || null;
      if (!cursor || page !== 'reports') break;
    }
    let recovered = null;
    const pending = operation.current();
    if (page === 'reports' && pending) {
      // Queue pages cannot prove an older decision's outcome. Read the exact
      // report through the same moderation authority, without replaying a write.
      try {
        const { data } = await axios.get(`/verses/${verseId}/moderation/reports/${pending.id}`, { signal, roraLocalVerseRead: true });
        if (data?.available !== true || String(data.report?.id) !== String(pending.id) || !['open', 'reviewing', 'resolved', 'dismissed', 'escalated'].includes(data.report.status)) throw new Error('unavailable');
        recovered = { pending, row: data.report };
      } catch (error) {
        if (error?.response?.status === 404 && error.response.data?.available === false) throw new Error('unavailable', { cause: error });
        if (error?.response?.status !== 404 || error.response.data?.code !== 'REPORT_NOT_FOUND') throw error;
        recovered = { pending, missing: true };
      }
      items = items.flatMap(row => String(row.id) !== String(pending.id) ? [row]
        : recovered.missing || (filter && recovered.row.status !== filter) ? [] : [recovered.row]);
    }
    let detail = null;
    if (selected && page === 'reports') {
      const { data } = await axios.get(`/verses/${verseId}/moderation/reports/${selected.id}`, { signal, roraLocalVerseRead: true });
      if (data?.available !== true || String(data.report?.id) !== String(selected.id)) throw new Error('unavailable');
      detail = data.report;
    }
    return { rows: [...new Map(items.map(row => [row.id, row])).values()], cursor, recovered, detail };
  }, allowed && (page !== 'restricted' || (owner && allowRestricted)), busy);
  useEffect(() => {
    if (queue.state === 'denied') { setConfirm(null); setSelected(null); setNotice(''); }
    if (queue.data?.detail) setSelected(queue.data.detail);
    const pending = operation.current(), recovered = queue.data?.recovered;
    if (!busy && queue.state === 'ready' && pending && recovered && JSON.stringify(recovered.pending) === JSON.stringify(pending)) {
      const row = recovered.row;
      if (pending.resolution_action) {
        setNotice('The report was checked. The content change is still unconfirmed. Check its status before retrying.');
        return;
      }
      const final = ['resolved', 'dismissed'].includes(row?.status);
      const confirmed = (!final || String(row?.resolved_by) === String(userId)) && row?.status === pending.status && (row.resolution_note || '').trim() === (pending.resolution_note || '');
      const message = recovered.missing ? 'This report is no longer available. Your note has been kept.'
        : confirmed ? 'The report’s current decision is confirmed.'
          : row.status === pending.fromStatus ? 'The decision was not applied. Review the report before trying again.'
            : `${reportStatusMessage(row, { actorId: userId, ownerId: rawPayload?.verse?.owner_user_id })} Your note has been kept.`;
      void operation.settle().then(ok => { if (ok && operation.live()) {
        setNotice(message);
        if (confirmed) setNotes(prior => { const next = { ...prior }; delete next[pending.id]; return next; });
      } });
    }
  // Reconciliation reads the exact saved payload; it never sends it again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.data, queue.state, busy]);
  const recover = async retry => {
    const pending = operation.current(); if (!pending || flight.current) return;
    flight.current = true; setBusy(true);
    try {
      const recovery = createControlRecovery(axios, { verseId, actorId: userId, ownerId: rawPayload?.verse?.owner_user_id });
      const result = await recovery({ method: 'patch', url: `/verses/${verseId}/moderation/reports/${pending.id}`,
        body: pending.body || { status: pending.status, resolution_note: pending.resolution_note, resolution_action: pending.resolution_action } }, { retry, live: operation.live });
      if (!operation.live()) return;
      setNotice(result.message); setCanRetry(result.canRetry === true);
      if (result.report) setSelected(prior => prior ? mergeReportDecision(prior, result.report) : null);
      if (result.confirmed || result.finished) { await operation.settle(pending.operationId); await queue.load(); }
    } finally { flight.current = false; setBusy(false); }
  };
  const update = async () => {
    if (!confirm || !decide || flight.current || operation.current() || queue.state !== 'ready') return;
    const chosen = confirm;
    const payload = reportChangePayload(chosen.row, { status: chosen.status, note: notes[chosen.row.id]?.trim() || undefined, resolutionAction: chosen.action });
    flight.current = true; setBusy(true);
    try {
      if (!await operation.begin({ id: chosen.row.id, fromStatus: chosen.row.status, ...payload, body: payload })) {
        const message = 'This decision could not be saved on this device. No request was sent.';
        setConfirm(null); setNotice(message); failRora(message); return;
      }
      if (!operation.live()) return;
      const response = await axios.patch(`/verses/${verseId}/moderation/reports/${chosen.row.id}`, payload);
      const data = response.data;
      if (!operation.live()) return;
      if (!chosen.action && (data?.report?.status !== chosen.status || (data.report.resolution_note || '').trim() !== (payload.resolution_note || ''))) throw new Error('unconfirmed');
      const result = commandOutcome({ response });
      if (result.outcomeState === 'uncertain') throw new Error('unconfirmed');
      if (data.report) setSelected(mergeReportDecision(chosen.row, data.report));
      await operation.settle();
      const message = chosen.action ? data.resourceModeration?.ok === true
        ? chosen.action === 'remove_target' ? 'Resource removed from view.' : 'Resource restoration confirmed.'
        : 'The content change was not confirmed. Review the current report and resource before trying again.'
        : 'Report updated. The reported content has not changed.';
      if (result.outcomeState === 'confirmed' && (!chosen.action || data.resourceModeration?.ok === true)) confirmRora(message);
      setNotice(result.outcomeState === 'confirmed' ? message : result.message); setConfirm(null);
      if (Object.hasOwn(payload, 'status')) setNotes(prior => { const next = { ...prior }; delete next[chosen.row.id]; return next; });
      await queue.load();
    } catch (error) {
      if (!operation.live()) return;
      const status = error?.response?.status;
      const outcome = commandOutcome({ error });
      if (outcome.outcomeState !== 'uncertain') await operation.settle();
      if (error.response?.data?.report) setSelected(mergeReportDecision(chosen.row, error.response.data.report));
      const message = status === 403 ? 'You no longer have permission to update this report.'
        : error.response?.data?.code === 'MODERATION_DECISION_UNAVAILABLE' ? 'Report decisions are unavailable. Nothing was saved.'
        : status === 409 || status === 400 ? 'This report has changed. Check its current state before making another decision.'
          : 'The update could not be confirmed. Check the report’s current state before trying again.';
      setNotice(message); setConfirm(null); failRora(message);
      if ([401, 403, 404].includes(status)) queue.deny(); else await queue.load();
    } finally { flight.current = false; if (operation.live()) setBusy(false); }
  };
  if (!allowed) return null;
  const rows = queue.data?.rows || [];
  return <CommandTaskPage verseScoped={!selected && page !== 'restricted'} title={selected ? 'Report details' : page === 'restricted' ? 'Restricted channels' : 'Moderation'} onBack={selected ? () => { setSelected(null); setNotice(''); } : null}><section className="ch-tasks" data-role="channel-moderation-page" aria-label="Moderation">
    <div inert={confirm ? true : undefined} aria-hidden={confirm ? true : undefined}>
      {!selected && allowRestricted && <nav className="ch-task-nav" aria-label="Moderation pages">
        <button type="button" disabled={busy} aria-current={page === 'reports' ? 'page' : undefined} onClick={() => changePage('reports')}>Reports</button>
        {owner && allowRestricted && <button type="button" disabled={busy} aria-current={page === 'restricted' ? 'page' : undefined} onClick={() => changePage('restricted')}>Restricted channels</button>}
      </nav>}
      {!selected && <div className="ch-task-actions">
        {page === 'reports' && <label>Status <select aria-label="Report status" disabled={busy} value={filter} onChange={e => { pages.current = 1; setFilter(e.target.value); }}>
          {['open','reviewing','escalated','resolved','dismissed',''].map(value => <option key={value} value={value}>{value || 'All'}</option>)}
        </select></label>}
        {(queue.state === 'error' || operation.pending) && queue.state !== 'denied' && <button type="button" aria-label="Retry moderation" disabled={busy} onClick={queue.load}><RotateCcw size={20} /></button>}
      </div>}
      {queue.state !== 'ready' && <p role="status">{queue.state === 'loading' ? 'Loading…' : queue.state === 'denied' ? 'You no longer have access to this page.' : 'This page could not be checked. Try again.'}</p>}
      {notice && <p role="status">{notice}</p>}
      {operation.pending && <p role="status">A previous decision is awaiting confirmation. Check its current state before making another change.</p>}
      {operation.pending && <div className="ch-task-actions"><button disabled={busy} onClick={() => recover(false)}>Check decision status</button>{canRetry && <button disabled={busy || !decide} onClick={() => recover(true)}>Retry same decision</button>}</div>}
      {!decide && <p>You can review reports but not decide them.</p>}
      {queue.state === 'ready' && !rows.length && <p>{page === 'reports' ? 'No reports with this status.' : 'No channels have restricted reading or posting.'}</p>}
      {!selected && page === 'reports' && <CommandTaskGroup>{rows.map(row => <CommandTaskRow key={row.id} label={reportTargetLabel(row)} value={reasonLabel(row.reason)} description={row.status} onOpen={() => { setSelected(row); setNotice(''); }} />)}</CommandTaskGroup>}
      {(selected ? [selected] : page === 'restricted' ? rows : []).map(row => <article key={row.id} data-report-id={page === 'reports' ? row.id : undefined}>
        {page === 'restricted' ? <><h4>{row.label || row.name || 'Channel'}</h4><p>Reading: {row.read_policy}. Posting: {row.write_policy}.</p></> : <>
          <h4>{reportTargetLabel(row)}</h4><p>Reason: {reasonLabel(row.reason)}</p>
          <p>{row.reporter?.kind === 'service' ? `From ${row.reporter.service || 'an attached service'}` : row.reporter?.isYou ? 'Reported by you' : 'Reported by a member'} · {row.status}</p>
          {row.details && <p>{row.details}</p>}{row.resolution_note && <p>Decision note: {row.resolution_note}</p>}
          <div className="ch-task-actions">{(!decide || (row.status === 'escalated' && !owner) ? [] : transitions[row.status] || []).map(status => {
            const Icon = glyphs[status];
            return <button key={status} type="button" disabled={busy || Boolean(operation.pending) || queue.state !== 'ready'} onClick={() => setConfirm({ row, status })}><Icon size={20} aria-hidden="true" /> {labels[status]}</button>;
          })}</div>
          {decide && row.target_type === 'resource' && (row.status !== 'escalated' || owner) && <div className="ch-task-actions">{['remove_target','restore_target'].map(action => <button key={action} disabled={busy || !!operation.pending || queue.state !== 'ready'} onClick={() => setConfirm({ row, action, status: ['resolved','dismissed'].includes(row.status) ? undefined : 'resolved' })}>{action === 'remove_target' ? 'Remove resource' : 'Restore resource'}</button>)}</div>}
        </>}
      </article>)}
      {!selected && queue.data?.cursor && <button type="button" disabled={busy || queue.reading || queue.state !== 'ready'} onClick={() => { pages.current += 1; void queue.load(); }}><ChevronDown size={20} aria-hidden="true" /> Load older reports</button>}
    </div>
    {confirm && <div ref={confirmRef} tabIndex={-1} className="ch-task-confirm" role="group" aria-label="Report decision">
      <p>{confirm.action === 'remove_target' ? 'Remove this resource from view? This also resolves an open report.' : confirm.action === 'restore_target' ? 'Restore this resource? Media awaiting review stays held. This also resolves an open report.' : `${labels[confirm.status]}? The reported content will stay unchanged.`}</p>
      {confirm.status ? <label>Optional note<textarea aria-label="Report decision note" disabled={busy} maxLength={2000} value={notes[confirm.row.id] || ''} onChange={e => setNotes(prior => ({ ...prior, [confirm.row.id]: e.target.value }))} /></label>
        : <p>The previous report decision and its note stay unchanged.</p>}
      {draft.notice && <p role="status">{draft.notice}</p>}
      <button type="button" disabled={busy || Boolean(operation.pending) || queue.state !== 'ready'} onClick={update}>{confirm.action ? 'Confirm content change' : labels[confirm.status]}</button>
      <button type="button" aria-label="Cancel report decision" disabled={busy} onClick={() => setConfirm(null)}><X size={20} /></button>
    </div>}
  </section></CommandTaskPage>;
}
