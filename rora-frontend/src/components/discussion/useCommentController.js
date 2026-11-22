import { hasPostCounts } from '../../main/feed/postCounts.js';
import { commentCapabilities, commentMuteFailure, commentMuteNotice } from './commentCapabilities.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from '../../axios.jsx';
import useServiceReadRecovery from '../../platform/useServiceReadRecovery.js';
import { recoveryOwner, recoveryStore } from '../../platform/browserRecovery.js';
import { useDurableDraft } from '../../platform/useDurableDraft.js';

// 2.2.19n addendum (drafts per account): an emptied comment box keeps no draft on the device (it was kept as "").
const emptyCommentDraft = (value) => typeof value !== 'string' || value.trim() === '';
import { submissionHandle, useReliableAction } from '../../platform/useReliableAction.js';
import useUnreceiptedCommentAction from './useUnreceiptedCommentAction.js';
import useBackgroundRefresh from './useBackgroundRefresh.js';
import useHeldText from '../../platform/useHeldText.js';
import useHeldTextDoorbell from './useHeldTextDoorbell.js';
import { commentHeldTarget, commentHeldEditTarget, commentHeldItems, heldTextReceipt, readHeldOperation, heldTextDisposition } from '../../platform/heldText.js';
import { readCommentWindow } from './readCommentWindow.js';
import { commentDeliveryState } from '../../main/feed/commentDelivery.js';
import { commentReadFailure } from '../../main/feed/commentReadFailure.js';
import { nativeReplyCursor, nativeReplyPage, mergeNativeReplyPage } from '../../main/feed/nativeReplyPage.js';
import { acknowledgedComment, canReplyToComment, commentAncestors, commentSubtree, commentThreads, flattenComments, mergeComments, normalizeSheetComment } from '../../main/feed/commentModel.js';

const recoveryKey = row => row ? `${row.id}:${row.stopped ? 'stopped' : 'active'}` : null;
const mutationStorageType = value => Object.keys(value || {}).length ? 'mutation' : 'draft';

