import { reportCommentFailure } from '../../components/discussion/reportCommentFailure.js';
import { commentMuteNotice } from '../../components/discussion/commentCapabilities.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Loader2, ArrowUp } from 'lucide-react';
import VerseName from './VerseName.jsx';
import useVersePresentation from './useVersePresentation.js';
import { MobileBottomSheet } from '../mobile/MobileOverlayPrimitives.jsx';
import { useMain } from '../useMain.js';
import MentionRichText from '../components/MentionRichText.jsx';
import { normalizeAvatarSource } from '../utils/profileDefaults.js';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import ReplyGroup from '../../components/discussion/ReplyGroup.jsx';
import ReplyContinuation from '../../components/discussion/ReplyContinuation.jsx';
import { nativeReplyCursor } from './nativeReplyPage.js';
import CommentTime, { EditedMark } from '../../components/discussion/CommentTime.jsx';
import CommentDelivery from '../../components/discussion/CommentDelivery.jsx';
import HeldComments from '../../components/discussion/HeldComments.jsx';
import useCommentScrollAnchor from '../../components/discussion/useCommentScrollAnchor.js';
import { useUserModeration } from '../moderation/userModerationContext.js';
import { commentReportSubject } from '../moderation/reportSubmission.js';
import ErrorToast from '../../platform/ErrorToast.jsx';
import { ReaderDiscussionEntry } from '../../blocks/features/reader/ReaderView.jsx';
import { ShowcaseDiscussionComment } from '../../blocks/features/showcase/ShowcaseDiscussion.jsx';
import { canReplyToComment, commentResource, shouldSendComment } from './commentModel.js';
import useCommentController from '../../components/discussion/useCommentController.js';
import { focusMainEditableOnPress } from '../mobile/focusMainEditable.js';


function StandardComment({ row, viewer, onReply, onBeginEdit, editing, onDelete, onReport, onProfile, canOpenProfile, onMention, busy, verseOwned }) {
  const [confirm, setConfirm] = useState(false);
  const mine = typeof row.canManage === 'boolean' ? row.canManage : Number(row.userId) === Number(viewer);
  // A Verse handle is not a Main username/profile route. Respect the server's
  // explicit null persona instead of recovering an account identity locally.
  const personaProjected = Object.hasOwn(row, 'author');
  const profile = !row.anonymousAuthor && !verseOwned && canOpenProfile?.(row.userId) === true;
  const author = personaProjected ? row.author?.displayName || 'Former member' : `@${String(row.username || 'user').replace(/^@/, '')}`;
  const avatar = normalizeAvatarSource(personaProjected ? row.author?.avatar?.src : row.pfp);
  return <article className={`main-media-comment-item${row.parentId ? ' is-reply' : ''}`}>
    <div className="main-media-comment-head">
      {profile ? <button type="button" className="main-media-comment-avatar-button" aria-label={`Open ${author} profile`} onClick={() => onProfile?.(row)}><ProtectedImage src={avatar} alt="" /></button>
        : <ProtectedImage src={avatar} alt="" />}
      <div>{profile ? <button type="button" className="main-media-comment-author-link" onClick={() => onProfile?.(row)}>{author}</button> : <p>{author}</p>}
        <small>{row.isAuthor === true ? <span className="rora-comment-author">Author </span> : null}<CommentTime value={row.createdAt} /></small></div>
    </div>
    <p className="main-media-comment-text"><MentionRichText text={row.text} onMentionClick={onMention} mentionClassName="main-mention-inline-btn" /><EditedMark edited={row.editedAt} /></p>
    <div className="main-media-comment-actions">
      {!editing && onReply ? <button type="button" onClick={() => onReply(row)}>Reply</button> : null}
      {mine && !editing && !row.localMutation && !row.pending ? <>
        {onBeginEdit ? <button type="button" disabled={busy} onClick={() => { onBeginEdit(row); setConfirm(false); }}>Edit</button> : null}
        {confirm ? <><button type="button" className="is-danger" disabled={busy} autoFocus onClick={() => onDelete(row.id)}>Confirm delete</button><button type="button" onClick={() => setConfirm(false)}>Cancel</button></>
          : <button type="button" className="is-danger" disabled={Boolean(row.localMutation)} onClick={() => setConfirm(true)}>Delete</button>}
      </> : !mine && !row.pending && Number(row.userId) && onReport ? <button type="button" onClick={() => onReport(row)}>Report</button> : null}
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
  const model = useCommentController({ resource, open, onClose, onCountChange, packet, accountId: user?.id, mainSurface: true });
  return <CommentsSheetView {...{ resource, packet, open, model, canOpenProfile, onProfile, onMention }} onClose={model.dismiss} />;
}

