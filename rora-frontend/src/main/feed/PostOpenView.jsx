import usePostImageGallery from '../../components/media/usePostImageGallery.jsx';
import { postImageVerseId } from '../../components/media/postImageScope.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import { PostImage, PostVideo, PostEmptyMedia, RemovedPost } from './PostMedia.jsx';
import { postMediaView } from '../contracts/postAdmission.js';
import MentionRichText from '../components/MentionRichText.jsx';
import { RecipeActions } from '../components/renderers/RecipePacketCards.jsx';
import VerseName from './VerseName.jsx';
import useVersePresentation from './useVersePresentation.js';
import { getPacketFeedPresentation, getPacketVerseIdentity } from './joinedVerseBundles.js';
import { normalizeMediaItem, isVideoMedia } from './packetMedia.js';
import useDismissLayer from '../../platform/useDismissLayer.js';
import useModalFocus from '../mobile/useModalFocus.js';
import useBodyScrollLock from '../mobile/useBodyScrollLock.js';
import { exitMs } from '../../platform/motionPreference.js';
import usePostSwipeDown from './usePostSwipeDown.js';
import { packetCountPostId } from './postCounts.js';
import useVerseLiveStats, { applyLiveCounts, readLiveCounts } from '../../verses/useVerseLiveStats.js';

export function postOpenState(packet, startIndex = 0) {
  const recipeKey = String(getPacketFeedPresentation(packet).recipeKey || '').toLowerCase();
  const mediaItems = (packet?.payload?.mediaPresentation?.mediaItems || []).map(normalizeMediaItem).filter(item => item.url);
  return { packet, recipeKey, mediaItems, startIndex, postKey: String(packet?.packetId || packet?.content?.contentId || ''),
    text: String(packet?.payload?.text || 'Shared on Main.'), nativeContent: packet?.payload?.extra?.recipeContent || {} };
}

// Release 2.2.19p (owner, 21 Nov: a tall Showcase work was cut off at the bottom). The open view is capped (80% of
// the screen on a phone) and its picture gets what the title block or caption leaves, but the picture's own height
// cap (main.css) is fixed and could not know that block's height. This measures the room the picture really has and
// writes it on the shell as `--post-open-media-room`; main.css takes the smaller of the two, so a picture is never
// taller than before, and a tall one is shown whole.
const POST_OPEN_MEDIA_FLOOR = 160;
function fitOverlayMedia(shell) {
  const frame = shell?.querySelector(':scope > .main-feed-post-overlay-frame');
  if (!frame) return undefined;
  const fit = () => {
    // Only a resolved length: anything else leaves the fixed cap alone.
    const cap = /^\d+(\.\d+)?px$/.test(getComputedStyle(shell).maxHeight) ? Number.parseFloat(getComputedStyle(shell).maxHeight) : NaN;
    if (!Number.isFinite(cap)) { shell.style.removeProperty('--post-open-media-room'); return; }
    const frameStyle = getComputedStyle(frame);
    const frameEdges = ['borderTopWidth', 'borderBottomWidth', 'paddingTop', 'paddingBottom']
      .reduce((sum, key) => sum + (Number.parseFloat(frameStyle[key]) || 0), 0);
    // Everything in the shell but the picture's frame: its padding and border, the gaps, the title block or caption.
    const rest = shell.offsetHeight - frame.offsetHeight;
    shell.style.setProperty('--post-open-media-room', `${Math.max(POST_OPEN_MEDIA_FLOOR, Math.floor(cap - rest - frameEdges))}px`);
  };
  fit();
  // The title block can settle after the first paint (the Verse's name, a font); the picture's own size never
  // changes the room, so only the frame's siblings are watched.
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  for (const child of shell.children) if (child !== frame) observer?.observe(child);
  window.addEventListener('resize', fit);
  return () => { observer?.disconnect(); window.removeEventListener('resize', fit); shell.style.removeProperty('--post-open-media-room'); };
}

