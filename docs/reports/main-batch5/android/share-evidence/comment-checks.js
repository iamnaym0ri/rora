async page => {
  const checks = [];
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  for (const kind of ['profile', 'aesthetics']) {
    await page.goto(`http://127.0.0.1:5185/tests/fixtures/batch5-comments.html?kind=${kind}`);
    await page.getByRole('button', { name: 'Edit', exact: true }).waitFor();
    await page.evaluate(() => { window.mode = 'failure'; });
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('textbox', { name: 'Edit comment', exact: true }).fill(`Exact ${kind} edit`);
    await page.getByRole('button', { name: 'Update comment', exact: true }).click();
    await page.getByRole('button', { name: 'Retry', exact: true }).waitFor();
    check(await page.locator('.rora-comment-delivering.is-failed').innerText().then(text => text.includes(`Exact ${kind} edit`)), `${kind}: optimistic failure text retained`);
    await page.getByRole('button', { name: 'Report bug', exact: true }).click();
    await page.waitForFunction(() => window.calls.some(call => call.url.endsWith('/bug-report')));
    const reported = await page.evaluate(() => window.calls.find(call => call.url.endsWith('/bug-report')).body.failure);
    check(reported.operationType === 'comment_edit' && !JSON.stringify(reported).includes(`Exact ${kind} edit`), `${kind}: bug metadata has no message text`);
    await page.evaluate(() => { window.mode = 'success'; });
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await page.waitForFunction(() => window.calls.filter(call => call.method === 'patch').length === 2);
    const calls = await page.evaluate(() => window.calls.filter(call => call.method === 'patch' || call.url.includes('/actions/')));
    check(calls.length === 3 && calls[1].method === 'get', `${kind}: status-first edit retry`);
    check(JSON.stringify(calls[0].body) === JSON.stringify(calls[2].body) && calls[0].headers['Idempotency-Key'] === calls[2].headers['Idempotency-Key'] && reported.operationId === calls[0].headers['Idempotency-Key'], `${kind}: edit and bug preserve original operation`);
    await page.getByRole('button', { name: 'Edit', exact: true }).waitFor();
    check(await page.locator('.rora-comment-delivering.is-failed').count() === 0, `${kind}: receipt clears failed presentation`);
  }
  await page.goto('http://127.0.0.1:5185/tests/fixtures/batch5-comments.html?kind=profile');
  await page.getByRole('textbox', { name: 'Write a comment', exact: true }).fill('Keyed Profile create fixture');
  await page.evaluate(() => { window.mode = 'success'; });
  await page.getByRole('button', { name: 'Send comment', exact: true }).click();
  await page.waitForFunction(() => window.calls.some(call => call.method === 'post'));
  const create = await page.evaluate(() => window.calls.find(call => call.method === 'post'));
  check(create.body.body === 'Keyed Profile create fixture' && Boolean(create.headers['Idempotency-Key']) && !Object.hasOwn(create.body, 'text'), 'Profile create keyed body contract');
  return { passed: checks.length, checks };
}
