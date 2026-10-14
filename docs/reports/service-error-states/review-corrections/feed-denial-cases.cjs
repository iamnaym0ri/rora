async page => {
  const results = [], statuses = [], mutations = [];
  const assert = (ok, name) => { if (!ok) throw Error(name); results.push(name); };
  await page.waitForFunction(() => document.querySelectorAll('.main-recipe-card').length === 5);
  const original = await page.evaluate(async () => {
    const { default: a } = await import('/src/axios.jsx');
    return (await a.get('/rora/main/feed/joined-verses')).data;
  });
  // A real isolated draft exercises unmount/preservation without submission.
  await page.route('**/verses/20/reader/works/reader-1/discussion*', r => {
    if (r.request().method() !== 'GET') { mutations.push(r.request().method()); return r.abort(); }
    return r.fulfill({ json: { threads: [], capabilities: { canComment: true, canReply: true } } });
  });
  await page.locator('.main-recipe-card.is-reader').first().getByRole('button', { name: /open discussion/ }).click();
  const comments = page.locator('.main-comments-sheet');
  await comments.getByRole('textbox').fill('Retained isolated denial draft');
  await page.waitForFunction(() => localStorage.getItem('rora.recovery.v1')?.includes('Retained isolated denial draft'));
  await comments.getByRole('button', { name: 'Close', exact: true }).click(); await comments.waitFor({ state: 'detached' });
  const journal = await page.evaluate(() => localStorage.getItem('rora.recovery.v1'));
  let mode = 503;
  const messages = { 401: 'Sign in to continue', 403: 'This account is suspended', 422: 'Check the requested Feed filter', 429: 'Please wait before trying again' };
  await page.route('**/rora/main/feed/joined-verses*', r => {
    statuses.push(mode);
    return r.fulfill({ status: mode, json: mode === 200 ? original : mode === 503 ? { code: 'database_unavailable' }
      : { code: mode === 403 ? 'account_suspended' : mode === 401 ? 'not_authenticated' : mode === 429 ? 'rate_limited' : 'validation_error', message: messages[mode] } });
  });
  const notice = page.locator('.rora-service-dialog'), gate = page.locator('[data-feed-access-denied=true]');
  const request = () => page.evaluate(async () => { const { default: a } = await import('/src/axios.jsx'); await a.get('/rora/main/feed/joined-verses').catch(() => {}); });
  for (const status of [403, 429, 422, 401]) {
    mode = 503; await request(); await notice.waitFor();
    assert(await page.locator('.main-recipe-card').count() === 5, '503 keeps warm cards before ' + status);
    mode = status; await notice.getByRole('button', { name: 'Try again', exact: true }).click(); await notice.waitFor({ state: 'detached' });
    assert(await page.getByText(messages[status], { exact: true }).isVisible(), status + ' displays actual refusal');
    assert(await page.locator('.rora-service-resume').count() === 0, status + ' has no stale outage affordance');
    const denied = status === 401 || status === 403;
    assert(await page.locator('.main-recipe-card').count() === (denied ? 0 : 5), status + ' respects access versus feedback');
    if (denied) {
      assert(await gate.count() === 1, status + ' owns a Feed access boundary');
      mode = 503; await gate.getByRole('button', { name: 'Try again' }).click(); await notice.waitFor();
      assert(await page.locator('.main-recipe-card').count() === 0 && await gate.count() === 1, 'Uncertain retry cannot restore denied cards');
      mode = 200; await notice.getByRole('button', { name: 'Try again', exact: true }).click(); await notice.waitFor({ state: 'detached' });
    } else {
      mode = 200; await page.locator('.main-feed-section [role=alert]').getByRole('button', { name: 'Try again' }).click();
    }
    await page.waitForFunction(() => document.querySelectorAll('.main-recipe-card').length === 5 && !document.querySelector('[data-feed-access-denied]'));
    assert(await page.locator('.main-feed-section [role=alert]').count() === 0, 'Successful read clears ' + status + ' feedback without reload');
    assert(await page.evaluate(() => localStorage.getItem('rora.recovery.v1')) === journal, 'Draft journal retained through ' + status);
  }
  assert(mutations.length === 0, 'No comment submission or replay');
  return { results, statuses, mutations, draftPreserved: true };
}
