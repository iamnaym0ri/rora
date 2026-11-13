import { createContext, useContext, useEffect, useRef } from 'react';
import useDismissLayer from '../../platform/useDismissLayer.js';
import { holdBackgroundInert } from '../../utils/backgroundInert.js';

export const CommandPageGuard = createContext(null);
// Nested task pages share the panel's existing visible/native Back owner.
export function useCommandPageBack(active, onBack) {
  const guard = useContext(CommandPageGuard);
  const latest = useRef(onBack); latest.current = onBack;
  useDismissLayer(active, () => latest.current());
  useEffect(() => {
    if (!active || !guard) return undefined;
    const handler = () => { latest.current(); return true; };
    guard.current = handler;
    return () => { if (guard.current === handler) guard.current = null; };
  }, [active, guard]);
}
// The visible panel Back and native Back dismiss the same inner decision first.
export function useCommandDecision(open, close) {
  const guard = useContext(CommandPageGuard);
  const latest = useRef(close); latest.current = close;
  useDismissLayer(open, () => latest.current());
  useEffect(() => {
    if (!open) return undefined;
    const handler = () => { latest.current(); return true; };
    if (guard) guard.current = handler;
    const origin = document.activeElement;
    const panel = origin?.closest?.('.v-command-panel');
    const page = origin?.closest?.('.ch-tasks');
    // Release 2.2.17 (owner item 9, freezes): shared, counted holds; see utils/backgroundInert.js.
    const isolated = new Map();
    const isolate = node => { if (node && !isolated.has(node)) isolated.set(node, holdBackgroundInert(node)); };
    if (panel && page) {
      isolate(panel.querySelector('.v-command-panel-search'));
      let branch = page;
      while (branch.parentElement && branch.parentElement !== panel) {
        for (const sibling of branch.parentElement.children) if (sibling !== branch) isolate(sibling);
        branch = branch.parentElement;
      }
    }
    return () => {
      if (guard?.current === handler) guard.current = null;
      for (const release of isolated.values()) release();
      if (origin?.isConnected && (document.activeElement === document.body || !document.activeElement?.isConnected)) origin.focus({ preventScroll: true });
    };
  }, [guard, open]);
}
