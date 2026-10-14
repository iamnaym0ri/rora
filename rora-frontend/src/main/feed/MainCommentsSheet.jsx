import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import axios from '../../axios.jsx';
import useServiceReadRecovery from '../../platform/useServiceReadRecovery.js';
import { recoveryOwner, recoveryStore } from '../../platform/browserRecovery.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { useReliableAction } from '../../platform/useReliableAction.js';
import { commentDeliveryState } from './commentDelivery.js';
import VerseName from './VerseName.jsx';
import useVersePresentation from './useVersePresentation.js';
import { MobileBottomSheet } from '../mobile/MobileOverlayPrimitives.jsx';
import { useMain } from '../useMain.js';
import MentionRichText from '../components/MentionRichText.jsx';
import { normalizeAvatarSource } from '../utils/profileDefaults.js';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import { formatShortDate } from '../utils/verseVisuals.js';
import { useUserModeration } from '../moderation/userModerationContext.js';
import { REPORT_SUBJECT_TYPES } from '../moderation/reportCatalog.js';
import { ReaderDiscussionEntry } from '../../blocks/features/reader/ReaderView.jsx';
import { ShowcaseDiscussionComment } from '../../blocks/features/showcase/ShowcaseDiscussion.jsx';
import { acknowledgedComment, commentResource, commentThreads, flattenComments, mergeComments, normalizeSheetComment, shouldSendComment } from './commentModel.js';

const recoveryKey = row => row ? `${row.id}:${row.stopped ? 'stopped' : 'active'}` : null;

