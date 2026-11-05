async page => {
  const checks = [], errors = [], unexpected = [];
  page.on('pageerror', error => errors.push(error.message));
  const origin = 'http://127.0.0.1:5251';
  await page.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    unexpected.push(route.request().url()); return route.abort();
  });
  const assert = (yes, name) => { if (!yes) throw Error(name); checks.push(name); };
  const start = async status => {
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.getByRole('button', { name: 'Post', exact: true }).waitFor();
    await page.evaluate(value => { receiptFixture.fixture.create = 'hold'; receiptFixture.fixture.status = value; }, status);
    await page.getByRole('button', { name: 'Post', exact: true }).click();
    await page.getByRole('article', { name: 'Author post' }).waitFor();
    await page.waitForFunction(() => !!receiptFixture.fixture.finishCreate);
    return page.evaluate(() => receiptFixture.row().id);
  };
  for (const shape of ['legacy', 'committed']) {
    const id = await start('unsupported');
    assert(await page.getByRole('article', { name: 'Author post' }).getAttribute('data-post-id') === `local:${id}`, `${shape}: author sees the frozen submission before HTTP resolves`);
    assert(await page.getByRole('button', { name: 'Open composer', exact: true }).isVisible(), `${shape}: composer has already closed`);
    assert(!/uploading|\d+%|in review|checking|not confirmed/i.test(await page.locator('main').innerText()), `${shape}: normal post without transfer or recovery copy`);
    await page.evaluate(value => receiptFixture.fixture.finishCreate(value), shape);
    await page.waitForFunction(() => receiptFixture.row() === null);
    assert(await page.getByRole('article', { name: 'Author post' }).count() === 1 && await page.getByRole('article', { name: 'Author post' }).getAttribute('data-post-id') === (shape === 'legacy' ? '901' : '1'), `${shape}: quiet canonical replacement, one author post`);
    assert(await page.evaluate(() => receiptFixture.fixture.calls.length === 1 && receiptFixture.fixture.calls[0].method === 'POST'), `${shape}: exactly one create, no status lookup`);
  }
  const id = await start('unsupported');
  await page.evaluate(() => receiptFixture.fixture.finishCreate('lost'));
  await page.waitForFunction(() => receiptFixture.fixture.calls.some(c => c.method === 'GET'));
  assert(await page.getByRole('article', { name: 'Author post' }).innerText() === 'original', 'lost response and unsupported status keep the author row quietly');
  await page.getByRole('button', { name: 'Open composer', exact: true }).click();
  await page.getByRole('button', { name: 'Check again', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Check again', exact: true }).click();
  assert(await page.evaluate(value => receiptFixture.row().id === value && receiptFixture.fixture.calls.filter(c => c.method === 'POST').length === 1, id), 'remount and explicit status check preserve identity and one POST');
  assert(await page.getByRole('button', { name: 'Post', exact: true }).isDisabled() && await page.getByRole('button', { name: 'Use draft for a new post', exact: true }).count() === 0, 'unsupported is no permission to resend or replace');
  await start('refused');
  await page.evaluate(() => receiptFixture.fixture.finishCreate('refused'));
  await page.getByText('This post is unavailable.', { exact: true }).waitFor();
  assert(await page.getByRole('article', { name: 'Author post' }).count() === 1 && await page.evaluate(() => !!receiptFixture.row()), 'definite refusal replaces the same feed row with a generic notice and keeps the fence');
  await start('unsupported');
  await page.evaluate(() => { receiptFixture.depart(); receiptFixture.fixture.finishCreate('legacy'); });
  await page.waitForFunction(() => receiptFixture.posts().length === 0);
  assert(await page.getByRole('article', { name: 'Author post' }).count() === 0, 'account departure clears optimistic state and rejects a late receipt');
  assert(errors.length === 0 && unexpected.length === 0, 'no page errors or external network requests');
  return { passed: checks.length, checks, errors, unexpected };
}
