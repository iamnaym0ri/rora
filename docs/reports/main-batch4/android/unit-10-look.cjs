async page => {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const errors = [], external = [], mediaReads = [], cases = [];
  const origin = 'http://127.0.0.1:4196';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAHgAAAA8CAIAAAAiz+n/AAAAn0lEQVR4nO3QAQnEABAEsZNel5XzL2O2EIiC3N3zOb/3PufyNdG78jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE71LtGjRuXxN9C7RokXn8jXRu0SLFp3L10TvEi1adC5fE32z/o0z20HWMEMtAAAAAElFTkSuQmCC', 'base64');
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
    if (!['b4-media.invalid', 'b4-legacy.invalid'].includes(url.hostname)) { external.push(url.href); return route.abort(); }
    mediaReads.push(url.href);
    return route.fulfill({ status: url.pathname.includes('denied') ? 403 : url.pathname.includes('missing') ? 404 : 200,
      contentType: 'image/png', body: url.pathname.includes('corrupt') ? 'not image bytes' : png,
      headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' } });
  });
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL), original = fetch.bind(window);
    window.__bytes = { created: [], revoked: [], fetches: [] };
    URL.createObjectURL = blob => { const url = create(blob); window.__bytes.created.push(url); return url; };
    URL.revokeObjectURL = url => { window.__bytes.revoked.push(url); return revoke(url); };
    window.fetch = (url, options) => { window.__bytes.fetches.push({ url: String(url), credentials: options?.credentials, cache: options?.cache }); return original(url, options); };
  });
  await page.goto(`${origin}/output/playwright/main-batch4-look/index.html`);
  const row = page.locator('.main-look-into-row').first(), title = row.locator('.main-look-into-row-title');
  const expanded = value => page.waitForFunction(value => document.querySelector('.main-look-into-row')?.getAttribute('aria-expanded') === value, String(value));
  for (let i = 0; i < 3; i++) { await title.click(); await expanded(true); await title.click(); await expanded(false); }
  await page.waitForTimeout(350);
  check(await row.getAttribute('aria-expanded') === 'false', 'row stays closed after animation');
  check(await page.evaluate(() => window.__look.opens.length) === 0, 'toggle does not open a conversation');
  // Both clicks before the animation opens: intent must still toggle closed.
  await title.evaluate(node => { node.click(); node.click(); });
  await page.waitForTimeout(350); await expanded(false);
  await row.focus(); await page.keyboard.press('Enter'); await expanded(true);
  await page.keyboard.press('Space'); await expanded(false);
  cases.push('three pointer open/close cycles; rapid pre-frame reversal; Enter/Space');
  await title.click(); await expanded(true);
  await row.locator('.main-look-into-target-toggle').focus(); await page.keyboard.press('Enter'); await expanded(false);
  check(await page.evaluate(() => window.__look.opens.length) === 0, 'nested toggle keyboard bubbled to row');
  await row.locator('.main-look-into-enter').focus(); await page.keyboard.press('Enter');
  check(await page.evaluate(() => window.__look.enters.length) === 1, 'nested Open activates exactly once');
  await title.click(); await expanded(true);
  await row.getByRole('option').first().focus(); await page.keyboard.press('Escape'); await expanded(false);
  check(await row.evaluate(node => document.activeElement === node), 'Escape restores row focus');
  await title.click(); await expanded(true); await page.locator('#outside').click(); await expanded(false);
  cases.push('nested toggle/Open keyboard; Escape focus; outside dismissal');
  await title.click(); await expanded(true);
  await row.getByRole('option', { name: 'Work 101', exact: true }).focus(); await page.keyboard.press('Enter');
  await expanded(false);
  check(await page.evaluate(() => window.__look.opens.join(',')) === '101', 'option activates once');
  await page.waitForFunction(() => document.querySelector('.main-work-preview-media img')?.naturalWidth === 120);
  await title.click(); await expanded(true); await title.click(); await expanded(false);
  check(await row.locator('.main-look-into-target-menu-wrap').getAttribute('inert') !== null, 'closed options are inert');
  check(await row.locator('[role=listbox]').getAttribute('id') === await row.getAttribute('aria-controls'), 'row controls actual menu');
  await page.evaluate(() => window.__look.phone(false));
  await title.click();
  check(await page.evaluate(() => window.__look.opens.join(',')) === '101,101', 'desktop row remains direct open');
  await page.evaluate(() => window.__look.phone(true));
  const size = await page.locator('.main-work-preview').evaluate(node => { const box = node.getBoundingClientRect(), img = node.querySelector('img'); return { width: box.width, height: box.height, imageWidth: img.naturalWidth, imageHeight: img.naturalHeight, fit: getComputedStyle(img).objectFit, src: img.src }; });
  check(size.height < 200 && size.width <= 390 && size.fit === 'contain' && size.src.startsWith('blob:'), 'compact actual authorized image');
  const engine = page.context().browser().browserType().name();
  await page.locator('.main-native-conversation').screenshot({ path: `output/playwright/main-batch4-look/decoded-${engine}.png` });
  cases.push({ case: 'canonical Showcase decode / selected row and desktop behavior', size });
  const select = async (id, verse = 920, recipe = 'showcase_wall') => {
    await page.evaluate(({ id, verse, recipe }) => window.__look.select(id, verse, recipe), { id, verse, recipe });
    await page.waitForFunction(path => document.querySelector('.main-work-preview')?.dataset.workPath === path, `/verses/${verse}/${recipe === 'reader' ? 'reader' : 'showcase'}/works/${id}`);
  };
  for (const id of [102, 103, 104, 105, 106, 107, 108, 110, 113]) {
    await select(id);
    await page.waitForFunction(() => /Image unavailable|Preview unavailable/.test(document.querySelector('.main-work-preview-media')?.textContent));
    check(await page.locator('.main-work-preview img').count() === 0, `image failure ${id} leaves no broken/fabricated image`);
    check(await page.locator('.main-work-preview button').count() === 0, `definitive failure ${id} cannot repeat read`);
    check(await page.locator('.main-native-conversation-stream').innerText().then(text => text.includes('Discussion stays usable')), 'discussion usable after preview failure');
  }
  await select(112);
  await page.waitForFunction(() => document.querySelector('.main-work-preview img')?.naturalWidth === 120);
  check(await page.locator('.main-work-preview img').getAttribute('src') === 'https://b4-legacy.invalid/original-object.png', 'legacy descriptor is unchanged');
  cases.push('corrupt/403/404 bytes, no-media/protected descriptor, denied/missing work, mismatched work id');
  await select(109); await page.locator('.main-work-preview').getByRole('button', { name: 'Try again' }).click();
  await page.waitForFunction(() => document.querySelector('.main-work-preview img')?.naturalWidth === 120);
  check(await page.evaluate(() => window.__look.attempts['/verses/920/showcase/works/109']) === 2, 'safe same-GET retry');
  const count = await page.evaluate(() => window.__look.reads.length);
  await page.evaluate(() => window.__look.refresh());
  await page.waitForFunction(() => document.querySelector('main').dataset.refresh === '1');
  check(await page.evaluate(() => window.__look.reads.length) === count, 'metadata rerender must not reread');
  cases.push('503 retries same read; metadata rerender causes no extra GET');
  for (const id of [201, 202, 203]) {
    await select(id, 920, 'reader');
    await page.waitForFunction(id => document.querySelector('.main-work-preview h4')?.textContent === `Reader ${id}`, id);
    if (id === 202) await page.waitForFunction(() => document.querySelector('.main-work-preview img')?.naturalWidth === 120);
    else check(await page.locator('.main-work-preview-media').innerText().then(text => text.includes('Text work')), 'text/non-image Reader preview');
  }
  check(!mediaReads.some(url => url.endsWith('.mp4')), 'no video fetched as an image');
  cases.push('Reader text, permitted image, non-image fallback');
  await select(111); await page.waitForFunction(() => window.__look.pending.length === 1);
  await select(101, 921); await page.waitForFunction(() => document.querySelector('.main-work-preview h4')?.textContent === 'Canonical 921:101');
  await page.evaluate(() => window.__look.resolve());
  check(await page.locator('.main-work-preview h4').textContent() === 'Canonical 921:101', 'late read crossed duplicate-name Verse/work scope');
  await select(111); await page.waitForFunction(() => window.__look.pending.length === 1);
  await page.evaluate(() => window.__look.changeAccount());
  await page.waitForFunction(() => window.__look.pending.length === 2);
  await page.evaluate(() => window.__look.reset());
  await page.evaluate(() => window.__look.resolve());
  await page.waitForFunction(() => document.querySelector('.main-work-preview-media')?.textContent.includes('Preview unavailable'));
  check(await page.locator('.main-work-preview img').count() === 0, 'session-reset late read exposed image');
  await page.waitForFunction(() => window.__bytes.created.every(url => window.__bytes.revoked.includes(url)));
  cases.push('late reads discarded across Verse, account and same-account session reset; blobs purged');
  const proof = await page.evaluate(() => ({ reads: window.__look.reads, opens: window.__look.opens, enters: window.__look.enters, bytes: window.__bytes }));
  check(proof.reads.every(row => row.method === 'get' && /^\/verses\/\d+\/(reader|showcase)\/works\/\d+$/.test(row.path)), 'only canonical work GET');
  check(proof.bytes.fetches.every(row => row.credentials === 'include' && row.cache === 'no-store'), 'protected delivery');
  check(errors.length === 0 && external.length === 0, 'unexpected errors/network ' + JSON.stringify({ errors, external }));
  await page.screenshot({ path: 'output/playwright/main-batch4-look/final-unavailable.png' });
  return { cases, proof, mediaReads, errors, external, isolatedBrowserOnly: true, nativeCandidateUnverified: true };
}
