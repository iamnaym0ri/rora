async page => {
  const origin = 'http://127.0.0.1:4228';
  let checks = 0, external = 0, realApi = 0;
  const check = (ok, message) => { if (!ok) throw Error(message); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(c => ['post', 'patch'].includes(c.method)));
  const held = () => page.getByRole('region', { name: 'Your comments waiting for review' });
  const ready = () => page.waitForFunction(() => window.fixtureModel?.loaded && !window.fixtureModel.heldText.loading);
  const open = async (kind = 'main') => {
    if (page.url().startsWith(origin)) await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-comments.html?kind=${kind}`); await ready();
  };
  const send = async text => {
    await page.getByRole('textbox').fill(text);
    await click(page.getByRole('button', { name: /^(Send comment|Send discussion entry)$/ }));
  };
  const dismissNotice = async () => {
    const notice = page.locator('.rora-service-dialog');
    await notice.waitFor({ state: 'visible', timeout: 750 }).catch(() => {});
    if (await notice.isVisible()) await click(notice.getByRole('button', { name: 'Close', exact: true }));
  };
  await page.setViewportSize({ width: 412, height: 915 });
  for (const kind of ['main', 'profile', 'card', 'reader', 'showcase_wall']) {
    await open(kind);
    await send('zqxv-canary-hold');
    await held().getByText('Your comment is waiting for review', { exact: true }).waitFor();
    check(await page.getByRole('textbox').inputValue() === '', `${kind}: acknowledged hold clears composer`);
    check(await page.locator('[data-comment-id]').count() === 1, `${kind}: hold is outside delivered threads`);
    check(await page.evaluate(() => window.fixtureCounts.length) === 0, `${kind}: no count increment`);
    check(await page.evaluate(() => !window.fixtureModel.action.pending), `${kind}: exact create journal released`);
    check(await held().getByRole('link').getAttribute('href') === '/community-guidelines', `${kind}: fixed guideline path`);
    check(await held().getByRole('button').count() === 1, `${kind}: no send/edit/reply/delete controls on a hold`);
    check(!await page.getByText('UNTRUSTED COPY', { exact: true }).count(), `${kind}: server copy ignored`);
    const call = (await writes())[0];
    check(Boolean(call.operationId), `${kind}: existing idempotency header remains`);
    if (['reader', 'showcase_wall'].includes(kind)) check(call.body.operationId === call.operationId, `${kind}: paired native body ID preserved`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${kind}: no horizontal overflow`);
    await page.reload(); await ready();
    await held().getByText('Your comment is waiting for review', { exact: true }).waitFor();
    check((await writes()).length === 0, `${kind}: reload reads own holds without replay`);
    check(await page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/held-text').every(c => c.params.surface && c.params.limit === 50 && (c.params.postId || c.params.verseId))), `${kind}: surface read includes create and edit targets`);
    await click(page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Edit', exact: true }));
    await page.getByRole('textbox').fill('zqxv-canary-hold edit');
    await click(page.getByRole('button', { name: 'Update comment', exact: true }));
    await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
    check(await page.locator('[data-comment-id="9997"]').getByText('Existing fixture comment', { exact: true }).count() === 1, `${kind}: original row retained on held edit`);
    check(await page.evaluate(() => Object.keys(window.fixtureModel.localMutations || {}).length) === 0, `${kind}: confirmed edit intent released`);
    check(!await page.getByText('Comment updated.', { exact: true }).count(), `${kind}: no false edit completion`);
    check(await page.evaluate(() => window.fixtureCounts.length) === 0, `${kind}: no edit count change`);
    await page.reload(); await ready(); await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
    check(await held().locator('[data-held-id]').count() === 2, `${kind}: canonical edit survives reload with its create`);
    await page.evaluate(() => {
      const edit = structuredClone(window.fixtureHeld.find(item => item.kind === 'edit'));
      for (const context of [{ ...edit.context, postId: 'foreign', verseId: 'foreign' }, { ...edit.context, workId: 'foreign', postId: 'foreign', verseId: 'foreign' }]) {
        window.fixtureHeld.push({ ...edit, heldId: crypto.randomUUID(), text: 'Foreign private fixture text', context });
      }
    });
    await click(held().getByRole('button')); await ready();
    check(!await page.getByText('Foreign private fixture text', { exact: true }).count(), `${kind}: foreign parent/Verse excluded even with same edited ID`);
    check((await writes()).length === 0, `${kind}: edit reload and context filtering never replay`);
  }
  // A read started before the ACK cannot erase it, and new typing is separate.
  await open();
  await page.evaluate(() => { window.fixtureDelayRead = true; void window.fixtureModel.heldText.refresh(); window.fixtureDelaySend = true; });
  await page.waitForFunction(() => Boolean(window.fixtureFinishRead));
  await send('zqxv-canary-hold original');
  await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await page.getByRole('textbox').fill('Separate later draft');
  await page.evaluate(() => window.fixtureFinishSend());
  await held().getByText('Your comment is waiting for review', { exact: true }).waitFor();
  await page.evaluate(() => window.fixtureFinishRead());
  await page.waitForFunction(() => !window.fixtureModel.heldText.loading);
  check(await held().getByText('zqxv-canary-hold original', { exact: true }).count() === 1, 'stale read cannot erase an acknowledged hold');
  check(await page.getByRole('textbox').inputValue() === 'Separate later draft', 'late create receipt preserves newer draft');
  check((await writes()).length === 1, 'held create never auto-resends');
  await page.screenshot({ path: '../output/playwright/sweep-held-comments.png' });
  // Failure keeps the last own result visibly stale; disappearance only causes a read.
  await page.evaluate(() => { window.fixtureDelayRead = false; window.fixtureReadFailure = 503; });
  await click(held().getByRole('button', { name: 'Check review status' }));
  await held().getByRole('status').waitFor();
  check(await held().getByText('zqxv-canary-hold original', { exact: true }).count() === 1, 'temporary read failure keeps own last result');
  await dismissNotice();
  await page.evaluate(() => { window.fixtureReadFailure = 0; window.fixtureDecide(true); });
  await click(held().getByRole('button', { name: 'Check review status' }));
  await page.locator('[data-comment-id="9996"]').waitFor();
  check(await held().count() === 0, 'decided hold removed after authoritative read');
  check((await writes()).length === 1, 'release uses normal read and never a new write');
  // A refusal decision disappears without inventing a published comment.
  await open(); await send('zqxv-canary-hold'); await held().waitFor();
  await page.evaluate(() => window.fixtureDecide(false));
  await click(held().getByRole('button', { name: 'Check review status' }));
  await held().waitFor({ state: 'hidden' });
  check(await page.locator('[data-comment-id]').count() === 1, 'refused/expired hold makes no new comment');
  // Lost response uses the original operation receipt, not a POST replay.
  await open(); await page.evaluate(() => { window.fixtureMode = 'lost'; });
  await send('zqxv-canary-hold');
  await held().getByText('Your comment is waiting for review', { exact: true }).waitFor();
  check((await writes()).length === 1, 'lost response resolves by read only');
  const calls = await page.evaluate(() => window.fixtureCalls);
  const post = calls.find(c => c.method === 'post');
  check(calls.some(c => c.url.endsWith(`/main_comment/${post.operationId}`)), 'recovery reads exact original operation ID');
  check(await page.getByRole('textbox').inputValue() === '', 'recovered hold clears only original composer');
  check(await page.evaluate(() => !window.fixtureModel.action.pending && window.fixtureCounts.length === 0), 'recovered hold is neither pending send nor delivered');
  // Reply holds retain the original parent/body and never increment replies.
  await open('reader');
  await click(page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Reply', exact: true }));
  await send('zqxv-canary-hold reply'); await held().waitFor();
  check((await writes())[0].body.parentId === '9997', 'held reply uses original parent');
  check(await page.evaluate(() => !window.fixtureModel.reply && !window.fixtureModel.action.pending && window.fixtureModel.rows.length === 1), 'held reply clears exact composer without adding reply row');
  // An uncertain keyed edit keeps its operation and recovers by GET.
  await open(); await page.evaluate(() => { window.fixtureMode = 'lost'; });
  await click(page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Edit', exact: true }));
  await page.getByRole('textbox').fill('zqxv-canary-hold lost edit');
  await click(page.getByRole('button', { name: 'Update comment', exact: true }));
  await page.waitForFunction(() => window.fixtureModel.localMutations?.['9997']?.failed);
  await dismissNotice();
  await click(page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Retry', exact: true }));
  await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
  check((await writes()).length === 1, 'keyed edit recovery does not repeat PATCH');
  check(await page.locator('[data-comment-id="9997"]').getByText('Existing fixture comment', { exact: true }).count() === 1, 'recovered held edit restores original published row');
  // A malformed receipt must keep original evidence and never claim sent.
  await open(); await page.evaluate(() => { window.fixtureMode = 'malformed'; window.fixtureReceiptFailure = true; });
  await send('zqxv-canary-hold mismatch');
  await page.waitForFunction(() => window.fixtureModel.action.pending?.state === 'confirmed' && !window.fixtureModel.busy);
  check(await page.getByRole('textbox').inputValue() === 'zqxv-canary-hold mismatch', 'mismatched receipt keeps original draft');
  check(await held().count() === 0, 'mismatched receipt never rendered as own hold');
  check(await page.evaluate(() => window.fixtureCounts.length === 0 && !window.fixtureModel.announcement && window.fixtureModel.rows.length === 1), 'malformed hold never claims delivery');
  check((await writes()).length === 1, 'malformed receipt never auto-reposts');
  // Access/session loss retires memory and late responses.
  await open(); await send('zqxv-canary-hold'); await held().waitFor();
  await page.evaluate(() => { window.fixtureDelayRead = true; void window.fixtureModel.heldText.refresh(); });
  await page.waitForFunction(() => Boolean(window.fixtureFinishRead));
  await page.evaluate(() => { window.fixtureResetAccount(); window.fixtureFinishRead(); });
  await held().waitFor({ state: 'hidden' });
  check(await held().count() === 0, 'different account never displays old own text or late read');
  await open(); await send('zqxv-canary-hold'); await held().waitFor();
  await page.evaluate(() => { window.fixtureReadFailure = 403; });
  await click(held().getByRole('button', { name: 'Check review status' }));
  await page.waitForFunction(() => window.fixtureModel.heldText.items.length === 0);
  check(!await held().getByText('zqxv-canary-hold', { exact: true }).count(), 'denied held read clears text');
  // Existing refusal/fail-closed contracts stay definite and retain original text.
  for (const mode of ['refused', 'unavailable']) {
    await open(); await page.evaluate(value => { window.fixtureMode = value; }, mode);
    await send(mode === 'refused' ? 'zqxv-canary-refuse' : 'Fixture text');
    await page.waitForFunction(() => window.fixtureModel.action.pending?.state === 'failed');
    check(await held().count() === 0, `${mode}: never confused with held`);
    check(Boolean(await page.getByRole('textbox').inputValue()), `${mode}: composer retained`);
    check((await writes()).length === 1, `${mode}: no automatic retry`);
    check(await page.evaluate(() => window.fixtureCounts.length) === 0, `${mode}: no count change`);
  }
  for (const kind of ['main', 'profile', 'reader']) {
    await open(kind); await page.evaluate(() => { window.fixtureMode = 'success'; });
    await send('Fixture published comment');
    await page.locator('[data-comment-id="9996"]').waitFor();
    check(await page.getByRole('textbox').inputValue() === '' && await held().count() === 0, `${kind}: ordinary create still completes`);
    check(await page.evaluate(() => JSON.stringify(window.fixtureCounts)) === '[1]', `${kind}: ordinary create alone increments count`);
    await click(page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Edit', exact: true }));
    await page.getByRole('textbox').fill('Fixture published edit');
    await click(page.getByRole('button', { name: 'Update comment', exact: true }));
    await page.locator('[data-comment-id="9997"]').getByText('Fixture published edit', { exact: false }).waitFor();
    check(await held().count() === 0 && (await writes()).length === 2, `${kind}: normal edited row is still acknowledged`);
  }
  check(external === 0 && realApi === 0, 'zero external or real API requests');
  return { checks, external, realApi, surfaces: ['main', 'profile', 'card', 'reader', 'showcase_wall'] };
}
