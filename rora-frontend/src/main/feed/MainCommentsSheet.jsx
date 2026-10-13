import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import axios from '../../axios.jsx';
import { recoveryOwner, recoveryStore } from '../../platform/browserRecovery.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { useReliableAction } from '../../platform/useReliableAction.js';
import RecoveryActions from '../../platform/RecoveryActions.jsx';
import { MobileBottomSheet } from '../mobile/MobileOverlayPrimitives.jsx';
import { useMain } from '../useMain.js';
import MentionRichText from '../components/MentionRichText.jsx';
import { normalizeAvatarSource } from '../utils/profileDefaults.js';
import { formatShortDate } from '../utils/verseVisuals.js';
import { useUserModeration } from '../moderation/userModerationContext.js';
import { REPORT_SUBJECT_TYPES } from '../moderation/reportCatalog.js';
import { ReaderDiscussionEntry } from '../../blocks/features/reader/ReaderView.jsx';
import { ShowcaseDiscussionComment } from '../../blocks/features/showcase/ShowcaseDiscussion.jsx';
import { acknowledgedComment, commentResource, commentThreads, flattenComments, mergeComments, normalizeSheetComment, shouldSendComment } from './commentModel.js';

function StandardComment({ row, viewer, onReply, onEdit, onDelete, onReport, onProfile, canOpenProfile, onMention, busy }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(row.text);
  const [confirm, setConfirm] = useState(false);
  const mine = Number(row.userId) === Number(viewer);
  const profile = canOpenProfile?.(row.userId) === true;
  const author = `@${String(row.username || 'user').replace(/^@/, '')}`;
  return <article className={`main-media-comment-item${row.parentId ? ' is-reply' : ''}`}>
    <div className="main-media-comment-head">
      {profile ? <button type="button" className="main-media-comment-avatar-button" aria-label={`Open ${author} profile`} onClick={() => onProfile?.(row)}><img src={normalizeAvatarSource(row.pfp)} alt="" /></button>
        : <img src={normalizeAvatarSource(row.pfp)} alt="" />}
      <div>{profile ? <button type="button" className="main-media-comment-author-link" onClick={() => onProfile?.(row)}>{author}</button> : <p>{author}</p>}
        <small>{formatShortDate(row.createdAt)}{row.editedAt ? ' · edited' : ''}</small></div>
    </div>
    {editing ? <form className="main-media-comment-edit" onSubmit={async event => { event.preventDefault(); if (await onEdit(row.id, text)) setEditing(false); }}>
      <textarea aria-label="Edit comment" value={text} onChange={event => setText(event.target.value)} maxLength={5000} />
      <div><button type="submit" disabled={busy || !text.trim()}>Save</button><button type="button" onClick={() => setEditing(false)}>Cancel</button></div>
    </form> : <p className="main-media-comment-text"><MentionRichText text={row.text} onMentionClick={onMention} mentionClassName="main-mention-inline-btn" /></p>}
    <div className="main-media-comment-actions">
      {!row.parentId && onReply ? <button type="button" onClick={() => onReply(row)}>Reply</button> : null}
      {mine ? <>
        <button type="button" disabled={busy} onClick={() => { setText(row.text); setEditing(true); setConfirm(false); }}>Edit</button>
        {confirm ? <><button type="button" className="is-danger" disabled={busy} autoFocus onClick={() => onDelete(row.id)}>Confirm delete</button><button type="button" onClick={() => setConfirm(false)}>Cancel</button></>
          : <button type="button" className="is-danger" onClick={() => setConfirm(true)}>Delete</button>}
      </> : Number(row.userId) ? <button type="button" onClick={() => onReport(row)}>Report</button> : null}
    </div>
  </article>;
}

export default function MainCommentsSheet({ packet, open, onClose, onCountChange, canOpenProfile, onProfile, onMention }) {
  const { user } = useMain();
  const resource = useMemo(() => commentResource(packet), [packet]);
  if (!resource) return null;
  return <CommentsResource key={`${user?.id}:${resource.key}`} {...{ resource, packet, open, onClose, onCountChange, canOpenProfile, onProfile, onMention }} />;
}

