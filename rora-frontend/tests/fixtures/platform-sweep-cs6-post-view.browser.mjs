async page => {
  const origin = 'http://127.0.0.1:4242', checks = [], errors = [], external = [], realApi = [], mediaReads = [];
  let serve = false;
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/__post-fixture-media__') {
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
    await page.waitForFunction(p => p === 'released' ? window.fixturePacket?.moderation === null
      : p.startsWith('removed') ? window.fixturePacket?.moderation?.admission?.state === 'refused'
        : window.fixturePacket?.moderation?.review?.stage === 'human', phase);
  };
  const surfaces = [
    ['tile', ''], ['generic', ''], ['open', ''], ['saved-open', ''], ['saved', ''],
    ['tile', 'showcase_wall'], ['tile', 'collection_atlas'], ['tile', 'discovery_loop'], ['saved', 'showcase_wall'],
  ];
  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 });
    for (const [surface, recipe] of surfaces) {
      const label = `${width}/${surface}/${recipe || 'standard'}`;
      serve = false;
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-post-view.html?surface=${surface}&recipe=${recipe}`);
      await page.locator('img[data-media-state="loading"]').first().waitFor();
      check(!/checking|awaiting review|being checked|delivering|Media unavailable/i.test(await page.locator('body').innerText()), `${label}: held 404 is a quiet frame`);
      const beforeReads = mediaReads.length;
      serve = true;
      await change('released');
      await page.waitForFunction(() => [...document.querySelectorAll('img')].some(e => e.src.includes('__post-fixture-media__') && e.complete && e.naturalWidth === 320));
      check(mediaReads.length === beforeReads + 1, `${label}: unchanged released URL read once`);
      await change('released', 2);
      await page.waitForFunction(() => [...document.querySelectorAll('img')].some(e => e.src.includes('version=2') && e.complete && e.naturalWidth === 320));
      check(await page.locator('img[src*="version=1"]').count() === 0, `${label}: current packet replaces original media snapshot`);
      if (surface === 'open') check(!(await page.locator('body').innerText()).includes('caption 1'), `${label}: current caption replaces original snapshot`);
      await change('human', 2);
      await page.getByText('Media unavailable', { exact: true }).first().waitFor();
      check(await page.locator('img[src*="__post-fixture-media__"],video').count() === 0, `${label}: human-held bytes unmounted`);
      await change('removed', 2);
      await page.getByText('This post is unavailable.', { exact: true }).first().waitFor();
      let text = await page.locator('body').innerText();
      check(!/caption|statement|old saved title|child_safety_match|csam|groom/i.test(text), `${label}: stale body and internal reason absent`);
      check(await page.locator('a[href="/community-guidelines"]').count() === 0, `${label}: generic removal has no reason link`);
      check(await page.locator('img[src*="__post-fixture-media__"],video').count() === 0, `${label}: removal has no media`);
      check(await page.getByRole('button', { name: /^Share$|^Like post|comment.*open|View Inside Verse/i }).count() === 0, `${label}: content actions removed`);
      if (surface === 'saved-open') {
        check(await page.getByRole('button', { name: 'Unsave', exact: true }).count() === 1, `${label}: owned cleanup remains available`);
        check(await page.getByRole('button', { name: 'Close saved content', exact: true }).count() === 1, `${label}: close remains available`);
      }
      await change('removed-l2', 2);
      await page.locator('a[href="/community-guidelines"]').waitFor();
      check((await page.locator('body').innerText()).includes('Community guidelines'), `${label}: public L2 link only`);
      check(await page.evaluate(() => window.fixtureCalls.length) === 0, `${label}: no API, mutation, automatic retry or scan request`);
      check(await page.evaluate(() => window.fixtureStore.get(999, 'unrelated-post-view').text) === 'keep', `${label}: unrelated durable data kept`);
      if (surface === 'open') {
        await page.screenshot({ path: `../output/playwright/cs6-post-view-removed-${width}.png` });
        await page.locator('body').ariaSnapshot();
        await page.getByRole('button', { name: 'Close post', exact: true }).click();
        await page.getByText('Fixture closed', { exact: true }).waitFor();
        check(await page.getByRole('dialog').count() === 0, `${label}: removal can close`);
      }
    }
    for (const surface of ['tile', 'open', 'saved-open']) {
      serve = false;
      await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-post-view.html?surface=${surface}&video=true`);
      await page.locator('video[data-media-state="loading"]').waitFor();
      check(!/could not play|retry video|checking|review/i.test(await page.locator('body').innerText()), `${width}/${surface}: held video error is quiet`);
      await change('removed');
      await page.getByText('This post is unavailable.', { exact: true }).waitFor();
      check(await page.locator('video').count() === 0, `${width}/${surface}: removal unmounts video`);
    }
    serve = true;
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-post-view.html?surface=open&recipe=reader`);
    await page.getByText('[sweep-test] work 1', { exact: true }).waitFor();
    await change('released', 2);
    await page.getByText('[sweep-test] work 2', { exact: true }).waitFor();
    check(!(await page.locator('body').innerText()).includes('caption 1'), `${width}: Reader open uses new title and body`);
    await change('removed');
    await page.getByText('This post is unavailable.', { exact: true }).waitFor();
    check(!(await page.locator('body').innerText()).includes('[sweep-test]'), `${width}: Reader body and title removed`);
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-post-view.html?surface=saved-open`);
    await change('released');
    await page.locator('body').ariaSnapshot();
    await page.getByRole('button', { name: '0 comments', exact: true }).click();
    await page.getByRole('textbox', { name: 'Add a comment', exact: true }).fill('[sweep-test] retain this draft');
    await change('removed');
    await page.getByText('This post is unavailable.', { exact: true }).waitFor();
    check(await page.getByRole('textbox').count() === 0, `${width}: open discussion hidden with removal`);
    check(await page.evaluate(() => window.fixtureStore.get(999, 'draft:comment:/rora/main/feed/posts/99/interaction')) === '[sweep-test] retain this draft', `${width}: discussion draft preserved on removal`);
    check(await page.evaluate(() => window.fixtureCalls.every(c => c.method === 'get')) === true, `${width}: no comment submission on removal`);
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-post-view.html?surface=tile&recipe=showcase_wall`);
    await page.waitForFunction(() => [...document.querySelectorAll('img')].some(e => e.naturalWidth === 320));
    check(!/checking|review|pending/i.test(await page.locator('body').innerText()), `${width}: machine-held but served author image is ordinary`);
    await page.screenshot({ path: `../output/playwright/cs6-post-view-image-${width}.png` });
  }
  check(errors.length === 0, 'zero page exceptions');
  check(external.length === 0 && realApi.length === 0, 'zero external or real API requests');
  const result = { checks: checks.length, assertions: checks, pageExceptions: errors, externalRequests: external, realApiRequests: realApi, mediaReads: mediaReads.length };
  await page.evaluate(result => { window.fixtureResult = result; }, result);
  console.log(JSON.stringify(result));
}
