import { getSafeNavigationTarget, toClientPath } from '../utils/safeNavigation.js';
import { buildDeepLinkOrigin, deepLinkDestinationState, rememberDeepLinkOrigin } from '../utils/deepLinkReturn.js';
import { sharedPostReadPath, validateSharedPostRead } from '../messages/lib/sharedPostRead.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import axios from '../../axios.jsx';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import useDismissLayer from '../../platform/useDismissLayer.js';
import { exitMs } from '../../platform/motionPreference.js';
import useModalFocus from '../mobile/useModalFocus.js';
import useBodyScrollLock from '../mobile/useBodyScrollLock.js';
import { useMain } from '../useMain.js';
import { buildSavePayload } from '../contracts/contentPacket.js';
import PostOpenView, { postOpenState } from '../feed/PostOpenView.jsx';
import { getPacketFeedPresentation, getPacketVerseIdentity } from '../feed/joinedVerseBundles.js';
import MainCommentsSheet from '../feed/MainCommentsSheet.jsx';
import ShareSheetModal from './ShareSheetModal.jsx';
import { postShareUrl } from '../../platform/shareLinks.js';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import NativeVerseTitle from '../feed/NativeVerseTitle.jsx';
import { verseDisplayName, verseDisplayPacket } from '../utils/verseDisplay.js';
import { confirmVerseJoined } from '../utils/verseJoinedToast.js';
import './sharedVersePostDialog.css';

export const openSharedVersePost = shared => window.dispatchEvent(new CustomEvent('rora:shared-verse-post', { detail: shared }));
const uncertain = new Set(), flights = new Set();
nativeSessionBoundary.onReset(() => { uncertain.clear(); flights.clear(); });

// Mounted once in Main, so a DM stays in its conversation under the dialog.
export default function SharedVersePostHost() {
  const [selection, setSelection] = useState(null);
  const location = useLocation(), navigate = useNavigate();
  const id = new URLSearchParams(location.search).get('sharedPost');
  useEffect(() => {
    const open = event => setSelection({ ...event.detail, visit: crypto.randomUUID() });
    window.addEventListener('rora:shared-verse-post', open);
    return () => window.removeEventListener('rora:shared-verse-post', open);
  }, []);
  useEffect(() => { if (/^[1-9][0-9]{0,18}$/.test(id || '')) setSelection({ contentId: id, visit: `${id}:${location.state?.nativeLinkToken || ''}`, nativeLinkToken: location.state?.nativeLinkToken }); }, [id, location.state?.nativeLinkToken]);
  const close = () => {
    setSelection(null);
    if (id) { const search = new URLSearchParams(location.search); search.delete('sharedPost'); navigate({ ...location, search: search.toString() }, { replace: true }); }
  };
  return selection ? <SharedVersePostDialog key={selection.visit} shared={selection} onClose={close} /> : null;
}

