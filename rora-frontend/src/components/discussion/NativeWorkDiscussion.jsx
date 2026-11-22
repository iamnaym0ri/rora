import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, ArrowUp, X, RotateCcw, ChevronDown } from 'lucide-react';
import { AuthContext } from '../../authContext.js';
import { canReplyToComment, commentResource, shouldSendComment } from '../../main/feed/commentModel.js';
import ReplyGroup from './ReplyGroup.jsx';
import ReplyContinuation from './ReplyContinuation.jsx';
import HeldComments from './HeldComments.jsx';
import { nativeReplyCursor } from '../../main/feed/nativeReplyPage.js';
import useCommentController from './useCommentController.js';
import useComposerReveal from './useComposerReveal.js';
import './discussion.css';
import { useUserModeration } from '../../main/moderation/userModerationContext.js';
import { commentReportSubject } from '../../main/moderation/reportSubmission.js';
import { visibleVerseEngagement } from '../../main/engagement/visibleVerseEngagement.js';
import { MobileBottomSheet } from '../../main/mobile/MobileOverlayPrimitives.jsx';
import ErrorToast from '../../platform/ErrorToast.jsx';
import { VerseContext } from '../../verseContext.js';
import useVerseLiveStats from '../../verses/useVerseLiveStats.js';

const avatarSrc = author => (typeof author?.avatar === 'string' ? author.avatar : typeof author?.avatar?.src === 'string' ? author.avatar.src : '');
const RESOURCE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const AVATAR_RENDITION = 'avatar.sq';
// The viewer's own Verse picture as the list's Author draws it: a URL as it is, or a stored resource descriptor as
// the authenticated rendition path the server projects for it (profileMedia.resourceMediaAccessPath), which
// ProtectedAvatar loads the same way.
function ownPicture(value, verseId) {
  if (typeof value === 'string') return /^https:\/\//.test(value) || (value.startsWith('/') && !value.startsWith('//')) ? value : '';
  const resourceId = typeof value?.resourceId === 'string' ? value.resourceId.trim().toLowerCase() : '';
  if (!verseId || !RESOURCE_ID.test(resourceId) || value.renditionKey !== AVATAR_RENDITION) return '';
  return `/verses/${encodeURIComponent(verseId)}/resources/${encodeURIComponent(resourceId)}/renditions/${AVATAR_RENDITION}`;
}

// Refinement list 02 (owner, 22 Nov 2026: "pfp doesn't show when I send a comment"). The image was dropped on the
// client: the row a comment shows while it sends is built from the text alone (useCommentController's pendingRow
// carries no author), so it drew the initial until the server's row replaced it. The viewer's own identity in this
// discussion fills that row, and any row of the viewer's own whose author arrives without a picture: their newest
// own comment here that has one, else their Verse profile's picture.
function viewerAuthorOf(rows, userSubAccount, verseId) {
  const own = [...(rows || [])].reverse().find(row => row?.canManage === true && avatarSrc(row.author));
  if (own) return own.author;
  const profile = userSubAccount?.profiledata || userSubAccount?.profileData || {};
  const src = ownPicture(profile.pfp, verseId);
  const displayName = profile.displayName || profile.name || profile.username || '';
  return src || displayName ? { displayName: displayName || undefined, avatar: src ? { src } : null } : null;
}

// `sheet` ({ open, onClose, returnFocus, verseTitle }) shows the discussion in
// Main's half-height discussion sheet, which pulls up to full height, with the
// composer along its foot; without it the discussion renders in place.
export default function NativeWorkDiscussion({ coordinate, renderComment, notice = '', iconButtons = false, sheet = null }) {
  const accountId = useContext(AuthContext)?.user?.id;
  const packet = useMemo(() => ({ verse: { verseId: coordinate?.verseId, recipeKey: coordinate?.recipeKey },
    content: { contentId: coordinate?.workId } }), [coordinate?.verseId, coordinate?.recipeKey, coordinate?.workId]);
  const resource = useMemo(() => commentResource(packet), [packet]);
  if (!resource?.native || !accountId) return null;
  return <WorkDiscussion key={`${accountId}:${resource.key}`} {...{ resource, accountId, renderComment, notice, iconButtons, sheet, onCountChange: coordinate?.onCountChange, commentCount: coordinate?.commentCount }} />;
}