// One controller and journal for Main sheets and native recipe discussions.
// Callers key the owning component by account and canonical resource identity.
// Refinement list 02 (owner, 22 Nov 2026: an edit's save had "too much going on"; "just grey then white with the new
// text"): `quietEdits` closes the edit composer the moment Save is pressed; the comment shows its new text, greyed,
// while `savingIds` names it, and turns white with the text the server holds. An outcome in doubt (a network error,
// a 5xx) stays grey while it is settled (settleQuietIntent); one that cannot be settled puts the old text back with a
// 5 s toast (mutationError). Nothing is left behind as a banner: a journalled change found when the discussion opens
// is settled the same way, automatically.
export default function useCommentController({ resource, open, onClose, onCountChange, packet, accountId, mainSurface = false, backgroundRefresh = mainSurface, isVisible = () => true, quietEdits = false }) {
  const user = { id: accountId };
  const scope = `comment:${resource.key}`;
  const legacyScope = `comment:${resource.endpoint}`;
  // Preserve R7 generic drafts/attempts without changing their original operation body.
  const actionScope = !resource.native && recoveryStore.get(user?.id, `action:${legacyScope}`) ? legacyScope : scope;
  const [draft, setDraft, draftState] = useDurableDraft(scope, !resource.native ? recoveryStore.get(user?.id, `draft:${legacyScope}`) || '' : '', { accountId: user?.id, isEmpty: emptyCommentDraft });
  const [reply, setReply, replyState] = useDurableDraft(`${scope}:reply`, !resource.native ? recoveryStore.get(user?.id, `draft:${legacyScope}:reply`) : null, { accountId: user?.id });
  const [edit, setEdit] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [settlingIds, setSettlingIds] = useState({});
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
  const reliableAction = useReliableAction(actionScope, resource.actionKind || 'main_comment', resource.endpoint, user?.id, { bodyOperationId: resource.native });
  const unreceiptedAction = useUnreceiptedCommentAction(scope, resource, user?.id);
  // Keep old unkeyed Profile attempts read-only; never turn one into a new keyed send.
  const action = resource.unreceipted || unreceiptedAction.pending ? unreceiptedAction : reliableAction;
  const pendingRenderKey = useRef(action.pending?.id || crypto.randomUUID());
  const checked = useRef(null);
  const [rows, setRows] = useState([]);
  const rowsRef = useRef(rows); rowsRef.current = rows;
  const [replyReads, setReplyReads] = useState({});
  const replyRequests = useRef(new Map());
  const rootPageCount = useRef(1);
  const replyPageCounts = useRef(new Map());
  const refreshFlight = useRef(false);
  const windowRevision = useRef(0);
  const beforeRefresh = useRef(new Set());
  const cancelReplyReads = useCallback(() => {
    for (const controller of replyRequests.current.values()) controller.abort();
    replyRequests.current.clear();
  }, []);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [readRetryBlocked, setReadRetryBlocked] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [cursor, setCursor] = useState(null);
  const [capabilities, setCapabilities] = useState({ canComment: false, canReply: false });
  const [optimistic, setOptimistic] = useState(null);
  const [busy, setBusy] = useState(false);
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
  const counted = useRef(new Set());
  const currentOwner = useCallback(() => {
    const owns = recoveryOwner(user?.id);
    return () => owns() && mounted.current;
  }, [user?.id]);
  const resetWorkingMode = useCallback(() => {
    cancelReplyReads(); setReplyReads({});
    setEdit(null);
    if (composer.current.reply) setReply(false);
    setRevealedReplies({}); setMutationError('');
    // Unsent buffers are not the action/mutation journal. A dismissal cannot
    // undo a request or erase its exact original payload and operation ID.
  }, [setReply, cancelReplyReads]);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) { request.current += 1; setLoading(false); resetWorkingMode(); }
    wasOpen.current = open;
  }, [open, resetWorkingMode]);
  const dismiss = () => { request.current += 1; setLoading(false); resetWorkingMode(); onClose?.(); };
  useEffect(() => {
    if (!edit) return;
    const canonical = rows.find(row => row.id === edit.id);
    if (canonical?.editedAt && canonical.editedAt !== edit.previousEditedAt && canonical.text === edit.text.trim()) setEdit(null);
  }, [rows, edit]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current += 1; recoveryGeneration.current += 1; cancelReplyReads(); }; }, [cancelReplyReads]);
  useEffect(() => {
    // Each visit gets a bounded receipt lookup, including a stopped operation
    // that was unresolved on the previous visit. Closing retires old UI work.
    checked.current = null;
    recoveryGeneration.current += 1;
    setRecovering(false);
  }, [open]);

  const load = useCallback(async (nextCursor = null) => {
    windowRevision.current += 1;
    const current = currentOwner();
    const sequence = ++request.current;
    cancelReplyReads(); setReplyReads({});
    const started = revision.current;
    setLoading(true); setError(''); setReadRetryBlocked(false);
    try {
      let response, incoming, pageCursor = nextCursor;
      const visited = new Set();
      do {
        visited.add(pageCursor);
        response = await axios.get(resource.readEndpoint, { params: pageCursor ? { cursor: pageCursor } : undefined });
        if (!current() || sequence !== request.current) return;
        incoming = resource.readRows ? resource.readRows(response.data) : flattenComments(response.data, resource.native);
        pageCursor = response.data?.nextCursor || null;
        // Visibility filtering can leave an empty page with a continuation.
        // Bound one interaction; any further page stays explicitly loadable.
      } while (resource.native && !incoming.length && pageCursor && !visited.has(pageCursor) && visited.size < 20);
      rootPageCount.current = nextCursor ? rootPageCount.current + visited.size : visited.size;
      if (!nextCursor) replyPageCounts.current.clear();
      const newer = [...mutations.current.values()].filter(change => change.revision > started);
      const resolved = new Set();
      for (const [id, intent] of Object.entries(localMutationsRef.current)) {
        const row = incoming.find(item => item.id === id);
        if (!intent.keyed && !intent.operationScope && intent.kind === 'edit' && row?.text === intent.text && row.editedAt && row.editedAt !== intent.previousEditedAt) {
          resolved.add(id);
          mutations.current.set(id, { row, revision: ++revision.current });
        }
      }
      if (resolved.size) setLocalMutations(previous => Object.fromEntries(Object.entries(previous || {}).filter(([id]) => !resolved.has(id))));
      const deleted = new Set(newer.filter(change => change.deleted).map(change => change.id));
      setRows(previous => mergeComments(nextCursor ? previous : [], incoming.map(row => ({ ...row, _key: previous.find(old => old.id === row.id)?._key })), newer.filter(change => !change.deleted).map(change => change.row))
        .filter(row => !deleted.has(row.id) && !deleted.has(String(row.parentId || ''))));
      setCursor(response.data?.nextCursor || null);
      setCapabilities(commentCapabilities(resource, response.data));
      setLoaded(true);
      return incoming;
    } catch (failure) {
      if (!current() || sequence !== request.current) return;
      failedPage.current = nextCursor;
      const disposition = commentReadFailure(failure, resource.recipeKey);
      setReadRetryBlocked(!disposition.canRetry);
      setError(disposition.message);
      if (disposition.unavailable) { setRows([]); setCursor(null); setCapabilities({ canComment: false, canReply: false }); }
    } finally { if (current() && sequence === request.current) setLoading(false); }
  }, [currentOwner, resource, setLocalMutations, cancelReplyReads]);

  const loadReplies = async parentId => {
    const parent = String(parentId);
    const root = rowsRef.current.find(row => row.id === parent && !row.parentId);
    const next = nativeReplyCursor(root);
    if (!resource.native || !composer.current.open || loading || readRetryBlocked || !next
      || !/^[1-9]\d*$/.test(parent) || replyReads[parent]?.blocked || replyRequests.current.has(parent)) return;
    const owns = currentOwner(), generation = request.current, started = revision.current;
    windowRevision.current += 1;
    const controller = new AbortController();
    replyRequests.current.set(parent, controller);
    const current = () => owns() && composer.current.open && request.current === generation
      && replyRequests.current.get(parent) === controller && !controller.signal.aborted
      && rowsRef.current.some(row => row.id === parent && !row.parentId);
    setReplyReads(previous => ({ ...previous, [parent]: { loading: true } }));
    try {
      // One bounded page per explicit interaction, including an empty filtered
      // page. Root pagination, write endpoints and journals are independent.
      const response = await axios.get(`${resource.readEndpoint}/${encodeURIComponent(parent)}/replies`, {
        params: { limit: 20, cursor: next }, signal: controller.signal,
      });
      if (!current()) return;
      const page = nativeReplyPage(response.data, parent, next);
      if (page.replies.some(row => rowsRef.current.some(old => old.id === row.id && String(old.parentId) !== parent))) {
        throw new Error('Replies could not be matched to this comment. Try again.');
      }
      replyPageCounts.current.set(parent, (replyPageCounts.current.get(parent) || 0) + 1);
      const resolved = new Set();
      for (const [id, intent] of Object.entries(localMutationsRef.current)) {
        const row = page.replies.find(item => item.id === id);
        if (!intent.keyed && !intent.operationScope && intent.kind === 'edit' && row?.text === intent.text && row.editedAt && row.editedAt !== intent.previousEditedAt) {
          resolved.add(id); mutations.current.set(id, { row, revision: ++revision.current });
        }
      }
      if (resolved.size) setLocalMutations(previous => Object.fromEntries(Object.entries(previous || {}).filter(([id]) => !resolved.has(id))));
      const newer = [...mutations.current.values()].filter(change => change.revision > started);
      setRows(previous => mergeNativeReplyPage(previous, parent, page, newer));
      setReplyReads(previous => ({ ...previous, [parent]: {} }));
    } catch (failure) {
      if (!current()) return;
      const disposition = commentReadFailure(failure, resource.recipeKey);
      setReplyReads(previous => ({ ...previous, [parent]: { error: disposition.message, blocked: !disposition.canRetry } }));
      if ([401, 403, 404].includes(Number(failure?.response?.status))) {
        // A reply cursor cannot retain authority after the work/root is denied.
        // Withdraw cached discussion, but keep all dispatched operation evidence.
        cancelReplyReads(); setRows([]); setCursor(null);
        setCapabilities({ canComment: false, canReply: false });
        setReadRetryBlocked(true); setError(disposition.message);
      }
    } finally {
      if (replyRequests.current.get(parent) === controller) replyRequests.current.delete(parent);
    }
  };
  useServiceReadRecovery(resource.readEndpoint, () => loaded && mainSurface ? refresh() : load(failedPage.current), open);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => { if (open) void loadRef.current(); }, [open]);

  const refresh = async ({ allowBusy = false, quiet = false } = {}) => {
    if (!open || !loaded || loading || busy && !allowBusy || readRetryBlocked || refreshFlight.current || replyRequests.current.size) return;
    // A refresh must not disturb a text selection. An open composer itself is
    // safe: drafts, focus, disclosure state and pending actions are independent.
    if (window.getSelection()?.toString()) return;
    const owns = currentOwner(), generation = request.current, started = revision.current, windowVersion = windowRevision.current;
    const current = () => owns() && composer.current.open && generation === request.current && windowVersion === windowRevision.current && (!quiet || document.visibilityState !== 'hidden' && isVisible());
    refreshFlight.current = true;
    try {
      const result = await readCommentWindow({ resource, get: (...args) => axios.get(...args),
        rootPages: rootPageCount.current, replyPages: new Map(replyPageCounts.current), current });
      if (!result || !current()) return;
      const newer = [...mutations.current.values()].filter(change => change.revision > started);
      const deleted = new Set(newer.filter(change => change.deleted).map(change => change.id));
      for (const capture of beforeRefresh.current) capture();
      setRows(previous => mergeComments(result.rows.map(row => ({ ...row, _key: previous.find(old => old.id === row.id)?._key })), newer.filter(change => !change.deleted).map(change => change.row))
        .filter(row => !deleted.has(row.id) && !deleted.has(String(row.parentId || ''))));
      setCursor(result.cursor);
      setCapabilities(commentCapabilities(resource, result));
      const resolved = Object.entries(localMutationsRef.current).filter(([id, intent]) => {
        const row = result.rows.find(item => item.id === id);
        return !intent.keyed && !intent.operationScope && intent.kind === 'edit' && row?.text === intent.text && row.editedAt && row.editedAt !== intent.previousEditedAt;
      }).map(([id]) => id);
      if (resolved.length) setLocalMutations(previous => Object.fromEntries(Object.entries(previous || {}).filter(([id]) => !resolved.includes(id))));
      setError('');
      return result.rows;
    } catch (failure) {
      if (!current()) return;
      const disposition = commentReadFailure(failure, resource.recipeKey);
      if (!quiet || disposition.unavailable) { setError(disposition.message); setReadRetryBlocked(!disposition.canRetry); }
      if (disposition.unavailable) { setRows([]); setCursor(null); setCapabilities({ canComment: false, canReply: false }); }
    } finally { refreshFlight.current = false; }
  };
  useBackgroundRefresh(() => isVisible() ? refresh({ quiet: true }) : undefined, open && backgroundRefresh);
  const heldTarget = commentHeldTarget(resource);
  // Refinement list 03 part 3: held.text.changed rings this held list; its reread falls back to 60 s while the
  // doorbell is live and stays at 30 s while it is not (components/discussion/heldTextReadOptions.js).
  const heldEnabled = open && loaded && !readRetryBlocked && capabilities.commentAccess !== 'counts_only';
  const heldDoorbell = useHeldTextDoorbell(heldEnabled);
  const heldText = useHeldText(accountId, heldTarget, heldEnabled, refresh, 'comments',
    { query: { surface: heldTarget?.surface }, read: commentHeldItems }, heldDoorbell.read);
  heldDoorbell.ref.current = heldText;

  const acknowledge = (data, recovered = false, status) => {
    if (!mounted.current || !recoveryOwner(user?.id)()) return;
    const pending = action.saved();
    const fields = pending?.snapshot?.fields || {};
    const held = heldTextReceipt({ data, status }, heldTarget, { recovered, text: fields.body || fields.text || '' });
    if (held) {
      heldText.accept(held);
      if (!action.clear()) throw new Error('Could not save the review receipt locally. Your text is kept.');
      if (!composer.current.edit && String(composer.current.draft || '').trim() === held.text.trim()
        && String(composer.current.reply?.id || '') === String(fields.parentId || fields.parentCommentId || '')) {
        if (!composer.current.reply) setDraft('');
        setReply(false);
      }
      if (!resource.native && fields.text && recoveryStore.get(user?.id, `draft:${legacyScope}`) === fields.text) recoveryStore.put(user?.id, `draft:${legacyScope}`, '');
      setOptimistic(null); setDeliveryError(''); setAnnouncement('Your comment is waiting for review.');
      return;
    }
    const created = resource.acknowledge ? resource.acknowledge(data, fields, { accountId: user?.id }) : acknowledgedComment(data, resource, fields, recovered);
    const row = { ...created, _key: pendingRenderKey.current };
    mutations.current.set(row.id, { revision: ++revision.current, row });
    setRows(previous => mergeComments(previous, [row]));
    if (row.parentId && composer.current.open && composer.current.reply?.id === row.parentId) setRevealedReplies(previous => ({ ...previous, ...Object.fromEntries([...commentAncestors(rows, row.parentId)].map(id => [id, row.id])) }));
    if ((!row.parentId || resource.countReplies) && !counted.current.has(row.id)) { counted.current.add(row.id); onCountChange?.(packet, recovered ? 0 : 1, data); }
    else if (hasPostCounts(data)) onCountChange?.(packet, 0, data);
    // The composer is one text/parent pair. A later draft under the same root
    // must retain its reply target when an earlier operation is acknowledged.
    if (!composer.current.edit && String(composer.current.draft || '').trim() === String(fields.body || fields.text || optimistic?.text || '').trim()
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
            if (result?.data && live() && savedRef.current()?.id === pending.id) { acknowledgeRef.current(result.data, true, result.status); return; }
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
      if (!canEdit || action.pending || flight.current || (localMutationsRef.current[edit.id] && !localMutationsRef.current[edit.id].notWritten)
        || !edit.text.trim() || edit.text.trim().length > 2000 || !currentOwner()()) return;
      const submitted = edit;
      if (mainSurface || quietEdits) setEdit(null);
      const outcome = await mutate(submitted.id, submitted.text);
      if (outcome) {
        if (composer.current.edit?.visit === submitted.visit && composer.current.edit.text.trim() === submitted.text.trim()) setEdit(null);
        setAnnouncement(outcome === 'held-unconfirmed' ? 'Delivery could not be confirmed. Check the discussion before sending again.' : outcome === 'held' ? 'Your edit is waiting for review. The current comment is unchanged.' : 'Comment updated.');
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
      const response = await action.submit(resource.createBody && action === reliableAction ? resource.createBody(text, reply?.id) : { text, ...(reply?.id ? { [resource.native ? 'parentId' : 'parentCommentId']: reply.id } : {}) });
      if (current()) acknowledge(response.data, response.reconciled === true, response.status);
    } catch (failure) {
      if (current()) {
        const muted = commentMuteFailure(failure);
        if (muted) {
          setCapabilities(muted);
          setDeliveryError(`${commentMuteNotice(muted.mutedUntil)} Your draft is kept.`);
        }
        if (action.saved()) setOptimistic(null); else setDeliveryError('This device could not save the submission. Your draft is kept.');
      }
    } finally { flight.current = false; if (current()) setBusy(false); }
  };

  const checkNativeEdit = async (intent, current = currentOwner()) => {
    // A late status read for a refused edit cannot retire or overwrite a
    // deliberately revised edit that now owns this comment's recovery slot.
    const ownsIntent = () => current() && localMutationsRef.current[intent.id]?.operationId === intent.operationId;
    let item;
    try {
      item = await readHeldOperation(axios, { scope: intent.operationScope, id: intent.operationId }, commentHeldEditTarget(heldTarget, intent.id));
      if (!ownsIntent()) return false;
      if (item.state === 'held') {
        heldText.accept(item);
        setLocalMutations(previous => { if (previous[intent.id]?.operationId !== intent.operationId) return previous; const next = { ...previous }; delete next[intent.id]; return next; });
        setAnnouncement(item.deliveryUnconfirmed ? 'Delivery could not be confirmed. Check the discussion before sending again.' : 'Your edit is waiting for review.');
        return item.deliveryUnconfirmed ? 'held-unconfirmed' : 'held';
      }
    } catch { /* No held record is not proof that a normal edit did not commit. */ }
    if (!ownsIntent()) return false;
    await refresh({ allowBusy: true });
    if (!ownsIntent()) return false;
    if (heldTextDisposition(item) === 'sent') {
      setLocalMutations(previous => { if (previous[intent.id]?.operationId !== intent.operationId) return previous; const next = { ...previous }; delete next[intent.id]; return next; });
      setAnnouncement('The edit was processed. The discussion has been checked for its current content.');
    } else {
      // Retain the original text. Checking a fenced refusal cannot replay it;
      // unknown legacy or in-doubt decisions remain explicitly unconfirmed.
      setLocalMutations(previous => previous[intent.id]?.operationId !== intent.operationId ? previous : ({ ...previous, [intent.id]: { ...intent, failed: true, notWritten: heldTextDisposition(item) === 'unsent',
        message: heldTextDisposition(item) === 'unsent' ? "This edit wasn't saved. Your text is kept." : 'This edit could not be confirmed. Your text is kept. Check the discussion before editing again.' } }));
    }
    return false;
  };

  // quietEdits: settle an edit or delete whose outcome is in doubt, without a banner. A held edit is accepted as held;
  // otherwise the discussion is read again (once more after a short wait if that read could not run), and the row
  // shows what the server holds. The journal entry is always retired: a change that cannot be confirmed ends in the
  // old text and a toast. Never a PATCH/DELETE retry.
  const settleQuietIntent = async (intent, current = currentOwner()) => {
    const owns = () => current() && localMutationsRef.current[intent.id]?.operationId === intent.operationId;
    const drop = () => setLocalMutations(previous => {
      if (previous?.[intent.id]?.operationId !== intent.operationId) return previous;
      const next = { ...previous }; delete next[intent.id]; return next;
    });
    let item = null;
    if (intent.kind === 'edit' && intent.operationScope) {
      try {
        item = await readHeldOperation(axios, { scope: intent.operationScope, id: intent.operationId }, commentHeldEditTarget(heldTarget, intent.id));
        if (!owns()) return false;
        if (item.state === 'held') {
          heldText.accept(item); drop();
          setAnnouncement(item.deliveryUnconfirmed ? 'Delivery could not be confirmed. Check the discussion before sending again.' : 'Your edit is waiting for review.');
          return item.deliveryUnconfirmed ? 'held-unconfirmed' : 'held';
        }
      } catch { /* No held record proves nothing either way: the discussion's own read decides. */ }
    }
    if (!owns()) return false;
    let read = await refresh({ allowBusy: true });
    if (read === undefined && owns()) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      if (owns()) read = await refresh({ allowBusy: true });
    }
    if (!owns()) return false;
    const row = Array.isArray(read) ? read.find(entry => entry.id === String(intent.id)) : null;
    drop();
    if (intent.kind === 'delete') {
      if (Array.isArray(read) && !row) return true;
      setMutationError('Could not delete this comment.');
      return false;
    }
    if (heldTextDisposition(item) === 'sent' || (row && row.text === intent.text && row.editedAt && row.editedAt !== intent.previousEditedAt)) {
      setAnnouncement('Comment updated.');
      return true;
    }
    setMutationError('Could not update this comment.');
    return false;
  };
  const settledOnOpen = useRef(new Set());
  useEffect(() => {
    if (!quietEdits || !open || !loaded || loading) return;
    const pending = Object.values(localMutationsRef.current || {}).filter(intent => intent?.operationId
      && (intent.kind === 'delete' || (intent.kind === 'edit' && intent.operationScope))
      && String(intent.id) !== String(savingId) && !settledOnOpen.current.has(intent.operationId));
    if (!pending.length) return;
    for (const intent of pending) settledOnOpen.current.add(intent.operationId);
    const current = currentOwner();
    void (async () => {
      for (const intent of pending) {
        if (!current()) return;
        setSettlingIds(previous => ({ ...previous, [intent.id]: true }));
        try { await settleQuietIntent(intent, current); }
        finally { setSettlingIds(previous => { const next = { ...previous }; delete next[intent.id]; return next; }); }
      }
    })();
  }, [quietEdits, open, loaded, loading, localMutations]); // eslint-disable-line react-hooks/exhaustive-deps

  const mutate = async (id, text, retryIntent = null) => {
    if (text != null && (capabilities.muted || resource.native && !mainSurface && !capabilities.canComment)) return false;
    if (flight.current || (localMutationsRef.current[String(id)] && !localMutationsRef.current[String(id)].notWritten && !retryIntent) || text != null && (!text.trim() || text.trim().length > 2000)) return false;
    const current = currentOwner();
    if (!current()) return false;
    flight.current = true; setBusy(true); setMutationError('');
    if (text != null) setSavingId(String(id));
    const original = rows.find(row => row.id === String(id));
    const endpoint = `${resource.readEndpoint}/${encodeURIComponent(id)}`;
    const keyed = text != null && !resource.native;
    const editAction = keyed ? submissionHandle(user?.id, `${scope}:edit:${id}`, resource.editKind || 'main_comment_edit', endpoint, { method: 'patch' }) : null;
    const intent = retryIntent || { ...(text != null && resource.native ? { operationScope: `route:${heldTarget.surface} PATCH /:id/${heldTarget.surface === 'reader_comment' ? 'reader' : 'showcase'}/works/:workId/discussion/:commentId` } : {}), kind: text == null ? 'delete' : 'edit', id: String(id), operationId: crypto.randomUUID(), parentId: original?.parentId || null, text: text?.trim() ?? null, previousEditedAt: original?.editedAt || null };
    let attempted = false;
    try {
      if (keyed) {
        if (retryIntent?.keyed && !editAction.get()) throw new Error("The original edit journal is unavailable. Do not create a new operation.");
        if (!editAction.get()) await editAction.prepare(resource.editBody ? resource.editBody(text.trim()) : { text: text.trim() });
        intent.keyed = true; intent.operationId = editAction.get().id;
      }
      setLocalMutations(previous => ({ ...previous, [id]: { ...intent, failed: false } }));
      if (!await recoveryStore.flush() || !current() || JSON.stringify(recoveryStore.get(user?.id, `draft:${scope}:mutations`)?.[id]) !== JSON.stringify({ ...intent, failed: false })) throw new Error('This device could not save the edit. Your text is kept.');
      attempted = true;
      const response = keyed ? await editAction.send() : text == null ? await axios.delete(endpoint) : await axios.patch(endpoint, resource.editBody ? resource.editBody(text.trim()) : { text: text.trim() }, { headers: { 'Idempotency-Key': intent.operationId } });
      if (!current()) return false;
      const held = text == null ? null : heldTextReceipt(response, commentHeldEditTarget(heldTarget, id), { recovered: response.reconciled === true, text: intent.text, kind: 'edit' });
      if (held) {
        heldText.accept(held);
        if (keyed && !editAction.clear()) throw new Error('Could not save the review receipt locally');
        setLocalMutations(previous => { const next = { ...previous }; delete next[id]; return next; });
        setAnnouncement('Your edit is waiting for review. The current comment is unchanged.');
        return held.deliveryUnconfirmed ? 'held-unconfirmed' : 'held';
      }
      if (text == null) {
        if (response.data?.deleted !== true || String(response.data?.commentId) !== String(id)) throw new Error('The deletion could not be confirmed. Refresh to check it.');
        const removed = commentSubtree(rows, id);
        for (const removedId of removed) mutations.current.set(removedId, { id: removedId, deleted: true, revision: ++revision.current });
        const wasRoot = rows.some(row => row.id === String(id) && !row.parentId);
        setRows(previous => previous.filter(row => !removed.has(row.id)));
        if (resource.countReplies) onCountChange?.(packet, -removed.size, response.data);
        else if (wasRoot) onCountChange?.(packet, -1, response.data);
        else if (hasPostCounts(response.data)) onCountChange?.(packet, 0, response.data);
        setReply(previous => removed.has(String(previous?.id || '')) ? false : previous);
      } else {
        const row = (resource.normalize || normalizeSheetComment)(response.data?.comment || response.data?.interaction);
        if (!row || row.id !== String(id) || row.text !== text.trim() || !row.editedAt) throw new Error('The edited comment could not be confirmed. Refresh to check it.');
        mutations.current.set(row.id, { row, revision: ++revision.current });
        setRows(previous => mergeComments(previous, [row]));
        if (hasPostCounts(response.data)) onCountChange?.(packet, 0, response.data);
      }
      if (keyed && !editAction.clear()) throw new Error("Could not save the receipt locally");
      setLocalMutations(previous => { const next = { ...previous }; delete next[id]; return next; });
      return true;
    } catch (failure) {
      if (current()) {
        const muted = commentMuteFailure(failure);
        if (muted) setCapabilities(muted);
        if (keyed) {
          const saved = editAction.get();
          setLocalMutations(previous => ({ ...previous, [id]: { ...intent, failed: true, state: saved?.state, failureStatus: saved?.failureStatus, failureCode: saved?.failureCode, attempts: saved?.attempts, message: "Could not confirm this edit. Your change is kept." } }));
          return false;
        }
        // Refinement list 02 (owner, 22 Nov 2026): a native edit the server answered with a refusal was not written
        // (a held edit answers 202, never 4xx): it ends as any definite failure does, the old text and a 5 s toast.
        // 409 stays in doubt here (an operation key the server already holds).
        const refused = Boolean(failure?.response) && [400, 401, 403, 404, 413, 422, 429].includes(failure.response.status);
        // In doubt on a quiet surface: the row stays grey while it is settled (settleQuietIntent).
        if (quietEdits && attempted && !refused && (intent.operationScope || text == null)) return await settleQuietIntent(intent, current);
        if (intent.operationScope && attempted && !refused) {
          // A held native edit has exact read-only recovery, but no normal
          // write receipt. Never replay it or equate later text with this ID.
          return checkNativeEdit(intent, current);
        }
        const definite = !attempted || refused || [409].includes(failure?.response?.status) && !intent.operationScope;
        if (definite && (text == null || !mainSurface)) {
          setLocalMutations(previous => { const next = { ...previous }; delete next[id]; return next; });
          setMutationError(text == null ? 'Could not delete this comment.' : failure?.response?.data?.message || 'Could not update this comment.');
        } else if (definite) setLocalMutations(previous => ({ ...previous, [id]: { ...intent, failed: true,
          message: failure?.response?.data?.message || 'Could not update this comment. Your change is kept.' } }));
        else {
          // One safe read, never an automatic PATCH/DELETE retry. A paged
          // absence cannot prove deletion; access loss cannot clear evidence.
          const read = mainSurface ? await refresh({ allowBusy: true }) : await load();
          if (!current()) return false;
          const canonical = read?.find(row => row.id === String(id));
          if (text != null && canonical?.text === text.trim() && canonical.editedAt && canonical.editedAt !== intent.previousEditedAt) return true;
        }
        if (!definite) {
          if (mainSurface) setLocalMutations(previous => ({ ...previous, [id]: { ...intent, failed: true,
            message: 'This change may already be saved. Retry checks its status.' } }));
          else setMutationError('This change may already be saved. Check its status before trying again.');
        }
      }
      return false;
    } finally { flight.current = false; if (current()) { setBusy(false); setSavingId(null); } }
  };
  const replyTo = (row) => {
    if (busy || !capabilities.canReply) return;
    setEdit(null); setReply({ id: row.id, text: '', separateDraft: true }); setMutationError('');
    input.current?.focus({ preventScroll: true });
  };
  const beginEdit = row => {
    if (busy || capabilities.muted) return;
    if (reply) setReply(false);
    setMutationError('');
    setEdit({ id: row.id, text: row.localMutation?.text ?? row.text, previousEditedAt: row.editedAt, visit: crypto.randomUUID() });
    input.current?.focus({ preventScroll: true });
  };
  const editTarget = edit && rows.find(row => row.id === edit.id);
  const canEdit = !capabilities.muted && Boolean(editTarget) && (!resource.native || mainSurface || capabilities.canComment) && (typeof editTarget.canManage === 'boolean' ? editTarget.canManage : !resource.native && Number(editTarget.userId) === Number(user?.id));
  const editBlocked = Boolean(edit && localMutations?.[edit.id] && !localMutations[edit.id].notWritten);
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
      if (result?.data && current()) acknowledge(result.data, result.reconciled === true, result.status);
    } catch (failure) {
      const muted = commentMuteFailure(failure);
      if (current() && muted) setCapabilities(muted);
      // The durable journal supplies the safe retry disposition.
    }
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
  const pendingRow = fields?.body || fields?.text || optimistic?.text ? {
    id: pendingRenderKey.current, _key: pendingRenderKey.current, text: fields?.body || fields?.text || optimistic.text,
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

  return {
    retryMutation: id => { const intent = localMutationsRef.current[id]; return intent?.operationScope ? checkNativeEdit(intent) : intent?.keyed ? mutate(id, intent.text, intent) : refresh(); },
    action, heldText, draftState, replyState, localMutations, edit, setEdit, reply, setReply, draft, setDraft,
    composerText, input, busy, loading, loaded, error, readRetryBlocked, mutationError, setMutationError,
    announcement, capabilities, revealedReplies, editBlocked, canEdit, replyTarget, savingId,
    savingIds: { ...settlingIds, ...(savingId ? { [savingId]: true } : {}) },
    pendingRow, deliveryPending, disposition, deliveryError, orphanPending, unavailableParentRows,
    rows, threads, cursor, failedPage, load, refresh, beforeRefresh, replyReads, loadReplies, submit, mutate, replyTo, beginEdit, retry, cancel, dismiss, resetWorkingMode,
  };
}
