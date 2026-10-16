async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4194';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="navy"/></svg>';
  const mediaRequests = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (!['b4-media.invalid', 'b4-external.invalid'].includes(url.hostname)) return route.abort();
    mediaRequests.push(url.href);
    return route.fulfill({ status: url.pathname.includes('denied') ? 403 : url.hostname === 'b4-external.invalid' ? 404 : 200,
      headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' },
      contentType: 'image/svg+xml', body: url.pathname.includes('corrupt') || url.hostname === 'b4-external.invalid' ? 'not decodable image bytes' : svg });
  });
  await page.addInitScript(() => {
    if (window.__decodeRecorder) return;
    window.__decodeRecorder = true;
    window.__decodeErrors = [];
    document.addEventListener('error', event => {
      if (event.target.matches?.('.main-share-sheet-friend-avatar')) window.__decodeErrors.push(event.target.src);
    }, true);
  });
  await page.goto(`${origin}/output/playwright/main-batch4-share-search/index.html?native`);
  await page.waitForFunction(() => window.__fb3?.openShare);
  const results = [];
  for (const kind of ['verse-post', 'post']) {
    await page.evaluate(kind => {
      window.__fb3.friends = ['allowed', 'denied', 'corrupt', 'external', null].map((media, i) => ({
        userId: 100 + i, username: `friend${i}`, displayName: `Friend ${i}`,
        profilePicture: media ? `https://${media === 'external' ? 'b4-external.invalid' : 'b4-media.invalid'}/media/${kind}/${media}.svg` : null,
      }));
      window.__fb3.shareTarget = { type: kind, id: 100, title: 'Fixture', canonicalUrl: 'https://example.invalid/fixture', internalShare: { contentId: 100, contentType: kind === 'verse-post' ? 'verse_post' : 'post' } };
      window.__fb3.openShare();
    }, kind);
    await page.waitForFunction(() => document.querySelectorAll('.main-share-sheet-friend').length === 5);
    // Real image decoding, including a 200 blob whose MIME is image/svg+xml
    // but whose body is invalid. A successful fetch alone must not claim decode.
    await page.waitForFunction(() => new Set(window.__decodeErrors).size >= 2);
    await page.waitForFunction(() => {
      const rows = document.querySelectorAll('.main-share-sheet-friend');
      return rows[2]?.querySelector('.main-share-sheet-avatar-fallback') && rows[3]?.querySelector('.main-share-sheet-avatar-fallback');
    });
    const observed = await page.locator('.main-share-sheet-friend').evaluateAll(rows => rows.map(row => {
      const image = row.querySelector('.main-share-sheet-friend-avatar');
      const fallback = row.querySelector('.main-share-sheet-avatar-fallback');
      return { image: image ? { complete: image.complete, width: image.naturalWidth, src: image.getAttribute('src') } : null, fallback: Boolean(fallback) };
    }));
    assert(observed[2].fallback && observed[3].fallback, 'decode/external failures need circular fallback: ' + JSON.stringify(observed));
    await page.waitForFunction(() => [...document.querySelectorAll('.main-share-sheet-friend-avatar')].every(img => img.complete && img.naturalWidth > 0));
    const rows = await page.locator('.main-share-sheet-friend').evaluateAll(nodes => nodes.map(node => {
      const avatar = node.querySelector('.main-share-sheet-friend-avatar, .main-share-sheet-avatar-fallback');
      const box = avatar.getBoundingClientRect(), css = getComputedStyle(avatar);
      return { username: node.querySelector('small').textContent, width: box.width, height: box.height, radius: css.borderRadius,
        src: avatar.getAttribute('src'), decoded: avatar.naturalWidth || null, fallback: avatar.classList.contains('main-share-sheet-avatar-fallback') };
    }));
    assert(rows.every(row => Math.abs(row.width - 42) < .01 && Math.abs(row.height - 42) < .01 && row.radius === '50%'), 'fixed circular image/fallback geometry: ' + JSON.stringify(rows));
    assert(rows[0].src.startsWith('blob:') && rows[0].decoded > 0 && rows[1].src === '/brand/default-avatar.png' && rows[1].decoded > 0, 'protected success and HTTP denial unchanged');
    assert(rows.slice(2).every(row => row.fallback), 'decode/external/null initials');
    assert(rows.map(row => row.username).join(',') === '@friend0,@friend1,@friend2,@friend3,@friend4', 'server ranking preserved');
    results.push({ kind, rows });
    await page.locator('.main-share-sheet-close').click();
    await page.locator('.main-share-sheet-card').waitFor({ state: 'detached' });
    await page.evaluate(() => { window.__decodeErrors = []; });
  }
  assert(mediaRequests.length === 8, 'one request per picture without error retry loops: ' + JSON.stringify(mediaRequests));
  assert(await page.evaluate(() => window.__fb3.requests.every(row => row.method === 'get')), 'safe reads only');
  return { isolatedBrowserOnly: true, syntheticNativeMode: true, results, mediaRequests, phoneDecodeUnverified: true };
}
