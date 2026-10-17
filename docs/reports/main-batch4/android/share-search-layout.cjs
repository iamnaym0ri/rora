async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.setViewportSize({ width: 414, height: 896 });
  await page.goto('http://127.0.0.1:4194/output/playwright/main-batch4-share-search/index.html');
  await page.waitForFunction(() => window.__fb3?.openShare);
  const search = page.getByRole('button', { name: 'Search again for Fixture history' });
  const swipe = async (start, end) => search.evaluate((node, {start, end}) => {
    node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9, pointerType: 'touch', clientX: start, clientY: 100 }));
    node.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', clientX: end, clientY: 102 }));
    node.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9, pointerType: 'touch', clientX: end, clientY: 102 }));
  }, {start, end});
  await swipe(280, 120);
  await page.waitForFunction(() => document.querySelector('.main-recent-search-item').classList.contains('is-revealed'));
  const remove = page.getByRole('button', { name: 'Remove recent search', exact: true });
  const searchGeometry = await remove.evaluate(node => {
    const icon = node.querySelector('span'), svg = node.querySelector('svg');
    return { hit: node.getBoundingClientRect().toJSON(), circle: icon.getBoundingClientRect().toJSON(), radius: getComputedStyle(icon).borderRadius, svg: svg.getBoundingClientRect().toJSON(), transform: node.nextElementSibling.style.transform, tabIndex: node.tabIndex };
  });
  assert(searchGeometry.hit.width === 76 && searchGeometry.hit.height === 50, 'reveal hit target');
  assert(searchGeometry.circle.width === 32 && searchGeometry.circle.height === 32 && searchGeometry.radius === '50%', 'true small circle');
  assert(Math.abs(searchGeometry.svg.x + 8 - searchGeometry.circle.x - 16) < .1 && Math.abs(searchGeometry.svg.y + 8 - searchGeometry.circle.y - 16) < .1, 'centered X');
  assert(searchGeometry.transform === 'translateX(-76px)' && searchGeometry.tabIndex === 0, 'existing reveal distance');
  await swipe(120, 280);
  await page.waitForFunction(() => !document.querySelector('.main-recent-search-item').classList.contains('is-revealed'));
  assert(await page.locator('.main-recent-search-delete').evaluate(node => node.tabIndex === -1 && node.getAttribute('aria-hidden') === 'true'), 'hidden remove not focusable');
  assert(await page.evaluate(() => window.__fb3.history.length === 1 && !window.__fb3.selected.length), 'swipes preserve history and do not search');
  await page.evaluate(() => {
    const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ff00aa"/></svg>');
    window.__fb3.shareTarget = { type: 'verse-post', id: 100, canonicalUrl: 'https://example.invalid/fixture', title: 'Synthetic work', preview: { mediaUrls: [image], text: 'Local preview '.repeat(50) }, internalShare: { contentId: 100, contentType: 'verse_post' } };
    window.__fb3.openShare();
  });
  const card = page.locator('.main-share-sheet-card'), body = card.locator('.main-share-sheet-body');
  await card.waitFor();
  await page.waitForFunction(() => document.querySelector('.main-share-sheet-card').getAnimations().every(a => a.playState === 'finished'));
  await page.waitForFunction(() => [...document.querySelectorAll('.main-share-sheet-body img')].every(img => img.complete && img.naturalWidth));
  const bounds = async () => card.evaluate(node => {
    const chrome = node.querySelector('.main-share-sheet-chrome'), body = node.querySelector('.main-share-sheet-body');
    return { card: node.getBoundingClientRect().toJSON(), chrome: chrome.getBoundingClientRect().toJSON(), body: body.getBoundingClientRect().toJSON(), cardScroll: node.scrollTop, bodyScroll: body.scrollTop, overflow: getComputedStyle(node).overflowY, chromePosition: getComputedStyle(chrome).position, background: getComputedStyle(chrome).backgroundColor };
  });
  const before = await bounds();
  await body.evaluate(node => { node.scrollTop = 431; });
  const after = await bounds();
  assert(after.bodyScroll > 0 && !after.cardScroll && after.overflow === 'hidden', 'only body scrolls');
  assert(after.chrome.y === before.chrome.y && after.chrome.height === before.chrome.height && after.body.y >= after.chrome.bottom, 'no scrolled work beneath header');
  assert(after.chromePosition === 'relative' && after.background === 'rgb(0, 0, 0)', 'opaque header outside scroller');
  await card.locator('.main-share-sheet-close').click();
  await card.waitFor({ state: 'detached' });
  assert(await page.evaluate(() => window.__fb3.requests.every(r => r.method === 'get')), 'no fixture mutation');
  // Functional remove only in this isolated history array, including keyboard reveal.
  await search.focus(); await page.keyboard.press('ArrowLeft');
  await remove.click();
  assert(await page.evaluate(() => window.__fb3.history.length === 0), 'isolated history removal');
  assert(await page.evaluate(() => !document.querySelector('[inert]') && document.scrollingElement.scrollTop === 0), 'cleanup');
  return { browserAndSyntheticPointerOnly: true, searchGeometry, before, after, historyPreservedUntilIsolatedDelete: true, noServerMutation: true };
}
