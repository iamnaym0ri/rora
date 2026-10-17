async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.setViewportSize({ width: 414, height: 896 });
  await page.goto('http://127.0.0.1:4194/output/playwright/main-batch4-share-search/index.html');
  await page.waitForFunction(() => window.__fb3?.openShare);
  await page.getByRole('button', { name: 'Search again for Fixture history' }).press('ArrowLeft');
  await page.waitForFunction(() => document.querySelector('.main-recent-search-row').getAnimations().every(a => a.playState === 'finished'));
  const engine = page.context().browser().browserType().name();
  const out = `C:/rw/main-b4/rora-frontend/output/playwright/main-batch4-share-search/${engine}`;
  await page.screenshot({ path: `${out}-search.png` });
  await page.evaluate(() => {
    const media = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#ff00aa"/></svg>');
    window.__fb3.shareTarget = { type: 'verse-post', id: 100, canonicalUrl: 'https://example.invalid/fixture', title: 'Synthetic work', preview: { mediaUrls: [media], text: 'Local preview '.repeat(50) }, internalShare: { contentId: 100, contentType: 'verse_post' } };
    window.__fb3.openShare();
  });
  const card = page.locator('.main-share-sheet-card');
  await card.waitFor();
  const transition = await card.evaluate(node => {
    const overlay = node.parentElement, header = node.querySelector('.main-share-sheet-chrome');
    const animations = overlay.getAnimations({ subtree: true });
    const frames = [0, 50, 150].map(time => {
      animations.forEach(a => { a.pause(); a.currentTime = time; });
      const h = header.getBoundingClientRect(), b = node.querySelector('.main-share-sheet-body').getBoundingClientRect();
      return { time, opacity: [overlay, node, header].map(el => getComputedStyle(el).opacity), background: getComputedStyle(header).backgroundColor, bodyBelowHeader: b.top >= h.bottom - .01 };
    });
    animations.forEach(a => a.finish());
    return frames;
  });
  assert(transition.every(f => f.opacity.every(o => o === '1') && f.background === 'rgb(0, 0, 0)' && f.bodyBelowHeader), 'entry remains opaque with clipped body');
  await page.waitForFunction(() => [...document.querySelectorAll('.main-share-sheet-body img')].every(img => img.complete && img.naturalWidth));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => document.querySelector('.main-share-sheet-overlay').getAnimations({ subtree: true }).every(a => a.playState === 'finished'));
  await page.screenshot({ path: `${out}-before.png` });
  await card.locator('.main-share-sheet-body').evaluate(node => { node.scrollTop = 431; });
  await page.screenshot({ path: `${out}-after.png` });
  const geometry = await card.evaluate(node => ({ card: node.getBoundingClientRect().toJSON(), header: node.querySelector('.main-share-sheet-chrome').getBoundingClientRect().toJSON(), dpr: devicePixelRatio }));
  // Real browser pointer events exercise the existing grip; this is not phone input.
  const grip = await card.locator('.main-share-sheet-handle').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down(); await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2 + 130, { steps: 6 });
  await page.mouse.up();
  await page.waitForFunction(() => document.querySelector('.main-share-sheet-overlay.is-closing'));
  const closing = await card.evaluate(node => [node.parentElement, node, node.querySelector('.main-share-sheet-chrome')].map(el => getComputedStyle(el).opacity));
  assert(closing.every(o => o === '1'), 'dismissal keeps sheet opaque');
  await card.waitFor({ state: 'detached' });
  assert(await page.evaluate(() => window.__fb3.requests.every(r => r.method === 'get') && !document.querySelector('[inert]')), 'read-only fixture and isolation cleanup');
  return { browserOnly: true, transition, closing, geometry, screenshots: [`${engine}-search.png`, `${engine}-before.png`, `${engine}-after.png`] };
}
