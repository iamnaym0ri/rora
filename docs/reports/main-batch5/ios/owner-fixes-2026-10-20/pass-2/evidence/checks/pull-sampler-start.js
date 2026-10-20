// Temporary in-memory diagnostic (no storage, removed by pull-sampler-stop.js): samples the pull every frame
// and logs touch events (cancelable, defaultPrevented after dispatch) to spot WKWebView bounce fighting the pull.
if (window.__ownerFixesPullStop) window.__ownerFixesPullStop();
const root = document.querySelector('.main-profile-section'), grid = root.querySelector(':scope > .main-profile-grid'), ind = root.querySelector('.main-profile-pull-indicator');
const t0 = performance.now(), frames = [], touches = []; let raf = 0, on = true;
const sample = () => { if (!on) return; const cs = ind ? getComputedStyle(ind) : null;
  const shell = root.querySelector('.main-profile-stream-shell');
  frames.push({ t: Math.round(performance.now() - t0), st: root.scrollTop, ss: shell ? shell.scrollTop : null, ssMax: shell ? shell.scrollHeight - shell.clientHeight : null, ready: root.classList.contains('is-pull-ready'), ob: getComputedStyle(root).overscrollBehaviorY, doc: document.scrollingElement?.scrollTop ?? null, vvTop: visualViewport.offsetTop, vvPage: visualViewport.pageTop,
    active: root.classList.contains('is-pull-active'), drag: root.classList.contains('is-pull-dragging'), pull: root.style.getPropertyValue('--profile-pull'), op: root.style.getPropertyValue('--profile-pull-opacity'),
    gridTop: Math.round(grid.getBoundingClientRect().top * 10) / 10, gridTf: getComputedStyle(grid).transform, indOp: cs ? cs.opacity : null, indTf: cs ? cs.transform : null, spin: ind ? ind.classList.contains('is-refreshing') : null });
  if (frames.length < 3000) raf = requestAnimationFrame(sample); };
const log = e => { const rec = { type: e.type, t: Math.round(performance.now() - t0), y: e.touches[0]?.clientY ?? e.changedTouches[0]?.clientY, cancelable: e.cancelable };
  touches.push(rec); setTimeout(() => { rec.prevented = e.defaultPrevented; }, 0); };
for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) window.addEventListener(k, log, { capture: true, passive: true });
raf = requestAnimationFrame(sample);
window.__ownerFixesPullTrace = { frames, touches };
window.__ownerFixesPullStop = () => { on = false; cancelAnimationFrame(raf); for (const k of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) window.removeEventListener(k, log, { capture: true }); };
return { installed: true, rootScrollTop: root.scrollTop, gridFound: !!grid, indicatorFound: !!ind };
