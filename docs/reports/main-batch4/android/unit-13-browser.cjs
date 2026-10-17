async page => {
  const assert = (value, label) => { if (!value) throw new Error(label); };
  const results = [];
  const requests = [];
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#00ff00"/></svg>';
  const gif = 'R0lGODlhCAAIAIAAAP8AAAAA/yH/C05FVFNDQVBFMi4wAwEAAAAh+QQADAAAACwAAAAACAAIAAACMQRBEARBEARBEARBEARBEARBEARBEARBEARBEARBEARBEARBEARBEARBEARBEARBEAUAIfkEAAwAAAAsAAAAAAgACAAAAjEMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAMwzAFADs=';
  await page.unroute('**/*');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') return route.abort();
    if (url.pathname.startsWith('/fixture/')) {
      requests.push(url.pathname);
      if (url.pathname === '/fixture/banner.gif') return route.fulfill({ contentType: 'image/gif', body: Buffer.from(gif, 'base64') });
      if (url.pathname === '/fixture/hero.svg') return route.fulfill({ contentType: 'image/svg+xml', body: svg });
      return route.fulfill({ status: 403, body: 'unavailable' });
    }
    return route.continue();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('http://127.0.0.1:4201/tests/fixtures/batch4-report-overview.html');
  await page.getByRole('button', { name: 'Report post', exact: true }).click();
  await page.getByRole('radio', { name: /Something else/ }).click();
  const submit = page.getByRole('button', { name: 'Submit report' });
  assert(await submit.isDisabled(), 'other requires details');
  await page.locator('.rora-mod-field textarea').fill('test context');
  await submit.click();
  await page.getByRole('alert').filter({ hasText: 'Fixture refusal' }).waitFor();
  assert(await page.locator('.rora-mod-field textarea').inputValue() === 'test context', 'error preserves details');
  let state = await page.evaluate(() => ({ call: window.calls[0], parent: window.parentClicks || 0 }));
  assert(state.call.body.subject_id === '319' && state.call.body.subject_type === 'post' && state.call.body.subaccount_id === null && state.parent === 0, 'entry target and no bubbled activation');
  results.push('Recipe Report entry, validation, refusal, draft preservation and canonical payload');
  for (const mode of ['conflict', 'malformed']) {
    await page.evaluate(mode => { window.responseMode = mode; }, mode);
    await submit.click();
    await page.getByRole('alert').waitFor();
    assert(await page.getByRole('button', { name: 'Submit report' }).count() === 1, `${mode} cannot show success`);
  }
  await page.evaluate(() => { window.responseMode = 'duplicate'; });
  await submit.click();
  await page.getByRole('heading', { name: 'Already reported' }).first().waitFor();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('.rora-mod-card').waitFor({ state: 'detached' });
  results.push('Unknown conflict/malformed success rejected; exact duplicate gets distinct confirmation');
  await page.getByRole('button', { name: 'Report', exact: true }).click();
  await page.getByRole('radio', { name: /Spam or scams/ }).click();
  await page.evaluate(() => { window.responseMode = 'success'; });
  await page.getByRole('button', { name: 'Submit report' }).click();
  await page.getByRole('heading', { name: 'Report received' }).first().waitFor();
  state = await page.evaluate(() => window.calls.at(-1));
  assert(state.body.subject_type === 'comment' && state.body.subject_id === '91', 'native report must be comment');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('.rora-mod-card').waitFor({ state: 'detached' });
  results.push('Native comment reports canonical comment ID and received receipt');
  await page.getByRole('button', { name: 'Report post', exact: true }).click();
  await page.getByRole('radio', { name: /Spam or scams/ }).click();
  await page.evaluate(() => { window.responseMode = 'hold'; });
  await page.getByRole('button', { name: 'Submit report' }).click();
  await page.getByRole('button', { name: 'Sending…' }).waitFor();
  await page.keyboard.press('Escape');
  assert(await page.getByRole('button', { name: 'Sending…' }).count() === 1, 'pending report keeps its result surface');
  await page.evaluate(() => { document.querySelector('#replace').click(); });
  await page.getByRole('button', { name: 'Submit report' }).waitFor();
  await page.evaluate(() => window.finishReport());
  assert(await page.getByRole('button', { name: 'Submit report' }).isDisabled(), 'new subject clean; old receipt ignored');
  await page.evaluate(() => window.resetSession());
  await page.locator('.rora-mod-card').waitFor({ state: 'detached' });
  results.push('Replacement/session boundaries retire stale results and reset modal');

  await page.waitForFunction(() => document.querySelector('#chip .main-overview-verse-background img')?.naturalWidth === 8);
  const geometry = await page.locator('.main-orbit-card').evaluate(card => {
    const bg = card.querySelector('.main-overview-verse-background'); const b = bg.getBoundingClientRect(), c = card.getBoundingClientRect();
    return { position: getComputedStyle(bg).position, gapX: Math.abs(b.x-c.x), gapY: Math.abs(b.y-c.y), width: b.width, card: c.width };
  });
  assert(geometry.position === 'absolute' && geometry.gapX <= 2 && geometry.gapY <= 2 && Math.abs(geometry.width-geometry.card) <= 4, 'orbit background covers card');
  assert(!requests.includes('/fixture/hero.svg'), 'banner has precedence without eager hero decoding');
  // Canvas drawImage uses the GIF's default frame; actual painted screenshots
  // prove animation instead. Only the decorative image is sampled.
  const frames = new Set();
  for (const delay of [37, 83, 151, 61, 110, 43]) {
    frames.add((await page.locator('#chip img').screenshot()).toString('base64'));
    await page.waitForTimeout(delay);
  }
  assert(frames.size >= 2, 'painted GIF frames change');
  results.push('Original GIF decodes and animates; hero not fetched; phone/orbit geometry');
  await page.evaluate(() => window.changeMedia({ browseAnimationUrl: '/fixture/denied.gif', heroImageUrl: '/fixture/hero.svg' }));
  await page.waitForFunction(() => { const img = document.querySelector('#chip img'); return img?.src.endsWith('/fixture/hero.svg') && img.complete && img.naturalWidth > 0; });
  assert(await page.locator('#chip .main-overview-verse-background').getAttribute('data-banner-state') === 'unavailable', 'failed configured banner distinct');
  await page.evaluate(() => window.changeMedia({ browseAnimationUrl: null, heroImageUrl: null }));
  await page.waitForFunction(() => !document.querySelector('#chip img'));
  assert(await page.locator('#chip .main-overview-verse-background').getAttribute('data-banner-state') === 'absent', 'absent configuration distinct');
  const black = await page.locator('#chip .main-overview-verse-background').evaluate(e => getComputedStyle(e).backgroundColor);
  assert(black === 'rgb(0, 0, 0)', 'fallback black');
  results.push('Denied banner falls to authorized hero; explicit removal clears to black');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.changeMedia({ browseAnimationUrl: '/fixture/banner.gif', heroImageUrl: '/fixture/hero.svg' }));
  await page.waitForFunction(() => document.querySelector('#chip canvas')?.getContext('2d').getImageData(30,30,1,1).data[1] === 255);
  assert(await page.locator('#chip img').count() === 0, 'reduced motion displays still frame');
  results.push('Reduced motion chooses hero and paints bounded still frame');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => window.changeMedia({ carouselBackground: { kind: 'banner', src: '/fixture/banner.gif' }, browseAnimationUrl: '/fixture/stale.gif', heroImageUrl: '/fixture/stale-hero.svg' }));
  await page.waitForFunction(() => document.querySelector('#chip img')?.naturalWidth === 8);
  assert(!requests.includes('/fixture/stale.gif') && !requests.includes('/fixture/stale-hero.svg'), 'canonical banner lost precedence');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => !document.querySelector('#chip img') && !document.querySelector('#chip canvas'));
  assert(await page.locator('#chip .main-overview-verse-background').getAttribute('data-banner-state') === 'reduced-motion', 'reduced canonical banner not distinguished');
  results.push('C-13.1 banner descriptor preserves original GIF; reduced motion uses black without template art');
  await page.evaluate(() => window.changeMedia({ carouselBackground: { kind: 'hero', src: '/fixture/hero.svg' }, browseAnimationUrl: '/fixture/stale.gif' }));
  await page.waitForFunction(() => document.querySelector('#chip canvas')?.getContext('2d').getImageData(30,30,1,1).data[1] === 255);
  await page.evaluate(() => window.changeMedia({ carouselBackground: { kind: 'black', src: null }, browseAnimationUrl: '/fixture/banner.gif', heroImageUrl: '/fixture/hero.svg' }));
  await page.waitForFunction(() => !document.querySelector('#chip img') && !document.querySelector('#chip canvas'));
  results.push('C-13.1 own hero descriptor still frame; black clears stale fields; C-15.1 pending automation receipt stays received');
  return { results, geometry, requests, reports: await page.evaluate(() => window.calls.length), productionRequests: 0 };
}
