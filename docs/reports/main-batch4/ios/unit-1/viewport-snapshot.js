// Async-function body for the existing wi.py read-only inspector helper.
// No focus, scrolling, navigation, storage, network, listeners, or DOM writes.
// No text values, user names, URLs, credentials, or message content collected.
const rect = element => {
  if (!element) return null;
  const r = element.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom };
};
const describe = element => {
  if (!element) return null;
  const style = getComputedStyle(element);
  return {
    tag: element.tagName, id: element.id, classes: String(element.className || ''),
    rect: rect(element), inert: element.inert, insideInert: !!element.closest('[inert]'),
    ariaHidden: element.getAttribute('aria-hidden'),
    scrollTop: element.scrollTop, scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight, position: style.position,
    overflowX: style.overflowX, overflowY: style.overflowY,
    overscrollY: style.overscrollBehaviorY, touchAction: style.touchAction,
    transform: style.transform, contain: style.contain,
    top: style.top, bottom: style.bottom, height: style.height,
  };
};
const shell = document.querySelector('.main-shell-root.is-phone');
const sheet = document.querySelector('.main-comments-sheet');
const active = document.activeElement;
const viewport = window.visualViewport;
const style = shell && getComputedStyle(shell);
return {
  at: new Date().toISOString(), path: location.pathname, visibility: document.visibilityState,
  layout: { innerWidth, innerHeight, scrollX, scrollY },
  visual: viewport && { width: viewport.width, height: viewport.height, offsetTop: viewport.offsetTop,
    offsetLeft: viewport.offsetLeft, pageTop: viewport.pageTop, pageLeft: viewport.pageLeft, scale: viewport.scale },
  root: [document.documentElement, document.body, document.getElementById('root')].map(describe),
  shell: describe(shell), layer: describe(sheet?.parentElement), sheet: describe(sheet),
  scrim: describe(sheet?.parentElement?.querySelector('.main-mobile-scrim')),
  sheetBody: describe(sheet?.querySelector('.main-mobile-sheet-body')),
  composer: describe(sheet?.querySelector('.main-comments-input-row textarea')),
  editor: describe(sheet?.querySelector('.rora-comment-editor textarea')),
  active: { ...describe(active), selectionStart: active?.selectionStart, selectionEnd: active?.selectionEnd },
  shellVariables: Object.fromEntries(['--mobile-keyboard-inset', '--mobile-visible-top', '--mobile-visible-height']
    .map(key => [key, style?.getPropertyValue(key)])),
  shellChildren: Array.from(shell?.children || []).map(describe),
  dialogCount: document.querySelectorAll('[role="dialog"]').length,
  inertCount: document.querySelectorAll('[inert]').length,
};
