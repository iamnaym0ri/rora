import { useEffect, useRef, useState } from 'react';
import axios from '../../../axios.jsx';
import { useMain } from '../../useMain.js';
import JoinedFeedPost from '../../feed/JoinedFeedPost.jsx';
import JoinedPostChrome from '../../feed/JoinedPostChrome.jsx';
import { getVerseMeta } from '../../utils/verseVisuals.js';
import { sharedPostReadPath, validateSharedPostRead } from '../lib/sharedPostRead.js';

const noop = () => {};
export default function SharedFeedPost({ sharedContent, threadId, messageId, onOpenPost }) {
  const { user } = useMain();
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
      if (!controller.signal.aborted) setRead({ key, packet: result.packet });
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
  return <div ref={root} className="main-dm-feed-post">
    {current?.packet ? <div role="button" tabIndex={0} aria-label="Open shared post" onClick={onOpenPost} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpenPost(); } }}>
      <div inert className="main-live-feed-post"><JoinedPostChrome packet={current.packet} onSave={noop}>
        <JoinedFeedPost packet={current.packet} meta={getVerseMeta(current.packet.verse?.verseKey)} mobileMode onToggleLike={noop} onComment={noop} onSave={noop} onShare={noop} />
      </JoinedPostChrome></div>
    </div> : current?.gone ? <p className="main-dm-feed-post-gone" role="status">This post is no longer available.</p>
      : current?.error ? <button type="button" onClick={() => setRetry(value => value + 1)}>Couldn’t load this post. Try again</button> : <p role="status">Loading shared post…</p>}
  </div>;
}
