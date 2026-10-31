async page => {
  const origin = 'http://127.0.0.1:4242', checks = [], errors = [], external = [], realApi = [], mediaReads = [];
  let serve = false;
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/__native-post-media__') {
      mediaReads.push(url.search);
      if (!serve) return route.fulfill({ status: 404, headers: { 'Cache-Control': 'no-store' }, body: '' });
      const data = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#32918b'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#ecd987'; g.fillRect(30, 30, 80, 80); return c.toDataURL().split(',')[1]; });
      return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'Cache-Control': 'no-store' }, body: Buffer.from(data, 'base64') });
    }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  const change = async (phase, version = 1) => {
    await page.evaluate(([p, v]) => window.fixturePhase(p, v), [phase, version]);
    await page.waitForFunction(p => p === 'released' ? window.fixtureRow?._moderation === null
      : p.startsWith('removed') ? window.fixtureRow?._moderation?.admission?.state === 'refused'
        : window.fixtureRow?._moderation?.review?.stage === 'human', phase);
  };
  const surfaces = [['phone-feed', ''], ['feed', ''], ['phone-focus', ''], ['focus', ''], ['tablet-focus', '']];
  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 });
    for (const [surface, recipe] of surfaces) {
      const label = `${width}/${surface}/${recipe || 'standard'}`;
      serve = false;
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=${surface}&recipe=${recipe}`);
      await page.locator('img[data-media-state="loading"]').first().waitFor();
      check(!/checking|awaiting review|being checked|delivering|Media unavailable/i.test(await page.locator('body').innerText()), `${label}: held 404 is a quiet frame`);
      const beforeReads = mediaReads.length;
      serve = true;
      await change('released');
      await page.waitForFunction(() => [...document.querySelectorAll('img')].some(e => e.src.includes('__native-post-media__') && e.complete && e.naturalWidth === 320));
      check(mediaReads.length === beforeReads + 1, `${label}: unchanged released URL read once`);
      await change('released', 2);
      await page.waitForFunction(() => [...document.querySelectorAll('img')].some(e => e.src.includes('version=2') && e.complete && e.naturalWidth === 320));
      check(await page.locator('img[src*="version=1"]').count() === 0, `${label}: current packet replaces original media snapshot`);
      if (surface.endsWith('focus')) check(!(await page.locator('body').innerText()).includes('caption 1'), `${label}: current caption replaces original snapshot`);
      await change('human', 2);
      await page.getByText('This post is under review.', { exact: true }).waitFor();
      check(await page.locator('img[src*="__native-post-media__"],video').count() === 0, `${label}: human-held bytes unmounted`);
      await change('removed', 2);
      await page.getByText('This post is unavailable.', { exact: true }).first().waitFor();
      let text = await page.locator('body').innerText();
      check(!/caption|statement|old saved title|child_safety_match|csam|groom/i.test(text), `${label}: stale body and internal reason absent`);
      check(await page.locator('a[href="/community-guidelines"]').count() === 0, `${label}: generic removal has no reason link`);
      check(await page.locator('img[src*="__native-post-media__"],video').count() === 0, `${label}: removal has no media`);
      check(await page.getByRole('button', { name: /^Share|^Like|^Open comments|^Post actions|^Post breakdown|^Save to/ }).count() === 0, `${label}: content actions removed`);
      await change('removed-l2', 2);
      await page.locator('a[href="/community-guidelines"]').waitFor();
      check((await page.locator('body').innerText()).includes('Community guidelines'), `${label}: public L2 link only`);
      check(await page.evaluate(() => window.fixtureCalls.every(c => c.method === 'get' || /\/feed\/(seed-event|event)$/.test(c.url))), `${label}: only fixture reads/view events; no content mutation, retry or scan request`);
      check(await page.evaluate(() => window.fixtureStore.get(999, 'unrelated-native-post').text) === 'keep', `${label}: unrelated durable data kept`);
      if (surface.endsWith('focus')) {
        await page.evaluate(() => Promise.allSettled([...document.getAnimations()].filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished)));
        const closeBounds = await page.getByRole('button', { name: 'Close post', exact: true }).boundingBox();
        const noticeBounds = await page.locator('[data-role="verse-post-notice"]').boundingBox();
        check(closeBounds.width >= 48 && closeBounds.height >= 48, `${label}: removal exit has a 48px target`);
        check(closeBounds.y + closeBounds.height <= noticeBounds.y + 1, `${label}: exit does not cover removal copy`);
        await page.screenshot({ path: `../output/playwright/cs6-native-post-${surface}-removed-${width}.png` });
        await page.locator('body').ariaSnapshot();
        await page.getByRole('button', { name: 'Close post', exact: true }).click();
        await page.getByText('Fixture closed', { exact: true }).waitFor();
        check(await page.getByRole('dialog').count() === 0, `${label}: removal can close`);
      }
    }
    for (const surface of ['phone-feed', 'feed', 'phone-focus', 'focus']) {
      serve = false;
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=${surface}&video=true`);
      await page.locator('video[data-media-state="loading"]').waitFor();
      check(!/could not play|retry video|checking|review/i.test(await page.locator('body').innerText()), `${width}/${surface}: held video error is quiet`);
      await change('removed');
      await page.getByText('This post is unavailable.', { exact: true }).waitFor();
      check(await page.locator('video').count() === 0, `${width}/${surface}: removal unmounts video`);
    }
    serve = true;
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=phone-focus`);
    await page.locator('body').ariaSnapshot();
    await page.getByRole('button', { name: 'Open immersive media viewer', exact: true }).first().click();
    await page.getByRole('dialog').waitFor();
    await change('removed');
    await page.getByText('This post is unavailable.', { exact: true }).waitFor();
    check(await page.getByRole('dialog').count() === 0, `${width}: viewer unmounted on removal`);
    check(await page.locator('[inert]').count() === 0, `${width}: removal restores inert state`);
    await page.getByRole('button', { name: 'Close post', exact: true }).click();
    await page.getByText('Fixture closed', { exact: true }).waitFor();
    check(true, `${width}: exit usable after viewer removal`);
    for (const surface of (width === 412 ? ['phone-focus'] : ['phone-focus', 'focus', 'tablet-focus'])) {
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=${surface}`);
      await page.locator('body').ariaSnapshot();
      if (surface === 'phone-focus') await page.getByRole('button', { name: 'Open comments', exact: true }).click();
      else if (surface === 'focus') await page.getByRole('button', { name: /Comments/ }).click();
      else await page.getByRole('button', { name: 'Comments, 0', exact: true }).click();
      const textbox = page.getByRole('textbox').last();
      await textbox.fill('[sweep-test] keep native draft');
      const before = await page.evaluate(() => window.fixtureStore.entries(999, 'draft:legacy-comments:'));
      check(before.some(entry => entry.value.text === '[sweep-test] keep native draft'), `${width}/${surface}: comment draft durable before removal`);
      await change('removed');
      await page.getByText('This post is unavailable.', { exact: true }).waitFor();
      check(await page.getByRole('textbox').count() === 0, `${width}/${surface}: comment composer removed`);
      check(JSON.stringify(before) === JSON.stringify(await page.evaluate(() => window.fixtureStore.entries(999, 'draft:legacy-comments:'))), `${width}/${surface}: removal keeps exact draft`);
      check(await page.evaluate(() => window.fixtureCalls.every(c => c.method === 'get' || /\/feed\/(seed-event|event)$/.test(c.url))), `${width}/${surface}: no draft submission`);
    }
    if (width === 1280) {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=tablet-focus`);
    await page.locator('body').ariaSnapshot();
    await page.locator('.v-carouselMedia').click();
    await page.getByRole('dialog', { name: 'Media viewer', exact: true }).waitFor();
    await change('removed');
    await page.getByText('This post is unavailable.', { exact: true }).waitFor();
    check(await page.getByRole('dialog').count() === 0, `${width}: tablet viewer removed`);
    check(await page.locator('[inert]').count() === 0 && await page.evaluate(() => document.body.style.overflow) !== 'hidden', `${width}: tablet viewer releases inert and body lock`);
    await page.getByRole('button', { name: 'Close post', exact: true }).click();
    await page.getByText('Fixture closed', { exact: true }).waitFor();
    check(true, `${width}: tablet viewer removal exit usable`);
    }
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=feed`);
    await page.locator('.feed-card').dispatchEvent('pointerdown', { clientX: 20, clientY: 20 });
    await change('removed');
    await page.getByText('This post is unavailable.', { exact: true }).waitFor();
    await page.waitForTimeout(600);
    check(await page.evaluate(() => !window.fixtureIntents.some(i => i.type === 'LONG_PRESS')), `${width}: removal cancels pending card long press`);
    if (width === 1280) {
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=tablet-focus`);
      await page.locator('body').ariaSnapshot();
      await page.locator('.v-carouselMedia').click();
      await change('removed');
      await page.getByText('This post is unavailable.', { exact: true }).waitFor();
      await page.waitForTimeout(600);
      await change('released');
      await page.getByRole('region', { name: 'Post media carousel' }).waitFor();
      check(await page.getByRole('dialog').count() === 0 && await page.locator('[inert]').count() === 0, `${width}: late single tap cannot resurrect viewer after removal`);
    }
    for (const family of ['text_only', 'text_image']) {
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=feed&family=${family}`);
      await page.getByText('[sweep-test] visible caption 1', { exact: true }).first().waitFor();
      await change('removed');
      await page.getByText('This post is unavailable.', { exact: true }).waitFor();
      check(!(await page.locator('body').innerText()).includes('caption'), `${width}/${family}: removed reading card body hidden`);
      check(await page.locator('img').count() === 0, `${width}/${family}: removed card has no image`);
    }
    for (const surface of ['phone-feed', 'feed', 'phone-focus', 'focus']) {
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=${surface}&seed`);
      await page.waitForFunction(() => [...document.querySelectorAll('img')].some(e => e.naturalWidth === 320));
      check(!/checking|review|pending/i.test(await page.locator('body').innerText()), `${width}/${surface}: served editorial image ordinary`);
      await change('removed');
      await page.getByText('This post is unavailable.', { exact: true }).waitFor();
      check(await page.locator('img').count() === 0, `${width}/${surface}: explicit removed seed cannot leak bytes`);
    }
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-native-post.html?surface=phone-feed`);
    await page.waitForFunction(() => [...document.querySelectorAll('img')].some(e => e.naturalWidth === 320));
    await page.screenshot({ path: `../output/playwright/cs6-native-post-feed-${width}.png` });
  }
  check(errors.length === 0, 'zero page exceptions');
  check(external.length === 0 && realApi.length === 0, 'zero external or real API requests');
  const result = { checks: checks.length, assertions: checks, pageExceptions: errors, externalRequests: external, realApiRequests: realApi, mediaReads: mediaReads.length };
  await page.evaluate(result => { window.fixtureResult = result; }, result);
  console.log(JSON.stringify(result));
}