export function SharedVersePostDialog({ shared, onClose }) {
  const { user, openProfileForUser } = useMain();
  const navigate = useNavigate(), location = useLocation();
  const [result, setResult] = useState(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [comments, setComments] = useState(false), [sharing, setSharing] = useState(false);
  const packet = result?.access === 'member' ? result.packet : null;
  const [closing, setClosing] = useState(false), [contentHeight, setContentHeight] = useState(null);
  // Refinement list 01 (owner, 21 Nov 2026): a post opened by its Join shows at once, with no entry fade.
  const [arrived, setArrived] = useState(false);
  const joinCard = result?.access === 'joinable';
  const content = useRef(null), exitTimer = useRef(null), closeRequest = useRef(null), closeCallback = useRef(onClose);
  closeCallback.current = onClose;
  const finishClose = useCallback(() => {
    const request = closeRequest.current;
    if (!request || request.finished) return;
    request.finished = true;
    clearTimeout(exitTimer.current);
    closeCallback.current();
    request.afterClose?.();
  }, []);
  const requestClose = useCallback(afterClose => {
    if (closeRequest.current) return;
    closeRequest.current = { afterClose };
    setClosing(true);
    // Keep focus, native Back and scroll ownership until the exit completes.
    // The timer also covers backgrounded tabs that suppress animation events.
    exitTimer.current = setTimeout(finishClose, exitMs(200) + 50);
  }, [finishClose]);
  useEffect(() => () => clearTimeout(exitTimer.current), []);
  const card = useRef(null), layer = useRef(null), alive = useRef(true), joining = useRef(false);
  useLayoutEffect(() => {
    if (!card.current || !content.current || packet || joinCard) return undefined;
    const measure = () => {
      if (!card.current || !content.current) return;
      const style = getComputedStyle(card.current);
      const inset = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']
        .reduce((total, key) => total + (parseFloat(style[key]) || 0), 0);
      setContentHeight(content.current.offsetHeight + inset);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [packet, joinCard]);
  const id = String(shared.contentId || '');
  const read = useCallback(async () => {
    const owns = recoveryOwner(user?.id);
    if (!/^[1-9][0-9]{0,18}$/.test(id)) throw Error('Invalid post');
    const { data } = await axios.get(sharedPostReadPath({ contentId: id, threadId: shared.threadId, messageId: shared.messageId })).catch(failure => {
      if (owns() && alive.current && [401, 403, 404].includes(failure?.response?.status)) { setResult(null); setError('This post is no longer available.'); }
      throw failure;
    });
    if (!owns() || !alive.current) return null;
    validateSharedPostRead(data, id);
    setResult(data); setError('');
    return data;
  }, [id, user?.id, shared.threadId, shared.messageId]);
  useEffect(() => {
    alive.current = true;
    void read().catch(failure => { if (alive.current) { setResult(null); setError([401, 403, 404].includes(failure?.response?.status) ? 'This post is no longer available.' : 'This post could not be opened.'); } });
    return () => { alive.current = false; };
  }, [read, shared.access]);
  useEffect(() => {
    if (!result && !error) return;
    const frame = requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('rora:share-destination-ready', { detail: { type: 'verse-post', id, token: shared.nativeLinkToken } })));
    return () => cancelAnimationFrame(frame);
  }, [result, error, id, shared.nativeLinkToken]);
  useDismissLayer(!packet, () => requestClose()); useBodyScrollLock(true);
  useModalFocus({ active: !packet, containerRef: card, layerRef: layer, onEscape: () => requestClose() });
  const presentation = getPacketFeedPresentation(packet), identity = getPacketVerseIdentity(packet);

  const act = async kind => {
    if (!packet) return;
    const key = `${nativeSessionBoundary.capture()}:${id}:${kind}`, owns = recoveryOwner(user?.id);
    if (flights.has(key)) return;
    flights.add(key); setBusy(true);
    try {
      if (uncertain.has(key)) { await read(); uncertain.delete(key); return; }
      uncertain.add(key);
      if (kind === 'like') {
        const endpoint = packet.payload?.actions?.find(action => action.key === 'like')?.endpoint;
        if (!endpoint) { uncertain.delete(key); return; }
        await axios.post(endpoint);
      } else if (presentation.recipeKey === 'reader') {
        await axios.put(`/verses/${identity.verseId}/reader/works/${id}/save`, { saved: packet.meta?.isSaved !== true });
      } else await axios.post('/rora/main/saved/toggle', buildSavePayload(packet));
      await read(); uncertain.delete(key);
    } catch (failure) {
      if ([400, 403, 404, 409, 422, 429].includes(failure?.response?.status)) uncertain.delete(key);
      if ([401, 403, 404].includes(failure?.response?.status)) await read().catch(() => {});
      if (owns() && alive.current) failRora('Could not confirm the change. Tap again to check.');
    } finally { flights.delete(key); if (owns() && alive.current) setBusy(false); }
  };
  // Refinement list 01 (owner, 21 Nov 2026): Join joins and stays here. The joinable answer of a public Verse already
  // carries the post, so it opens at once (no blank or "Opening post…" frame) and the member read follows behind it;
  // without one, the card stays up until the read lands. Never navigates.
  const join = async () => {
    if (joining.current || result?.access !== 'joinable' || result.canSelfJoin !== true || !result.join) return;
    joining.current = true; setBusy(true);
    const owns = recoveryOwner(user?.id), name = verseDisplayName(result.verse);
    const carried = result.packet && String(result.packet.content?.contentId) === id ? result.packet : null;
    try {
      let response;
      try { response = await axios.post('/rora/main/verses/join', result.join); }
      catch { if (owns() && alive.current) failRora('Could not join this Verse. Try again.'); return; }
      if (!owns() || !alive.current) return;
      if (response?.data?.alreadyJoined !== true) confirmVerseJoined(name);
      setArrived(true);
      if (carried) {
        setResult({ access: 'member', packet: carried });
        void read().catch(() => {});
        return;
      }
      await read().catch(failure => { if (owns() && alive.current && ![401, 403, 404].includes(failure?.response?.status)) failRora('This post could not be opened. Try again.'); });
    } finally { joining.current = false; if (owns() && alive.current) setBusy(false); }
  };
  const shareTarget = packet ? { type: 'verse-post', id, packet, canonicalUrl: postShareUrl(id),
    title: packet.verse?.verseName || 'Share this post', internalShare: { contentId: id, contentType: 'verse_post' } } : null;
  if (packet) return <>
    <PostOpenView state={postOpenState(packet)} packet={packet} onClose={onClose} savedLayout={shared.savedLayout === true} seamless={arrived}
      onToggleLike={() => act('like')} onSave={() => act('save')} onComment={() => setComments(true)} onShare={() => setSharing(true)}
      onEnterVerse={() => {
        const path = getSafeNavigationTarget(packet.enterVerseUrl || packet.payload?.actions?.find(action => action.key === 'enter_verse')?.endpoint, { allowExternal: false });
        if (!path) return;
        const conversation = shared.conversationReturn;
        const origin = rememberDeepLinkOrigin(buildDeepLinkOrigin(conversation
          ? { pathname: conversation.path, state: conversation.state }
          : location));
        onClose();
        navigate(toClientPath(path), { state: deepLinkDestinationState(origin) });
      }}
      onMention={authorId => { if (Number(authorId) > 0) { onClose(); void openProfileForUser(authorId); } }} />
    {comments ? <MainCommentsSheet packet={packet} open onClose={() => setComments(false)} /> : null}
    <ShareSheetModal open={sharing} target={shareTarget} onClose={() => setSharing(false)} />
  </>;
  const openPreview = () => {
    if (/^\/main\/[^/]+\/preview$/.test(result?.previewPath || '')) requestClose(() => navigate(result.previewPath, { state: { versePreviewOrigin: { path: `${location.pathname}${location.search}`, state: location.state } } }));
  };
  const portalRoot = document.querySelector('.main-shell-root') || document.body;
  const overlayDown = event => { if (event.target === event.currentTarget) requestClose(); };
  const exitEnd = event => { if (closing && event.target === event.currentTarget) finishClose(); };
  if (joinCard) {
    const hero = String(result.verse?.heroImageUrl || '').trim();
    return createPortal(<div ref={layer} className={`main-shared-verse-overlay is-join${closing ? ' is-closing' : ''}`} onMouseDown={overlayDown}>
      <section ref={card} className="rora-verse-join-card" role="dialog" aria-modal="true" aria-labelledby="rora-verse-join-title" tabIndex={-1} onAnimationEnd={exitEnd}>
        {hero ? <ProtectedImage src={hero} alt="" aria-hidden="true" className="rora-verse-join-hero" draggable={false} referrerPolicy="no-referrer" /> : null}
        <div className="rora-verse-join-shade" aria-hidden="true" />
        <div className="rora-verse-join-copy" id="rora-verse-join-title">
          <span>Would You like to join</span>
          <NativeVerseTitle as="strong" className="rora-verse-join-name" packet={verseDisplayPacket(result.verse)}>{verseDisplayName(result.verse)}</NativeVerseTitle>
          <span>To view this post?</span>
        </div>
        <div className="rora-verse-join-actions">
          {result.canSelfJoin === true ? <button type="button" className="is-join" disabled={busy} aria-busy={busy || undefined} onClick={join}>Join</button> : null}
          <button type="button" className="is-preview" onClick={openPreview}>Preview</button>
          <button type="button" className="is-cancel" onClick={() => requestClose()}>Cancel</button>
        </div>
      </section>
    </div>, portalRoot);
  }
  return createPortal(<div ref={layer} className={`main-shared-verse-overlay${closing ? ' is-closing' : ''}`} onMouseDown={overlayDown}><section ref={card} className="main-shared-verse-dialog" role="dialog" aria-modal="true" aria-label="Shared post" tabIndex={-1}
    style={contentHeight === null ? undefined : { height: contentHeight }}
    onAnimationEnd={exitEnd}>
    <div ref={content} className="main-shared-verse-content">
    <button type="button" className="main-shared-verse-close" aria-label="Close post" onClick={() => requestClose()}><X size={20} aria-hidden="true" /></button>
    {!result && !error ? <p role="status">Opening post…</p> : null}
    {error ? <p role="alert">{error} <button type="button" onClick={() => read().catch(() => {})}>Try again</button></p> : null}
    {result?.access === 'locked' ? <><h3>Invite-only Verse</h3><p>This Verse is invite-only.</p></> : null}
    </div>
    {packet && comments ? <MainCommentsSheet packet={packet} open onClose={() => setComments(false)} /> : null}
    <ShareSheetModal open={sharing} target={shareTarget} onClose={() => setSharing(false)} />
  </section></div>, portalRoot);
}
