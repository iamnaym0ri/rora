import { createContext, useContext, useEffect, useRef } from 'react';
import useDismissLayer from '../../platform/useDismissLayer.js';

export const CommandPageGuard = createContext(null);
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
    const isolated = new Map();
    const isolate = node => { if (node && !isolated.has(node)) { isolated.set(node, node.inert); node.inert = true; } };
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
      for (const [node, inert] of isolated) node.inert = inert;
      if (origin?.isConnected && (document.activeElement === document.body || !document.activeElement?.isConnected)) origin.focus({ preventScroll: true });
    };
  }, [guard, open]);
}
