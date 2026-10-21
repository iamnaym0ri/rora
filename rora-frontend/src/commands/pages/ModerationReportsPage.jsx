import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, X, Eye, ArrowUp, ChevronDown, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import axios from '../../axios.jsx';
import { useVerse } from '../../verseContext.js';
import { can, VERSE_CAPABILITY, VERSE_ROLE } from '../verseAuthority.js';
import './channelTasks.css';

const transitions = {
  open: ['reviewing', 'resolved', 'dismissed', 'escalated'],
  reviewing: ['resolved', 'dismissed', 'escalated'],
  escalated: ['resolved', 'dismissed'],
};
const labels = { reviewing: 'Review report', resolved: 'Resolve report', dismissed: 'Dismiss report', escalated: 'Escalate report' };
const glyphs = { reviewing: Eye, resolved: Check, dismissed: X, escalated: ArrowUp };

export default function ModerationReportsPage({ actor, initialPage = 'reports' }) {
  const { verseId } = useVerse();
  const owner = actor.role === VERSE_ROLE.OWNER;
  const allowed = can(actor, VERSE_CAPABILITY.MODERATION_REVIEW);
  const [page, setPage] = useState(initialPage === 'restricted' && owner ? 'restricted' : 'reports');
  const [filter, setFilter] = useState('open');
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [note, setNote] = useState('');
  const generation = useRef(0);
  const flight = useRef(false);
  const confirmRef = useRef(null);
  useEffect(() => { confirmRef.current?.focus({ preventScroll: false }); }, [confirm]);
  useEffect(() => { setPage(initialPage === 'restricted' && owner ? 'restricted' : 'reports'); }, [initialPage, owner]);
  const load = useCallback(async (next = null) => {
    if (!allowed || (page === 'restricted' && !owner)) return;
    const run = ++generation.current;
    setState('loading');
    try {
      const { data } = await axios.get(`/verses/${verseId}/${page === 'reports' ? 'moderation/reports' : 'channels/restricted'}`,
        { params: page === 'reports' ? { status: filter || undefined, limit: 25, cursor: next || undefined } : undefined });
      if (run !== generation.current) return;
      if (data?.available === false) { setRows([]); setCursor(null); setState('unavailable'); return; }
      const items = data?.[page === 'reports' ? 'reports' : 'channels'];
      if (!Array.isArray(items)) throw new Error('invalid response');
      setRows(prior => next ? [...new Map([...prior, ...items].map(item => [item.id, item])).values()] : items);
      setCursor(data.nextCursor || null); setState('ready'); setUncertain(false);
    } catch (error) {
      if (run !== generation.current) return;
      setState(error?.response?.status === 403 ? 'denied' : 'error');
      if (!next || error?.response?.status === 403) { setRows([]); setCursor(null); }
    }
  }, [allowed, filter, owner, page, verseId]);
  useEffect(() => { setRows([]); setCursor(null); setConfirm(null); setNotice(''); void load(); return () => { generation.current += 1; }; }, [load]);
  const update = async () => {
    if (!confirm || flight.current || uncertain) return;
    flight.current = true; setBusy(true);
    const chosen = confirm;
    try {
      const { data } = await axios.patch(`/verses/${verseId}/moderation/reports/${chosen.row.id}`, { status: chosen.status, resolution_note: note.trim() || undefined });
      if (data?.report?.status !== chosen.status) throw new Error('unconfirmed');
      const message = 'Report updated. The reported content has not changed.';
      toast.success(message); setNotice(message); setConfirm(null); setNote('');
      setRows(prior => prior.map(item => item.id === chosen.row.id ? data.report : item));
    } catch (error) {
      const status = error?.response?.status;
      const message = status === 403 ? 'You no longer have permission to update this report.'
        : status === 409 || status === 400 ? 'This report has changed. Refresh reports before making another decision.'
          : 'The update could not be confirmed. Refresh reports before trying again.';
      setNotice(message); setUncertain(true); toast.error(message);
    } finally { flight.current = false; setBusy(false); }
  };
  if (!allowed) return null;
  return <section className="ch-tasks" data-role="channel-moderation-page" aria-label="Channel moderation">
    <nav className="ch-task-nav" aria-label="Moderation pages">
      <button type="button" disabled={busy} aria-current={page === 'reports' ? 'page' : undefined} onClick={() => setPage('reports')}>Reports</button>
      {owner && <button type="button" disabled={busy} aria-current={page === 'restricted' ? 'page' : undefined} onClick={() => setPage('restricted')}>Restricted channels</button>}
    </nav>
    <h3>{page === 'reports' ? 'Reports' : 'Restricted channels'}</h3>
    <div className="ch-task-actions">
      {page === 'reports' && <label>Status <select aria-label="Report status" disabled={busy} value={filter} onChange={e => setFilter(e.target.value)}>
        {['open','reviewing','escalated','resolved','dismissed',''].map(value => <option key={value} value={value}>{value || 'All'}</option>)}
      </select></label>}
      <button type="button" aria-label="Refresh moderation" disabled={busy || state === 'loading'} onClick={() => load()}><RotateCcw size={20} /></button>
    </div>
    {state !== 'ready' && <p role="status">{state === 'loading' ? 'Loading…' : state === 'denied' ? 'You no longer have access to this page.' : 'This page is temporarily unavailable. No changes have been made.'}</p>}
    {notice && <p role="status">{notice}</p>}
    {state === 'ready' && !rows.length && <p>{page === 'reports' ? 'No reports with this status.' : 'No channels have restricted reading or posting.'}</p>}
    {rows.map(row => <article key={row.id} data-report-id={page === 'reports' ? row.id : undefined}>
      {page === 'restricted' ? <><h4>{row.label || row.name || `Channel ${row.id}`}</h4><p>Reading: {row.read_policy}. Posting: {row.write_policy}.</p></> : <>
        <h4>{row.reason || 'Report'} · {row.target_type}</h4>
        <p>{row.reporter?.kind === 'service' ? `From ${row.reporter.service || 'an attached service'}` : row.reporter?.isYou ? 'Reported by you' : 'Reported by a member'} · {row.status}</p>
        {row.details && <p>{row.details}</p>}{row.resolution_note && <p>{row.resolution_note}</p>}
        <div className="ch-task-actions">{(row.status === 'escalated' && !owner ? [] : transitions[row.status] || []).map(status => {
          const Icon = glyphs[status];
          return <button key={status} type="button" aria-label={`${labels[status]} ${row.id}`} disabled={busy || uncertain || state !== 'ready'} onClick={() => { setConfirm({ row, status }); setNote(''); }}><Icon size={20} /></button>;
        })}</div>
      </>}
    </article>)}
    {cursor && <button type="button" aria-label="Load more reports" disabled={busy || state === 'loading'} onClick={() => load(cursor)}><ChevronDown size={20} /></button>}
    {confirm && <div ref={confirmRef} tabIndex={-1} className="ch-task-confirm" role="group" aria-label="Report decision">
      <p>{labels[confirm.status]}? The reported content will stay unchanged.</p>
      <label>Optional note<textarea aria-label="Report decision note" maxLength={2000} value={note} onChange={e => setNote(e.target.value)} /></label>
      <button type="button" disabled={busy || uncertain} onClick={update}>{labels[confirm.status]}</button>
      <button type="button" aria-label="Cancel report decision" disabled={busy} onClick={() => setConfirm(null)}><X size={20} /></button>
    </div>}
  </section>;
}
