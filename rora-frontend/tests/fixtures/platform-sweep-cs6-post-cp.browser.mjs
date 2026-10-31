async page => {
  const origin = 'http://127.0.0.1:4242', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  const click = async target => { await target.scrollIntoViewIfNeeded(); await page.locator('body').ariaSnapshot(); await target.click(); };
  const open = async (surface, phase) => {
    await page.evaluate(() => window.fixtureStore?.clear());
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-post-cp.html?surface=${surface}&phase=${phase}`);
  };
  const pick = async () => {
    const bytes = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.fillStyle = '#65a7af'; g.fillRect(0, 0, 16, 16); return c.toDataURL().split(',')[1]; });
    await page.locator('body').ariaSnapshot();
    await page.locator('input[type=file]').setInputFiles({ name: 'benign-shape.png', mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') });
  };
  const scanLabels = /being checked|awaiting review|waiting for review|checking image|check hasn't started|review status/i;
  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 });
    for (const phase of ['checking', 'human', 'legacy', 'released']) {
      await open('main', phase);
      await click(page.getByRole('button', { name: 'Post', exact: true }));
      await page.getByPlaceholder('Write a caption (optional)').fill('[sweep-test] fixture post');
      await pick();
      await click(page.locator('.main-composer-progress').getByRole('button', { name: 'Publish', exact: true }));
      await click(page.locator('.main-composer-footer-right button'));
      if (phase === 'human' || phase === 'legacy') {
        await page.getByText('Your post is in review', { exact: true }).waitFor();
        check(await page.locator('[data-role="composer-create-review"]').count() === 1, `${width}/${phase}: human or unknown review retained`);
        check(await page.getByRole('button', { name: 'Done', exact: true }).count() === 1, `${width}/${phase}: saved hold can close without resend`);
        await click(page.getByRole('button', { name: 'Done', exact: true }));
      } else {
        await page.getByText('Posted to Main', { exact: true }).waitFor();
        check(await page.locator('[data-role="composer-create-review"]').count() === 0, `${width}/${phase}: ordinary author completion`);
        check(!scanLabels.test(await page.locator('body').innerText()), `${width}/${phase}: no scan notice`);
        check((await page.locator('[data-role="composer-create-published"]').innerText()).includes('Audience: Everyone on Rora.'), `${width}/${phase}: chosen audience, no recipient delivery claim`);
        await click(page.getByRole('button', { name: 'Done', exact: true }));
      }
      check(await page.evaluate(() => window.fixtureCalls.filter(c => c.kind === 'post').length) === 1, `${width}/${phase}: one multipart send`);
      check(await page.evaluate(() => window.fixtureStore.get(999, 'unrelated').text) === 'preserve', `${width}/${phase}: unrelated data retained`);
    }
    for (const phase of ['checking', 'human', 'refused', 'lost']) {
      await open('design', phase);
      await click(page.getByRole('button', { name: /Hero image/ }));
      await page.locator('[data-slot="hero"]').waitFor();
      const text = await page.locator('body').innerText();
      check(!scanLabels.test(text), `${width}/${phase}: no design scan state`);
      check(text.includes('This replacement was not approved') === (phase === 'refused'), `${width}/${phase}: only refused replacement has an outcome notice`);
      const preview = page.locator('[data-visual-slot="hero"]');
      check((await preview.getAttribute('style')).includes('cs1-shape.svg'), `${width}/${phase}: current server image retained`);
      if (phase === 'checking' || phase === 'lost') {
        await pick(); await click(page.getByRole('button', { name: 'Apply replacement', exact: true }));
        if (phase === 'lost') {
          const recover = page.locator('button').filter({ hasText: /^Check image update$/ });
          await recover.waitFor();
          check((await page.locator('body').innerText()).includes('unconfirmed'), `${width}: lost receipt remains unconfirmed`);
          await click(recover); await page.getByText('Image upload confirmed.', { exact: true }).waitFor();
          check(await recover.count() === 0, `${width}: changed wire state settles recovery despite hidden label`);
        } else await page.getByText('Hero image uploaded.', { exact: true }).waitFor();
        check(await page.evaluate(() => window.fixtureCalls.filter(c => c.kind === 'post').length) === 1, `${width}/${phase}: upload never replayed`);
        check((await preview.getAttribute('style')).includes('cs1-shape.svg'), `${width}/${phase}: receipt does not publish private replacement locally`);
        check(!scanLabels.test(await page.locator('body').innerText()), `${width}/${phase}: accepted confirmation has no scan detail`);
      }
    }
    await page.screenshot({ path: `../output/playwright/cs6-post-cp-design-${width}.png` });
    for (const phase of ['checking', 'partial', 'unavailable']) {
      await open('resources', phase);
      if (phase === 'unavailable') await page.getByText('Your uploads couldn’t be loaded.').waitFor();
      else await page.getByText('Fixture upload 1', { exact: true }).waitFor();
      const text = await page.locator('body').innerText();
      check(!scanLabels.test(text), `${width}/${phase}: resource rows/read failures expose no scan state`);
      if (phase !== 'unavailable') {
        check(await page.getByRole('region', { name: 'Your uploads', exact: true }).count() === 1, `${width}/${phase}: neutral upload region`);
        for (const i of [1, 2, 3, 4]) {
          const row = page.getByText(`Fixture upload ${i}`, { exact: true }).locator('..');
          check((await row.innerText()).trim() === `Fixture upload ${i}`, `${width}/${phase}/${i}: accepted row ordinary`);
        }
        check(text.includes('Not accepted') && text.includes('Withdrawn'), `${width}/${phase}: terminal outcomes retained`);
      }
      check(await page.evaluate(() => window.fixtureCalls.every(c => c.kind === 'get')), `${width}/${phase}: resource list read-only`);
    }
    await open('resources', 'checking'); await page.getByText('Fixture upload 1', { exact: true }).waitFor();
    await page.screenshot({ path: `../output/playwright/cs6-post-cp-resources-${width}.png` });
  }
  check(!errors.length && !external.length && !realApi.length, 'zero runtime/external/real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { assertions: checks.length, checks, errors, external, realApi });
}
