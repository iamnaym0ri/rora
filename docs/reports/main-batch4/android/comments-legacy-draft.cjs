async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
  await page.goto(`${origin}/output/playwright/main-batch4-comments/index.html`);
  await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
  await page.evaluate(async () => {
    const { recoveryStore } = await import('/src/platform/browserRecovery.js');
    recoveryStore.put(90001, 'draft:comment:20:reader:work-1', 'R12 reply text');
    recoveryStore.put(90001, 'draft:comment:20:reader:work-1:reply', { id: 'root', name: 'Old persona' });
    recoveryStore.put(90001, 'draft:unrelated', 'Keep unrelated ordinary draft');
  });
  const before = await page.evaluate(() => window.__fb3.journal());
  await page.reload();
  await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
  await page.evaluate(() => {
    window.__fb3.rows = [{ id: 'root', text: 'Canonical parent', canManage: true, userId: 90001, author: { displayName: 'Current persona' } }];
    window.__fb3.open('reader');
  });
  const sheet = page.locator('.main-comments-sheet');
  const input = sheet.locator('textarea');
  await sheet.getByRole('button', { name: 'Cancel reply', exact: true }).waitFor();
  assert(await input.inputValue() === 'R12 reply text', 'R12 reply text lost during separation');
  const separated = await page.evaluate(() => window.__fb3.journal());
  assert(separated.find(row => row.key === 'draft:comment:20:reader:work-1:reply').value.text === 'R12 reply text', 'Reply not stored in existing journal entry');
  const unrelated = rows => rows.filter(row => !row.key.startsWith('draft:comment:20:reader:work-1'));
  assert(separated.length === before.length && JSON.stringify(unrelated(before)) === JSON.stringify(unrelated(separated)), 'Migration changed unrelated draft or added slots');
  await page.evaluate(() => window.__fb3.openShare());
  const child = page.locator('.main-share-sheet-overlay');
  await child.waitFor();
  await child.locator('.main-share-sheet-close').click();
  await child.waitFor({ state: 'detached' });
  assert(await input.inputValue() === 'R12 reply text', 'Child overlay dismissal reset comments mode');
  await sheet.getByRole('button', { name: 'Close', exact: true }).click();
  await sheet.waitFor({ state: 'detached' });
  await page.evaluate(() => window.__fb3.open('reader'));
  await sheet.getByText('Canonical parent', { exact: true }).waitFor();
  assert(await input.inputValue() === '', 'Dismissed R12 reply became an ordinary draft');
  assert(await sheet.getByRole('button', { name: 'Cancel reply', exact: true }).count() === 0, 'R12 reply reimported on reopen');
  assert(await page.evaluate(() => window.__fb3.journal().find(row => row.key === 'draft:unrelated').value) === 'Keep unrelated ordinary draft', 'Dismissal changed unrelated draft');
  await sheet.getByRole('button', { name: 'Close', exact: true }).click();
  await sheet.waitFor({ state: 'detached' });
  return { isolated: true, r12PairSplitWithoutLoss: true, existingJournalSlotsReused: true, childOverlayPreservesMode: true, explicitDismissalClearsOldReply: true, unrelatedDraftPreserved: true };
}