function CommentsResource({ resource, packet, open, onClose, onCountChange, canOpenProfile, onProfile, onMention }) {
  const { user } = useMain();
  const { openReport } = useUserModeration();
  const scope = `comment:${resource.key}`;
  const legacyScope = `comment:${resource.endpoint}`;
  // Preserve R7 generic drafts/attempts without changing their original operation body.
  const actionScope = !resource.native && recoveryStore.get(user?.id, `action:${legacyScope}`) ? legacyScope : scope;
  const [draft, setDraft, draftState] = useDurableDraft(scope, !resource.native ? recoveryStore.get(user?.id, `draft:${legacyScope}`) || '' : '', { accountId: user?.id });
  const [reply, setReply] = useDurableDraft(`${scope}:reply`, !resource.native ? recoveryStore.get(user?.id, `draft:${legacyScope}:reply`) : null, { accountId: user?.id });
  const action = useReliableAction(actionScope, 'main_comment', resource.endpoint, user?.id, { bodyOperationId: resource.native });
  const pendingRenderKey = useRef(action.pending?.id || crypto.randomUUID());
  const checked = useRef(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [cursor, setCursor] = useState(null);
  const [capabilities, setCapabilities] = useState({ canComment: false, canReply: false });
  const [optimistic, setOptimistic] = useState(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  const request = useRef(0);
  const revision = useRef(0);
  const mutations = useRef(new Map());
  const flight = useRef(false);
  const input = useRef(null);
  const composing = useRef(false);
  const compositionEnded = useRef(-Infinity);
  const counted = useRef(new Set());
  const currentOwner = useCallback(() => {
    const owns = recoveryOwner(user?.id);
    return () => owns() && mounted.current;
  }, [user?.id]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current += 1; }; }, []);

  const load = useCallback(async (nextCursor = null) => {
    const current = currentOwner();
    const sequence = ++request.current;
    const started = revision.current;
    setLoading(true); setError('');
    try {
      let response, incoming, pageCursor = nextCursor;
      const visited = new Set();
      do {
        visited.add(pageCursor);
        response = await axios.get(resource.readEndpoint, { params: pageCursor ? { cursor: pageCursor } : undefined });
        if (!current() || sequence !== request.current) return;
        incoming = flattenComments(response.data, resource.native);
        pageCursor = response.data?.nextCursor || null;
        // Visibility filtering can leave an empty page with a continuation.
        // Bound one interaction; any further page stays explicitly loadable.
      } while (resource.native && !incoming.length && pageCursor && !visited.has(pageCursor) && visited.size < 20);
      const newer = [...mutations.current.values()].filter(change => change.revision > started);
      const deleted = new Set(newer.filter(change => change.deleted).map(change => change.id));
      setRows(previous => mergeComments(nextCursor ? previous : [], incoming.map(row => ({ ...row, _key: previous.find(old => old.id === row.id)?._key })), newer.filter(change => !change.deleted).map(change => change.row))
        .filter(row => !deleted.has(row.id) && !deleted.has(String(row.parentId || ''))));
      setCursor(response.data?.nextCursor || null);
      const nativeCaps = response.data?.capabilities;
      setCapabilities(resource.native
        ? { canComment: nativeCaps?.canComment === true, canReply: nativeCaps?.canReply === true }
        : { canComment: true, canReply: true });
      setLoaded(true);
    } catch (failure) {
      if (!current() || sequence !== request.current) return;
      setError(failure?.response?.data?.message || failure?.response?.data?.error || 'Comments could not be loaded. Try again.');
      if ([403, 404].includes(failure?.response?.status)) { setRows([]); setCapabilities({ canComment: false, canReply: false }); }
    } finally { if (current() && sequence === request.current) setLoading(false); }
  }, [currentOwner, resource]);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => { if (open) void loadRef.current(); }, [open]);

  const acknowledge = (data, recovered = false) => {
    if (!mounted.current || !recoveryOwner(user?.id)()) return;
    const pending = action.saved();
    const fields = pending?.snapshot?.fields || {};
    const created = acknowledgedComment(data, resource, fields, recovered);
    const row = { ...created, _key: pendingRenderKey.current };
    mutations.current.set(row.id, { revision: ++revision.current, row });
    setRows(previous => mergeComments(previous, [row]));
    if (!row.parentId && !counted.current.has(row.id)) { counted.current.add(row.id); onCountChange?.(packet, recovered ? 0 : 1); }
    setDraft(previous => previous.trim() === String(fields.text || optimistic?.text || '').trim() ? '' : previous);
    // false is a durable cleared value; null would re-import an R7 reply draft.
    setReply(previous => String(previous?.id || '') === String(fields.parentId || fields.parentCommentId || optimistic?.parentId || '') ? false : previous);
    if (!resource.native && fields.text && recoveryStore.get(user?.id, `draft:${legacyScope}`) === fields.text) recoveryStore.put(user?.id, `draft:${legacyScope}`, '');
    action.clear(); setOptimistic(null); setError('');
    if (resource.native && recovered) void loadRef.current();
  };

  const acknowledgeRef = useRef(acknowledge);
  acknowledgeRef.current = acknowledge;
  const checkRef = useRef(action.check);
  checkRef.current = action.check;
  useEffect(() => {
    const pending = action.pending;
    if (!open || !resource.reliable || !pending?.attempts || ['sending', 'failed'].includes(pending.state) || checked.current === pending.id) return;
    checked.current = pending.id;
    const current = currentOwner();
    void checkRef.current().then(result => { if (result && current()) acknowledgeRef.current(result.data, true); })
      .catch(failure => { if (current()) setError(failure?.message || 'The saved comment outcome is still unknown.'); });
  }, [action.pending, currentOwner, open, resource.reliable]);

  const submit = async () => {
    const text = String(draft || '').trim();
    if (!text || text.length > resource.limit || flight.current || action.pending || !resource.reliable || !(reply ? capabilities.canReply : capabilities.canComment)) return;
    const current = currentOwner();
    if (!current()) return;
    flight.current = true; setBusy(true); setError('');
    pendingRenderKey.current = crypto.randomUUID();
    setOptimistic({ text, parentId: reply?.id || null, createdAt: new Date().toISOString() });
    try {
      const response = await action.submit({ text, ...(reply?.id ? { [resource.native ? 'parentId' : 'parentCommentId']: reply.id } : {}) });
      if (current()) acknowledge(response.data);
    } catch (failure) {
      if (current()) { setOptimistic(null); setError(failure?.response?.data?.message || failure?.message || 'Comment failed. Your text has been kept.'); }
    } finally { flight.current = false; if (current()) setBusy(false); }
  };

  const mutate = async (id, text) => {
    if (flight.current) return false;
    const current = currentOwner();
    flight.current = true; setBusy(true); setError('');
    try {
      const endpoint = `${resource.readEndpoint}/${encodeURIComponent(id)}`;
      const response = text == null ? await axios.delete(endpoint) : await axios.patch(endpoint, { text: text.trim() });
      if (!current()) return false;
      if (text == null) {
        mutations.current.set(String(id), { id: String(id), deleted: true, revision: ++revision.current });
        const wasRoot = rows.some(row => row.id === String(id) && !row.parentId);
        setRows(previous => previous.filter(row => row.id !== String(id) && String(row.parentId || '') !== String(id)));
        if (wasRoot) onCountChange?.(packet, -1);
        setReply(previous => String(previous?.id || '') === String(id) ? false : previous);
      } else {
        const row = normalizeSheetComment(response.data?.comment || response.data?.interaction);
        if (!row) throw new Error('The edited comment could not be confirmed. Refresh to check it.');
        mutations.current.set(row.id, { row, revision: ++revision.current });
        setRows(previous => mergeComments(previous, [row]));
      }
      return true;
    } catch (failure) {
      if (current()) setError(failure?.response?.data?.message || failure?.response?.data?.error || failure?.message || 'Could not update this comment.');
      return false;
    } finally { flight.current = false; if (current()) setBusy(false); }
  };
  const replyTo = (row) => { setReply({ id: row.id, name: row.author?.displayName || row.username || 'member' }); input.current?.focus(); };
  const fields = action.pending?.snapshot?.fields;
  const pendingRow = fields?.text || optimistic?.text ? {
    id: pendingRenderKey.current, _key: pendingRenderKey.current, text: fields?.text || optimistic.text,
    parentId: fields?.parentId || fields?.parentCommentId || optimistic?.parentId || null,
    createdAt: optimistic?.createdAt || new Date(action.pending?.at || Date.now()).toISOString(),
    pending: true,
  } : null;
  const threads = commentThreads(mergeComments(rows, pendingRow ? [pendingRow] : []), resource.native);
  const orphanPending = pendingRow?.parentId && !threads.some(thread => thread.id === String(pendingRow.parentId)) ? pendingRow : null;
  const report = row => openReport({ subjectType: REPORT_SUBJECT_TYPES.COMMENT, subjectId: row.id,
    originArchitecture: packet?.content?.verseType ? 'verse' : 'main', verseType: packet?.content?.verseType || null,
    subaccountId: packet?.content?.subaccountId || null, userId: row.userId ?? null, username: row.username || null });
  const renderRow = row => {
    if (row.pending) return <article className={`main-pending-comment${action.pending?.state === 'failed' ? ' is-failed' : ''}`} aria-busy={busy}>
      <p>{row.text}</p><small>{action.pending?.state === 'failed' ? 'Not sent — text kept' : busy ? 'Sending…' : 'Check or retry this saved comment below'}</small>
    </article>;
    const props = { busy, onReply: capabilities.canReply ? replyTo : undefined, onEdit: (id, text) => mutate(id, text), onDelete: id => mutate(id) };
    if (resource.recipeKey === 'reader') return <ReaderDiscussionEntry entry={row} reply={Boolean(row.parentId)} {...props} />;
    if (resource.recipeKey === 'showcase_wall') return <ul className="sw-cmts"><ShowcaseDiscussionComment comment={row} isReply={Boolean(row.parentId)} canReply={!row.parentId && capabilities.canReply} {...props} /></ul>;
    return <StandardComment row={row} viewer={user?.id} {...props} onReport={report} {...{ canOpenProfile, onProfile, onMention }} />;
  };

  return <MobileBottomSheet open={open} onClose={onClose} title={`${resource.verseName} comments`} labelledBy="main-comments-title"
    className={`main-comments-sheet is-${resource.recipeKey || 'standard'}`} footer={<form className="main-comments-compose" onSubmit={event => { event.preventDefault(); void submit(); }}>
      {reply ? <div className="main-comments-replying">Replying to {reply.name || reply.username || 'member'}<button type="button" onClick={() => setReply(false)}>Cancel reply</button></div> : null}
      <div className="main-comments-input-row"><textarea ref={input} aria-label={reply ? 'Write a reply' : 'Write a comment'} placeholder={reply ? 'Write a reply…' : 'Write a comment…'}
        rows={1} value={draft || ''} maxLength={resource.limit} enterKeyHint="send" onChange={event => setDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={event => { composing.current = false; compositionEnded.current = event.timeStamp; }}
        onKeyDown={event => { if (shouldSendComment(event, composing.current, compositionEnded.current)) { event.preventDefault(); void submit(); } }} />
        <button type="submit" aria-label="Send comment" disabled={busy || Boolean(action.pending) || !draft?.trim() || !resource.reliable || !(reply ? capabilities.canReply : capabilities.canComment)}><Send size={18} /></button>
      </div>
    </form>}>
    {loading && !rows.length && !pendingRow ? <p role="status">Loading comments…</p> : null}
    {error ? <p role="alert">{error} <button type="button" disabled={loading} onClick={() => load()}>Refresh</button></p> : null}
    {loaded && !loading && !error && !threads.length ? <p>No comments yet.</p> : null}
    <div className={`main-comments-threads ${resource.recipeKey === 'reader' ? 'rd-threads' : resource.recipeKey === 'showcase_wall' ? 'sw-threads' : ''}`}>
      {threads.map(thread => <div className={resource.recipeKey === 'reader' ? 'rd-thread' : 'main-comments-thread'} key={thread._key || thread.id}>
        {renderRow(thread)}{thread.replies.map(row => <div className="main-comments-reply" key={row._key || row.id}>{renderRow(row)}</div>)}
      </div>)}
    </div>
    {orphanPending ? <div className="main-comments-pending-reply"><small>Saved reply</small>{renderRow(orphanPending)}</div> : null}
    {cursor ? <button type="button" disabled={loading} onClick={() => load(cursor)}>{loading ? 'Loading…' : 'Load earlier comments'}</button> : null}
    {draftState.notice ? <p role="status">{draftState.notice}</p> : null}
    {resource.reliable ? <RecoveryActions action={action} onConfirmed={(data, result) => acknowledge(data, result.reconciled)} /> : null}
  </MobileBottomSheet>;
}
