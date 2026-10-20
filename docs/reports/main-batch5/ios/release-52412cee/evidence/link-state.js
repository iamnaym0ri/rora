// Read-only inspection after a native Notes tap; not itself touch evidence.
for (let i = 0; i < 50; i++) {
  const opening = document.querySelector('.native-share-opening');
  const pending = [...document.querySelectorAll('[role=status]')].some(e => /Opening|Loading/.test(e.textContent));
  if (!opening && !pending && i > 2) break;
  await new Promise(resolve => setTimeout(resolve, 200));
}
return {
  path: location.pathname, search: location.search, visibility: document.visibilityState,
  timeOrigin: performance.timeOrigin, nativeOpening: !!document.querySelector('.native-share-opening'),
  headings: [...document.querySelectorAll('h1,h2,h3')].filter(e => e.getBoundingClientRect().height).map(e => e.textContent).slice(0, 12),
  dialogs: [...document.querySelectorAll('[role=dialog]')].map(e => ({ label: e.getAttribute('aria-label'), text: e.textContent.slice(0, 180) })),
  alerts: [...document.querySelectorAll('[role=alert]')].map(e => e.textContent.slice(0, 180)),
  focusedPosts: document.querySelectorAll('.main-profile-stream-shell.is-focused-posts').length,
};
