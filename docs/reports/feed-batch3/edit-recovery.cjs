async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:4187' ? route.continue() : route.abort('blockedbyclient'));
  const url = 'http://127.0.0.1:4187/output/playwright/feed-batch3/index.html';
  await page.goto(url);
  const sheet = page.locator('.main-comments-sheet'), editor = sheet.locator('.rora-comment-editor');
  const seed = async recipe => { await page.waitForFunction(() => typeof window.__fb3?.open === 'function'); await page.evaluate(recipe => {
    window.__fb3.rows = [{ id: 'edit-root', text: 'Original body', userId: 90001, username: 'fixture', author: { displayName: 'Native persona' }, canManage: true, editedAt: null }];
    window.__fb3.open(recipe);
  }, recipe); };
  const close = async () => { if (await sheet.count()) { await sheet.getByRole('button', { name: 'Close', exact: true }).click(); await sheet.waitFor({ state: 'detached' }); } };
  const journal = () => page.evaluate(() => JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.filter(row => row.key.endsWith(':mutations') && Object.keys(row.value || {}).length));
  const results = [];
  for (const recipe of ['reader', 'showcase_wall', 'aesthetics']) {
    await close(); await seed(recipe);
    await page.evaluate(() => { window.__fb3.patchMode = 'lost'; });
    await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
    await editor.getByRole('textbox').fill('Committed despite lost response');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    assert(await sheet.getByText('Committed despite lost response', { exact: true }).count() === 1, 'Lost response did not reconcile canonical edit');
    assert((await journal()).length === 0, 'Matched edit evidence not resolved');
    const firstPatches = await page.evaluate(() => window.__fb3.requests.filter(row => row.method === 'patch').length);
    await close(); await seed(recipe);
    await page.evaluate(() => { window.__fb3.patchMode = 'unknown'; });
    await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
    await editor.getByRole('textbox').fill('Uncertain exact edit');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await editor.locator('.rora-comment-edit-notice').waitFor();
    assert(!await editor.getByRole('button', { name: 'Save', exact: true }).isEnabled(), 'Unknown edit permits blind replay');
    assert((await journal()).length === 1, 'Unknown edit lost durable evidence');
    await close(); await page.reload(); await seed(recipe);
    await editor.waitFor();
    assert(await editor.getByRole('textbox').inputValue() === 'Uncertain exact edit', 'Reopen lost unknown edit draft');
    assert(!await editor.getByRole('button', { name: 'Save', exact: true }).isEnabled(), 'Reopen unlocked unknown edit');
    assert(await page.evaluate(() => window.__fb3.requests.every(row => row.method !== 'patch')), 'Reopen resent edit');
    await page.evaluate(() => { window.__fb3.rows[0].text = 'Uncertain exact edit'; window.__fb3.rows[0].editedAt = '2026-10-14T23:45:00Z'; });
    await editor.getByRole('button', { name: 'Refresh', exact: true }).click(); await editor.waitFor({ state: 'detached' });
    assert((await journal()).length === 0, 'Later canonical refresh did not resolve edit');
    await close(); await seed(recipe);
    await page.evaluate(() => { window.__fb3.patchMode = 'hold'; });
    await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
    await editor.getByRole('textbox').fill('First edit');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForFunction(() => Boolean(window.__fb3.releasePatch));
    await editor.getByRole('textbox').fill('Newer local edit');
    await page.evaluate(() => window.__fb3.releasePatch());
    await page.waitForFunction(() => !document.querySelector('.rora-comment-editor .is-save')?.disabled);
    assert(await editor.getByRole('textbox').inputValue() === 'Newer local edit', 'Acknowledgment discarded newer edit text');
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert(await sheet.getByText('First edit', { exact: true }).count() === 1, 'Cancel did not preserve acknowledged version');
    const laterPatches = await page.evaluate(() => window.__fb3.requests.filter(row => row.method === 'patch').length);
    assert(laterPatches === 1, 'Recovery or refresh replayed a mutation');
    results.push({ recipe, lostResponseReadReconciled: true, unresolvedDraftSurvivesReload: true, noAutomaticReplay: true, laterReadResolves: true, newerEditPreserved: true, firstPatches, laterPatches });
  }
  await close(); return { isolated: true, results };
}
