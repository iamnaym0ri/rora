async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(`${origin}/output/playwright/main-batch4-replies/native.html`);
  await page.waitForFunction(() => window.__fb3?.open);
  await page.evaluate(() => {
    const root = { id: '100', text: 'Root', repliesComplete: false, repliesNextCursor: 'start', canManage: true };
    const reply = { id: '101', parentId: '100', text: 'Original', createdAt: '2026-10-16T01:00:00Z', canManage: true, author: { displayName: 'Verse persona' } };
    Object.assign(window.__fb3, { workId: '3444', rows: [root, reply], holdReplies: true,
      replyAnswers: { start: { ok: true, parentId: '100', replies: [reply, { id: '102', parentId: '100', text: 'Later reply' }], repliesComplete: true, repliesNextCursor: null } } });
    window.__fb3.open('reader');
  });
  const view = page.locator('.rora-native-discussion');
  const openReplies = async () => { await view.getByRole('button', { name: 'View 1 reply', exact: true }).click(); };
  const leave = async () => { await page.locator('#leave-work').click(); await view.waitFor({ state: 'detached' }); };
  const startRead = async () => {
    await page.evaluate(() => { window.__fb3.releaseReplies = null; });
    await view.getByRole('button', { name: 'Load more replies', exact: true }).click();
    await page.waitForFunction(() => window.__fb3.releaseReplies);
  };
  const finishRead = async count => {
    await page.evaluate(() => window.__fb3.releaseReplies());
    await page.waitForFunction(n => window.__fb3.replyReturns === n, count);
    await page.waitForFunction(() => !document.querySelector('.rora-reply-continuation button:disabled'));
  };
  await openReplies(); await startRead();
  await view.getByText('Original', { exact: true }).locator('..').getByRole('button', { name: 'Edit', exact: true }).click();
  await view.getByRole('textbox', { name: 'Edit comment', exact: true }).fill('New canonical text');
  await view.getByRole('button', { name: 'Update comment', exact: true }).click();
  await view.getByRole('button', { name: 'Cancel edit', exact: true }).waitFor({ state: 'detached' });
  await view.getByText('New canonical text', { exact: true }).waitFor();
  await finishRead(1);
  await view.getByText('Later reply', { exact: true }).waitFor();
  assert(await view.getByText('Original', { exact: true }).count() === 0, 'late read cannot overwrite edit');
  await leave(); await page.evaluate(() => window.__fb3.open('reader'));
  await openReplies(); await startRead();
  await view.getByText('New canonical text', { exact: true }).locator('..').getByRole('button', { name: 'Delete', exact: true }).click();
  await view.getByRole('button', { name: 'Confirm delete', exact: true }).click();
  await view.getByText('New canonical text', { exact: true }).waitFor({ state: 'detached' });
  await finishRead(2);
  assert(await view.getByText('Original', { exact: true }).count() === 0, 'late page cannot resurrect deletion');
  await leave();
  await page.evaluate(() => { window.__fb3.rows.push({ id: '101', parentId: '100', text: 'Ordinary reply' }); window.__fb3.open('reader'); });
  await openReplies(); await startRead();
  await leave();
  await page.evaluate(() => { window.__fb3.workId = '3455'; window.__fb3.holdReplies = false; window.__fb3.open('reader'); });
  await view.getByText('Root', { exact: true }).waitFor();
  await page.evaluate(() => window.__fb3.releaseReplies());
  await page.waitForFunction(() => window.__fb3.replyReturns === 3);
  assert(await view.getByText('Later reply', { exact: true }).count() === 0, 'dismissed old-work read ignored');
  // A definitive denial must withdraw cached content while preserving an
  // independently uncertain edit. The PATCH exists only in this adapter.
  await leave();
  await page.evaluate(() => {
    Object.assign(window.__fb3, { workId: '3444', patchMode: 'unknown', holdReplies: false });
    window.__fb3.replyAnswers.start = { status: 403, code: 'forbidden', message: 'Access unavailable' };
    window.__fb3.rows[0].canManage = true; window.__fb3.open('reader');
  });
  await view.getByRole('button', { name: 'Edit', exact: true }).click();
  await view.getByRole('textbox', { name: 'Edit comment', exact: true }).fill('Uncertain edit');
  await view.getByRole('button', { name: 'Update comment', exact: true }).click();
  await view.getByText('This change may already be saved. Check its status before trying again.', { exact: true }).waitFor();
  await view.getByRole('button', { name: 'Cancel edit', exact: true }).click();
  await openReplies();
  const before = await page.evaluate(() => JSON.stringify(window.__fb3.journal().filter(row => row.key.endsWith(':mutations'))));
  await view.getByRole('button', { name: 'Load more replies', exact: true }).click();
  await view.getByText('Root', { exact: true }).waitFor({ state: 'detached' });
  const after = await page.evaluate(() => JSON.stringify(window.__fb3.journal().filter(row => row.key.endsWith(':mutations'))));
  assert(before === after && after.includes('Uncertain edit'), 'denial retains uncertain intent');
  assert(await view.getByRole('button', { name: 'Try again', exact: true }).count() === 0, 'denial has no repeated read');
  const requests = await page.evaluate(() => window.__fb3.requests);
  assert(requests.filter(r => r.method === 'patch').length === 2 && requests.filter(r => r.method === 'delete').length === 1 && !requests.some(r => r.method === 'post'), 'no mutation replay or generic fallback');
  return { isolatedBrowserOnly: true, canonicalEditWins: true, deletionWins: true, dismissalWorkIsolation: true, definitiveDenialKeepsIntent: true, requests };
}