function WorkDiscussion({ resource, accountId, renderComment, notice, iconButtons, sheet, onCountChange, commentCount }) {
  const verse = useContext(VerseContext);
  const { openReport } = useUserModeration();
  const reportTarget = row => commentReportSubject(row, { viewerId: accountId, verseType: 'self', verseOwned: true });
  const visibilityRef = useRef(null);
  const model = useCommentController({ resource, accountId, open: !sheet || sheet.open, backgroundRefresh: true, onCountChange,
    isVisible: () => visibleVerseEngagement(visibilityRef.current), quietEdits: true });
  // Refinement list 02 (owner, 22 Nov 2026): an open discussion whose comment count changes (the Verse's live stats)
  // refreshes quietly; the count it last heard starts from the work's own.
  const latestModel = useRef(model); latestModel.current = model;
  const heardCount = useRef(commentCount);
  useVerseLiveStats({ verseId: resource.verseId, enabled: !sheet || sheet.open, onPost: event => {
    if (String(event?.postId) !== String(resource.workId)) return;
    const next = event?.counts?.commentCount;
    if (next === undefined || next === heardCount.current) return;
    heardCount.current = next;
    void latestModel.current.refresh({ quiet: true });
  } });
  const { edit, reply, composerText, busy, loading, loaded, capabilities, editBlocked, canEdit,
    replyTarget, input, submit, threads, cursor, error, readRetryBlocked, load, failedPage,
    beginEdit, replyTo, mutate, localMutations, pendingRow } = model;
  const dismissRef = useRef(model.dismiss);
  dismissRef.current = model.dismiss;
  // Leaving this work is a discussion dismissal; a profile/resource child
  // overlay does not unmount it. Only the working mode is cleared, never an
  // already-dispatched action or an uncertain edit/delete journal entry.
  useEffect(() => () => dismissRef.current(), []);
  const form = useRef(null);
  useComposerReveal(form, edit?.visit || reply?.id);
  const composing = useRef(false);
  const compositionEnded = useRef(-Infinity);
  const reader = resource.recipeKey === 'reader';
  const prefix = reader ? 'rd' : 'sw';
  const writable = edit || capabilities.canComment || reply && capabilities.canReply;
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { if (sheet?.open) setExpanded(false); }, [sheet?.open]);
  const disabled = busy || Boolean(model.action.pending) || !composerText?.trim() || composerText.trim().length > 2000
    || (edit ? !canEdit || editBlocked : !(reply ? capabilities.canReply && canReplyToComment(replyTarget) : capabilities.canComment));
  const viewerAuthor = viewerAuthorOf(model.rows, verse?.userSubAccount, resource.verseId);
  const shownRow = row => {
    const saving = Boolean(model.savingIds?.[row.id]);
    const mine = row.pending || row.canManage === true;
    const author = mine && viewerAuthor && !avatarSrc(row.author)
      ? { ...viewerAuthor, ...(row.author || {}), avatar: viewerAuthor.avatar } : row.author;
    return { ...row, author, saving, localMutation: localMutations?.[row.id] };
  };
  const rowView = row => <div key={row.id} className={row.pending ? 'rora-native-pending' : undefined}>
    {renderComment(shownRow(row), row.pending ? {} : {
      busy, editing: edit?.id === row.id, onBeginEdit: beginEdit, canEdit: capabilities.canComment,
      onReport: reportTarget(row) ? target => openReport(reportTarget(target)) : undefined,
      onReply: !row.parentId && capabilities.canReply && canReplyToComment(row) ? replyTo : undefined,
      onDelete: id => mutate(id),
    })}
    {row.pending ? <div className="rora-native-delivery" role="status">
      <span>{model.deliveryPending ? 'Submission pending' : model.deliveryError || model.disposition?.label}</span>
      {!model.deliveryPending && model.disposition?.retry ? <button type="button" onClick={model.retry}>Tap to retry sending</button> : null}
      {!model.deliveryPending && !model.action.pending?.stopped ? <button type="button" aria-label="Cancel" onClick={model.cancel}>{iconButtons ? <X size={18} aria-hidden="true" /> : "Cancel"}</button> : null}
    </div> : null}
  </div>;
  const composer = writable ? <form ref={form} className={reader ? 'rd-comment-compose rora-native-compose' : 'sw-disc-compose rora-native-compose'} onSubmit={event => { event.preventDefault(); void submit(); }}>
      {edit || reply ? <div className={reader ? 'rd-replying' : 'rt'}>
        <span>{edit ? 'Editing your comment.' : `Replying to ${replyTarget?.author?.displayName || 'a member'}`}</span>
        <button type="button" className={`${prefix}-alink`} aria-label={edit ? "Cancel edit" : "Cancel reply"} onClick={() => { model.setEdit(null); model.setReply(false); model.setMutationError(''); }}>{iconButtons ? <X size={18} aria-hidden="true" /> : edit ? 'Cancel edit' : 'Cancel reply'}</button>
      </div> : null}
      {edit && !canEdit ? <small role="status">This comment is no longer available to edit.</small> : null}
      {editBlocked ? <p role="status">This edit may already be saved. Check previous changes below before trying again.</p> : null}
      {reply && !canReplyToComment(replyTarget) ? <small role="status">The original message is unavailable for replies.</small> : null}
      <textarea ref={input} className={reader ? undefined : 'sw-cinput disc'} maxLength={2000}
        aria-label={edit ? 'Edit comment' : reply ? 'Write a reply' : 'Add to the discussion'} enterKeyHint="send"
        placeholder={reply ? 'Write a reply…' : reader ? 'Write a thoughtful response…' : 'Say something about this work…'} value={composerText || ''}
        onChange={event => edit ? model.setEdit({ ...edit, text: event.target.value }) : reply ? model.setReply({ ...reply, text: event.target.value }) : model.setDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={event => { composing.current = false; compositionEnded.current = event.timeStamp; }}
        onKeyDown={event => { if (shouldSendComment(event, composing.current, compositionEnded.current)) { event.preventDefault(); void submit(); } }} />
      <button type="submit" className={`${prefix}-btn primary${reader ? '' : ' sm'}`} aria-label={edit ? 'Update comment' : 'Send discussion entry'} disabled={disabled}>
        {busy && !model.savingId ? <Loader2 size={14} className={`${prefix}-spin`} aria-hidden="true" /> : <ArrowUp size={14} aria-hidden="true" />}
        {!iconButtons && (busy ? 'Sending…' : edit ? 'Update comment' : reply ? 'Post reply' : 'Post comment')}
      </button>
    </form> : loaded ? <p className={`${prefix}-disc-notice`}>{notice || 'Discussion is read-only for you right now.'}</p> : null;
  const entries = <>
    <span className="rora-sr-only" role="status">{model.announcement}</span>
    {error ? <div className={`rora-native-read-error${!threads.length && !pendingRow ? ' is-empty' : ''}`} role="alert"><p>{error}</p>
      {!readRetryBlocked ? <button type="button" aria-label="Try again" disabled={loading || busy} onClick={() => load(failedPage.current)}>{iconButtons ? <RotateCcw size={18} aria-hidden="true" /> : "Try again"}</button> : null}</div> : null}
    <ErrorToast message={model.mutationError} id="work-discussion-mutation-error" />
    {/* Refinement list 02 (owner, 22 Nov 2026): no "unconfirmed / Check previous changes" banner here. An edit or
        delete in doubt stays grey while it is settled, then shows what the server holds; one that cannot be settled
        ends in the old text and the toast above (useCommentController quietEdits). */}
    <HeldComments model={model.heldText} />
    {loading && !threads.length && !pendingRow ? <p role="status">Loading discussion…</p> : null}
    {loaded && !loading && !error && !threads.length && !pendingRow ? <p>No responses yet.</p> : null}
    <div className={`${prefix}-threads`}>
      {threads.map(thread => <div className={`${prefix}-thread`} key={thread._key || thread.id}>
        {rowView(thread)}<ReplyGroup loaded={thread.replies?.length || 0} total={thread.replyCount} revealKey={model.revealedReplies[thread.id]}
          continuation={nativeReplyCursor(thread) || model.replyReads[thread.id]?.error ? <ReplyContinuation {...{ thread, model }} /> : null}>
          {(thread.replies || []).map(rowView)}
        </ReplyGroup>
      </div>)}
      {model.unavailableParentRows.length ? <div><small>Replies whose original message is unavailable in this view</small>{model.unavailableParentRows.map(rowView)}</div> : null}
      {model.orphanPending ? <div><small>Saved reply</small>{rowView(model.orphanPending)}</div> : null}
    </div>
    {cursor ? <button type="button" className={`${prefix}-btn`} aria-label="Load earlier discussion" disabled={loading} onClick={() => load(cursor)}>{iconButtons ? <ChevronDown size={18} aria-hidden="true" /> : loading ? 'Loading…' : 'Load earlier discussion'}</button> : null}
    {model.draftState.notice ? <p role="status">{model.draftState.notice}</p> : null}
    {model.replyState.notice ? <p role="status">{model.replyState.notice}</p> : null}
  </>;
  if (sheet) {
    return <MobileBottomSheet open={sheet.open} onClose={sheet.onClose} returnFocus={sheet.returnFocus}
      title={<>{sheet.verseTitle ? <span className="rd-discussion-sheet-verse">{sheet.verseTitle}</span> : null} <span className="rd-discussion-sheet-suffix">discussion board</span></>}
      labelledBy="rd-discussion-sheet-title" expandable expanded={expanded} onExpandedChange={setExpanded} resizeWithHandle containViewport
      className={`rora-native-discussion ${reader ? 'rd-discussion-sheet' : 'sw-disc-sheet'}`} footer={composer}>
      <section ref={visibilityRef} data-role={`${reader ? 'reader' : 'showcase'}-discussion`} aria-label="Discussion">{entries}</section>
    </MobileBottomSheet>;
  }
  return <section ref={visibilityRef} className={`${reader ? 'rd-discussion' : 'sw-disc'} rora-native-discussion`} data-role={`${reader ? 'reader' : 'showcase'}-discussion`} aria-label="Discussion">
    <div className={reader ? 'rd-sec' : 'sw-sec collection tight'}><h2 className={reader ? undefined : 'sw-collh'}>Discussion</h2></div>
    {composer}
    {entries}
  </section>;
}
