import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import axios from '../../../axios.jsx';
import { useMain } from '../../useMain.js';
import JoinedFeedPost from '../../feed/JoinedFeedPost.jsx';
import JoinedPostChrome from '../../feed/JoinedPostChrome.jsx';
import { getVerseMeta } from '../../utils/verseVisuals.js';
import { buildDeepLinkOrigin, deepLinkDestinationState, rememberDeepLinkOrigin } from '../../utils/deepLinkReturn.js';
import { sharedPostReadPath, validateSharedPostRead } from '../lib/sharedPostRead.js';
import { sharedPostEnterAction } from '../lib/sharedPostEnter.js';

const noop = () => {};

// Release 2.2.19c: was the tap on the card's Enter? The card stays inert (its stats and menu do nothing in a DM), so a
// tap lands on the wrapper; its point tells Enter (any recipe's, marked data-post-enter) from the rest of the card.
function tappedEnter(rootElement, event) {
  const rect = rootElement?.querySelector('[data-post-enter]')?.getBoundingClientRect();
  return Boolean(rect && rect.width > 0 && rect.height > 0 && Number.isFinite(event?.clientX)
    && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom);
}

export default function SharedFeedPost({ sharedContent, threadId, messageId, onOpenPost, conversationReturn }) {
  const { user } = useMain();
  const navigate = useNavigate();
  const location = useLocation();
  const root = useRef(null);
  const [visible, setVisible] = useState(false), [read, setRead] = useState(null), [retry, setRetry] = useState(0);
  const key = `${user?.id}:${threadId}:${messageId}:${sharedContent.contentId}`;
  useEffect(() => {
    const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); } }, { rootMargin: '100px' });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || !user?.id) return undefined;
    const controller = new AbortController();
    const load = async () => {
      const { data } = await axios.get(sharedPostReadPath({ contentId: sharedContent.contentId, threadId, messageId }), { signal: controller.signal });
      const result = validateSharedPostRead(data, sharedContent.contentId);
      if (!result.packet) throw Error('Missing shared post');
      if (!controller.signal.aborted) setRead({ key, packet: result.packet, access: result.access, previewPath: result.previewPath || null });
    };
    // Release 2.2.18: a post deleted (or held) after it was shared answers 404 post_unavailable. That is final, so it
    // says so, with no Try again that can never succeed; any other failure can still be retried.
    void load().catch((error) => {
      if (controller.signal.aborted) return;
      const gone = error?.response?.status === 404 && error?.response?.data?.code === 'post_unavailable';
      setRead({ key, error: true, gone });
    });
    return () => controller.abort();
  }, [key, visible, retry, sharedContent.contentId, threadId, messageId, user?.id]);
  const current = read?.key === key ? read : null;
  // Release 2.2.19c (owner): Enter enters. A member lands on the post in its Verse, and the Verse's Back returns to this
  // conversation. A reader who may join goes to the Verse's preview, which keeps the post only while it is open
  // (pendingPostEntry in its own navigation state): Join or Enter there lands on the post, leaving it drops it.
  const enter = () => {
    const action = sharedPostEnterAction(current, sharedContent);
    if (action.kind === 'open') { onOpenPost(); return; }
    // This conversation, with its thread and reading place (the Messages screen's own return, as the post dialog uses);
    // the bare location would come back to the list.
    const conversation = conversationReturn?.() || null;
    const here = conversation?.path
      ? { path: conversation.path, state: conversation.state ?? null }
      : { path: `${location.pathname}${location.search}`, state: location.state ?? null };
    const origin = buildDeepLinkOrigin({ pathname: here.path, state: here.state });
    if (action.kind === 'enter') {
      navigate(action.path, { state: deepLinkDestinationState(rememberDeepLinkOrigin(origin)) });
      return;
    }
    navigate(action.previewPath, { state: {
      versePreviewOrigin: { path: here.path, state: here.state },
      pendingPostEntry: { path: action.path, origin },
    } });
  };
  const onCardClick = event => { if (tappedEnter(root.current, event)) enter(); else onOpenPost(); };
  return <div ref={root} className="main-dm-feed-post">
    {/* Refinement list 01: `data-row-gesture="card"` lets a swipe to reply or a hold start on the card (MessageRow); a
        tap is still the card's and opens the post. */}
    {current?.packet ? <div role="button" tabIndex={0} aria-label="Open shared post" data-row-gesture="card" onClick={onCardClick} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpenPost(); } }}>
      <div inert className="main-live-feed-post"><JoinedPostChrome packet={current.packet} onSave={noop}>
        <JoinedFeedPost packet={current.packet} meta={getVerseMeta(current.packet.verse?.verseKey)} mobileMode onToggleLike={noop} onComment={noop} onSave={noop} onShare={noop} />
      </JoinedPostChrome></div>
    </div> : null}
    {/* The card's Enter is inert, so keyboards and screen readers get their own (visually hidden) Enter. */}
    {current?.packet ? <button type="button" className="rora-sr-only" onClick={enter}>Enter verse</button>
      : current?.gone ? <p className="main-dm-feed-post-gone" role="status">This post is no longer available.</p>
      : current?.error ? <button type="button" onClick={() => setRetry(value => value + 1)}>Couldn’t load this post. Try again</button> : <p role="status">Loading shared post…</p>}
  </div>;
}
