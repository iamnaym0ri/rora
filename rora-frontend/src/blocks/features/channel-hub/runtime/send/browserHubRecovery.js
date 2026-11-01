import { recoveryStore } from '../../../../../platform/browserRecovery.js';
import { nativeSessionBoundary as boundary } from '../../../../../platform/sessionBoundary.js';
import { createScopedDraftMemory, composerScopeKey, HUB_DRAFT_MAX_SCOPES } from './scopedDraftMemory.js';
export function createBrowserHubRecovery() {
  const memory = createScopedDraftMemory();
  const failedDrafts = new Map();
  const generation = boundary.capture();
  const allowed = account => boundary.current(generation) && String(boundary.account()) === String(account);
  return {
    draftMemory: {
      load(scope) {
        if (!allowed(scope.accountId)) return memory.load(scope);
        if (failedDrafts.has(composerScopeKey(scope))) return failedDrafts.get(composerScopeKey(scope));
        return recoveryStore.get(scope.accountId, `draft:hub:1:${composerScopeKey(scope)}`) || memory.load(scope);
      },
      save(scope, draft) {
        const value = memory.save(scope, draft);
        if (allowed(scope.accountId) && !recoveryStore.put(scope.accountId, `draft:hub:1:${composerScopeKey(scope)}`, value)) {
          const key = composerScopeKey(scope);
          failedDrafts.delete(key);
          failedDrafts.set(key, { ...value, storageNotice: 'This draft could not be saved on this device. Copy the text before leaving.' });
          while (failedDrafts.size > HUB_DRAFT_MAX_SCOPES) failedDrafts.delete(failedDrafts.keys().next().value);
          return failedDrafts.get(key);
        }
        failedDrafts.delete(composerScopeKey(scope));
        return value;
      },
      clear(scope) { failedDrafts.delete(composerScopeKey(scope)); memory.clear(scope); if (allowed(scope.accountId)) recoveryStore.remove(scope.accountId, `draft:hub:1:${composerScopeKey(scope)}`); },
      // Controller disposal releases memory; logout cleanup is owned by the
      // common session boundary and must not erase a draft on ordinary unmount.
      clearAll() { failedDrafts.clear(); memory.clearAll(); },
    },
    stageStore: {
      removeAndFlush(key) { const account = key.split(':')[0]; return allowed(account) && recoveryStore.removeAndFlush(account, `draft:hub-stages:${key}`); },
      load(key) { const account = key.split(':')[0]; return allowed(account) ? recoveryStore.get(account, `draft:hub-stages:${key}`) : null; },
      save(key, value) { const account = key.split(':')[0]; return allowed(account) && recoveryStore.put(account, `draft:hub-stages:${key}`, value); },
      flush: () => recoveryStore.flush(),
      remove(key) { const account = key.split(':')[0]; if (allowed(account)) recoveryStore.remove(account, `draft:hub-stages:${key}`); },
    },
    actionStore: {
      removeAndFlush(key) { const account = key.split(':')[0]; return allowed(account) && recoveryStore.removeAndFlush(account, `action:hub:1:${key}`); },
      load(key) { const account = key.split(':')[0]; return allowed(account) ? recoveryStore.get(account, `action:hub:1:${key}`) : null; },
      save(key, value) { const account = key.split(':')[0]; return allowed(account) && recoveryStore.put(account, `action:hub:1:${key}`, value, 'action'); },
      flush: () => recoveryStore.flush(),
      remove(key) { const account = key.split(':')[0]; if (allowed(account)) recoveryStore.remove(account, `action:hub:1:${key}`); },
    },
  };
}