function StandardComment({ row, viewer, onReply, onEdit, onDelete, onReport, onProfile, canOpenProfile, onMention, busy, verseOwned }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(row.text);
  const [confirm, setConfirm] = useState(false);
  const mine = Number(row.userId) === Number(viewer);
  // A Verse handle is not a Main username/profile route. Respect the server's
  // explicit null persona instead of recovering an account identity locally.
  const personaProjected = Object.hasOwn(row, 'author');
  const profile = !verseOwned && canOpenProfile?.(row.userId) === true;
  const author = personaProjected ? row.author?.displayName || 'Former member' : `@${String(row.username || 'user').replace(/^@/, '')}`;
  const avatar = normalizeAvatarSource(personaProjected ? row.author?.avatar?.src : row.pfp);
  return <article className={`main-media-comment-item${row.parentId ? ' is-reply' : ''}`}>
    <div className="main-media-comment-head">
      {profile ? <button type="button" className="main-media-comment-avatar-button" aria-label={`Open ${author} profile`} onClick={() => onProfile?.(row)}><ProtectedImage src={avatar} alt="" /></button>
        : <ProtectedImage src={avatar} alt="" />}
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
  const presentation = useVersePresentation(packet, open);
  const { openReport } = useUserModeration();
  const scope = `comment:${resource.key}`;
  const legacyScope = `comment:${resource.endpoint}`;
  // Preserve R7 generic drafts/attempts without changing their original operation body.
  const actionScope = !resource.native && recoveryStore.get(user?.id, `action:${legacyScope}`) ? legacyScope : scope;
  const [draft, setDraft, draftState] = useDurableDraft(scope, !resource.native ? recoveryStore.get(user?.id, `draft:${legacyScope}`) || '' : '', { accountId: user?.id });
  const [reply, setReply] = useDurableDraft(`${scope}:reply`, !resource.native ? recoveryStore.get(user?.id, `draft:${legacyScope}:reply`) : null, { accountId: user?.id });
  const composer = useRef(null);
  composer.current = { draft, reply };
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
  const [expanded, setExpanded] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [deliveryError, setDeliveryError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const recoveryGeneration = useRef(0);
  const mounted = useRef(true);
  const request = useRef(0);
  const failedPage = useRef(null);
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
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current += 1; recoveryGeneration.current += 1; }; }, []);
  useEffect(() => {
    // Each visit gets a bounded receipt lookup, including a stopped operation
    // that was unresolved on the previous visit. Closing retires old UI work.
    checked.current = null;
    recoveryGeneration.current += 1;
    setRecovering(false);
  }, [open]);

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
      failedPage.current = nextCursor;
      setError(failure?.response?.data?.message || failure?.response?.data?.error || failure?.message || 'Comments could not be loaded. Try again.');
      if ([403, 404].includes(failure?.response?.status)) { setRows([]); setCapabilities({ canComment: false, canReply: false }); }
    } finally { if (current() && sequence === request.current) setLoading(false); }
  }, [currentOwner, resource]);
  useServiceReadRecovery(resource.readEndpoint, () => load(failedPage.current), open);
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
    // The composer is one text/parent pair. A later draft under the same root
    // must retain its reply target when an earlier operation is acknowledged.
    if (String(composer.current.draft || '').trim() === String(fields.text || optimistic?.text || '').trim()
      && String(composer.current.reply?.id || '') === String(fields.parentId || fields.parentCommentId || optimistic?.parentId || '')) {
      setDraft('');
      // false is durable; null would re-import an R7 reply draft.
      setReply(false);
    }
    if (!resource.native && fields.text && recoveryStore.get(user?.id, `draft:${legacyScope}`) === fields.text) recoveryStore.put(user?.id, `draft:${legacyScope}`, '');
    action.clear(); setOptimistic(null); setDeliveryError(''); setAnnouncement(resource.recipeKey === 'reader' ? 'Discussion entry sent.' : 'Comment sent.');
    if (resource.native && recovered) void loadRef.current();
  };

  const acknowledgeRef = useRef(acknowledge);
  acknowledgeRef.current = acknowledge;
  const checkRef = useRef(action.check);
  checkRef.current = action.check;
  const savedRef = useRef(action.saved);
  savedRef.current = action.saved;
  const clearRef = useRef(action.clear);
  clearRef.current = action.clear;
  useEffect(() => {
    const pending = action.pending;
    if (!open || busy || flight.current || !resource.reliable || !pending) return;
    const key = recoveryKey(pending);
    if (checked.current === key) return;
    // The journal's failed state already proves noncommit under the existing
    // first-POST/typed-refusal contract. Cancel can release it without a GET,
    // without clearing the draft/reply, and without submitting anything.
    if (pending.stopped && (pending.state === 'failed' || pending.state === 'pending' && pending.attempts === 0)) {
      checked.current = key;
      if (clearRef.current()) { setOptimistic(null); setDeliveryError(''); setAnnouncement('Submission not sent. Your draft is kept.'); }
      return;
    }
    if (!pending.attempts || !commentDeliveryState(pending)?.recover || ['sending', 'failed'].includes(pending.state)) return;
    checked.current = key;
    const current = currentOwner();
    const generation = ++recoveryGeneration.current;
    const live = () => current() && generation === recoveryGeneration.current;
    const reconcile = async () => {
      setRecovering(true);
      try {
        // Bounded read-only recovery. No automatic new-ID or unkeyed resend.
        for (const delay of [350, 900]) {
          await new Promise(resolve => setTimeout(resolve, delay));
          if (!live() || savedRef.current()?.id !== pending.id) return;
          try {
            const result = await checkRef.current();
            if (result?.data && live() && savedRef.current()?.id === pending.id) { acknowledgeRef.current(result.data, true); return; }
          } catch (failure) {
            if (!live()) return;
            if (!commentDeliveryState(savedRef.current())?.recover) return;
            if (failure?.code === 'account_changed') return;
          }
        }
      } finally { if (live()) setRecovering(false); }
    };
    void reconcile();
    // The journal object changes during a check; cancelling here would abort
    // our own continuation. Closing/unmount/session/Cancel retire that batch;
    // Cancel starts a separate bounded read-only batch with its no-send marker.
  }, [action.pending, busy, currentOwner, open, resource.reliable]);

  const submit = async () => {
    const text = String(draft || '').trim();
    if (!text || text.length > resource.limit || flight.current || action.pending || !resource.reliable || !(reply ? capabilities.canReply : capabilities.canComment)) return;
    const current = currentOwner();
    if (!current()) return;
    flight.current = true; setBusy(true); setDeliveryError(''); setAnnouncement('');
    pendingRenderKey.current = crypto.randomUUID();
    setOptimistic({ text, parentId: reply?.id || null, createdAt: new Date().toISOString() });
    try {
      const response = await action.submit({ text, ...(reply?.id ? { [resource.native ? 'parentId' : 'parentCommentId']: reply.id } : {}) });
      if (current()) acknowledge(response.data, response.reconciled === true);
    } catch {
      if (current()) { if (action.saved()) setOptimistic(null); else setDeliveryError('This device could not save the submission. Your draft is kept.'); }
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
  const disposition = commentDeliveryState(action.pending, { canSend: !loaded || (fields?.parentId || fields?.parentCommentId ? capabilities.canReply : capabilities.canComment) });
  // The first render after a lost POST precedes the recovery effect. Keep its
  // controls quiet too, rather than flashing Retry before bounded lookup starts.
  const awaitingRecovery = open && action.pending?.attempts && disposition?.recover
    && !['sending', 'failed'].includes(action.pending.state) && checked.current !== recoveryKey(action.pending);
  const deliveryPending = busy || (!action.pending?.stopped && (recovering || Boolean(awaitingRecovery)));
  const retry = async () => {
    if (flight.current || busy || recovering || !disposition?.retry || action.saved()?.stopped) return;
    const current = currentOwner();
    flight.current = true; setBusy(true); setDeliveryError('');
    checked.current = null;
    try {
      const result = await action.retry();
      if (result?.data && current()) acknowledge(result.data, result.reconciled === true);
    } catch { /* The durable journal supplies the safe retry disposition. */ }
    finally { flight.current = false; if (current()) setBusy(false); }
  };
  const cancel = async () => {
    recoveryGeneration.current += 1;
    checked.current = null;
    setRecovering(false);
    if (!action.saved()) { setOptimistic(null); setDeliveryError(''); return; }
    try { await action.stop(); }
    catch { if (mounted.current) setDeliveryError('This device could not save the cancellation. Keep this screen open; your text is kept.'); }
  };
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
    const props = row.pending ? {} : { busy, onReply: capabilities.canReply ? replyTo : undefined, onEdit: (id, text) => mutate(id, text), onDelete: id => mutate(id) };
    // Use the final recipe renderer from the first paint. Unknown Verse
    // identity stays unprojected until acknowledgment; never borrow Main's.
    const content = resource.recipeKey === 'reader'
      ? <ReaderDiscussionEntry entry={row} reply={Boolean(row.parentId)} {...props} />
      : resource.recipeKey === 'showcase_wall'
        ? <ul className="sw-cmts"><ShowcaseDiscussionComment comment={row} isReply={Boolean(row.parentId)} canReply={!row.pending && !row.parentId && capabilities.canReply} {...props} /></ul>
        : <StandardComment row={row} viewer={user?.id} verseOwned={packet?.content?.verseType != null || Boolean(packet?.verse)} {...props} onReport={report} {...{ canOpenProfile, onProfile, onMention }} />;
    return <div className={row.pending ? 'main-pending-comment' : undefined} aria-busy={row.pending ? deliveryPending : undefined}>
      {content}
      {row.pending ? <>
      <span className="rora-sr-only" role="status">{deliveryPending ? 'Submission pending' : disposition?.label || deliveryError}</span>
      {!deliveryPending ? <div className="main-comment-delivery">
        {disposition?.retry ? <button type="button" onClick={retry}>Tap to retry sending</button> : <small>{deliveryError || disposition?.label}</small>}
        {!action.pending?.stopped ? <button type="button" onClick={cancel}>Cancel</button> : null}
      </div> : null}
      </> : null}
    </div>;
  };

  return <MobileBottomSheet open={open} onClose={onClose} title={<><VerseName packet={packet} presentation={presentation} /> <span className="main-comments-title-suffix">{resource.recipeKey === 'reader' ? 'discussion board' : 'comments'}</span></>} labelledBy="main-comments-title"
    expandable expanded={expanded} onExpandedChange={setExpanded} resizeWithHandle
    className={`main-comments-sheet is-${resource.recipeKey || 'standard'}`} footer={<form className="main-comments-compose" onSubmit={event => { event.preventDefault(); void submit(); }}>
      {reply ? <div className="main-comments-replying">Replying to {reply.name || reply.username || 'member'}<button type="button" onClick={() => setReply(false)}>Cancel reply</button></div> : null}
      <div className="main-comments-input-row"><textarea ref={input} aria-label={reply ? 'Write a reply' : resource.recipeKey === 'reader' ? 'Join the discussion' : 'Write a comment'} placeholder={reply ? 'Write a reply…' : resource.recipeKey === 'reader' ? 'Join the discussion…' : 'Write a comment…'}
        rows={1} value={draft || ''} maxLength={resource.limit} enterKeyHint="send" onChange={event => setDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={event => { composing.current = false; compositionEnded.current = event.timeStamp; }}
        onKeyDown={event => { if (shouldSendComment(event, composing.current, compositionEnded.current)) { event.preventDefault(); void submit(); } }} />
        <button type="submit" aria-label={resource.recipeKey === 'reader' ? 'Send discussion entry' : 'Send comment'} disabled={busy || Boolean(action.pending) || !draft?.trim() || !resource.reliable || !(reply ? capabilities.canReply : capabilities.canComment)}><Send size={18} /></button>
      </div>
    </form>}>
    <span className="rora-sr-only" role="status">{announcement}</span>
    {loading && !rows.length && !pendingRow ? <p role="status">{resource.recipeKey === 'reader' ? 'Loading discussion…' : 'Loading comments…'}</p> : null}
    {error ? <p role="alert">{error} <button type="button" disabled={loading} onClick={() => load()}>Refresh</button></p> : null}
    {loaded && !loading && !error && !threads.length ? <div className="main-comments-empty"><p>{resource.recipeKey === 'reader' ? 'No discussion yet.' : 'No comments yet.'}</p></div> : null}
    <div className={`main-comments-threads ${resource.recipeKey === 'reader' ? 'rd-threads' : resource.recipeKey === 'showcase_wall' ? 'sw-threads' : ''}`}>
      {threads.map(thread => <div className={resource.recipeKey === 'reader' ? 'rd-thread' : 'main-comments-thread'} key={thread._key || thread.id}>
        {renderRow(thread)}{thread.replies.map(row => <div className="main-comments-reply" key={row._key || row.id}>{renderRow(row)}</div>)}
      </div>)}
    </div>
    {orphanPending ? <div className="main-comments-pending-reply"><small>Saved reply</small>{renderRow(orphanPending)}</div> : null}
    {cursor ? <button type="button" disabled={loading} onClick={() => load(cursor)}>{loading ? 'Loading…' : resource.recipeKey === 'reader' ? 'Load earlier discussion' : 'Load earlier comments'}</button> : null}
    {draftState.notice ? <p role="status">{draftState.notice}</p> : null}
  </MobileBottomSheet>;
}
