import { useEffect, useRef, useState } from 'react';
import { Check, X, Eye, Flag, ChevronDown, RotateCcw } from 'lucide-react';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { can, VERSE_CAPABILITY, VERSE_ROLE } from '../verseAuthority.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { reportStatusMessage } from '../governanceContract.js';
import useCommandRead from './useCommandRead.js';
import useCommandOperation from './useCommandOperation.js';
import { useCommandDecision } from './commandPageGuard.js';
import './channelTasks.css';

const transitions = {
  open: ['reviewing', 'resolved', 'dismissed', 'escalated'],
  reviewing: ['resolved', 'dismissed', 'escalated'],
  escalated: ['resolved', 'dismissed'],
};
const labels = { reviewing: 'Review report', resolved: 'Resolve report', dismissed: 'Dismiss report', escalated: 'Escalate report' };
const glyphs = { reviewing: Eye, resolved: Check, dismissed: X, escalated: Flag };

export default function ModerationReportsPage({ actor, initialPage = 'reports' }) {
  const { verseId, userId, rawPayload } = useVerse();
  const owner = actor.role === VERSE_ROLE.OWNER;
  const allowed = can(actor, VERSE_CAPABILITY.MODERATION_REVIEW);
  const [page, setPage] = useState(initialPage === 'restricted' && owner ? 'restricted' : 'reports');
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
  useEffect(() => { confirmRef.current?.focus({ preventScroll: false }); }, [confirm]);
  useEffect(() => { pages.current = 1; setPage(initialPage === 'restricted' && owner ? 'restricted' : 'reports'); }, [initialPage, owner]);
  const queue = useCommandRead(`verse:${verseId}:moderation:${page}:${filter}`, async ({ signal }) => {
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
    return { rows: [...new Map(items.map(row => [row.id, row])).values()], cursor, recovered };
  }, allowed && (page !== 'restricted' || owner), busy);
  useEffect(() => {
    if (queue.state === 'denied') { setConfirm(null); setNotice(''); }
    const pending = operation.current(), recovered = queue.data?.recovered;
    if (!busy && queue.state === 'ready' && pending && recovered && JSON.stringify(recovered.pending) === JSON.stringify(pending)) {
      const row = recovered.row;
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
  const update = async () => {
    if (!confirm || flight.current || operation.current() || queue.state !== 'ready') return;
    const chosen = confirm;
    const payload = { status: chosen.status, resolution_note: notes[chosen.row.id]?.trim() || undefined };
    flight.current = true; setBusy(true);
    try {
      if (!await operation.begin({ id: chosen.row.id, fromStatus: chosen.row.status, ...payload })) {
        const message = 'This decision could not be saved on this device. No request was sent.';
        setConfirm(null); setNotice(message); failRora(message); return;
      }
      if (!operation.live()) return;
      const { data } = await axios.patch(`/verses/${verseId}/moderation/reports/${chosen.row.id}`, payload);
      if (!operation.live()) return;
      if (data?.report?.status !== chosen.status || (data.report.resolution_note || '').trim() !== (payload.resolution_note || '')) throw new Error('unconfirmed');
      await operation.settle();
      const message = 'Report updated. The reported content has not changed.';
      confirmRora(message); setNotice(message); setConfirm(null);
      setNotes(prior => { const next = { ...prior }; delete next[chosen.row.id]; return next; });
      await queue.load();
    } catch (error) {
      if (!operation.live()) return;
      const status = error?.response?.status;
      if (status && status < 500) await operation.settle();
      const message = status === 403 ? 'You no longer have permission to update this report.'
        : status === 409 || status === 400 ? 'This report has changed. Check its current state before making another decision.'
          : 'The update could not be confirmed. Check the report’s current state before trying again.';
      setNotice(message); setConfirm(null); failRora(message);
      if ([401, 403, 404].includes(status)) queue.deny(); else await queue.load();
    } finally { flight.current = false; if (operation.live()) setBusy(false); }
  };
  if (!allowed) return null;
  const rows = queue.data?.rows || [];
  return <section className="ch-tasks" data-role="channel-moderation-page" aria-label="Channel moderation">
    <div inert={confirm ? true : undefined} aria-hidden={confirm ? true : undefined}>
      <nav className="ch-task-nav" aria-label="Moderation pages">
        <button type="button" disabled={busy} aria-current={page === 'reports' ? 'page' : undefined} onClick={() => changePage('reports')}>Reports</button>
        {owner && <button type="button" disabled={busy} aria-current={page === 'restricted' ? 'page' : undefined} onClick={() => changePage('restricted')}>Restricted channels</button>}
      </nav>
      <h3>{page === 'reports' ? 'Reports' : 'Restricted channels'}</h3>
      <div className="ch-task-actions">
        {page === 'reports' && <label>Status <select aria-label="Report status" disabled={busy} value={filter} onChange={e => { pages.current = 1; setFilter(e.target.value); }}>
          {['open','reviewing','escalated','resolved','dismissed',''].map(value => <option key={value} value={value}>{value || 'All'}</option>)}
        </select></label>}
        {(queue.state === 'error' || operation.pending) && queue.state !== 'denied' && <button type="button" aria-label="Retry moderation" disabled={busy} onClick={queue.load}><RotateCcw size={20} /></button>}
      </div>
      {queue.state !== 'ready' && <p role="status">{queue.state === 'loading' ? 'Loading…' : queue.state === 'denied' ? 'You no longer have access to this page.' : 'This page could not be checked. Try again.'}</p>}
      {notice && <p role="status">{notice}</p>}
      {operation.pending && <p role="status">A previous decision is awaiting confirmation. Check its current state before making another change.</p>}
      {queue.state === 'ready' && !rows.length && <p>{page === 'reports' ? 'No reports with this status.' : 'No channels have restricted reading or posting.'}</p>}
      {rows.map(row => <article key={row.id} data-report-id={page === 'reports' ? row.id : undefined}>
        {page === 'restricted' ? <><h4>{row.label || row.name || 'Channel'}</h4><p>Reading: {row.read_policy}. Posting: {row.write_policy}.</p></> : <>
          <h4>{row.reason || 'Report'} · {row.target_type}</h4>
          <p>{row.reporter?.kind === 'service' ? `From ${row.reporter.service || 'an attached service'}` : row.reporter?.isYou ? 'Reported by you' : 'Reported by a member'} · {row.status}</p>
          {row.details && <p>{row.details}</p>}{row.resolution_note && <p>{row.resolution_note}</p>}
          <div className="ch-task-actions">{(row.status === 'escalated' && !owner ? [] : transitions[row.status] || []).map(status => {
            const Icon = glyphs[status];
            return <button key={status} type="button" aria-label={`${labels[status]} ${row.id}`} disabled={busy || Boolean(operation.pending) || queue.state !== 'ready'} onClick={() => setConfirm({ row, status })}><Icon size={20} /></button>;
          })}</div>
        </>}
      </article>)}
      {queue.data?.cursor && <button type="button" aria-label="Load more reports" disabled={busy || queue.reading || queue.state !== 'ready'} onClick={() => { pages.current += 1; void queue.load(); }}><ChevronDown size={20} /></button>}
    </div>
    {confirm && <div ref={confirmRef} tabIndex={-1} className="ch-task-confirm" role="group" aria-label="Report decision">
      <p>{labels[confirm.status]}? The reported content will stay unchanged.</p>
      <label>Optional note<textarea aria-label="Report decision note" disabled={busy} maxLength={2000} value={notes[confirm.row.id] || ''} onChange={e => setNotes(prior => ({ ...prior, [confirm.row.id]: e.target.value }))} /></label>
      {draft.notice && <p role="status">{draft.notice}</p>}
      <button type="button" disabled={busy || Boolean(operation.pending) || queue.state !== 'ready'} onClick={update}>{labels[confirm.status]}</button>
      <button type="button" aria-label="Cancel report decision" disabled={busy} onClick={() => setConfirm(null)}><X size={20} /></button>
    </div>}
  </section>;
}
