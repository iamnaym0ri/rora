import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CommentsBody, CommentsComposer } from '../../feed/MainCommentsSheet.jsx';
import { commentResource } from '../../feed/commentModel.js';
import useCommentController from '../../../components/discussion/useCommentController.js';
import MessageRow from '../../../components/threadActions/MessageRow.jsx';
import ProtectedAvatar from '../../../components/media/ProtectedAvatar.jsx';
import { useDurableDraft } from '../../../platform/useDurableDraft.js';
import { recoveryOwner, recoveryStore } from '../../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
import { lookIntoWorkCoordinate } from '../lib/lookIntoWorkPreview.js';
import { flattenWorkDiscussion } from '../lib/lookIntoCommunication.js';
import { formatMessageTime } from '../lib/cursorUtils.js';
import LookIntoWorkPreview from './LookIntoWorkPreview.jsx';
import { useUserModeration } from '../../moderation/userModerationContext.js';
import { REPORT_SUBJECT_TYPES } from '../../moderation/reportCatalog.js';

// The Main entry owns presentation only. The native work route, journal and
// composer are the same ones used by Joined Feed and the standalone recipe.
export default function LookIntoWorkDiscussion({ target, accountId, ...props }) {
  const coordinate = lookIntoWorkCoordinate(target);
  const [generation, setGeneration] = useState(() => nativeSessionBoundary.capture());
  useEffect(() => nativeSessionBoundary.onReset(() => setGeneration(null)), []);
  if (!coordinate || !accountId || generation == null || !nativeSessionBoundary.current(generation)) {
    return <div className="main-comments-error is-empty" role="alert">This discussion is unavailable.</div>;
  }
  return <WorkDiscussion key={`${accountId}:${coordinate.path}`} target={target} accountId={accountId} {...props} />;
}

function DiscussionRow({ row, handlers, isPhone, target }) {
  const [confirm, setConfirm] = useState(false);
  const { openReport } = useUserModeration();
  const name = row.author?.displayName || (row.pending ? 'Sending comment' : 'Former member');
  const avatar = typeof row.author?.avatar === 'string' ? row.author.avatar : row.author?.avatar?.src;
  return <MessageRow as="article" className={`main-native-message${row.parentId ? ' is-discussion-reply' : ''}${row.pending ? ' is-pending' : ''}`}
    rowAttrs={{ 'data-message-id': row.pending ? undefined : row.id }} selectable={isPhone} replySwipe={isPhone ? 'left' : 'right'}
    canReply={!row.parentId && Boolean(handlers.onReply)} canEdit={row.canManage === true && !handlers.editing && Boolean(handlers.onBeginEdit)}
    canDelete={row.canManage === true && Boolean(handlers.onDelete) && !row.localMutation}
    messageText={row.text} busy={handlers.busy} confirmingDelete={confirm} deleteLabel="Delete comment"
    reportSubject={row.canManage || row.pending ? null : { subjectType: REPORT_SUBJECT_TYPES.VERSE_CHAT_MESSAGE,
      subjectId: row.id, originArchitecture: 'verse', verseType: target.verseKey || null, displayName: name }} onReport={openReport}
    onReply={() => handlers.onReply?.(row)} onEdit={() => { setConfirm(false); handlers.onBeginEdit?.(row); }}
    onRequestDelete={() => setConfirm(true)} onCancelDelete={() => setConfirm(false)} onConfirmDelete={() => handlers.onDelete?.(row.id)}>
    <ProtectedAvatar src={avatar} alt={name} className="main-chat-row-avatar"
      fallback={<span className="main-chat-row-avatar is-fallback">{name.charAt(0)}</span>} />
    <div className="main-chat-row-body"><div className="main-chat-row-meta"><span className="main-chat-row-name">{name}</span>
      <span className="main-chat-row-time">{formatMessageTime(row.createdAt)}</span></div>
      <p className="main-chat-text">{row.text}{row.editedAt ? <span className="main-chat-row-edited is-inline">(edited)</span> : null}</p>
    </div>
  </MessageRow>;
}

