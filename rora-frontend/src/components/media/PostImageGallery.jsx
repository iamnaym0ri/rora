import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import useDismissLayer from '../../platform/useDismissLayer.js';
import useModalFocus from '../../main/mobile/useModalFocus.js';
import useBodyScrollLock from '../../main/mobile/useBodyScrollLock.js';
import { PostVideo } from '../../main/feed/PostMedia.jsx';
import { galleryVideo } from './postImageScope.js';
import PostViewerImage from './PostViewerImage.jsx';
import ImageSaveAction from './ImageSaveAction.jsx';
import './image-viewer.css';

export default function PostImageGallery({ post, items, verseId, startIndex = 0, onIndexChange, videoMeta, onClose }) {
  const panel = useRef(null), trigger = useRef(document.activeElement);
  const [index, setIndex] = useState(startIndex);
  const selected = Math.min(Math.max(index, 0), items.length - 1), item = items[selected];
  const shift = delta => {
    const next = (selected + delta + items.length) % items.length;
    setIndex(next); onIndexChange?.(next);
  };
  useDismissLayer(true, onClose);
  useModalFocus({ active: true, containerRef: panel, layerRef: panel, onEscape: onClose, returnFocus: () => trigger.current });
  useBodyScrollLock(true);
  useLayoutEffect(() => { const dialog = panel.current; dialog.showModal(); return () => dialog.close(); }, []);
  const start = Number(videoMeta?.trimStartMs) / 1000, end = Number(videoMeta?.trimEndMs) / 1000;
  const cover = Number(videoMeta?.coverTimeMs) / 1000;
  return createPortal(<dialog ref={panel} className="rora-image-viewer rora-post-gallery" aria-label="Post image viewer" tabIndex={-1}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onKeyDown={event => { if (!event.defaultPrevented && event.target.tagName !== 'VIDEO' && ['ArrowLeft', 'ArrowRight'].includes(event.key) && items.length > 1) {
      event.preventDefault(); event.stopPropagation(); shift(event.key === 'ArrowLeft' ? -1 : 1);
    } }}>
    <button type="button" className="rora-image-viewer-close" aria-label="Close image" onClick={onClose}><X size={22} /></button>
    {item && (galleryVideo(item) ? <PostVideo key={item.url} post={post} src={item.url} controls tabIndex={0} preload="metadata" className="rora-post-gallery-video"
      onLoadedMetadata={event => { const seek = Number.isFinite(cover) ? cover : start; if (seek > 0) { try { event.currentTarget.currentTime = seek; } catch { /* media not ready */ } } }}
      onPlay={event => { if (Number.isFinite(start) && event.currentTarget.currentTime < start) event.currentTarget.currentTime = start; }}
      onTimeUpdate={event => { if (Number.isFinite(end) && end > 0 && event.currentTarget.currentTime >= end) { event.currentTarget.pause(); event.currentTarget.currentTime = start > 0 ? start : 0; } }} />
      : <PostViewerImage key={item.url} post={post} src={item.url} alt={item.name || 'Post image'} onClose={onClose} onNext={items.length > 1 ? () => shift(1) : undefined} />)}
    {item && !galleryVideo(item) && <ImageSaveAction key={`${verseId}:${item.url}`} verseId={verseId}
      attachment={{ url: item.url, type: item.type || 'image', name: item.name || 'Image' }} onNativeExport={() => { panel.current?.close(); onClose(); }} />}
    {items.length > 1 && <>
      <button type="button" className="rora-post-gallery-nav is-left" aria-label="Previous media" onClick={() => shift(-1)}><ChevronLeft /></button>
      <button type="button" className="rora-post-gallery-nav is-right" aria-label="Next media" onClick={() => shift(1)}><ChevronRight /></button>
      <span className="rora-post-gallery-count">{selected + 1}/{items.length}</span>
    </>}
  </dialog>, document.body);
}
