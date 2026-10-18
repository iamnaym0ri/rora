// Read-only passive instrumentation. Does not cancel touch or change viewport policy.
if (window.__b5Pinch) throw new Error('Previous probe still installed');
const target = document.getElementById('b5-video');
const list = document.querySelector('.main-packet-list');
const state = { target: target?.tagName, frames: [], events: [], started: performance.now() };
const sample = () => ({ t: Math.round(performance.now() - state.started),
  scale: visualViewport.scale, offsetTop: visualViewport.offsetTop, offsetLeft: visualViewport.offsetLeft,
  scrollX, scrollY, feedScroll: list?.scrollTop,
  media: target?.getBoundingClientRect().toJSON(), transform: target ? getComputedStyle(target).transform : null,
  paused: target?.paused, currentTime: target?.currentTime, controls: target?.controls, fullscreen: target?.webkitDisplayingFullscreen, presentation: target?.webkitPresentationMode, duration: target?.duration, zoomNodes: document.querySelectorAll('.main-feed-zoom-media,.main-feed-zoom-layer').length, popover: target?.matches(':popover-open') });
const event = e => state.events.push({ type: e.type, trusted: e.isTrusted, touches: e.touches?.length, scale: e.scale, ...sample() });
const types = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'gesturestart', 'gesturechange', 'gestureend', 'pointerup', 'pointercancel', 'webkitbeginfullscreen', 'webkitendfullscreen'];
types.forEach(type => document.addEventListener(type, event, { capture: true, passive: true }));
const timer = setInterval(() => { if (state.frames.length < 1500) state.frames.push(sample()); }, 16);
window.__b5Pinch = { state, stop: () => { clearInterval(timer); types.forEach(type => document.removeEventListener(type, event, true)); delete window.__b5Pinch; return state; } };
return sample();
