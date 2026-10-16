import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import axios from '../../axios.jsx';
import useServiceReadRecovery from '../../platform/useServiceReadRecovery.js';
import { recoveryOwner, recoveryStore } from '../../platform/browserRecovery.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';
import { useReliableAction } from '../../platform/useReliableAction.js';
import { commentDeliveryState } from './commentDelivery.js';
import { commentReadFailure } from './commentReadFailure.js';
import VerseName from './VerseName.jsx';
import useVersePresentation from './useVersePresentation.js';
import { MobileBottomSheet } from '../mobile/MobileOverlayPrimitives.jsx';
import { useMain } from '../useMain.js';
import MentionRichText from '../components/MentionRichText.jsx';
import { normalizeAvatarSource } from '../utils/profileDefaults.js';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import ReplyGroup from '../../components/discussion/ReplyGroup.jsx';
import { formatShortDate } from '../utils/verseVisuals.js';
import { useUserModeration } from '../moderation/userModerationContext.js';
import { REPORT_SUBJECT_TYPES } from '../moderation/reportCatalog.js';
import { ReaderDiscussionEntry } from '../../blocks/features/reader/ReaderView.jsx';
import { ShowcaseDiscussionComment } from '../../blocks/features/showcase/ShowcaseDiscussion.jsx';
import { acknowledgedComment, canReplyToComment, commentAncestors, commentResource, commentSubtree, commentThreads, flattenComments, mergeComments, normalizeSheetComment, shouldSendComment } from './commentModel.js';

const recoveryKey = row => row ? `${row.id}:${row.stopped ? 'stopped' : 'active'}` : null;
const mutationStorageType = value => Object.keys(value || {}).length ? 'mutation' : 'draft';

