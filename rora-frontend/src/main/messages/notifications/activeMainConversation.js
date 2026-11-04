import { nativeSessionBoundary } from '../../../platform/sessionBoundary.js';
let current = null;
const listeners = new Set();
const announce = () => { for (const listener of listeners) listener(); };
export const activeMainConversation = {
  get: () => current?.threadId || null,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  claim(threadId) {
    const owner = { threadId: String(threadId) };
    current = owner; announce();
    return () => { if (current === owner) { current = null; announce(); } };
  },
};
nativeSessionBoundary.onReset(() => { current = null; announce(); });
