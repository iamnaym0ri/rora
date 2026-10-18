import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import axios from '../../axios.jsx';
import { recoveryOwner } from '../../platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { confirmRora, failRora } from '../../platform/confirmRora.js';
import useDismissLayer from '../../platform/useDismissLayer.js';
import useModalFocus from '../mobile/useModalFocus.js';
import useBodyScrollLock from '../mobile/useBodyScrollLock.js';
import { useMain } from '../useMain.js';
import { buildSavePayload } from '../contracts/contentPacket.js';
import { resolveRenderer, RENDERER_COMPONENTS } from '../contracts/rendererRegistry.js';
import { getPacketFeedPresentation, getPacketVerseIdentity } from '../feed/joinedVerseBundles.js';
import JoinedPostChrome from '../feed/JoinedPostChrome.jsx';
import MainCommentsSheet from '../feed/MainCommentsSheet.jsx';
import ShareSheetModal from './ShareSheetModal.jsx';
import ProtectedImage from '../../components/media/ProtectedImage.jsx';
import ProtectedVideo from '../../components/media/ProtectedVideo.jsx';
import { RecipeActions } from './renderers/RecipePacketCards.jsx';
import { normalizeMedia, isVideoMime, isVideoUrl } from '../messages/lib/messageNormalize.js';
import useVersePresentation from '../feed/useVersePresentation.js';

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
  const { user } = useMain();
  const navigate = useNavigate(), location = useLocation();
  const [result, setResult] = useState(shared.access === 'locked' ? { access: 'locked' } : null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [comments, setComments] = useState(false), [sharing, setSharing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const card = useRef(null), layer = useRef(null), alive = useRef(true), joining = useRef(false);
  const id = String(shared.contentId || '');
  const read = useCallback(async () => {
    const owns = recoveryOwner(user?.id);
    if (!/^[1-9][0-9]{0,18}$/.test(id)) throw Error('Invalid post');
    const { data } = await axios.get(`/rora/main/feed/posts/${id}/packet`).catch(failure => {
      if (owns() && alive.current && [401, 403, 404].includes(failure?.response?.status)) { setResult(null); setError('This post is no longer available.'); }
      throw failure;
    });
    if (!owns() || !alive.current) return null;
    if (!['member', 'joinable', 'locked'].includes(data?.access) || data.access === 'member' && String(data.packet?.content?.contentId) !== id) throw Error('Invalid post response');
    setResult(data); setError('');
    return data;
  }, [id, user?.id]);
  useEffect(() => {
    alive.current = true;
    if (shared.access !== 'locked') void read().catch(failure => { if (alive.current) { setResult(null); setError([401, 403, 404].includes(failure?.response?.status) ? 'This post is no longer available.' : 'This post could not be opened.'); } });
    return () => { alive.current = false; };
  }, [read, shared.access]);
  useEffect(() => {
    if (!result && !error) return;
    const frame = requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('rora:share-destination-ready', { detail: { type: 'verse-post', id, token: shared.nativeLinkToken } })));
    return () => cancelAnimationFrame(frame);
  }, [result, error, id, shared.nativeLinkToken]);
  useDismissLayer(true, onClose); useBodyScrollLock(true);
  useModalFocus({ active: true, containerRef: card, layerRef: layer, onEscape: onClose });
  const packet = result?.access === 'member' ? result.packet : null;
  const presentation = getPacketFeedPresentation(packet), identity = getPacketVerseIdentity(packet);
  const fonts = useVersePresentation(packet, Boolean(packet), { workTitle: presentation.recipeKey === 'reader' });
  const media = normalizeMedia(packet?.payload?.mediaPresentation?.mediaItems || packet?.payload?.media);
  const native = packet?.payload?.extra?.recipeContent || {};
  const nativeRenderer = ['reader', 'showcase_wall', 'collection_atlas', 'discovery_loop'].includes(presentation.recipeKey);
  const Renderer = RENDERER_COMPONENTS[resolveRenderer(presentation.recipeKey || identity.verseKey, packet?.packetType, packet?.renderVariant)] || RENDERER_COMPONENTS.GenericPacketCard;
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
  const join = async () => {
    if (joining.current || result?.access !== 'joinable' || !result.join) return;
    joining.current = true; setBusy(true);
    const owns = recoveryOwner(user?.id);
    try {
      const response = await axios.post('/rora/main/verses/join', result.join);
      if (!owns() || !alive.current) return;
      if (response.status === 201) confirmRora('Joined', { celebrate: true });
      await read();
    } catch { if (owns() && alive.current) failRora('Could not join this Verse. Try again.'); }
    finally { joining.current = false; if (owns() && alive.current) setBusy(false); }
  };
  const shareTarget = packet ? { type: 'verse-post', id, packet, canonicalUrl: `https://rorasocial.com/s/verse-post/${id}`,
    title: packet.verse?.verseName || 'Share this post', internalShare: { contentId: id, contentType: 'verse_post' } } : null;
  return createPortal(<div ref={layer} className="main-shared-verse-overlay"><section ref={card} className="main-shared-verse-dialog" role="dialog" aria-modal="true" aria-label="Shared post" tabIndex={-1}>
    <button type="button" className="main-shared-verse-close" onClick={onClose}>Close</button>
    {!result && !error ? <p role="status">Opening post…</p> : null}
    {error ? <p role="alert">{error} <button type="button" onClick={() => read().catch(() => {})}>Try again</button></p> : null}
    {result?.access === 'locked' ? <><h3>Invite-only Verse</h3><p>This Verse is invite-only.</p></> : null}
    {result?.access === 'joinable' ? <><h3>Join this Verse</h3><p>Join to open and interact with this post.</p><div className="main-shared-verse-choices">
      <button type="button" disabled={busy} onClick={join}>Join</button><button type="button" onClick={onClose}>Cancel</button>
      <button type="button" onClick={() => { if (/^\/main\/[^/]+\/preview$/.test(result.previewPath || '')) { onClose(); navigate(result.previewPath, { state: { versePreviewOrigin: { path: `${location.pathname}${location.search}`, state: location.state } } }); } }}>Preview</button>
    </div></> : null}
    {packet ? <JoinedPostChrome packet={packet} onSave={() => act('save')}>
      <h3 className={fonts.title.className} style={fonts.title.style}>{packet.verse?.verseName}</h3>
      {expanded || !nativeRenderer ? <article className="main-shared-post-content">
        {native.title ? <h4 style={presentation.recipeKey === 'reader' ? { fontFamily: fonts.workFont } : undefined}>{native.title}</h4> : null}
        {media.length ? <div className="main-shared-post-gallery" aria-label="Post media">{media.map((item, index) => <div key={`${item.url}:${index}`}>
          {isVideoMime(item.type || item.kind) || item.kind === 'video' || isVideoUrl(item.url)
            ? <ProtectedVideo src={item.url} controls playsInline preload="metadata" />
            : <ProtectedImage src={item.url} alt={native.title || `Post image ${index + 1}`} />}
        </div>)}</div> : null}
        {packet.payload?.text || native.excerpt ? <p className="main-shared-post-text">{packet.payload?.text || native.excerpt}</p> : null}
        {native.statement ? <p>{native.statement}</p> : null}
        {native.credits ? <small>{native.credits}</small> : null}
        <RecipeActions packet={packet} hideEnter onToggleLike={() => act('like')} onComment={() => setComments(true)} onSave={() => act('save')} onShare={() => setSharing(true)} />
      </article> : <Renderer packet={packet} hideEnter onToggleLike={() => act('like')}
        onOpenOverlay={() => setExpanded(true)} onOpenAuthorProfile={authorId => { onClose(); navigate(`/profile/${authorId}`); }}
        onComment={() => setComments(true)} onSave={() => act('save')} onShare={() => setSharing(true)} />}
    </JoinedPostChrome> : null}
    {packet && comments ? <MainCommentsSheet packet={packet} open onClose={() => setComments(false)} /> : null}
    <ShareSheetModal open={sharing} target={shareTarget} onClose={() => setSharing(false)} />
  </section></div>, document.querySelector('.main-shell-root') || document.body);
}
