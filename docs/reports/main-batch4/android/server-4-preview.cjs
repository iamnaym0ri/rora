async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  await page.setViewportSize({ width: 390, height: 844 });
  const origin = 'http://127.0.0.1:4196';
  const mediaRequests = [];
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAHgAAAA8CAIAAAAiz+n/AAAAn0lEQVR4nO3QAQnEABAEsZNel5XzL2O2EIiC3N3zOb/3PufyNdG78jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE32z/o0z20HWMEMtAAAAAElFTkSuQmCC', 'base64');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (!['b4-media.invalid', 'b4-external.invalid'].includes(url.hostname)) return route.abort();
    mediaRequests.push(url.href);
    const status = url.pathname.includes('denied') ? 403 : url.pathname.includes('missing') ? 404 : 200;
    return route.fulfill({ status, contentType: 'image/png', body: url.pathname.includes('corrupt') ? 'invalid image bytes' : png,
      headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' } });
  });
  await page.addInitScript(() => {
    if (window.__bytes) return;
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL), fetchOriginal = window.fetch.bind(window);
    window.__bytes = { created: [], revoked: [], fetches: [] };
    URL.createObjectURL = value => { const url = create(value); window.__bytes.created.push(url); return url; };
    URL.revokeObjectURL = url => { window.__bytes.revoked.push(url); return revoke(url); };
    window.fetch = (url, options) => { window.__bytes.fetches.push({ url: String(url), credentials: options?.credentials, cache: options?.cache }); return fetchOriginal(url, options); };
  });
  const openDetails = async () => {
    const toggle = page.getByRole('button', { name: 'Show verse details', exact: true });
    if (await toggle.count()) await toggle.click();
  };
  const load = async (slug, src, author = true) => {
    await page.evaluate(({ slug, src, author }) => { const s = window.__preview; s.payloads[slug] = s.payload(slug, src, author); s.navigate(`/preview/${slug}`); }, { slug, src, author });
    await page.waitForFunction(slug => window.__preview.requests.some(r => r.path.endsWith('/' + slug)), slug);
    await openDetails();
    if (author) await page.locator('.main-verse-preview-author').scrollIntoViewIfNeeded();
  };
  await page.goto(`${origin}/output/playwright/main-batch4-preview/index.html?native`);
  await page.waitForFunction(() => window.__preview?.navigate);
  const cases = [
    ['allowed', 'https://b4-media.invalid/media/creator-object.png', 'blob'],
    ['denied', 'https://b4-media.invalid/media/denied.png', 'default'],
    ['missing', 'https://b4-media.invalid/media/missing.png', 'default'],
    ['corrupt', 'https://b4-media.invalid/media/corrupt.png', 'initial'],
    ['external', 'https://b4-external.invalid/creator.png', 'direct'],
    ['external-corrupt', 'https://b4-external.invalid/corrupt.png', 'initial'],
    ['none', null, 'initial'],
    ['malformed', { invalid: 'descriptor' }, 'initial'],
  ];
  const results = [];
  for (const [slug, src, expected] of cases) {
    await load(slug, src);
    await page.waitForFunction(expected => {
      const img = document.querySelector('.main-verse-preview-author > img');
      return expected === 'initial' ? Boolean(document.querySelector('.main-verse-preview-author > span')) : img?.complete && img.naturalWidth > 0;
    }, expected);
    const observed = await page.locator('.main-verse-preview-author > :first-child').evaluate(node => {
      const r = node.getBoundingClientRect(), css = getComputedStyle(node);
      return { src: node.getAttribute('src'), width: r.width, height: r.height, radius: css.borderRadius, fit: css.objectFit, decodedWidth: node.naturalWidth || 0, text: node.textContent };
    });
    assert(Math.abs(observed.width - 76) < .1 && Math.abs(observed.height - 76) < .1 && observed.radius === '50%', 'phone avatar geometry: ' + JSON.stringify(observed));
    if (expected === 'blob') assert(observed.src.startsWith('blob:') && observed.decodedWidth === 120 && observed.fit === 'cover', 'protected bytes decode/crop: ' + JSON.stringify(observed));
    if (expected === 'direct') assert(observed.src === src && observed.decodedWidth === 120, 'external identity unchanged');
    if (expected === 'default') assert(observed.src === '/brand/default-avatar.png', 'denied/missing avatar fallback');
    if (expected === 'initial') assert(observed.text === 'M' && observed.src === null, 'initials fallback');
    assert(await page.getByRole('button', { name: 'Main Creator', exact: true }).count() === 1, 'Main identity retained');
    results.push({ slug, expected, observed });
  }
  // A fresh descriptor for the same author must retire old decode failures.
  await load('recovered', 'https://b4-media.invalid/media/recovered.png');
  await page.waitForFunction(() => document.querySelector('.main-verse-preview-author img')?.naturalWidth === 120);
  await page.getByRole('button', { name: 'Main Creator', exact: true }).click();
  await page.locator('[data-profile-destination]').waitFor();
  assert(await page.locator('[data-profile-destination]').textContent() === '/profile/creator%20name', 'canonical Main profile navigation');
  // Shared media retains a bounded cache after unmount; account reset purges it.
  await page.evaluate(() => window.__preview.account(90004));
  await page.waitForFunction(() => window.__bytes.created.every(url => window.__bytes.revoked.includes(url)));
  // Missing author and restricted/denied preview responses cannot invent one.
  await load('no-author', null, false);
  assert(await page.locator('.main-verse-preview-author').count() === 0, 'no author remains absent');
  await page.evaluate(() => { const s = window.__preview; s.payloads.refused = { status: 404 }; s.navigate('/preview/refused'); });
  await page.getByText('Preview unavailable', { exact: true }).waitFor();
  assert(await page.locator('.main-verse-preview-author').count() === 0, 'denied preview cannot display stale author');

  // Stale GET responses cannot cross Verse or viewer boundaries, including
  // identical display names. These are synthetic identities, never real switches.
  await page.evaluate(() => {
    const s = window.__preview; s.payloads.old = s.payload('old', 'https://b4-media.invalid/media/old.png'); s.held.old = true; s.navigate('/preview/old');
  });
  await page.waitForFunction(() => window.__preview.released.old);
  await load('current', null);
  await page.evaluate(() => window.__preview.released.old());
  await page.waitForFunction(() => document.querySelector('.main-verse-preview-author > span'));
  assert(!mediaRequests.some(url => url.includes('/old.png')), 'stale Verse response never fetches avatar');
  await page.evaluate(() => { const s = window.__preview; s.payloads.current = s.payload('current', 'https://b4-media.invalid/media/old-account.png'); s.held.current = true; s.account(90002); });
  await page.waitForFunction(() => window.__preview.released.current);
  assert(await page.locator('.main-verse-preview-author').count() === 0, 'old account author removed while loading');
  await page.evaluate(() => { const s = window.__preview; s.held.current = false; s.payloads.current = s.payload('current', null); s.account(90003); });
  await page.locator('.main-verse-preview-author > span').waitFor();
  await page.evaluate(() => window.__preview.released.current());
  await page.waitForFunction(() => document.querySelector('.main-verse-preview-author > span'));
  assert(!mediaRequests.some(url => url.includes('old-account')), 'stale account response never fetches avatar');
  const proof = await page.evaluate(() => ({ bytes: window.__bytes, reads: window.__preview.requests }));
  assert(proof.reads.every(r => r.method === 'get'), 'no mutations');
  assert(proof.bytes.fetches.filter(r => r.url.startsWith('https://b4-media.invalid')).every(r => r.credentials === 'include' && r.cache === 'no-store'), 'credentialed no-store protected reads');
  assert(mediaRequests.length === 7, 'one request per image with no fallback host/retry loop: ' + JSON.stringify(mediaRequests));
  // Standalone phone and desktop use the same details body, including fallback.
  const layouts = [];
  for (const [width, query, expected] of [[390, '?native&standalone', 76], [1440, '?standalone', 38]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${origin}/output/playwright/main-batch4-preview/index.html${query}`);
    await page.waitForFunction(() => window.__preview?.navigate);
    await load('layout', 'https://b4-media.invalid/media/layout.png');
    await page.waitForFunction(() => document.querySelector('.main-verse-preview-author img')?.naturalWidth === 120);
    const box = await page.locator('.main-verse-preview-author img').boundingBox();
    assert(Math.abs(box.width - expected) < .1 && Math.abs(box.height - expected) < .1, 'unchanged layout sizing');
    layouts.push({ width, nativeMode: query.includes('native'), avatar: box.width });
  }
  return { isolatedBrowserOnly: true, syntheticNativeMode: true, results, layouts, proof, mediaRequests, phoneDecodeUnverified: true };
}