function StandardComment({ row, viewer, onReply, onBeginEdit, editing, onDelete, onReport, onProfile, canOpenProfile, onMention, busy, verseOwned }) {
  const [confirm, setConfirm] = useState(false);
  const mine = typeof row.canManage === 'boolean' ? row.canManage : Number(row.userId) === Number(viewer);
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
    <p className="main-media-comment-text"><MentionRichText text={row.text} onMentionClick={onMention} mentionClassName="main-mention-inline-btn" /></p>
    <div className="main-media-comment-actions">
      {!editing && onReply ? <button type="button" onClick={() => onReply(row)}>Reply</button> : null}
      {mine && !editing ? <>
        {onBeginEdit ? <button type="button" disabled={busy} onClick={() => { onBeginEdit(row); setConfirm(false); }}>Edit</button> : null}
        {confirm ? <><button type="button" className="is-danger" disabled={busy} autoFocus onClick={() => onDelete(row.id)}>Confirm delete</button><button type="button" onClick={() => setConfirm(false)}>Cancel</button></>
          : <button type="button" className="is-danger" disabled={Boolean(row.localMutation)} onClick={() => setConfirm(true)}>Delete</button>}
      </> : !mine && Number(row.userId) ? <button type="button" onClick={() => onReport(row)}>Report</button> : null}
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
  const [reply, setReply, replyState] = useDurableDraft(`${scope}:reply`, !resource.native ? recoveryStore.get(user?.id, `draft:${legacyScope}:reply`) : null, { accountId: user?.id });
  const [edit, setEdit] = useState(null);
  // R12 kept a reply in the ordinary draft slot. Split that pair once, on
  // opening, without discarding its text or touching any dispatched action.
  useEffect(() => {
    if (open && reply && !reply.separateDraft) {
      setReply({ ...reply, text: draft || '', separateDraft: true }); setDraft('');
    }
  }, [open, reply, draft, setDraft, setReply]);
  // Edits/deletes have no server operation receipt. Keep their exact intent
  // as recovery evidence; never reuse a creation receipt or replay on reopen.
  const [localMutations, setLocalMutations] = useDurableDraft(`${scope}:mutations`, {}, { accountId: user?.id, storageType: mutationStorageType });
  const localMutationsRef = useRef(localMutations);
  localMutationsRef.current = localMutations || {};
  const composer = useRef(null);
  const composerText = edit ? edit.text : reply ? (reply.separateDraft ? reply.text : draft) : draft;
  composer.current = { draft: composerText, reply, edit, open };
  const action = useReliableAction(actionScope, 'main_comment', resource.endpoint, user?.id, { bodyOperationId: resource.native });
  const pendingRenderKey = useRef(action.pending?.id || crypto.randomUUID());
  const checked = useRef(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [readRetryBlocked, setReadRetryBlocked] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [cursor, setCursor] = useState(null);
  const [capabilities, setCapabilities] = useState({ canComment: false, canReply: false });
  const [optimistic, setOptimistic] = useState(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [revealedReplies, setRevealedReplies] = useState({});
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
  const resetWorkingMode = useCallback(() => {
    setEdit(null);
    if (composer.current.reply) setReply(false);
    setRevealedReplies({}); setMutationError('');
    // Unsent buffers are not the action/mutation journal. A dismissal cannot
    // undo a request or erase its exact original payload and operation ID.
  }, [setReply]);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) resetWorkingMode();
    wasOpen.current = open;
  }, [open, resetWorkingMode]);
  const dismiss = () => { resetWorkingMode(); onClose?.(); };
  useEffect(() => {
    if (!edit) return;
    const canonical = rows.find(row => row.id === edit.id);
    if (canonical?.editedAt && canonical.editedAt !== edit.previousEditedAt && canonical.text === edit.text.trim()) setEdit(null);
  }, [rows, edit]);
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
    setLoading(true); setError(''); setReadRetryBlocked(false);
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
      const resolved = new Set();
      for (const [id, intent] of Object.entries(localMutationsRef.current)) {
        const row = incoming.find(item => item.id === id);
        if (intent.kind === 'edit' && row?.text === intent.text && row.editedAt && row.editedAt !== intent.previousEditedAt) {
          resolved.add(id);
          mutations.current.set(id, { row, revision: ++revision.current });
        }
      }
      if (resolved.size) setLocalMutations(previous => Object.fromEntries(Object.entries(previous || {}).filter(([id]) => !resolved.has(id))));
      const deleted = new Set(newer.filter(change => change.deleted).map(change => change.id));
      setRows(previous => mergeComments(nextCursor ? previous : [], incoming.map(row => ({ ...row, _key: previous.find(old => old.id === row.id)?._key })), newer.filter(change => !change.deleted).map(change => change.row))
        .filter(row => !deleted.has(row.id) && !deleted.has(String(row.parentId || ''))));
      setCursor(response.data?.nextCursor || null);
      const nativeCaps = response.data?.capabilities;
      setCapabilities(resource.native
        ? { canComment: nativeCaps?.canComment === true, canReply: nativeCaps?.canReply === true }
        : { canComment: true, canReply: true });
      setLoaded(true);
      return incoming;
    } catch (failure) {
      if (!current() || sequence !== request.current) return;
      failedPage.current = nextCursor;
      const disposition = commentReadFailure(failure, resource.recipeKey);
      setReadRetryBlocked(!disposition.canRetry);
      setError(disposition.message);
      if (disposition.unavailable) { setRows([]); setCapabilities({ canComment: false, canReply: false }); }
    } finally { if (current() && sequence === request.current) setLoading(false); }
  }, [currentOwner, resource, setLocalMutations]);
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
    if (row.parentId && composer.current.open && composer.current.reply?.id === row.parentId) setRevealedReplies(previous => ({ ...previous, ...Object.fromEntries([...commentAncestors(rows, row.parentId)].map(id => [id, row.id])) }));
    if (!row.parentId && !counted.current.has(row.id)) { counted.current.add(row.id); onCountChange?.(packet, recovered ? 0 : 1); }
    // The composer is one text/parent pair. A later draft under the same root
    // must retain its reply target when an earlier operation is acknowledged.
    if (!composer.current.edit && String(composer.current.draft || '').trim() === String(fields.text || optimistic?.text || '').trim()
      && String(composer.current.reply?.id || '') === String(fields.parentId || fields.parentCommentId || optimistic?.parentId || '')) {
      if (!composer.current.reply) setDraft('');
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
    if (edit) {
      if (!canEdit || action.pending) return;
      const submitted = edit;
      if (await mutate(edit.id, edit.text) && composer.current.edit?.visit === submitted.visit && composer.current.edit.text.trim() === submitted.text.trim()) {
        setEdit(null); setAnnouncement('Comment updated.');
      }
      return;
    }
    const text = String(composerText || '').trim();
    if (!text || text.length > resource.limit || flight.current || action.pending || !resource.reliable || !(reply ? capabilities.canReply && canReplyToComment(replyTarget) : capabilities.canComment)) return;
    const current = currentOwner();
    if (!current()) return;
    flight.current = true; setBusy(true); setDeliveryError(''); setAnnouncement('');
    pendingRenderKey.current = crypto.randomUUID();
    setOptimistic({ text, parentId: reply?.id || null, createdAt: new Date().toISOString() });
    if (reply?.id) setRevealedReplies(previous => ({ ...previous, ...Object.fromEntries([...commentAncestors(rows, reply.id)].map(id => [id, pendingRenderKey.current])) }));
    try {
      const response = await action.submit({ text, ...(reply?.id ? { [resource.native ? 'parentId' : 'parentCommentId']: reply.id } : {}) });
      if (current()) acknowledge(response.data, response.reconciled === true);
    } catch {
      if (current()) { if (action.saved()) setOptimistic(null); else setDeliveryError('This device could not save the submission. Your draft is kept.'); }
    } finally { flight.current = false; if (current()) setBusy(false); }
  };

  const mutate = async (id, text) => {
    if (flight.current || localMutationsRef.current[String(id)] || text != null && (!text.trim() || text.trim().length > 2000)) return false;
    const current = currentOwner();
    if (!current()) return false;
    flight.current = true; setBusy(true); setMutationError('');
    const original = rows.find(row => row.id === String(id));
    const intent = { kind: text == null ? 'delete' : 'edit', id: String(id), text: text?.trim() ?? null, previousEditedAt: original?.editedAt || null };
    let attempted = false;
    try {
      setLocalMutations(previous => ({ ...previous, [id]: intent }));
      if (!await recoveryStore.flush() || !current() || JSON.stringify(recoveryStore.get(user?.id, `draft:${scope}:mutations`)?.[id]) !== JSON.stringify(intent)) throw new Error('This device could not save the edit. Your text is kept.');
      const endpoint = `${resource.readEndpoint}/${encodeURIComponent(id)}`;
      attempted = true;
      const response = text == null ? await axios.delete(endpoint) : await axios.patch(endpoint, { text: text.trim() });
      if (!current()) return false;
      if (text == null) {
        if (response.data?.deleted !== true || String(response.data?.commentId) !== String(id)) throw new Error('The deletion could not be confirmed. Refresh to check it.');
        const removed = commentSubtree(rows, id);
        for (const removedId of removed) mutations.current.set(removedId, { id: removedId, deleted: true, revision: ++revision.current });
        const wasRoot = rows.some(row => row.id === String(id) && !row.parentId);
        setRows(previous => previous.filter(row => !removed.has(row.id)));
        if (wasRoot) onCountChange?.(packet, -1);
        setReply(previous => removed.has(String(previous?.id || '')) ? false : previous);
      } else {
        const row = normalizeSheetComment(response.data?.comment || response.data?.interaction);
        if (!row || row.id !== String(id) || row.text !== text.trim() || !row.editedAt) throw new Error('The edited comment could not be confirmed. Refresh to check it.');
        mutations.current.set(row.id, { row, revision: ++revision.current });
        setRows(previous => mergeComments(previous, [row]));
      }
      setLocalMutations(previous => { const next = { ...previous }; delete next[id]; return next; });
      return true;
    } catch (failure) {
      if (current()) {
        const definite = !attempted || [400, 401, 403, 404, 409, 413, 422, 429].includes(failure?.response?.status);
        if (definite) setLocalMutations(previous => { const next = { ...previous }; delete next[id]; return next; });
        else {
          // One safe read, never an automatic PATCH/DELETE retry. A paged
          // absence cannot prove deletion; access loss cannot clear evidence.
          const read = await load();
          if (!current()) return false;
          const canonical = read?.find(row => row.id === String(id));
          if (text != null && canonical?.text === text.trim() && canonical.editedAt && canonical.editedAt !== intent.previousEditedAt) return true;
        }
        setMutationError(definite ? failure?.response?.data?.message || failure?.response?.data?.error || failure?.message || 'Could not update this comment.' : 'This change may already be saved. Check its status before trying again.');
      }
      return false;
    } finally { flight.current = false; if (current()) setBusy(false); }
  };
  const replyTo = (row) => {
    if (busy) return;
    setEdit(null); setReply({ id: row.id, text: '', separateDraft: true }); setMutationError('');
    input.current?.focus({ preventScroll: true });
  };
  const beginEdit = row => {
    if (busy) return;
    if (reply) setReply(false);
    setMutationError('');
    setEdit({ id: row.id, text: row.localMutation?.text ?? row.text, previousEditedAt: row.editedAt, visit: crypto.randomUUID() });
    input.current?.focus({ preventScroll: true });
  };
  const editTarget = edit && rows.find(row => row.id === edit.id);
  const canEdit = Boolean(editTarget) && (typeof editTarget.canManage === 'boolean' ? editTarget.canManage : !resource.native && Number(editTarget.userId) === Number(user?.id));
  const editBlocked = Boolean(edit && localMutations?.[edit.id]);
  // Resolve the excerpt from this visit's authorized rows. Persist only the
  // identity in the draft, never a cached copy of possibly withdrawn content.
  const replyTarget = reply && rows.find(row => row.id === String(reply.id));
  const fields = action.pending?.snapshot?.fields;
  const pendingParent = fields?.parentId || fields?.parentCommentId;
  const delivery = commentDeliveryState(action.pending, { canSend: !loaded || (pendingParent ? capabilities.canReply : capabilities.canComment) });
  // An unavailable parent forbids resubmission but does not prevent a receipt
  // read from reconciling an already committed reply to that exact parent.
  const disposition = delivery?.retry && loaded && pendingParent && !canReplyToComment(rows.find(row => row.id === String(pendingParent)))
    ? { ...delivery, retry: false, label: 'The original message is unavailable for replies. Your text is kept.' } : delivery;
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
  const includesParent = list => list.some(row => row.id === String(pendingRow?.parentId) || includesParent(row.replies || []));
  const orphanPending = pendingRow?.parentId && !includesParent(threads) ? pendingRow : null;
  const shown = new Set();
  const collect = list => { for (const row of list) { shown.add(row.id); collect(row.replies || []); } };
  collect(threads);
  // A visible child can outlive an unavailable parent. Keep the authorized
  // row identifiable without fabricating a root or changing its ancestry.
  const unavailableParentRows = rows.filter(row => !shown.has(row.id));
  const report = row => openReport({ subjectType: REPORT_SUBJECT_TYPES.COMMENT, subjectId: row.id,
    originArchitecture: packet?.content?.verseType ? 'verse' : 'main', verseType: packet?.content?.verseType || null,
    subaccountId: packet?.content?.subaccountId || null, userId: row.userId ?? null, username: row.username || null });
  const renderRow = row => {
    row = { ...row, localMutation: localMutations?.[row.id] };
    const props = row.pending ? {} : { busy, editing: edit?.id === row.id, onBeginEdit: beginEdit, onReply: capabilities.canReply && canReplyToComment(row) ? replyTo : undefined, onDelete: id => mutate(id) };
    // Use the final recipe renderer from the first paint. Unknown Verse
    // identity stays unprojected until acknowledgment; never borrow Main's.
    const content = resource.recipeKey === 'reader'
      ? <ReaderDiscussionEntry entry={row} reply={Boolean(row.parentId)} {...props} />
      : resource.recipeKey === 'showcase_wall'
        ? <ul className="sw-cmts"><ShowcaseDiscussionComment comment={row} isReply={Boolean(row.parentId)} canReply={!row.pending && !row.parentId && capabilities.canReply && canReplyToComment(row)} {...props} /></ul>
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
  const renderThread = (thread, depth = 0) => <div className={resource.recipeKey === 'reader' ? 'rd-thread' : 'main-comments-thread'} key={thread._key || thread.id}>
    {renderRow(thread)}<ReplyGroup loaded={thread.replies?.length || 0} total={thread.replyCount} resetKey={open}
      revealKey={revealedReplies[thread.id]}>
      {(thread.replies || []).map(row => <div className="main-comments-reply" style={depth >= 3 ? { marginLeft: 0 } : undefined} key={row._key || row.id}>{resource.native ? renderRow(row) : renderThread(row, depth + 1)}</div>)}
    </ReplyGroup>
  </div>;

  return <MobileBottomSheet open={open} onClose={dismiss} title={<><VerseName packet={packet} presentation={presentation} /> <span className="main-comments-title-suffix">{resource.recipeKey === 'reader' ? 'discussion board' : 'comments'}</span></>} labelledBy="main-comments-title"
    expandable expanded={expanded} onExpandedChange={setExpanded} resizeWithHandle
    className={`main-comments-sheet is-${resource.recipeKey || 'standard'}`} footer={<form className="main-comments-compose" onSubmit={event => { event.preventDefault(); void submit(); }}>
      {edit ? <div className="main-comments-replying"><div className="main-comments-reply-preview"><small>Editing your comment.</small></div><button type="button" onClick={() => { setEdit(null); setMutationError(''); }}>Cancel edit</button></div> : null}
      {reply ? <div className="main-comments-replying"><div className="main-comments-reply-preview">
        <small>{canReplyToComment(replyTarget) ? `Reply to ${replyTarget.author?.displayName || replyTarget.username || 'member'}` : 'Reply target unavailable in this view'}</small>
        {canReplyToComment(replyTarget) ? <blockquote>{replyTarget.text}</blockquote> : <span>The original message is unavailable for replies.</span>}
      </div><button type="button" onClick={() => setReply(false)}>Cancel reply</button></div> : null}
      {edit && !canEdit ? <small role="status">This comment is no longer available to edit.</small> : null}
      {editBlocked ? <p className="rora-comment-edit-notice" role="status">This edit may already be saved. <button type="button" disabled={busy || loading || readRetryBlocked} onClick={() => load()}>Check status</button></p> : null}
      {edit && edit.text.trim().length > 2000 ? <small role="status">Edits can contain up to 2000 characters. Your full text is kept.</small> : null}
      <div className="main-comments-input-row"><textarea ref={input} aria-label={edit ? 'Edit comment' : reply ? 'Write a reply' : resource.recipeKey === 'reader' ? 'Join the discussion' : 'Write a comment'} placeholder={reply ? 'Write a reply…' : resource.recipeKey === 'reader' ? 'Join the discussion…' : 'Write a comment…'}
        rows={1} value={composerText || ''} maxLength={edit ? 2000 : resource.limit} enterKeyHint="send" onChange={event => edit ? setEdit({ ...edit, text: event.target.value }) : reply ? setReply({ ...reply, text: event.target.value }) : setDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={event => { composing.current = false; compositionEnded.current = event.timeStamp; }}
        onKeyDown={event => { if (shouldSendComment(event, composing.current, compositionEnded.current)) { event.preventDefault(); void submit(); } }} />
        <button type="submit" aria-label={edit ? 'Update comment' : resource.recipeKey === 'reader' ? 'Send discussion entry' : 'Send comment'} disabled={busy || Boolean(action.pending) || !composerText?.trim() || composerText.trim().length > (edit ? 2000 : resource.limit) || !resource.reliable || (edit ? !canEdit || editBlocked : !(reply ? capabilities.canReply && canReplyToComment(replyTarget) : capabilities.canComment))}><Send size={18} /></button>
      </div>
    </form>}>
    <span className="rora-sr-only" role="status">{announcement}</span>
    {loading && !rows.length && !pendingRow ? <div className="main-comments-loading" role="status"><Loader2 className="main-action-spin" aria-hidden="true" /><span className="rora-sr-only">{resource.recipeKey === 'reader' ? 'Loading discussion' : 'Loading comments'}</span></div> : null}
    {error ? <div className={`main-comments-error${!rows.length && !pendingRow ? ' is-empty' : ''}`} role="alert"><p>{error}</p>{!readRetryBlocked ? <button type="button" disabled={loading} onClick={() => load(failedPage.current)}>Try again</button> : null}</div> : null}
    {mutationError ? <p role="alert">{mutationError}</p> : null}
    {Object.keys(localMutations || {}).length ? <div className="main-comment-mutation-status" role="status"><p>A previous change is still unconfirmed. Its original details are kept.</p><button type="button" disabled={busy || loading || readRetryBlocked} onClick={() => load()}>Check previous changes</button></div> : null}
    {loaded && !loading && !error && !rows.length && !pendingRow ? <div className="main-comments-empty"><p>{resource.recipeKey === 'reader' ? 'No discussion yet.' : 'No comments yet.'}</p></div> : null}
    <div className={`main-comments-threads ${resource.recipeKey === 'reader' ? 'rd-threads' : resource.recipeKey === 'showcase_wall' ? 'sw-threads' : ''}`}>
      {threads.map(thread => renderThread(thread))}
      {unavailableParentRows.length ? <div className="main-comments-unavailable-parent"><small>Replies whose original message is unavailable in this view</small>{unavailableParentRows.map(row => <div key={row._key || row.id}>{renderRow(row)}</div>)}</div> : null}
    </div>
    {orphanPending ? <div className="main-comments-pending-reply"><small>Saved reply</small>{renderRow(orphanPending)}</div> : null}
    {cursor ? <button type="button" disabled={loading} onClick={() => load(cursor)}>{loading ? <><Loader2 size={16} className="main-action-spin" aria-hidden="true" /><span className="rora-sr-only">Loading earlier entries</span></> : resource.recipeKey === 'reader' ? 'Load earlier discussion' : 'Load earlier comments'}</button> : null}
    {draftState.notice ? <p role="status">{draftState.notice}</p> : null}
    {replyState.notice ? <p role="status">{replyState.notice}</p> : null}
  </MobileBottomSheet>;
}
