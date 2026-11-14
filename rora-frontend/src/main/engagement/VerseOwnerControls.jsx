import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import axios from '../../axios.jsx';
import { useAuth } from '../../useAuth.js';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import SettingsToggle from '../settings/components/SettingsToggle.jsx';
import { refreshVerseEngagement } from './useVerseEngagement.js';
import './verseEngagement.css';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';

const uncertainPictures = new Set();
nativeSessionBoundary.onReset(() => uncertainPictures.clear());

const AUTHOR_COPY = { loadFailed: 'Could not load Verse settings.', saveFailed: 'Could not confirm the update. Your text is kept.' };

function useSettings(verseId, copy = AUTHOR_COPY) {
  const { user } = useAuth();
  const [data, setData] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const live = useRef(false), flight = useRef(false), readVersion = useRef(0);
  const pictureKey = `${nativeSessionBoundary.capture()}:${user?.id}:${verseId}`;
  const [pictureUncertain, setPictureUncertain] = useState(() => uncertainPictures.has(pictureKey));
  const path = `/rora/main/verses/${verseId}/engagement-settings`;
  const read = useCallback(async () => {
    const owns = recoveryOwner(user?.id);
    const version = ++readVersion.current;
    try { const response = await axios.get(path); if (live.current && owns() && version === readVersion.current) { setData(response.data); setError(''); if (response.data?.pendingPicture) { uncertainPictures.delete(pictureKey); setPictureUncertain(false); } } }
    catch { if (live.current && owns()) setError(copy.loadFailed); }
  }, [path, user?.id, pictureKey, copy.loadFailed]);
  useEffect(() => { live.current = true; setData(null); void read(); return () => { live.current = false; }; }, [read]);
  useEffect(() => {
    const changed = event => { if (String(event.detail) === String(verseId)) void read(); };
    window.addEventListener('rora:verse-settings-updated', changed);
    window.addEventListener('focus', read);
    return () => { window.removeEventListener('rora:verse-settings-updated', changed); window.removeEventListener('focus', read); };
  }, [read, verseId]);
  useEffect(() => { if (!data?.pendingPicture) return; const timer = setInterval(read, 15000); return () => clearInterval(timer); }, [data?.pendingPicture, read]);
  const mutate = async (payload, picture) => {
    if (flight.current || picture && pictureUncertain) return false;
    const owns = recoveryOwner(user?.id);
    flight.current = true; setBusy(true); ++readVersion.current;
    try {
      const response = picture ? await axios.post(`/rora/main/verses/${verseId}/anonymous-author/picture`, payload) : await axios.patch(path, payload);
      if (!live.current || !owns()) return false;
      setData(response.data); setError(''); refreshVerseEngagement(verseId);
      window.dispatchEvent(new CustomEvent('rora:verse-settings-updated', { detail: verseId }));
      confirmRora(picture ? 'Picture submitted for review' : 'Saved');
      return true;
    } catch (failure) {
      if (picture && owns() && ![400,401,403,404,409,413,415,422,429].includes(failure?.response?.status)) { uncertainPictures.add(pictureKey); if (live.current) setPictureUncertain(true); }
      if (live.current && owns()) { failRora(copy.saveFailed); await read(); }
      return false;
    } finally { flight.current = false; if (live.current && owns()) setBusy(false); }
  };
  return { data, error, busy, read, mutate, pictureUncertain };
}
export function VerseCommentsSetting({ verseId }) {
  return <CommentsSetting key={verseId} verseId={verseId} />;
}
// Release 2.2.19 (owner item 19): a Rora switch, not a native (green) checkbox, and its own sentences: the shared
// ones spoke of "Verse settings" and "your text", and this control has no text.
const COMMENTS_COPY = {
  loadFailed: 'Could not load who can read this Verse\'s comments.',
  saveFailed: 'Could not change who can read the comments. The setting is unchanged.',
};
function CommentsSetting({ verseId }) {
  const model = useSettings(verseId, COMMENTS_COPY);
  const hintId = useId();
  const on = model.data?.commentsMembersOnly === true;
  return <section className="main-verse-settings-control main-verse-comments-setting">
    <div className="main-verse-comments-setting-row">
      <div className="main-verse-comments-setting-copy">
        <p>Comments: members only</p>
        {/* verseEngagementService.commentAccessFor: only members ever write; this decides who may read. */}
        <small id={hintId}>{on ? 'Only members can read the comments; others see the counts.' : 'Anyone who can see this Verse can read the comments. Only members can write.'}</small>
      </div>
      <SettingsToggle checked={on} disabled={!model.data || model.busy} ariaLabel="Comments: members only" ariaDescribedBy={hintId}
        onChange={next => void model.mutate({ commentsMembersOnly: next })} />
    </div>
    {model.error ? <p className="main-verse-comments-setting-error" role="alert">{model.error} <button type="button" onClick={model.read}>Retry</button></p> : null}
  </section>;
}
export function AnonymousAuthorEditor({ verseId, editable }) {
  const [open, setOpen] = useState(false);
  if (!editable) return null;
  return <><button type="button" className="main-anonymous-pencil" aria-label="Edit anonymous author" onClick={() => setOpen(value => !value)}><Pencil size={15} /></button>
    {open ? <AnonymousForm key={verseId} verseId={verseId} onClose={() => setOpen(false)} /> : null}</>;
}
function AnonymousForm({ verseId, onClose }) {
  const model = useSettings(verseId), [name, setName] = useState(null), [file, setFile] = useState(null), [fileError, setFileError] = useState('');
  const author = model.data?.anonymousAuthor;
  const saveName = async event => { event.preventDefault(); if (await model.mutate({ anonymousName: (name ?? author?.name ?? '').trim() || null })) setName(null); };
  return <form className="main-anonymous-editor main-verse-settings-control" onSubmit={saveName}>
    <strong>Anonymous author</strong>
    {author?.picture ? <ProtectedImage src={author.picture} alt="Current anonymous author" /> : <span className="main-anonymous-default-avatar" aria-label="Default avatar" />}
    <label>Name<input aria-label="Anonymous author name" maxLength={30} value={name ?? author?.name ?? ''} placeholder="username" onChange={event => setName(event.target.value)} disabled={model.busy} /></label>
    <label>Picture<input aria-label="Anonymous author picture" type="file" accept="image/*" disabled={model.busy || !!model.data?.pendingPicture || model.pictureUncertain} onChange={event => {
      const next = event.target.files?.[0];
      if (next && (!next.type.startsWith('image/') || next.size > 8 * 1024 * 1024)) { setFile(null); setFileError('Choose an image up to 8 MB.'); }
      else { setFile(next || null); setFileError(''); }
    }} /></label>
    {fileError ? <p role="alert">{fileError}</p> : null}
    {model.data?.pendingPicture ? <p role="status">Your picture is being checked. Your current picture stays visible until it is approved.</p> : null}
    {model.pictureUncertain ? <p role="status">Could not confirm the picture. <button type="button" onClick={model.read}>Check status</button></p> : null}
    {model.error ? <p role="alert">{model.error} <button type="button" onClick={model.read}>Retry</button></p> : null}
    <div className="main-anonymous-editor-actions"><button type="submit" disabled={model.busy || !author?.editable}>Save name</button>
      {file ? <button type="button" disabled={model.busy || !author?.editable || model.pictureUncertain} onClick={async () => { const body = new FormData(); body.append('picture', file); if (await model.mutate(body, true)) setFile(null); }}>Upload picture</button> : null}
      {author?.picture ? <button type="button" disabled={model.busy} onClick={() => void model.mutate({ removeAnonymousPicture: true })}>Remove picture</button> : null}
      <button type="button" disabled={model.busy} onClick={onClose}>Close</button></div>
  </form>;
}
