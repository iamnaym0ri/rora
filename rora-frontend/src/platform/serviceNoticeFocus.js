import { nativeSessionBoundary } from './sessionBoundary.js';

// A pointer click need not focus its button in WebKit. Associate only requests
// dispatched by that activation with its return target, never an arbitrary
// last-clicked control from an earlier task. References live in memory only.
let activation = null;
let interaction = 0;

export function trackServiceActivations(doc = document) {
  let timer;
  const outsideNotice = event => !event.target?.closest?.('.rora-service-layer');
  const invalidate = event => {
    if (!outsideNotice(event)) return;
    interaction += 1;
    activation = null;
  };
  const click = event => {
    if (!outsideNotice(event)) return;
    invalidate(event);
    const node = event.target?.closest?.('button, a[href], [role="button"], [tabindex]');
    if (!node || node.matches(':disabled') || node.closest('[inert], [hidden], [aria-hidden="true"]')) return;
    const version = interaction, path = doc.location.pathname, session = nativeSessionBoundary.capture();
    const current = () => interaction === version && nativeSessionBoundary.current(session) && doc.location.pathname === path;
    activation = () => current() && node.isConnected && !node.matches(':disabled') && node.getClientRects().length
      && !node.closest('[inert], [hidden], [aria-hidden="true"]') ? node : false;
    activation.isCurrent = current;
    clearTimeout(timer);
    // Axios request interceptors run in microtasks after the click handler.
    timer = setTimeout(() => { activation = null; }, 0);
  };
  for (const event of ['pointerdown', 'keydown', 'focusin']) doc.addEventListener(event, invalidate, true);
  doc.addEventListener('click', click, true);
  return () => {
    for (const event of ['pointerdown', 'keydown', 'focusin']) doc.removeEventListener(event, invalidate, true);
    doc.removeEventListener('click', click, true);
    clearTimeout(timer); activation = null; interaction += 1;
  };
}

export const captureServiceReturnFocus = () => activation;
