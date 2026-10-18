import { useLayoutEffect } from 'react';
import { pinchFrame, pinchTransform } from './pinchGeometry.js';

const MEDIA = '.main-media-single img, .main-media-single video, .main-media-carousel-slide img, .main-media-carousel-slide video, .main-recipe-media img, .main-recipe-media video, img.vf-media-hero, video.vf-media-hero, .main-shared-post-gallery img, .main-shared-post-gallery video';
let zoomOwner = null;

export default function useFeedMediaZoom(ref) {
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return undefined;
    let session, frame, timer, suppressUntil = 0;
    let videoControls = null;
    const restoreControls = () => {
      if (!videoControls) return;
      const { media, value } = videoControls;
      videoControls = null;
      if (value === null) media.removeAttribute('controls'); else media.setAttribute('controls', value);
    };
    const restore = (resume = true) => {
      clearTimeout(timer); cancelAnimationFrame(frame);
      if (!session) { restoreControls(); return; }
      const { media, placeholder, style, parent, sibling, topLayer, popover, layer, scroller, scrollTop, anchor } = session;
      if (topLayer) {
        if (media.matches(':popover-open')) media.hidePopover();
        if (popover === null) media.removeAttribute('popover'); else media.setAttribute('popover', popover);
      } else if (parent.isConnected) {
        const playing = media.tagName === 'VIDEO' && !media.paused;
        parent.insertBefore(media, placeholder.isConnected ? placeholder : (sibling?.parentNode === parent ? sibling : null));
        if (resume && playing && media.paused && document.visibilityState === 'visible') void media.play().catch(() => {});
      }
      media.classList.remove('main-feed-zoom-media', 'is-returning');
      if (style === null) media.removeAttribute('style'); else media.setAttribute('style', style);
      placeholder.remove(); layer?.remove();
      if (scroller?.isConnected) {
        scroller.scrollTop = scrollTop;
        if (anchor) scroller.style.overflowAnchor = anchor; else scroller.style.removeProperty('overflow-anchor');
      }
      session = null;
      restoreControls();
      if (zoomOwner === host) zoomOwner = null;
    };
    const stop = event => {
      if (session || Date.now() < suppressUntil) { event.preventDefault(); event.stopImmediatePropagation(); }
    };
    const start = event => {
      // WebKit's native video recognizer can enter fullscreen before the
      // second finger. Suspend controls at the first contact, preserving the
      // original node, decoder, time and play/pause state. Restore after all
      // fingers leave (or after zoom settles), including cancellation.
      const touched = event.target.closest?.('video');
      if (!session && !zoomOwner && !videoControls && touched?.matches(MEDIA) && host.contains(touched) && touched.controls) {
        videoControls = { media: touched, value: touched.getAttribute('controls') };
        touched.controls = false;
      }
      if (session || zoomOwner || event.touches.length !== 2) return;
      const media = event.target.closest?.('img, video');
      if (!media?.matches(MEDIA) || !host.contains(media)) return;
      const rect = media.getBoundingClientRect();
      const other = event.touches[1];
      if (rect.width < 40 || rect.height < 40 || other.clientX < rect.left || other.clientX > rect.right || other.clientY < rect.top || other.clientY > rect.bottom) return;
      stop(event); event.preventDefault(); event.stopImmediatePropagation();
      const computed = getComputedStyle(media);
      // Copy these BEFORE any DOM write. Reading the live computed declaration
      // after inserting a placeholder can flush a double-height frame and make
      // Android's scroll anchoring move the feed by exactly the media height.
      const appearance = { display: computed.display, margin: computed.margin, objectFit: computed.objectFit,
        borderRadius: computed.borderRadius, position: computed.position };
      const scroller = parentScroller(media);
      const scrollTop = scroller?.scrollTop, anchor = scroller?.style.overflowAnchor;
      if (scroller) scroller.style.overflowAnchor = 'none';
      const placeholder = document.createElement('span');
      placeholder.setAttribute('aria-hidden', 'true');
      Object.assign(placeholder.style, { display: appearance.display === 'inline' ? 'inline-block' : appearance.display,
        width: `${rect.width}px`, height: `${rect.height}px`, flexShrink: '0', boxSizing: 'border-box', margin: appearance.margin });
      if (appearance.position === 'absolute') Object.assign(placeholder.style, { position: 'absolute', left: `${media.offsetLeft}px`, top: `${media.offsetTop}px` });
      const parent = media.parentNode, sibling = media.nextSibling;
      const topLayer = typeof media.showPopover === 'function';
      session = { media, placeholder, parent, sibling, topLayer, popover: media.getAttribute('popover'), style: media.getAttribute('style'), rect,
        scroller, scrollTop, anchor, start: pinchFrame(event.touches[0], event.touches[1]), ids: [...event.touches].map(touch => touch.identifier), ending: false };
      zoomOwner = host; parent.insertBefore(placeholder, media);
      media.classList.add('main-feed-zoom-media');
      // The top layer lifts the original node without reparenting or changing
      // a scrolling ancestor. In particular, a video's decoder keeps running.
      Object.assign(media.style, { position: 'fixed', inset: 'auto', left: `${rect.left}px`, top: `${rect.top}px`,
        width: `${rect.width}px`, height: `${rect.height}px`, maxWidth: 'none', maxHeight: 'none', margin: '0',
        border: '0', padding: '0', transformOrigin: '0 0', transform: 'translate3d(0,0,0) scale(1)',
        transition: 'none', objectFit: appearance.objectFit, borderRadius: appearance.borderRadius, pointerEvents: 'none', zIndex: '2147483001' });
      if (topLayer) { media.setAttribute('popover', 'manual'); media.showPopover(); }
      else {
        // Older WebKit has no top layer API. Keep the same media node and its
        // playback position; never create a second video/decoder.
        const layer = document.createElement('div'); layer.className = 'main-feed-zoom-layer'; document.body.appendChild(layer);
        const playing = media.tagName === 'VIDEO' && !media.paused;
        layer.appendChild(media); session.layer = layer;
        if (playing && media.paused) void media.play().catch(() => {});
      }
      if (scroller) scroller.scrollTop = scrollTop;
    };
    const move = event => {
      if (!session || session.ending) return;
      stop(event);
      const touches = session.ids.map(id => [...event.touches].find(touch => touch.identifier === id));
      if (touches.some(touch => !touch)) { finish(event); return; }
      const transform = pinchTransform(session.start, pinchFrame(...touches), session.rect);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (session && !session.ending) session.media.style.transform = `translate3d(${transform.x}px,${transform.y}px,0) scale(${transform.scale})`;
      });
    };
    const finish = event => {
      if (!session) { if (!event.touches?.length) restoreControls(); if (Date.now() < suppressUntil) stop(event); return; }
      stop(event); suppressUntil = Date.now() + 650;
      if (session.ending) return;
      session.ending = true; cancelAnimationFrame(frame);
      const destination = session.placeholder.getBoundingClientRect();
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240;
      session.media.style.transition = `transform ${duration}ms cubic-bezier(.2,.7,.2,1)`;
      session.media.style.transform = `translate3d(${destination.left - session.rect.left}px,${destination.top - session.rect.top}px,0) scale(1)`;
      session.media.classList.add('is-returning');
      if (session.layer) { session.layer.style.transition = `background ${duration}ms ease`; session.layer.style.background = 'transparent'; }
      timer = setTimeout(() => { session?.media.classList.remove('is-returning'); restore(); }, duration + 20);
    };
    const blur = () => { suppressUntil = Date.now() + 650; restore(false); };
    host.addEventListener('touchstart', start, { capture: true, passive: false });
    document.addEventListener('touchmove', move, { capture: true, passive: false });
    document.addEventListener('touchend', finish, { capture: true, passive: false });
    document.addEventListener('touchcancel', finish, { capture: true, passive: false });
    document.addEventListener('click', stop, true); host.addEventListener('dblclick', stop, true);
    document.addEventListener('visibilitychange', blur); window.addEventListener('blur', blur); window.addEventListener('resize', blur);
    return () => {
      restore(false); host.removeEventListener('touchstart', start, true); document.removeEventListener('touchmove', move, true);
      document.removeEventListener('touchend', finish, true); document.removeEventListener('touchcancel', finish, true);
      document.removeEventListener('click', stop, true); host.removeEventListener('dblclick', stop, true);
      document.removeEventListener('visibilitychange', blur); window.removeEventListener('blur', blur); window.removeEventListener('resize', blur);
    };
  }, [ref]);
}

function parentScroller(node) {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) return parent;
  }
  return null;
}
