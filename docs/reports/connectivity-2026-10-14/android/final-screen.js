(() => ({atUtc:new Date().toISOString(),route:location.pathname,online:navigator.onLine,
  title:document.querySelector('#account-state-title')?.textContent,
  accountStatus:document.querySelector('.rora-account-state')?.getAttribute('data-account-status'),
  accountCode:document.querySelector('.rora-account-state')?.getAttribute('data-account-code'),
  fetchNative:/native code/.test(String(fetch)),transactionNative:/native code/.test(String(IDBDatabase.prototype.transaction)),
  injectedHooks:Object.getOwnPropertyNames(window).filter(n=>/^__(c7|r[2-9]|r10|availabilityProbe)/i.test(n)),
  focusedTag:document.activeElement?.tagName,keyboardCover:window.__roraKeyboardCover||0
}))()