function WorkDiscussion({ target, accountId, open, composerTarget, onSnapshot, isPhone, readerRef }) {
  const packet = useMemo(() => ({ verse: { verseId: target.verseId,
    recipeKey: target.recipeKey === 'reader' ? 'reader' : 'showcase_wall' }, content: { contentId: target.workId } }),
  [target.verseId, target.recipeKey, target.workId]);
  const resource = useMemo(() => commentResource(packet), [packet]);
  const model = useCommentController({ resource, accountId, open });
  const body = useRef(null);
  useImperativeHandle(readerRef, () => ({ refresh(candidate) {
    // Keep the existing idle refresh lane, but never replace expanded/loaded
    // pages or interrupt a composer/mutation with a first-page poll.
    if (String(candidate?.verseId) !== String(target.verseId) || String(candidate?.workId) !== String(target.workId)
      || candidate?.recipeKey !== target.recipeKey || !open || !model.loaded || model.loading || model.busy
      || model.error || model.edit || model.reply || model.action.pending || model.cursor || model.rows.length > 20
      || Object.keys(model.localMutations || {}).length || model.rows.some(row => row.repliesComplete === false)
      || body.current?.querySelector('.rora-replies-toggle[aria-expanded="true"]')
      || composerTarget?.contains(document.activeElement)) return;
    return model.load();
  } }));
  const dismiss = useRef(model.dismiss); dismiss.current = model.dismiss;
  useEffect(() => () => dismiss.current(), []);
  const snapshot = useRef(onSnapshot); snapshot.current = onSnapshot;
  useEffect(() => {
    snapshot.current?.(target, {
      // Reading anchors need only authorized visible roots; no second store or
      // flattened hidden replies become a competing mutation source.
      rows: flattenWorkDiscussion(model.rows.filter(row => !row.parentId).map(row => ({ ...row, replies: [] }))),
      loading: model.loading, loaded: model.loaded, capabilities: model.capabilities,
    });
  }, [target, model.rows, model.loading, model.loaded, model.capabilities]);

  const legacyScope = `message:lookInto:${target.verseKey || ''}:${target.threadId || ''}`;
  const [legacy, setLegacy, legacyState] = useDurableDraft(legacyScope, {}, { accountId });
  const [restoring, setRestoring] = useState(false);
  const legacyText = String(legacy.text || '');
  // Old ordinary drafts stay accessible without overwriting the canonical
  // draft. Restore is explicit; the old slot clears only after durable proof.
  const restore = async () => {
    if (restoring || model.edit || model.reply || model.draft || !legacyText || legacy.reply) return;
    const owns = recoveryOwner(accountId);
    setRestoring(true); model.setDraft(legacyText);
    if (await recoveryStore.flush() && owns()
      && recoveryStore.get(accountId, `draft:comment:${resource.key}`) === legacyText
      && recoveryStore.get(accountId, `draft:${legacyScope}`)?.text === legacyText) setLegacy(old => ({ ...old, text: '' }));
    if (owns()) setRestoring(false);
  };
  return <section ref={body} className="main-look-work-discussion" aria-label="Work discussion">
    <LookIntoWorkPreview target={target} />
    <button type="button" className="main-inline-btn" disabled={model.busy || model.loading || model.readRetryBlocked}
      onClick={() => model.load()}>Refresh discussion</button>
    {/* Older work sends had no receipt journal. A saved legacy reply may be
        their only evidence; never reinterpret it as a new send or erase it. */}
    {legacyText ? <div className="main-look-legacy-draft" role="note"><p>{legacy.reply ? 'An earlier Look Into reply is saved here.' : 'You have an earlier Look Into draft.'}</p>
      <blockquote>{legacyText}</blockquote>{!legacy.reply ? <button type="button" disabled={restoring || Boolean(model.edit || model.reply || model.draft)} onClick={restore}>Restore earlier draft</button> : null}
      {legacyState.notice ? <p role="status">{legacyState.notice}</p> : null}</div> : null}
    <CommentsBody {...{ model, resource, packet }} resetKey={open}
      renderComment={(row, handlers) => <DiscussionRow {...{ row, handlers, isPhone, target }} />} />
    {composerTarget && open ? createPortal(<CommentsComposer {...{ model, resource }} />, composerTarget) : null}
  </section>;
}
