async page => {
  const origin = 'http://127.0.0.1:4242', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|auth)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    return url.pathname === '/favicon.ico' ? route.fulfill({ status: 204, body: '' }) : route.continue();
  });
  const check = (ok, label) => { if (!ok) throw Error(label); checks.push(label); };
  const click = async target => { await target.scrollIntoViewIfNeeded(); await page.locator('body').ariaSnapshot(); await target.click(); };
  const start = async type => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-verse-report.html?type=${type}`);
    await page.getByRole('radiogroup').waitFor();
  };
  const select = async reason => {
    await click(page.getByRole('radio', { name: reason === 'csam' ? 'Child sexual abuse material (CSAM)' : 'A child is being groomed or exploited', exact: true }));
    const text = await page.locator('[data-role=report-target-sheet]').innerText();
    check(text.includes('Child-safety reports go straight to Rora for child-safety review.') && !/moderator/i.test(text), 'restricted intro never promises a Verse moderator');
    check(await page.getByPlaceholder('Add context (optional)').count() === 1, 'restricted details placeholder');
  };
  const send = async () => {
    await click(page.getByRole('button', { name: 'Send report', exact: true }));
    await page.waitForFunction(() => typeof window.fixtureFinish === 'function');
    check(await page.getByRole('button', { name: 'Sending…' }).isDisabled(), 'pending submit disabled');
    check(await page.getByRole('button', { name: 'Cancel', exact: true }).isDisabled(), 'pending form cancel disabled');
    check(await page.locator('[data-role=report-details]').isDisabled(), 'pending details frozen');
  };
  const success = async (outcome, expectedRequests = 1) => {
    await page.evaluate(value => window.fixtureFinish(value), outcome);
    const result = page.locator('[data-role=report-success]'); await result.waitFor();
    check((await result.innerText()).trim() === 'Thanks. Your report has been sent to Rora for child-safety review.', 'restricted success copy');
    check(!/moderator/i.test(await page.locator('[data-role=report-target-sheet]').innerText()), 'no moderator attribution on receipt');
    check(await page.getByRole('button', { name: 'Send report', exact: true }).count() === 0, 'receipt retires submit');
    check(await page.evaluate(count => window.fixtureCalls.length === count && window.fixtureUnexpected.length === 0, expectedRequests), 'only explicit requests, no follow-up reads or replay');
  };
  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 });
    for (const type of ['message', 'post', 'user']) {
      for (const reason of ['csam', 'child_grooming']) {
        await start(type);
        const labels = await page.getByRole('radio').allTextContents();
        check(labels.length === 10 && labels.indexOf('A child is being groomed or exploited') === labels.indexOf('Child sexual abuse material (CSAM)') + 1, `${width}/${type}: exact added order`);
        await select(reason);
        // Empty optional details for message; harmless text on the other fixtures.
        if (type !== 'message') await page.getByPlaceholder('Add context (optional)').fill('  [sweep-test] synthetic context  ');
        if (type === 'message' && reason === 'child_grooming') await page.screenshot({ path: `../output/playwright/verse-report-${width}.png` });
        await send();
        const calls = await page.evaluate(() => window.fixtureCalls), body = calls[0].body;
        check(calls.length === 1 && calls[0].url === '/verses/901/moderation/reports', 'existing Verse route only');
        check(body.reason === reason && body.target_type === type, 'unaliased reason and target');
        check(body.details === (type === 'message' ? null : '[sweep-test] synthetic context'), 'optional trimmed details');
        const expected = type === 'message' ? { message_id: '90101', channel_id: 902, room_id: 903 } : type === 'post' ? { post_id: 904 } : { reported_user_id: 998 };
        check(JSON.stringify(Object.fromEntries(Object.keys(expected).map(key => [key, body[key]]))) === JSON.stringify(expected), 'canonical local identities untouched');
        check(!('subject_id' in body) && !('subaccount_id' in body), 'server resolves global persona identity');
        await success(type === 'user' ? 'duplicate' : 'success');
      }
    }
    for (const type of ['channel', 'verse', 'resource', 'prompt', 'unknown']) {
      await start(type);
      check(await page.getByRole('radio').count() === 8, `${width}/${type}: no unsupported safety reasons`);
      check((await page.locator('.v-sheet-intro').innerText()).includes('A moderator of this Verse'), 'ordinary destination retained');
      await click(page.getByRole('button', { name: 'Cancel', exact: true }));
      check(await page.evaluate(() => window.fixtureCalls.length === 0 && window.fixtureClosed === 1), 'cancel sends nothing');
    }
    for (const outcome of ['ordinary', 'ordinaryDuplicate']) {
      await start('resource'); await send(); await page.evaluate(value => window.fixtureFinish(value), outcome);
      await page.locator('[data-role=report-success]').waitFor();
      check((await page.locator('[data-role=report-success]').innerText()).includes('verse moderators'), 'ordinary report receipt unchanged');
      check(await page.evaluate(() => window.fixtureCalls[0].body.context.surface === 'resource-library'), 'ordinary resource context retained');
    }
    for (const outcome of ['400', '401', '403', '404', '422', '429', '500', '503', 'conflict', 'missingReceipt', 'missingStatus', 'wrongRoute', 'wrongStatus', 'unavailable']) {
      await start('post'); await select('child_grooming');
      await page.getByPlaceholder('Add context (optional)').fill('[sweep-test] retained context');
      await send(); await page.evaluate(value => window.fixtureFinish(value), outcome);
      await page.getByRole('alert').waitFor();
      check(await page.getByRole('radio', { name: 'A child is being groomed or exploited', exact: true }).getAttribute('aria-checked') === 'true', `${width}/${outcome}: reason kept`);
      check(await page.getByPlaceholder('Add context (optional)').inputValue() === '[sweep-test] retained context', `${width}/${outcome}: details kept`);
      check(!/PRIVATE_SERVER_DEBUG|moderator/i.test(await page.locator('[data-role=report-target-sheet]').innerText()), `${width}/${outcome}: safe error copy`);
      check(await page.locator('[data-role=report-success]').count() === 0 && await page.evaluate(() => window.fixtureCalls.length) === 1, `${width}/${outcome}: no false receipt or automatic replay`);
      if (outcome === '503') {
        await send(); await success('duplicate', 2);
        check(await page.evaluate(() => JSON.stringify(window.fixtureCalls[0].body) === JSON.stringify(window.fixtureCalls[1].body)), 'explicit retry retains exact payload; duplicate establishes sent');
      }
    }
    await start('message'); await select('child_grooming');
    await click(page.getByRole('radio', { name: 'Spam', exact: true }));
    check((await page.locator('.v-sheet-intro').innerText()).includes('A moderator of this Verse'), 'ordinary reason restores ordinary copy');
    await send(); await page.evaluate(() => window.fixtureFinish('503'));
    await page.getByRole('alert').waitFor();
    await select('child_grooming');
    check(await page.getByRole('alert').count() === 0, 'switching reason clears stale ordinary-route error');
  }
  check(errors.length === 0 && external.length === 0 && realApi.length === 0, 'zero page exceptions, external or real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { assertions: checks.length, checks, errors, external, realApi });
}
