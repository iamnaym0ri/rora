async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  const origin = 'http://127.0.0.1:4194';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="navy"/><rect x="30" width="60" height="60" fill="lime"/></svg>';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname === 'b4-media.invalid') return route.fulfill({ status: url.pathname.includes('denied') ? 403 : url.pathname.includes('missing') ? 404 : 200,
      contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' }, body: svg });
    return route.abort();
  });
  await page.addInitScript(() => {
    if (window.__mediaReads) return;
    const original = window.fetch;
    window.__mediaReads = [];
    window.fetch = (input, options) => {
      if (String(input).includes('b4-media.invalid')) window.__mediaReads.push({ url: String(input), credentials: options?.credentials, cache: options?.cache });
      return original(input, options);
    };
  });
  await page.goto(`${origin}/output/playwright/main-batch4-share-search/index.html?native`);
  await page.waitForFunction(() => window.__fb3?.openShare);
  const results = [];
  for (const kind of ['verse-post', 'post']) {
    await page.evaluate(kind => {
      window.__fb3.friends = ['allowed', 'denied', 'missing', null].map((media, index) => ({ userId: 100 + index, username: `friend${index}`, displayName: `Friend ${index}`, profilePicture: media ? `https://b4-media.invalid/media/${kind}/${media}.svg` : null }));
      window.__fb3.shareTarget = { type: kind, id: 100, canonicalUrl: 'https://example.invalid/fixture', title: 'Fixture work', internalShare: { contentId: 100, contentType: kind === 'verse-post' ? 'verse_post' : 'post' } };
      window.__fb3.openShare();
    }, kind);
    const images = page.locator('.main-share-sheet-friend-avatar');
    await page.waitForFunction(() => document.querySelectorAll('.main-share-sheet-friend-avatar').length === 3 && [...document.querySelectorAll('.main-share-sheet-friend-avatar')].every(img => img.complete && img.naturalWidth > 0));
    const actual = await images.evaluateAll(nodes => nodes.map(node => ({ src: node.getAttribute('src'), natural: [node.naturalWidth, node.naturalHeight], box: [node.getBoundingClientRect().width, node.getBoundingClientRect().height], radius: getComputedStyle(node).borderRadius, fit: getComputedStyle(node).objectFit, state: node.dataset.mediaState, gated: node.dataset.mediaGated })));
    assert(actual[0].src.startsWith('blob:') && actual[0].natural[0] > 0 && actual[0].natural[0] / actual[0].natural[1] === 2, 'permitted bytes decoded via native blob: ' + JSON.stringify(actual));
    assert(actual.slice(1).every(row => row.state === 'error' && row.src === '/brand/default-avatar.png'), 'denied/missing use profile fallback');
    assert(actual.every(row => Math.abs(row.box[0] - 42) < .01 && Math.abs(row.box[1] - 42) < .01 && row.radius === '50%' && row.fit === 'cover' && row.gated === 'true'), 'fixed circular authorized/fallback crop');
    const absent = await page.locator('.main-share-sheet-avatar-fallback').evaluate(node => ({ width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height, radius: getComputedStyle(node).borderRadius }));
    assert(absent.width === 42 && absent.height === 42 && absent.radius === '50%', 'null descriptor initials circular');
    results.push({ kind, actual, absent });
    await page.locator('.main-share-sheet-close').click();
    await page.locator('.main-share-sheet-card').waitFor({ state: 'detached' });
  }
  const reads = await page.evaluate(() => window.__mediaReads);
  assert(reads.length === 6 && reads.every(row => row.credentials === 'include' && row.cache === 'no-store'), 'one credentialed read per descriptor; no fallback authorization bypass: ' + JSON.stringify(reads));
  assert(await page.evaluate(() => window.__fb3.requests.every(r => r.method === 'get')), 'no social write');
  return { isolatedNativeModeSimulation: true, results, reads, actualProductionDescriptorsAndDecodeUnverified: true };
}