// This is the Joined feed's open view, shared by Saved and DMs.
// The caller owns packet authorization and actions; this component only presents it.
// Release 2.2.19 (owner item 15): `savedLayout` (Saved only) lays a post out as the Reader preview is: the X in a
// header above the picture, "1/2" over the picture's top right, the caption from the start, then its stats and
// Enter along the foot. The joined feed and DMs keep the view as it was.
export default function PostOpenView({ state, packet = state.packet, onClose, onToggleLike: togglePacketLike,
  onComment: openComments, onSave: toggleSave, onShare: openShareModal, onEnterVerse: enterVerseFromPacket, onMention: openMentionProfile,
  savedLayout = false, shareIncrement = 0, seamless = false }) {
  const postOverlayState = postOpenState(packet, state.startIndex);
  const removed = postMediaView(packet).removed;
  const savedOpen = savedLayout && !removed && !['reader', 'showcase_wall'].includes(postOverlayState.recipeKey);
  const previewPresentation = useVersePresentation(packet, state.recipeKey === 'reader', { workTitle: true });
  const portalRoot = useRef(document.querySelector('.main-shell-root') || document.body);
  // Refinement list 02 (owner, 22 Nov 2026): the open post's numbers follow its Verse's live stats in place (the
  // feed holding this packet takes the change, verses/useVerseLiveStats.js); a reconnect or a return to the front
  // re-reads this one post's counts, quietly.
  const livePostId = packetCountPostId(packet) || (/^[1-9]\d{0,18}$/.test(String(packet?.content?.contentId ?? '')) ? String(packet.content.contentId) : null);
  useVerseLiveStats({ verseId: getPacketVerseIdentity(packet).verseId, enabled: Boolean(livePostId),
    refreshShown: () => readLiveCounts(livePostId).then(counts => { if (counts) applyLiveCounts(livePostId, counts); }) });
  const [postOverlayClosing, setPostOverlayClosing] = useState(false);
  const [overlayActiveIndex, setIndex] = useState(state.startIndex || 0);
  const postOverlayShellRef = useRef(null), overlayViewportRef = useRef(null), timer = useRef(null), backdropRef = useRef(null), outsideTap = useRef(null);
  const latestClose = useRef(onClose); latestClose.current = onClose;
  const closePostOverlay = useCallback(() => {
    if (timer.current) return;
    setPostOverlayClosing(true);
    timer.current = setTimeout(() => latestClose.current?.(), exitMs(240));
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  useModalFocus({ active: true, containerRef: postOverlayShellRef, onEscape: closePostOverlay });
  useDismissLayer(true, closePostOverlay); useBodyScrollLock(true);
  usePostSwipeDown(postOverlayShellRef, backdropRef, closePostOverlay);
  // Refinement list 01 (owner, 21 Nov 2026): one tap outside the post closes it, the Joined feed included. Pointer
  // events, not the compatibility mousedown a touch may never produce: a tap that starts and ends on the backdrop
  // (not a drag, not a second finger) closes; the backdrop stays up through the exit, so the tap's own click lands
  // on it and never on what is underneath.
  const backdropPointerDown = event => {
    outsideTap.current = event.target === event.currentTarget && event.isPrimary !== false
      ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  };
  const backdropPointerUp = event => {
    const down = outsideTap.current;
    outsideTap.current = null;
    if (!down || down.id !== event.pointerId || event.target !== event.currentTarget) return;
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 10) return;
    closePostOverlay();
  };
  const overlayMediaItems = postOverlayState.mediaItems, overlayMediaCount = overlayMediaItems.length;
  const scrollOverlayToIndex = (next, behavior = 'smooth') => {
    if (!overlayMediaCount) return;
    const index = (next + overlayMediaCount) % overlayMediaCount, viewport = overlayViewportRef.current;
    viewport?.scrollTo({ left: index * viewport.clientWidth, behavior }); setIndex(index);
  };
  const shiftPostOverlay = delta => scrollOverlayToIndex(overlayActiveIndex + delta);
  const onOverlayViewportScroll = event => {
    const viewport = event.currentTarget;
    setIndex(Math.max(0, Math.min(overlayMediaCount - 1, Math.round(viewport.scrollLeft / (viewport.clientWidth || 1)))));
  };
  useEffect(() => { const viewport = overlayViewportRef.current; if (viewport) viewport.scrollLeft = (state.startIndex || 0) * viewport.clientWidth; }, [state.postKey, state.startIndex]);
  const imageGallery = usePostImageGallery({ post: packet, items: overlayMediaItems, verseId: postImageVerseId(packet), onIndexChange: index => scrollOverlayToIndex(index, 'auto') });
  const fitsMedia = !removed && overlayMediaCount > 0 && postOverlayState.recipeKey !== 'reader';
  useLayoutEffect(() => fitOverlayMedia(fitsMedia ? postOverlayShellRef.current : null), [fitsMedia, savedOpen]);
  return createPortal(
        <div
          ref={backdropRef}
          className={`main-feed-post-overlay-backdrop${postOverlayClosing ? " is-closing" : ""}${seamless ? " is-seamless" : ""}`}
          role="dialog"
          aria-modal="true"
          aria-label="Post"
          onPointerDown={backdropPointerDown}
          onPointerUp={backdropPointerUp}
          onPointerCancel={() => { outsideTap.current = null; }}
          onClick={event => { if (event.target === event.currentTarget) event.preventDefault(); }}
        >
          <div
            ref={postOverlayShellRef}
            className={`main-feed-post-overlay-shell${postOverlayState.recipeKey === "reader" ? " is-reader-preview" : ""}${savedOpen ? " is-saved-open" : ""}`}
            onMouseDown={(event) => event.stopPropagation()}
          >
            {imageGallery.viewer}
            {removed ? <>
              <button type="button" className="main-subtle-close" style={{ justifySelf: 'end', width: 48, height: 48, display: 'grid', placeItems: 'center' }} aria-label="Close post" onClick={closePostOverlay}><X size={17} /></button>
              <RemovedPost post={packet} />
            </> : <>
            {postOverlayState.recipeKey === "reader" || savedOpen ? <header className="main-reader-preview-header">
              <strong><VerseName packet={postOverlayState.packet} presentation={previewPresentation} /></strong>
              <button type="button" className="main-subtle-close" aria-label={savedOpen ? "Close post" : "Close preview"} onClick={closePostOverlay}><X size={17} /></button>
            </header> : null}
            <div className={`main-feed-post-overlay-frame${postOverlayState.recipeKey === "reader" ? " is-reader-work" : ""}${postOverlayState.recipeKey === "showcase_wall" ? " is-showcase-work" : ""}`}>
              {postOverlayState.recipeKey === "reader" ? (
                <article className="main-feed-reader-overlay">
                  <span>{postOverlayState.nativeContent?.topic || "Reader work"}</span>
                  <h3 style={{ fontFamily: previewPresentation.workFont }}>{postOverlayState.nativeContent?.title || "Untitled work"}</h3>
                  {postOverlayState.nativeContent?.sourceLabel ? <small>{postOverlayState.nativeContent.sourceLabel}</small> : null}
                  <div>{postOverlayState.text}</div>
                </article>
              ) : null}
              {postOverlayState.recipeKey !== "reader" && overlayMediaCount > 0 ? (
                <div
                  ref={overlayViewportRef}
                  className="main-feed-post-overlay-viewport"
                  onScroll={onOverlayViewportScroll}
                >
                  {overlayMediaItems.map((item, index) => (
                    <div key={`overlay-media-${postOverlayState?.postKey}-${index}`} className="main-feed-post-overlay-slide">
                      {isVideoMedia(item) ? (
                        <PostVideo post={packet}
                          src={item.url}
                          controls
                          autoPlay={index === overlayActiveIndex}
                          preload="metadata"
                          className="main-feed-post-overlay-media"
                        />
                      ) : (
                        <PostImage post={packet} role="button" tabIndex={0} aria-label="Open image"
                          onClick={event => { event.currentTarget.focus({ preventScroll: true }); imageGallery.open(index); }}
                          onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); imageGallery.open(index); } }}
                          src={item.url}
                          alt={postOverlayState.text || "Focused post"}
                          className="main-feed-post-overlay-media"
                        />
                      )}
                    </div>
                  ))}
                </div>
              ) : postOverlayState.recipeKey !== "reader" ? (
                <PostEmptyMedia post={packet} />
              ) : null}

              {overlayMediaCount > 1 ? (
                <>
                  <button
                    type="button"
                    className="main-feed-post-overlay-nav is-left"
                    onClick={() => shiftPostOverlay(-1)}
                    aria-label="Previous media"
                    title="Previous media"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    className="main-feed-post-overlay-nav is-right"
                    onClick={() => shiftPostOverlay(1)}
                    aria-label="Next media"
                    title="Next media"
                  >
                    <ChevronRight size={18} />
                  </button>
                  <div className="main-feed-post-overlay-indicator">{overlayActiveIndex + 1}/{overlayMediaCount}</div>
                  <div className="main-feed-post-overlay-dots">
                    {overlayMediaItems.map((_, index) => (
                      <button
                        key={`overlay-dot-${postOverlayState?.postKey}-${index}`}
                        type="button"
                        className={`main-feed-post-overlay-dot${index === overlayActiveIndex ? " is-active" : ""}`}
                        onClick={() => scrollOverlayToIndex(index)}
                        aria-label={`Go to media ${index + 1}`}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </div>
            {postOverlayState.recipeKey === "showcase_wall" ? (
              <div className="main-feed-showcase-overlay-meta">
                <div>
                  <span><VerseName packet={packet} presentation={previewPresentation} /></span>
                  <h3>{postOverlayState.nativeContent?.title || "Untitled work"}</h3>
                  {[postOverlayState.nativeContent?.medium, postOverlayState.nativeContent?.year, postOverlayState.nativeContent?.series].filter(Boolean).length ? (
                    <p>{[postOverlayState.nativeContent?.medium, postOverlayState.nativeContent?.year, postOverlayState.nativeContent?.series].filter(Boolean).join(" · ")}</p>
                  ) : null}
                  {postOverlayState.nativeContent?.statement ? <p>{postOverlayState.nativeContent.statement}</p> : null}
                  {postOverlayState.nativeContent?.credits ? <small>Credits · {postOverlayState.nativeContent.credits}</small> : null}
                </div>
                <button type="button" onClick={() => { enterVerseFromPacket(postOverlayState.packet); closePostOverlay(); }}>
                  Enter Verse <ExternalLink size={14} />
                </button>
              </div>
            ) : postOverlayState.recipeKey === "reader" ? (
              <div className="main-feed-reader-overlay-footer">
                <RecipeActions packet={packet} shareIncrement={shareIncrement}
                  onToggleLike={togglePacketLike}
                  onComment={openComments} onSave={toggleSave} onShare={openShareModal} onEnterVerse={enterVerseFromPacket} hideEnter compact />
                <button type="button" onClick={() => { enterVerseFromPacket(postOverlayState.packet); closePostOverlay(); }}>
                  Enter Verse <ExternalLink size={14} />
                </button>
              </div>
            ) : (
              <p className="main-feed-post-overlay-caption">
                <MentionRichText text={postOverlayState.text || "Shared on Main."} mentionClassName="main-mention-inline-btn" onMentionClick={openMentionProfile} />
              </p>
            )}
            {savedOpen ? (
              <div className="main-feed-reader-overlay-footer">
                <RecipeActions packet={packet} shareIncrement={shareIncrement}
                  onToggleLike={togglePacketLike}
                  onComment={openComments} onSave={toggleSave} onShare={openShareModal} onEnterVerse={enterVerseFromPacket} hideEnter compact />
                <button type="button" className="main-saved-open-enter" onClick={() => { enterVerseFromPacket(postOverlayState.packet); closePostOverlay(); }}>
                  <ExternalLink size={14} aria-hidden="true" />Enter
                </button>
              </div>
            ) : null}
            {/* Release 2.2.18 (owner item 4): every opened post has its X at the top right (Reader's is in its
                header). Last in the order, so focus still starts on the post; Back and the backdrop also close. */}
            {postOverlayState.recipeKey !== "reader" && !savedOpen ? (
              <button type="button" className="main-feed-post-overlay-close" aria-label="Close post" onClick={closePostOverlay}>
                <X size={20} aria-hidden="true" />
              </button>
            ) : null}
            </>}
          </div>
        </div>
, portalRoot.current);
}
