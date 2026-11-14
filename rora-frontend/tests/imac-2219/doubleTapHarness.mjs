// The real useDoubleTapAction, run with stand-ins for React and a clock the test moves.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../src/utils/useDoubleTapAction.js', import.meta.url), 'utf8')
  .replace(/^import .*;\r?\n/m, '').replace('export function useDoubleTapAction', 'function useDoubleTapAction');

export function loadDoubleTap() {
  const timers = new Map(); let id = 0; let now = 1000;
  const context = vm.createContext({
    useCallback: fn => fn, useEffect: () => {}, useRef: value => ({ current: value }),
    window: { setTimeout: (fn) => { timers.set(++id, fn); return id; }, clearTimeout: key => timers.delete(key) },
    Date: { now: () => now },
  });
  vm.runInContext(`${source};globalThis.hook = useDoubleTapAction;`, context);
  return {
    hook: context.hook,
    advance: ms => { now += ms; },
    flush: () => { for (const [key, fn] of [...timers]) { timers.delete(key); fn(); } },
    pending: () => timers.size,
  };
}

export const touch = (x, y) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }], preventDefault() {} });

