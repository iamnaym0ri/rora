async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
  await page.goto(`${origin}/output/playwright/main-batch4-comments/index.html`);
  const sheet = page.locator('.main-comments-sheet');
  const composer = sheet.locator('.main-comments-compose textarea');
  const close = async () => { await sheet.getByRole('button', { name: 'Close', exact: true }).click(); await sheet.waitFor({ state: 'detached' }); };
  const seed = async recipe => {
    await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
    await page.evaluate(recipe => {
      Object.assign(window.__fb3, { patchMode: 'normal', postMode: 'normal', failure: 0, requests: [], rows: [
        { id: 'root', text: 'Original body', userId: 90001, username: 'fixture', canManage: true, author: { displayName: 'Native persona' }, createdAt: '2026-10-16T00:00:00Z', editedAt: null },
        { id: 'reply', parentId: 'root', text: 'Existing reply', userId: 90002, canManage: false, author: { displayName: 'Other persona' } },
      ] });
      window.__fb3.open(recipe);
    }, recipe);
    await sheet.getByText('Original body', { exact: true }).waitFor();
  };
  const mutations = () => page.evaluate(() => window.__fb3.journal().filter(row => row.key.endsWith(':mutations') && Object.keys(row.value || {}).length));
  const results = [];
  for (const recipe of ['reader', 'showcase_wall', 'aesthetics']) {
    await seed(recipe);
    const disclosure = sheet.getByRole('button', { name: 'View 1 reply', exact: true });
    assert(await disclosure.getAttribute('aria-expanded') === 'false', `${recipe}: replies start collapsed`);
    await composer.fill('Ordinary draft to preserve');
    await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
    assert(await sheet.locator('textarea').count() === 1, `${recipe}: duplicate editor`);
    assert(await composer.inputValue() === 'Original body', `${recipe}: edit did not load composer`);
    await sheet.getByText('Editing your comment.', { exact: true }).waitFor();
    await composer.fill('Unsent edit');
    await sheet.getByRole('button', { name: 'Cancel edit', exact: true }).click();
    assert(await composer.inputValue() === 'Ordinary draft to preserve', `${recipe}: cancel overwrote ordinary draft`);
    await sheet.getByText('Original body', { exact: true }).waitFor();
    await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
    await composer.fill('Canonical edited body');
    await composer.dispatchEvent('compositionstart');
    await composer.press('Enter');
    assert(await page.evaluate(() => window.__fb3.requests.every(row => row.method !== 'patch')), `${recipe}: sent during IME`);
    await composer.dispatchEvent('compositionend');
    await composer.fill('Canonical edited body');
    // Trusted typing after IME retirement follows the actual keyboard-send path.
    await sheet.getByText('Editing your comment.', { exact: true }).waitFor();
    await composer.press('End', { delay: 60 });
    await composer.press('Enter');
    await sheet.getByRole('button', { name: 'Cancel edit', exact: true }).waitFor({ state: 'detached' });
    await sheet.getByText('Canonical edited body', { exact: true }).waitFor();
    const sent = await page.evaluate(() => window.__fb3.requests.filter(row => row.method === 'patch' || row.method === 'post'));
    assert(sent.length === 1 && sent[0].method === 'patch' && sent[0].path.endsWith('/root') && sent[0].body.text === 'Canonical edited body', `${recipe}: edit became create or wrong target`);
    assert(await composer.inputValue() === 'Ordinary draft to preserve', `${recipe}: edit ack overwrote draft`);
    assert((await sheet.innerText()).includes('edited'), `${recipe}: missing edited tag`);
    await close();
    await page.evaluate(recipe => window.__fb3.open(recipe), recipe);
    await sheet.getByText('Canonical edited body', { exact: true }).waitFor();
    assert((await sheet.innerText()).includes('edited'), `${recipe}: edited tag missing after read`);

    await disclosure.click();
    await sheet.getByRole('button', { name: 'Reply', exact: true }).first().click();
    await composer.fill('Unsent reply buffer');
    // Controlled detent changes do not reset working state.
    await sheet.locator('.main-mobile-sheet-handle').focus();
    await sheet.locator('.main-mobile-sheet-handle').press('Enter');
    assert(await composer.inputValue() === 'Unsent reply buffer', `${recipe}: resizing reset reply`);
    await close();
    await page.evaluate(recipe => window.__fb3.open(recipe), recipe);
    await sheet.getByText('Canonical edited body', { exact: true }).waitFor();
    assert(await disclosure.getAttribute('aria-expanded') === 'false', `${recipe}: disclosure survived dismissal`);
    assert(await sheet.getByRole('button', { name: 'Cancel reply', exact: true }).count() === 0, `${recipe}: reply mode survived dismissal`);
    assert(await composer.inputValue() === 'Ordinary draft to preserve', `${recipe}: reply dismissal discarded ordinary text`);

    await page.evaluate(() => { window.__fb3.patchMode = 'unknown'; });
    await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
    await composer.fill('Uncertain exact edit');
    await sheet.getByRole('button', { name: 'Update comment', exact: true }).click();
    await sheet.locator('.rora-comment-edit-notice').waitFor();
    assert((await mutations()).length === 1, `${recipe}: no durable uncertain mutation`);
    assert(!await sheet.getByRole('button', { name: 'Update comment', exact: true }).isEnabled(), `${recipe}: uncertain edit replay enabled`);
    const serverRows = await page.evaluate(() => window.__fb3.rows);
    await close();
    await page.reload();
    await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
    await page.evaluate(({ recipe, serverRows }) => { window.__fb3.rows = serverRows; window.__fb3.open(recipe); }, { recipe, serverRows });
    await sheet.getByText('Canonical edited body', { exact: true }).waitFor();
    assert(await composer.inputValue() === 'Ordinary draft to preserve', `${recipe}: reopened in edit mode`);
    assert((await mutations()).length === 1, `${recipe}: close erased mutation`);
    await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
    assert(await composer.inputValue() === 'Uncertain exact edit', `${recipe}: original mutation text not recoverable`);
    assert(!await sheet.getByRole('button', { name: 'Update comment', exact: true }).isEnabled(), `${recipe}: reopen allowed replay`);
    await page.evaluate(() => { Object.assign(window.__fb3.rows[0], { text: 'Uncertain exact edit', editedAt: '2026-10-17T00:00:00Z' }); });
    await sheet.getByRole('button', { name: 'Check status', exact: true }).click();
    await sheet.getByRole('button', { name: 'Cancel edit', exact: true }).waitFor({ state: 'detached' });
    assert((await mutations()).length === 0, `${recipe}: canonical read failed to reconcile`);
    assert(await page.evaluate(() => window.__fb3.requests.every(row => row.method !== 'patch')), `${recipe}: blind edit replay after reload`);
    await close();
    results.push({ recipe, canonicalPatchOnly: true, imeProtected: true, editedAfterRefresh: true, ordinaryDraftPreserved: true, closeResetsWorkingModeAndReplies: true, detentPreservesMode: true, uncertainEvidencePreserved: true, safeReadReconciles: true });
  }
  return { isolated: true, physicalKeyboardCertified: false, results };
}
