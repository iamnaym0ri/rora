const listeners = new Set();
export const subscribeRestoredDraft = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const notifyRestoredDraft = (account, key) => listeners.forEach(fn => fn(account, key));
