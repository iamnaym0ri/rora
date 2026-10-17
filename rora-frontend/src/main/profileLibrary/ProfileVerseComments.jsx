import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Expand } from 'lucide-react';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import { CommentsBody, CommentsComposer, CommentsSheetView } from '../feed/MainCommentsSheet.jsx';
import VerseName from '../feed/VerseName.jsx';
import useVersePresentation from '../feed/useVersePresentation.js';
import { formatShortDate } from '../utils/verseVisuals.js';
import { useMain } from '../useMain.js';
import './profileVerseComments.css';

function PublicationComment({ row, viewerUserId, busy, editing, onBeginEdit, onReply, onDelete }) {
  const { openProfileForUser, openProfileByUsername } = useMain();
  const [confirm, setConfirm] = useState(false);
  const mine = !row.pending && Number(row.userId) === Number(viewerUserId);
  const name = row.pending ? 'Your pending comment' : row.displayName || row.username || 'Member';
  const actor = <>{row.profilePicture ? <ProtectedImage src={row.profilePicture} alt="" /> : <span>{name.charAt(0).toUpperCase()}</span>}<strong>{name}</strong></>;
  return <article className={`main-profile-verse-comment${row.parentId ? ' is-reply' : ''}`}>
    <div className="main-profile-verse-comment-actor">
      {row.pending ? <div className="main-profile-verse-comment-profile-link">{actor}</div> : <button type="button" className="main-profile-verse-comment-profile-link" onClick={() => {
        if (Number(row.userId) > 0) void openProfileForUser(Number(row.userId));
        else if (row.username) openProfileByUsername(String(row.username).replace(/^@/, ''));
      }}>{actor}</button>}
      <small>{formatShortDate(row.createdAt)}{row.editedAt ? ' · edited' : ''}</small>
    </div>
    <p>{row.text}</p>
    {!row.pending ? <div className="main-profile-verse-comment-actions">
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
  const reset = useRef(model.resetWorkingMode);
  reset.current = model.resetWorkingMode;
  useEffect(() => () => reset.current(), []);
  const presentation = useVersePresentation(packet, open);
  useEffect(() => { if (!open) setFullOpen(false); }, [open]);
  useLayoutEffect(() => {
    if (!open || !body.current) return undefined;
    const list = body.current.querySelector('.main-comments-threads');
    const roots = [...(list?.children || [])].filter(row => row.classList.contains('main-comments-thread')).slice(0, 3);
    const measure = () => {
      // Expanded replies and long comments scroll inside the same budget.
      // Measure closed root rows only, rather than fixing a text line count.
      const height = roots.reduce((total, root) => total + (root.querySelector('.main-profile-verse-comment')?.getBoundingClientRect().height || 0)
        + (root.querySelector('.rora-replies-toggle')?.getBoundingClientRect().height || 0)
        + (root.querySelector('.rora-replies-count-note')?.getBoundingClientRect().height || 0)
        + (root.querySelector('.rora-replies-count-note') ? 6 : 0), 0);
      if (list) list.style.setProperty('--profile-comment-height', `${Math.ceil(height + Math.max(0, roots.length - 1) * 8)}px`);
    };
    const observer = new ResizeObserver(measure);
    for (const root of roots) for (const element of root.querySelectorAll('.main-profile-verse-comment, .rora-replies-toggle, .rora-replies-count-note')) observer.observe(element);
    measure();
    return () => observer.disconnect();
  }, [model.rows, model.pendingRow?.id, open]);
  const renderComment = (row, props) => <PublicationComment {...props} {...{ row, viewerUserId }} />;
  const closeFull = () => { model.resetWorkingMode(); setFullOpen(false); };
  return <>
    <div className={`main-profile-verse-comments${open ? ' is-open' : ''}`}>
      <div className="main-profile-verse-comments-inner">
        <div className="main-profile-comments-title">
          <h4><VerseName {...{ packet, presentation }} /> comments</h4>
          <button ref={expand} type="button" aria-label={`Expand ${resource.verseName} comments`} aria-haspopup="dialog" onClick={() => setFullOpen(true)}><Expand size={18} /></button>
        </div>
        <div className="main-profile-comments-compact" ref={body}>
          <CommentsBody {...{ model, resource, packet, renderComment }} resetKey={`${open}:${fullOpen}`} />
        </div>
        <div hidden={fullOpen}><CommentsComposer {...{ model, resource }} active={open && !fullOpen} /></div>
      </div>
    </div>
    <CommentsSheetView {...{ model, resource, packet, renderComment }} open={open && fullOpen} onClose={closeFull} initialExpanded returnFocus={() => expand.current} />
  </>;
}
