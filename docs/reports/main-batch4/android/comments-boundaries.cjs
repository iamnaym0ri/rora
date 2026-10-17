async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
  await page.goto(`${origin}/output/playwright/main-batch4-comments/index.html`);
  await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
  const sheet = page.locator('.main-comments-sheet');
  const composer = sheet.locator('.main-comments-compose textarea');
  const close = async () => { await sheet.getByRole('button', { name: 'Close', exact: true }).click(); await sheet.waitFor({ state: 'detached' }); };
  await page.evaluate(() => {
    window.__fb3.rows = [{ id: 'boundary', text: 'Original boundary', createdAt: '2026-10-16T00:00:00Z', userId: 90001, canManage: true, author: { displayName: 'Fixture' } }];
    window.__fb3.open('reader');
  });
  await sheet.getByText('Original boundary', { exact: true }).waitFor();
  await composer.fill('Boundary ordinary draft');
  await page.evaluate(() => { window.__fb3.patchMode = 'hold'; });
  await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
  await composer.fill('First in-flight edit');
  await sheet.getByRole('button', { name: 'Update comment', exact: true }).click();
  await page.waitForFunction(() => Boolean(window.__fb3.releasePatch));
  assert(!await sheet.getByRole('button', { name: 'Update comment', exact: true }).isEnabled(), 'Duplicate edit enabled in flight');
  await composer.fill('Newer working edit');
  await page.evaluate(() => window.__fb3.releasePatch());
  await sheet.getByText('First in-flight edit', { exact: true }).waitFor();
  assert(await composer.inputValue() === 'Newer working edit', 'Earlier ack erased newer edit');
  await sheet.getByRole('button', { name: 'Cancel edit', exact: true }).click();
  assert(await composer.inputValue() === 'Boundary ordinary draft', 'Cancel lost ordinary draft');

  await page.evaluate(() => { window.__fb3.patchMode = 'forbidden'; });
  await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
  await composer.fill('Rejected edit');
  await sheet.getByRole('button', { name: 'Update comment', exact: true }).click();
  await sheet.getByText('Membership required', { exact: true }).waitFor();
  assert(await composer.inputValue() === 'Rejected edit', 'Refusal erased edit text');
  assert(await sheet.getByText('First in-flight edit', { exact: true }).count() === 1, 'Refusal changed displayed canonical text');
  await close();
  await page.evaluate(() => window.__fb3.open('reader'));
  await sheet.getByText('First in-flight edit', { exact: true }).waitFor();
  assert(await composer.inputValue() === 'Boundary ordinary draft', 'Refused edit reopened in edit mode');

  await page.evaluate(() => { window.__fb3.postMode = 'hold'; });
  await sheet.getByRole('button', { name: 'Reply', exact: true }).click();
  await composer.fill('Exact submitted reply');
  await sheet.getByRole('button', { name: 'Send discussion entry', exact: true }).click();
  await page.waitForFunction(() => Boolean(window.__fb3.releasePost));
  const before = await page.evaluate(() => window.__fb3.journal().find(row => row.key.startsWith('action:'))?.value);
  assert(before?.snapshot?.fields?.text === 'Exact submitted reply' && before.snapshot.fields.parentId === 'boundary', 'No exact original reply snapshot');
  await close();
  const after = await page.evaluate(() => window.__fb3.journal().find(row => row.key.startsWith('action:'))?.value);
  assert(JSON.stringify(before) === JSON.stringify(after), 'Dismissal changed dispatched action');
  await page.evaluate(() => window.__fb3.open('reader'));
  await sheet.getByText('First in-flight edit', { exact: true }).waitFor();
  assert(await composer.inputValue() === 'Boundary ordinary draft', 'Pending reply reopened as active composer');
  assert(await sheet.getByRole('button', { name: 'View 1 reply', exact: true }).getAttribute('aria-expanded') === 'false', 'Pending reply reopened expanded');
  await page.evaluate(() => window.__fb3.releasePost());
  await page.waitForFunction(() => !window.__fb3.journal().some(row => row.key.startsWith('action:')));
  assert(await composer.inputValue() === 'Boundary ordinary draft', 'Late reply ack erased ordinary draft');
  assert(await page.evaluate(() => window.__fb3.requests.filter(row => row.method === 'post').length) === 1, 'Duplicate reply create');
  await close();

  await page.evaluate(() => { window.__fb3.rows = []; window.__fb3.failure = 503; window.__fb3.open('showcase_wall'); });
  const retry = sheet.getByRole('button', { name: 'Try again', exact: true });
  await retry.waitFor();
  // Settled CSS transition before comparing the visible body and error group.
  await page.waitForFunction(() => document.querySelector('.main-comments-error button')?.getBoundingClientRect().height >= 43.99);
  const geometry = await sheet.evaluate(element => {
    const body = element.querySelector('.main-mobile-sheet-body').getBoundingClientRect();
    const group = element.querySelector('.main-comments-error').getBoundingClientRect();
    const message = element.querySelector('.main-comments-error p').getBoundingClientRect();
    const button = element.querySelector('.main-comments-error button').getBoundingClientRect();
    return { horizontalDelta: Math.abs((group.left + group.right - body.left - body.right) / 2), verticalDelta: Math.abs((group.top + group.bottom - body.top - body.bottom) / 2), buttonBelow: button.top >= message.bottom, buttonHeight: button.height };
  });
  assert(geometry.horizontalDelta < 2 && geometry.verticalDelta <= 8 && geometry.buttonBelow && geometry.buttonHeight >= 43.99, `Retry/error layout: ${JSON.stringify(geometry)}`);
  await page.evaluate(() => { window.__fb3.failure = 0; });
  await retry.click();
  await sheet.getByText('No comments yet.', { exact: true }).waitFor();
  await close();
  await page.evaluate(() => { window.__fb3.failure = 403; window.__fb3.open('showcase_wall'); });
  await sheet.getByText('Access unavailable', { exact: true }).waitFor();
  assert(await retry.count() === 0, 'Definitive denial exposed retry');
  await close();
  return { isolated: true, inFlightDedupAndNewerEditPreserved: true, refusalTruthful: true, dispatchedReplyPreservedAcrossClose: true, lateAckPreservesOrdinaryDraft: true, retryIsSafeRead: true, definitiveDenialNoRetry: true, geometry };
}
