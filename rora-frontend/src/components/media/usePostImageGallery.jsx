import { useEffect, useState } from 'react';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';
import { postMediaView } from '../../main/contracts/postAdmission.js';
import { postImageScope } from './postImageScope.js';
import PostImageGallery from './PostImageGallery.jsx';

export default function usePostImageGallery({ post, items, verseId, scope = '', onIndexChange, videoMeta }) {
  const [opened, setOpened] = useState(null);
  const identity = postImageScope(post, verseId, scope);
  const account = nativeSessionBoundary.capture();
  const unavailable = postMediaView(post).unavailable;
  useEffect(() => setOpened(null), [identity, unavailable]);
  useEffect(() => nativeSessionBoundary.onReset(() => setOpened(null)), []);
  const visible = opened?.identity === identity && nativeSessionBoundary.current(opened.account)
    && !unavailable && items.some(item => item.url === opened.url);
  const open = (index = 0) => {
    if (unavailable || !nativeSessionBoundary.current(account) || !items[index]?.url) return;
    setOpened({ identity, account, url: items[index].url });
  };
  return { open, active: Boolean(visible), viewer: visible ? <PostImageGallery key={identity} post={post}
    items={items} verseId={verseId} startIndex={items.findIndex(item => item.url === opened.url)}
    onIndexChange={onIndexChange} videoMeta={videoMeta} onClose={() => setOpened(null)} /> : null };
}
