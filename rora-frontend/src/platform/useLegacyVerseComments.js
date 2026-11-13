import { withVersePostCounts } from "../verses/versePostCountClient.js";
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from '../axios.jsx';
import { AuthContext } from '../authContext.js';
import { nativeSessionBoundary as boundary } from './sessionBoundary.js';
import { useDurableDraft } from './useDurableDraft.js';
import useHeldText from './useHeldText.js';
import { legacyCommentItems, legacyCommentReceipt, legacyCommentScope } from './legacyVerseComments.js';
import { textScreeningOutcome } from './textScreeningOutcome.js';

const EMPTY = { text: '', replyTo: null, editing: null };
const list = data => Array.isArray(data?.comments) ? data.comments : Array.isArray(data?.items) ? data.items : [];
const urlFor = (template, postId) => String(template).replace(':postId', encodeURIComponent(postId));
const initial = key => ({ key, rows: [], loading: false, sending: false, pending: null, mutatingId: null, error: '', actionError: '' });

// The legacy routes have no normal-write recovery receipt. Never replay them
// automatically or infer delivery from a held-list absence or matching text.
export default function useLegacyVerseComments({ postId, verseType, verseId = null, enabled = true,
  getComments = '/verses/posts/:postId/comments', addComment = '/verses/posts/:postId/comments', onAdded, onEdited, onReplySent }) {
  const account = useContext(AuthContext)?.user?.id;
  const scope = legacyCommentScope({ postId, verseType, verseId });
  const scopeKey = JSON.stringify(scope);
  const [generation, setGeneration] = useState(boundary.capture());
  const key = JSON.stringify([account, scope, enabled, getComments, addComment, generation]);
  const [state, setState] = useState(() => initial(key));
  const [draft, setDraft, storage] = useDurableDraft(scope ? `legacy-comments:${scopeKey}` : null, EMPTY, { accountId: account });
  const latest = useRef(null);
  latest.current = { key, draft, onAdded, onEdited, onReplySent };
  const mounted = useRef(true), read = useRef(0), flight = useRef(null);
  const capture = useCallback(() => {
    const version = boundary.capture();
    return () => mounted.current && latest.current.key === key && enabled && Boolean(scopeKey !== 'null')
      && account != null && String(boundary.account()) === String(account) && boundary.current(version);
  }, [key, enabled, scopeKey, account]);
  const update = useCallback(patch => {
    if (!capture()()) return;
    setState(old => ({ ...(old.key === key ? old : initial(key)), ...patch }));
  }, [key, capture]);
  const refresh = useCallback(async () => {
    const current = capture(), sequence = ++read.current;
    if (!current() || !getComments.includes(':postId')) return;
    update({ loading: true, error: '' });
    try {
      const response = await axios.get(urlFor(getComments, postId), { params: { verseType, verseId, limit: 200 } });
      if (current() && sequence === read.current) update({ rows: list(response.data) });
    } catch (error) {
      if (current() && sequence === read.current) update({ error: 'Could not load comments. Try again.',
        ...([401, 403].includes(error?.response?.status) ? { rows: [] } : {}) });
    } finally {
      if (current() && sequence === read.current) update({ loading: false });
    }
  }, [capture, getComments, postId, update, verseId, verseType]);
  useEffect(() => {
    mounted.current = true;
    const release = boundary.onReset(() => { read.current++; flight.current = null; setGeneration(boundary.capture()); });
    // This is a request counter, not a DOM node; retirement must advance it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { mounted.current = false; read.current++; flight.current = null; release(); };
  }, []);
  useEffect(() => { setState(initial(key)); void refresh(); }, [key, refresh]);
  const held = useHeldText(account, scope, enabled, refresh, 'comments', { query: { surface: 'verse_comment' }, read: legacyCommentItems });
  const field = name => next => setDraft(old => ({ ...old, [name]: typeof next === 'function' ? next(old[name]) : next }));
  const submit = async (commentId = null) => {
    const current = capture(), snapshot = latest.current.draft, editing = commentId != null;
    const text = String(editing ? snapshot.editing?.text || '' : snapshot.text).trim();
    if (!current() || flight.current?.key === key || !text || !addComment.includes(':postId')
      || (editing && String(snapshot.editing?.id) !== String(commentId)) || (state.key === key && state.mutatingId)) return;
    const run = { key }; flight.current = run;
    const parentId = editing ? null : snapshot.replyTo?.id ?? null;
    // 2.2.17 item 3: the comment being sent, so a sheet can show it at once.
    update(editing ? { mutatingId: commentId, actionError: '' } : { sending: true, actionError: '', pending: { text, parentId } });
    try {
      if (!await storage.persist(snapshot) || !current()) return;
      let item;
      const response = await withVersePostCounts(postId, 'commentCount', async () => {
        const response = editing
          ? await axios.patch(`/verses/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, { text }, { params: { verseType, verseId } })
          : await axios.post(urlFor(addComment, postId), { verseType, verseId, text, parent_comment_id: parentId });
        item = legacyCommentReceipt(response, scope, { text, commentId, parentId });
        return response;
      }, !editing && parentId == null ? 1 : 0);
      if (!current()) return;
      if (item) held.accept(item);
      // Only the submitted draft is acknowledged; typing/reply changes during
      // the flight and another post/account's drafts remain untouched.
      setDraft(old => editing
        ? (old.editing?.id === snapshot.editing.id && old.editing?.text === snapshot.editing.text ? { ...old, editing: null } : old)
        : (old.text === snapshot.text && String(old.replyTo?.id ?? '') === String(parentId ?? '') ? { ...old, text: '', replyTo: null } : old));
      if (!item) {
        // Same tick as onAdded, so the sent comment replaces its pending copy.
        if (!editing) update({ pending: null });
        if (!editing && parentId == null) latest.current.onAdded?.(response.data);
        if (editing) latest.current.onEdited?.(commentId, text, response.data);
        if (!editing && parentId != null) latest.current.onReplySent?.(parentId);
        await refresh();
      }
    } catch (error) {
      if (current()) {
        const outcome = textScreeningOutcome(error);
        // Axios owns the fixed refusal notice and its guidelines link. Keep
        // this local status separate from load errors so edits stay visible.
        update({ actionError: outcome?.message || 'Delivery could not be confirmed. Your draft is kept. Check comments and review status before sending again.' });
      }
    } finally {
      if (flight.current === run) flight.current = null;
      if (current()) update(editing ? { mutatingId: null } : { sending: false, pending: null });
    }
  };
  const visible = state.key === key && capture()();
  const ownDraft = account != null && String(boundary.account()) === String(account) ? draft : EMPTY;
  return { ...(visible ? state : initial(key)), text: ownDraft.text, replyTo: ownDraft.replyTo, editing: ownDraft.editing,
    setText: field('text'), setReplyTo: field('replyTo'), setEditing: field('editing'),
    setRows: next => { if (capture()()) setState(old => ({ ...old, rows: typeof next === 'function' ? next(old.rows) : next })); },
    setError: error => update({ actionError: error }), setMutatingId: mutatingId => update({ mutatingId }),
    send: () => submit(), editComment: submit, held, refresh, capture, draftNotice: storage.notice };
}
