import { containScroll } from '../mobile/containScroll.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import { CommentsBody, CommentsComposer, CommentsSheetView } from '../feed/MainCommentsSheet.jsx';
import VerseName from '../feed/VerseName.jsx';
import useVersePresentation from '../feed/useVersePresentation.js';
import CommentTime, { EditedMark } from '../../components/discussion/CommentTime.jsx';
import useComposerReveal from '../../components/discussion/useComposerReveal.js';
import { useMain } from '../useMain.js';
import './profileVerseComments.css';

function PublicationComment({ row, viewerUserId, busy, editing, onBeginEdit, onReply, onDelete }) {
  const { openProfileForUser, openProfileByUsername } = useMain();
  const [confirm, setConfirm] = useState(false);
  const mine = !row.pending && Number(row.userId) === Number(viewerUserId);
  const name = row.pending ? 'Your pending comment' : row.displayName || row.username || 'Member';
  const actor = <>{row.profilePicture ? <ProtectedImage src={row.profilePicture} alt="" /> : <span>{name.charAt(0).toUpperCase()}</span>}<strong>{name}</strong>{row.isAuthor === true ? <small className="rora-comment-author">Author</small> : null}</>;
  return <article className={`main-profile-verse-comment${row.parentId ? ' is-reply' : ''}`}>
    <div className="main-profile-verse-comment-actor">
      {row.pending || row.anonymousAuthor ? <div className="main-profile-verse-comment-profile-link">{actor}</div> : <button type="button" className="main-profile-verse-comment-profile-link" onClick={() => {
        if (Number(row.userId) > 0) void openProfileForUser(Number(row.userId));
        else if (row.username) openProfileByUsername(String(row.username).replace(/^@/, ''));
      }}>{actor}</button>}
      <small><CommentTime value={row.createdAt} /></small>
    </div>
    <p>{row.text}<EditedMark edited={row.editedAt} /></p>
    {!row.pending && !row.localMutation ? <div className="main-profile-verse-comment-actions">
      {!editing && !row.parentId && onReply ? <button type="button" onClick={() => onReply(row)}>Reply</button> : null}
      {mine && !editing ? <button type="button" disabled={busy} onClick={() => { setConfirm(false); onBeginEdit(row); }}>Edit</button> : null}
      {mine ? confirm ? <><button type="button" disabled={busy || Boolean(row.localMutation)} className="is-danger" onClick={() => onDelete(row.id)}>Confirm delete</button><button type="button" onClick={() => setConfirm(false)}>Cancel</button></>
        : <button type="button" disabled={Boolean(row.localMutation)} className="is-danger" onClick={() => setConfirm(true)}>Delete</button> : null}
    </div> : null}
  </article>;
}

export default function ProfileVerseComments({ model, resource, packet, open, viewerUserId }) {
  const [fullOpen, setFullOpen] = useState(false);
  const expand = useRef(null);
  const body = useRef(null);
  const composer = useRef(null);
  const [focusVisit, setFocusVisit] = useState(0);
  useComposerReveal(composer, open && !fullOpen ? focusVisit : null);
  const reset = useRef(model.resetWorkingMode);
  reset.current = model.resetWorkingMode;
  useEffect(() => () => reset.current(), []);
  const presentation = useVersePresentation(packet, open);
  useEffect(() => {
    const list = body.current?.querySelector('.main-comments-threads');
    if (open && list) return containScroll(list);
  }, [open, model.rows.length, fullOpen]);
  useEffect(() => { if (!open) setFullOpen(false); }, [open]);
  useLayoutEffect(() => {
    if (!open || !body.current) return undefined;
    const list = body.current.querySelector('.main-comments-threads');
    const measure = () => {
      const visible = [...(list?.querySelectorAll('.main-profile-verse-comment') || [])].filter(row => row.getClientRects().length);
      const first = visible[0], third = visible[Math.min(2, visible.length - 1)];
      if (list && first && third) list.style.setProperty('--profile-comment-height', `${Math.ceil(third.getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop)}px`);
    };
    const observer = new ResizeObserver(measure);
    for (const element of list?.querySelectorAll('.main-profile-verse-comment, .rora-reply-items') || []) observer.observe(element);
    const disclosure = new MutationObserver(measure);
    if (list) disclosure.observe(list, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    measure();
    return () => { observer.disconnect(); disclosure.disconnect(); };
  }, [model.rows, model.pendingRow?.id, open]);
  const renderComment = (row, props) => <PublicationComment {...props} {...{ row, viewerUserId }} />;
  const closeFull = () => { model.resetWorkingMode(); setFullOpen(false); };
  return <>
    <div className={`main-profile-verse-comments${open ? ' is-open' : ''}`}>
      <div className="main-profile-verse-comments-inner">
        <div className="main-profile-comments-title">
          <h4><VerseName {...{ packet, presentation }} /> comments</h4>
          <button ref={expand} type="button" aria-label={`Expand ${resource.verseName} comments`} aria-haspopup="dialog" onClick={() => setFullOpen(true)}><Maximize2 size={18} /></button>
        </div>
        <div className="main-profile-comments-compact" ref={body}>
          <CommentsBody {...{ model, resource, packet, renderComment }} resetKey={`${open}:${fullOpen}`} />
        </div>
        <div ref={composer} className="main-profile-comment-composer-gap" hidden={fullOpen} onFocusCapture={event => { if (event.target.tagName === 'TEXTAREA') setFocusVisit(value => value + 1); }}><CommentsComposer {...{ model, resource }} active={open && !fullOpen} /></div>
      </div>
    </div>
    <CommentsSheetView {...{ model, resource, packet, renderComment }} open={open && fullOpen} onClose={closeFull} initialExpanded returnFocus={() => expand.current} />
  </>;
}
