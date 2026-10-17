async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
  await page.goto(`${origin}/output/playwright/main-batch4-comments/native.html`);
  await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
  const view = page.locator('.rora-native-discussion');
  const input = view.locator('textarea');
  const leave = async () => { await page.locator('#leave-work').click(); await view.waitFor({ state: 'detached' }); };
  const results = [];
  const visit = Date.now();
  for (const recipe of ['reader', 'showcase_wall']) {
    await page.evaluate(({ recipe, visit }) => {
      Object.assign(window.__fb3, { workId: `authority-work-${visit}`, requests: [], failure: 0, capabilities: { canComment: false, canReply: false }, rows: [
        { id: 'managed', text: 'Still manageable', createdAt: '2026-10-16T00:00:00Z', canManage: true, author: { displayName: 'Verse persona' } },
        { id: 'not-mine', parentId: 'managed', text: 'Other person reply', canManage: false, author: { displayName: 'Other persona' } },
      ] }); window.__fb3.open(recipe);
    }, { recipe, visit });
    await view.getByText('Still manageable', { exact: true }).waitFor();
    assert(await input.count() === 0, 'Creation enabled without server capability');
    await view.getByRole('button', { name: 'View 1 reply', exact: true }).click();
    assert(await view.getByRole('button', { name: 'Edit', exact: true }).count() === 1, 'Management offered for another author');
    await view.getByRole('button', { name: 'Edit', exact: true }).click();
    await input.fill('Can edit without create permission');
    await page.evaluate(() => window.__fb3.child());
    const child = page.locator('.main-share-sheet-overlay');
    await child.waitFor();
    await child.locator('.main-share-sheet-close').click();
    await child.waitFor({ state: 'detached' });
    assert(await input.inputValue() === 'Can edit without create permission', 'Child overlay erased editing state');
    await view.getByRole('button', { name: 'Update comment', exact: true }).click();
    await view.getByText('Can edit without create permission', { exact: true }).waitFor();
    await view.getByRole('button', { name: 'Cancel edit', exact: true }).waitFor({ state: 'detached' });
    assert(await input.count() === 0, 'Edit acknowledgment enabled creation');
    await view.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.evaluate(() => { window.__fb3.deleteMode = 'unknown'; });
    await view.getByRole('button', { name: 'Confirm delete', exact: true }).click();
    await view.getByText('This change may already be saved. Check its status before trying again.', { exact: true }).waitFor();
    const journalKey = `draft:comment:20:${recipe}:authority-work-${visit}:mutations`;
    const intent = await page.evaluate(key => window.__fb3.journal().find(row => row.key === key)?.value.managed, journalKey);
    assert(intent?.kind === 'delete', 'Unknown deletion not journaled');
    await leave();
    await page.evaluate(recipe => { window.__fb3.rows = []; window.__fb3.open(recipe); }, recipe);
    await view.getByText('No responses yet.', { exact: true }).waitFor();
    assert(await page.evaluate(key => window.__fb3.journal().some(row => row.key === key && row.value?.managed?.kind === 'delete'), journalKey), 'Paged absence erased uncertain deletion');
    assert(await page.evaluate(() => window.__fb3.requests.filter(row => row.method === 'delete').length) === 1, 'Deletion replayed');
    await leave();
    await page.evaluate(recipe => {
      Object.assign(window.__fb3, { workId: 'create-work', postMode: 'lost', capabilities: { canComment: true, canReply: true }, rows: [], requests: [] }); window.__fb3.open(recipe);
    }, recipe);
    await input.waitFor();
    await input.fill('One canonical create');
    await view.getByRole('button', { name: 'Send discussion entry', exact: true }).click();
    await page.waitForFunction(() => !window.__fb3.journal().some(row => row.key.startsWith('action:')) && window.__fb3.requests.some(row => row.method === 'post'));
    await view.getByText('One canonical create', { exact: true }).waitFor();
    const posts = await page.evaluate(() => window.__fb3.requests.filter(row => row.method === 'post'));
    assert(posts.length === 1 && posts[0].body.operationId === posts[0].operationId && posts[0].operationId, 'Lost response duplicated create or omitted paired operation ID');
    assert(await page.evaluate(() => window.__fb3.requests.some(row => row.path.includes('/actions/main_comment/'))), 'Lost create did not check receipt');
    await leave();
    results.push({ recipe, capabilitiesHonored: true, childOverlayPreservesEdit: true, uncertainDeletionSurvivesAbsence: true, lostCreateReceiptOnly: true });
  }
  return { isolated: true, results };
}