export function CommentsComposer({ model, resource, active = true }) {
  const composing = useRef(false);
  const compositionEnded = useRef(-Infinity);
  const { action, edit, setEdit, reply, setReply, setDraft, composerText, input, busy,
    setMutationError, capabilities, editBlocked, canEdit, replyTarget, submit } = model;
  const field = useRef(null);
  useLayoutEffect(() => {
    if (!active) return undefined;
    const element = field.current;
    input.current = element;
    return () => { if (input.current === element) input.current = null; };
  }, [active, input, capabilities.muted]);
  // Owner Q5 21 Oct: hide the muted composer without clearing its draft,
  // reply, edit or pending-operation journal. A fresh read reopens it.
  if (capabilities.muted) return <p className="main-comments-empty" role="status">{commentMuteNotice(capabilities.mutedUntil)}</p>;
  if (resource.recipeKey === 'profile_verse' && model.loaded && !capabilities.canComment && !action.pending && !edit) return <p className="main-comments-empty">{capabilities.commentAccess === 'counts_only' ? 'Comments are visible to people who have joined this Verse.' : 'Join this Verse to write a comment.'}</p>;
  return <form className="main-comments-compose" onSubmit={event => { event.preventDefault(); void submit(); }}>
      {edit ? <div className="main-comments-replying"><div className="main-comments-reply-preview"><small>Editing your comment.</small></div><button type="button" onClick={() => { setEdit(null); setMutationError(''); }}>Cancel edit</button></div> : null}
      {reply ? <div className="main-comments-replying"><div className="main-comments-reply-preview">
        <small>{canReplyToComment(replyTarget) ? `Reply to ${replyTarget.author?.displayName || replyTarget.username || 'member'}` : 'Reply target unavailable in this view'}</small>
        {canReplyToComment(replyTarget) ? <blockquote>{replyTarget.text}</blockquote> : <span>The original message is unavailable for replies.</span>}
      </div><button type="button" onClick={() => setReply(false)}>Cancel reply</button></div> : null}
      {edit && !canEdit ? <small role="status">This comment is no longer available to edit.</small> : null}
      {edit && edit.text.trim().length > 2000 ? <small role="status">Edits can contain up to 2000 characters. Your full text is kept.</small> : null}
      <div className="main-comments-input-row"><textarea ref={field} aria-label={edit ? 'Edit comment' : reply ? 'Write a reply' : resource.recipeKey === 'reader' ? 'Join the discussion' : 'Write a comment'} placeholder={reply ? 'Write a reply…' : resource.recipeKey === 'reader' ? 'Join the discussion…' : 'Write a comment…'}
        onMouseDownCapture={focusMainEditableOnPress}
        rows={1} value={composerText || ''} maxLength={edit ? 2000 : resource.limit} enterKeyHint="send" onChange={event => edit ? setEdit({ ...edit, text: event.target.value }) : reply ? setReply({ ...reply, text: event.target.value }) : setDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={event => { composing.current = false; compositionEnded.current = event.timeStamp; }}
        onKeyDown={event => { if (shouldSendComment(event, composing.current, compositionEnded.current)) { event.preventDefault(); void submit(); } }} />
        <button type="submit" aria-label={edit ? 'Update comment' : resource.recipeKey === 'reader' ? 'Send discussion entry' : 'Send comment'} disabled={busy || Boolean(action.pending) || !composerText?.trim() || composerText.trim().length > (edit ? 2000 : resource.limit) || !resource.reliable || (edit ? !canEdit || editBlocked : !(reply ? capabilities.canReply && canReplyToComment(replyTarget) : capabilities.canComment))}><ArrowUp size={18} /></button>
      </div>
    </form>;
}

export function CommentsBody({ model, resource, packet, resetKey, renderComment, canOpenProfile, onProfile, onMention }) {
  const { user } = useMain();
  const { openReport } = useUserModeration();
  const { action, draftState, replyState, localMutations, edit, busy, loading, loaded, error,
    readRetryBlocked, mutationError, announcement, capabilities, revealedReplies, pendingRow,
    deliveryPending, disposition, deliveryError, orphanPending, unavailableParentRows,
    rows, threads, cursor, failedPage, load, mutate, replyTo, beginEdit, retry, cancel } = model;
  const reportTarget = row => resource.recipeKey === 'profile_verse' ? null : commentReportSubject(row, { viewerId: user?.id,
    verseType: packet?.content?.verseType || (resource.native ? 'self' : packet?.verse?.verseKey) || null,
    verseOwned: Boolean(packet?.verse) || resource.native });
  const report = row => { const target = reportTarget(row); if (target) return openReport(target); };
  const list = useRef(null);
  useCommentScrollAnchor(list, model);
  const renderRow = row => {
    const mutation = localMutations?.[row.id];
    row = { ...row, localMutation: mutation, ...(mutation?.kind === 'edit' ? { text: mutation.text, editedAt: row.editedAt || true } : {}) };
    const pending = row.pending ? deliveryPending : Boolean(mutation && busy);
    const delivery = row.pending || mutation;
    const props = row.pending || mutation ? {} : { onReport: reportTarget(row) ? report : undefined, busy, editing: edit?.id === row.id, onBeginEdit: capabilities.muted ? undefined : beginEdit, onReply: capabilities.canReply && canReplyToComment(row) ? replyTo : undefined, onDelete: id => mutate(id) };
    const presentation = { timestamp: <CommentTime value={row.createdAt} />, editedSuffix: <EditedMark edited={row.editedAt} /> };
    // Use the final recipe renderer from the first paint. Unknown Verse
    // identity stays unprojected until acknowledgment; never borrow Main's.
    const content = renderComment ? renderComment(row, props) : resource.recipeKey === 'reader'
      ? <ReaderDiscussionEntry entry={row} reply={Boolean(row.parentId)} {...props} {...presentation} />
      : resource.recipeKey === 'showcase_wall'
        ? <ul className="sw-cmts"><ShowcaseDiscussionComment comment={row} isReply={Boolean(row.parentId)} canReply={Boolean(props.onReply)} {...props} {...presentation} /></ul>
        : <StandardComment row={row} viewer={user?.id} verseOwned={packet?.content?.verseType != null || Boolean(packet?.verse)} {...props} onReport={report} {...{ canOpenProfile, onProfile, onMention }} />;
    return <div data-comment-id={row.id} className={`${row.pending ? 'main-pending-comment ' : ''}${delivery ? `rora-comment-delivering is-${pending ? 'pending' : 'failed'}` : ''}`} aria-busy={delivery ? pending : undefined}>
      {content}
      {delivery ? <CommentDelivery pending={pending}
        report={() => reportCommentFailure(mutation ? { ...mutation, id: mutation.operationId } : action.pending, resource.recipeKey === "profile_verse" ? "profile.comments" : "joined_feed.comments")}
        message={mutation ? mutation.message || 'This change is not confirmed. Retry checks its status.' : deliveryError || disposition?.label}
        retry={mutation ? !readRetryBlocked && !loading ? () => mutation.notWritten ? beginEdit(row) : model.retryMutation(row.id) : undefined : disposition?.retry ? retry : undefined}
        retryLabel={mutation?.notWritten ? 'Edit saved text' : mutation?.operationScope ? 'Check status' : 'Retry'}
        cancel={row.pending && !action.pending?.stopped ? cancel : undefined} /> : null}
    </div>;
  };
  const renderThread = (thread, depth = 0) => <div className={resource.recipeKey === 'reader' ? 'rd-thread' : 'main-comments-thread'} key={thread._key || thread.id}>
    {renderRow(thread)}<ReplyGroup loaded={thread.replies?.length || 0} total={thread.replyCount} resetKey={resetKey}
      revealKey={revealedReplies[thread.id]}
      continuation={resource.native && (nativeReplyCursor(thread) || model.replyReads[thread.id]?.error) ? <ReplyContinuation {...{ thread, model }} /> : null}>
      {(thread.replies || []).map(row => <div className="main-comments-reply" style={depth >= 3 ? { marginLeft: 0 } : undefined} key={row._key || row.id}>{(resource.native || resource.rootRepliesOnly) ? renderRow(row) : renderThread(row, depth + 1)}</div>)}
    </ReplyGroup>
  </div>;

  if (loaded && !error && capabilities.commentAccess === 'counts_only') return <div className="main-comments-empty"><p>{Number(packet?.payload?.stats?.commentCount || 0).toLocaleString()} comments</p><p>Comments are visible to people who have joined this Verse.</p></div>;

  return <>
    <span className="rora-sr-only" role="status">{announcement}</span>
    {loading && !rows.length && !pendingRow ? <div className="main-comments-loading" role="status"><Loader2 className="main-action-spin" aria-hidden="true" /><span className="rora-sr-only">{resource.recipeKey === 'reader' ? 'Loading discussion' : 'Loading comments'}</span></div> : null}
    {error ? <div className={`main-comments-error${!rows.length && !pendingRow ? ' is-empty' : ''}`} role="alert"><p>{error}</p>{!readRetryBlocked ? <button type="button" disabled={loading} onClick={() => load(failedPage.current)}>Try again</button> : null}</div> : null}
    <ErrorToast message={mutationError} id="main-comments-mutation-error" />
    {loaded && !loading && !error && !rows.length && !pendingRow && !model.heldText?.items.length ? <div className="main-comments-empty"><p>{resource.readLimitNotice ? 'No comments available in this view.' : resource.recipeKey === 'reader' ? 'No discussion yet.' : 'No comments yet.'}</p></div> : null}
    <div ref={list} className={`main-comments-threads ${resource.recipeKey === 'reader' ? 'rd-threads' : resource.recipeKey === 'showcase_wall' ? 'sw-threads' : ''}`}>
      {threads.map(thread => renderThread(thread))}
      {unavailableParentRows.length ? <div className="main-comments-unavailable-parent"><small>Replies whose original message is unavailable in this view</small>{unavailableParentRows.map(row => <div key={row._key || row.id}>{renderRow(row)}</div>)}</div> : null}
    </div>
    <HeldComments model={model.heldText} />
    {orphanPending ? <div className="main-comments-pending-reply"><small>Saved reply</small>{renderRow(orphanPending)}</div> : null}
    {cursor ? <button type="button" disabled={loading} onClick={() => load(cursor)}>{loading ? <><Loader2 size={16} className="main-action-spin" aria-hidden="true" /><span className="rora-sr-only">Loading earlier entries</span></> : resource.recipeKey === 'reader' ? 'Load earlier discussion' : 'Load earlier comments'}</button> : null}
    {draftState.notice ? <p role="status">{draftState.notice}</p> : null}
    {replyState.notice ? <p role="status">{replyState.notice}</p> : null}
  </>;
}

export function CommentsSheetView({ model, resource, packet, open, onClose, initialExpanded = false, returnFocus, renderComment, canOpenProfile, onProfile, onMention }) {
  const presentation = useVersePresentation(packet, open);
  const [expanded, setExpanded] = useState(initialExpanded);
  useEffect(() => { if (open) setExpanded(initialExpanded); }, [open, initialExpanded]);
  return <MobileBottomSheet open={open} onClose={onClose} returnFocus={returnFocus}
    title={<><VerseName packet={packet} presentation={presentation} /> <span className="main-comments-title-suffix">{resource.recipeKey === 'reader' ? 'discussion board' : 'comments'}</span></>}
    labelledBy="main-comments-title" expandable expanded={expanded} onExpandedChange={setExpanded} resizeWithHandle containViewport
    className={`main-comments-sheet is-${resource.recipeKey || 'standard'}`} footer={<CommentsComposer {...{ model, resource }} active={open} />}>
    <CommentsBody {...{ model, resource, packet, renderComment, canOpenProfile, onProfile, onMention }} resetKey={open} />
  </MobileBottomSheet>;
}
