const EDITABLE = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]), textarea, select, [contenteditable="true"]';

export function sheetKeyboardViewport({ layoutHeight, visualHeight, visualTop = 0, scale = 1, nativeCover = 0 }) {
  const top = Math.max(0, visualTop);
  const bottom = Math.min(layoutHeight, top + visualHeight, layoutHeight - Math.max(0, nativeCover));
  return { top, bottom, open: nativeCover > 80 || (scale <= 1.05 && layoutHeight - visualHeight > 80) };
}

// DOM controller shared by the React hook and the isolated keyboard fixture.
// Never change page coordinates, body padding, or the focused field's position.
export function anchorSheetToKeyboard(surface, { nativeCover = () => 0, subscribeNative = () => () => {} } = {}) {
  const viewport = window.visualViewport;
  const layer = surface.closest('.main-share-sheet-overlay, .main-mobile-sheet-layer, .main-surface-modal-overlay, .av-sheet');
  const properties = ['height', 'min-height', 'max-height', 'translate', 'animation'];
  const original = new Map(properties.map(key => [key, [surface.style.getPropertyValue(key), surface.style.getPropertyPriority(key)]]));
  const originalReveal = surface.getAttribute('data-field-reveal');
  const originalLayout = layer?.style.getPropertyValue('--sheet-layout-height') || '';
  let layoutHeight = Math.max(document.documentElement.clientHeight, window.innerHeight);
  let layoutWidth = window.innerWidth, restingHeight = null, anchored = false, lift = 0, frame = 0;
  surface.setAttribute('data-field-reveal', 'contained');

  const reset = (cleanup = false) => {
    for (const [key, [value, priority]] of original) {
      // Restoring the entry animation on keyboard hide would replay the rise.
      if (key === 'animation' && !cleanup) continue;
      if (value) surface.style.setProperty(key, value, priority);
      else surface.style.removeProperty(key);
    }
    surface.classList.remove('is-keyboard-anchored');
    surface.style.removeProperty('--anchored-sheet-height');
    anchored = false; lift = 0;
  };
  const measureViewport = () => sheetKeyboardViewport({
    layoutHeight,
    visualHeight: viewport?.height ?? window.innerHeight,
    visualTop: viewport?.offsetTop || 0,
    scale: viewport?.scale || 1,
    nativeCover: nativeCover(),
  });
  const reveal = field => {
    for (let node = field.parentElement; node && node !== surface; node = node.parentElement) {
      if (!/(auto|scroll)/.test(getComputedStyle(node).overflowY) || node.scrollHeight <= node.clientHeight) continue;
      const fieldBox = field.getBoundingClientRect(), box = node.getBoundingClientRect();
      const delta = fieldBox.bottom > box.bottom - 8 ? fieldBox.bottom - box.bottom + 8
        : fieldBox.top < box.top + 8 ? fieldBox.top - box.top - 8 : 0;
      if (delta) node.scrollTop += delta;
      break;
    }
  };
  const sync = () => {
    frame = 0;
    if (!surface.isConnected) return;
    if (layoutWidth !== window.innerWidth) {
      reset(); restingHeight = null; layoutWidth = window.innerWidth;
      layoutHeight = Math.max(document.documentElement.clientHeight, window.innerHeight);
    }
    const view = measureViewport();
    if (!view.open) {
      if (anchored) reset();
      layoutHeight = Math.max(document.documentElement.clientHeight, window.innerHeight);
      layer?.style.setProperty('--sheet-layout-height', `${layoutHeight}px`);
      restingHeight = surface.getBoundingClientRect().height;
      return;
    }
    const field = document.activeElement;
    // An underlying sheet must not follow another overlay's focus.
    if (!surface.contains(field) || !field.matches?.(EDITABLE)) return;
    if (restingHeight === null) restingHeight = surface.getBoundingClientRect().height;
    // Half sheets keep their height. An expanded sheet that cannot physically
    // fit retains a visible header/composer and scrolls within the available area.
    // A sheet may cap how much of the space above the keyboard it takes
    // (--sheet-keyboard-max, a fraction), so its handle stays reachable for
    // a swipe down instead of sitting under the status bar.
    const cap = parseFloat(getComputedStyle(surface).getPropertyValue('--sheet-keyboard-max')) || 1;
    const available = Math.max(0, Math.min(view.bottom - view.top - 8, (view.bottom - view.top) * Math.min(1, Math.max(.3, cap))));
    const height = Math.min(restingHeight, available);
    surface.style.animation = 'none';
    surface.style.setProperty('--anchored-sheet-height', `${height}px`);
    for (const key of ['height', 'min-height', 'max-height']) surface.style.setProperty(key, `${height}px`);
    surface.classList.add('is-keyboard-anchored');
    // translate is separate from the handle's transform/exit animation.
    const unliftedBottom = surface.getBoundingClientRect().bottom + lift;
    lift = Math.max(0, unliftedBottom - view.bottom);
    surface.style.translate = `0px ${-lift}px`;
    anchored = true;
    reveal(field);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(sync); };
  const focusIn = () => {
    if (!measureViewport().open) restingHeight = surface.getBoundingClientRect().height;
    schedule();
  };
  layer?.style.setProperty('--sheet-layout-height', `${layoutHeight}px`);
  surface.addEventListener('focusin', focusIn);
  surface.addEventListener('input', schedule);
  viewport?.addEventListener('resize', schedule);
  viewport?.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  const unsubscribe = subscribeNative(schedule);
  sync();
  return () => {
    cancelAnimationFrame(frame); unsubscribe(); reset(true);
    surface.removeEventListener('focusin', focusIn);
    surface.removeEventListener('input', schedule);
    viewport?.removeEventListener('resize', schedule);
    viewport?.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    if (originalLayout) layer?.style.setProperty('--sheet-layout-height', originalLayout);
    else layer?.style.removeProperty('--sheet-layout-height');
    if (originalReveal === null) surface.removeAttribute('data-field-reveal');
    else surface.setAttribute('data-field-reveal', originalReveal);
  };
}
