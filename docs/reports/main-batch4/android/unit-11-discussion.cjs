async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4197', errors = [], external = [], cases = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(route.request().url()); return route.abort('blockedbyclient');
  });
  await page.addInitScript(() => localStorage.clear());
  await page.goto(`${origin}/output/playwright/main-batch4-look-discussion/index.html`);
  await page.waitForFunction(() => typeof window.__work?.open === 'function');
  const view = page.locator('.main-look-work-discussion'), footer = page.locator('.main-look-work-compose'), input = footer.locator('textarea');
  const root = page.locator('[data-message-id="151"]');
  const action = async (name, row = root) => {
    await row.locator('.main-chat-text').click();
    await row.locator('summary[aria-label="Message actions"]').click();
    await row.getByRole('menuitem', { name, exact: true }).click();
  };
  const close = async () => { await page.getByRole('button', { name: 'Back to conversations' }).click(); await input.waitFor({ state: 'detached' }); };
  const open = async (recipe, id = '101') => { await page.evaluate(({ recipe, id }) => window.__work.open(recipe, id), { recipe, id }); await input.waitFor(); };
  const seed = async recipe => {
    await page.evaluate(recipe => {
      Object.assign(window.__work, { requests: [], failure: 0, patchMode: '', postMode: '', cursor: null, releasePost: null,
        caps: { canComment: true, canReply: true }, rows: [
          { id: '151', text: 'Original comment', canManage: true, author: { subaccountId: 315, displayName: 'Verse persona' }, createdAt: '2026-10-16T00:00:00Z', editedAt: null, replyCount: 1, repliesComplete: true, repliesNextCursor: null },
          { id: '152', parentId: '151', text: 'Other person reply', canManage: false, author: { subaccountId: 318, displayName: 'Other persona' }, createdAt: '2026-10-16T01:00:00Z' },
        ] }); window.__work.open(recipe);
    }, recipe);
    await root.getByText('Original comment', { exact: true }).waitFor();
  };
  for (const recipe of ['reader', 'showcase_wall']) {
    await seed(recipe);
    const disclosure = view.getByRole('button', { name: 'View 1 reply', exact: true });
    assert(await disclosure.getAttribute('aria-expanded') === 'false', 'Replies open by default');
    await input.fill(`Ordinary ${recipe}`);
    await action('Edit message');
    assert(await page.locator('textarea').count() === 1 && await input.inputValue() === 'Original comment', 'Separate inline editor remains');
    await footer.getByText('Editing your comment.', { exact: true }).waitFor();
    await input.fill('Cancelled edit'); await footer.getByRole('button', { name: 'Cancel edit', exact: true }).click();
    assert(await input.inputValue() === `Ordinary ${recipe}`, 'Cancel overwrote ordinary draft');
    await root.getByText('Original comment', { exact: true }).waitFor();
    await action('Edit message'); await input.fill('Canonical edited body');
    await input.dispatchEvent('compositionstart'); await input.press('Enter');
    assert(await page.evaluate(() => window.__work.requests.every(r => r.method !== 'patch')), 'IME dispatched mutation');
    await input.dispatchEvent('compositionend'); await input.fill('Canonical edited body'); await input.press('End', { delay: 60 }); await input.press('Enter');
    await footer.getByRole('button', { name: 'Cancel edit', exact: true }).waitFor({ state: 'detached' });
    await root.getByText('Canonical edited body', { exact: false }).waitFor();
    const writes = await page.evaluate(() => window.__work.requests.filter(r => ['post', 'patch'].includes(r.method)));
    assert(writes.length === 1 && writes[0].method === 'patch' && writes[0].path === `/verses/920/${recipe === 'reader' ? 'reader' : 'showcase'}/works/101/discussion/151`, 'Edit used wrong route or created a comment');
    await view.getByRole('button', { name: 'Refresh discussion', exact: true }).click(); await root.getByText('(edited)', { exact: true }).waitFor();
    await disclosure.click(); assert(await view.getByText('Other person reply', { exact: true }).isVisible(), 'Existing reply unavailable');
    await action('Reply'); await input.fill('Temporary reply');
    await page.getByRole('button', { name: 'Child overlay', exact: true }).click(); await page.getByRole('button', { name: 'Close child', exact: true }).click();
    assert(await input.inputValue() === 'Temporary reply', 'Child opening erased reply');
    await close(); await open(recipe); await root.waitFor();
    assert(await input.inputValue() === `Ordinary ${recipe}` && await disclosure.getAttribute('aria-expanded') === 'false', 'Dismissal lost ordinary draft or retained disclosure');
    assert(await footer.getByRole('button', { name: 'Cancel reply', exact: true }).count() === 0, 'Reply mode survived explicit dismissal');
    await action('Reply'); await input.fill('Canonical reply');
    await page.evaluate(() => { window.__work.postMode = 'hold'; });
    await input.press('Enter'); await page.waitForFunction(() => typeof window.__work.releasePost === 'function');
    await input.press('Enter');
    assert(await page.evaluate(() => window.__work.requests.filter(r => r.method === 'post').length) === 1, 'Duplicate create during pending');
    const pending = await page.evaluate(() => window.__work.journal().find(r => r.key.startsWith('action:'))?.value);
    assert(Boolean(pending), 'Dispatched create lacks durable evidence');
    await close(); assert(await page.evaluate(() => window.__work.journal().some(r => r.key.startsWith('action:'))), 'Dismissal erased dispatched create');
    await page.evaluate(() => window.__work.releasePost()); await page.waitForFunction(() => !window.__work.journal().some(r => r.key.startsWith('action:')));
    await open(recipe); await view.getByRole('button', { name: 'View 2 replies', exact: true }).waitFor();
    const posts = await page.evaluate(() => window.__work.requests.filter(r => r.method === 'post'));
    assert(posts.length === 1 && posts[0].body.parentId === '151' && posts[0].body.operationId === posts[0].operationId && posts[0].operationId, 'Reply identity/paired operation ID missing');
    cases.push({ recipe, canonicalEdit: true, ime: true, independentOrdinaryDraft: true, collapsedReplies: true, childPreserved: true, inFlightDismissal: true });
    await close(); await page.evaluate(() => window.__work.remove());
  }
  await seed('reader');
  await action('Edit message'); await input.fill('Unknown edit retained');
  await page.evaluate(() => { window.__work.patchMode = 'unknown'; });
  await footer.getByRole('button', { name: 'Update comment', exact: true }).click();
  await view.getByText('This change may already be saved. Check its status before trying again.', { exact: true }).waitFor();
  await close(); await open('reader');
  assert(await page.evaluate(() => window.__work.journal().some(r => r.key.endsWith(':mutations') && r.value?.['151']?.text === 'Unknown edit retained')), 'Uncertain edit lost on reopen');
  assert(await page.evaluate(() => window.__work.requests.filter(r => r.method === 'patch').length) === 1, 'Unknown PATCH replayed');
  await page.evaluate(() => { Object.assign(window.__work.rows[0], { text: 'Unknown edit retained', editedAt: '2026-10-16T02:00:00Z' }); });
  await view.getByRole('button', { name: 'Check previous changes', exact: true }).click();
  await page.waitForFunction(() => !window.__work.journal().some(r => r.key.endsWith(':mutations') && Object.keys(r.value || {}).length));
  cases.push({ uncertainEditKeptAcrossReopen: true, safeReadReconciliation: true });
  await close(); await page.evaluate(() => window.__work.remove());
  await page.evaluate(() => {
    Object.assign(window.__work, { rows: [], requests: [], patchMode: '', postMode: 'lost' }); window.__work.open('reader', '102');
  });
  await view.getByText('No discussion yet.', { exact: true }).waitFor(); await input.fill('Lost create receipt'); await footer.getByRole('button', { name: 'Send discussion entry', exact: true }).click();
  await page.waitForFunction(() => !window.__work.journal().some(r => r.key.startsWith('action:')) && window.__work.requests.some(r => r.path.includes('/actions/main_comment/')));
  assert(await page.evaluate(() => window.__work.requests.filter(r => r.method === 'post').length) === 1, 'Lost response resubmitted');
  cases.push({ lostCreateReceiptOnly: true });
  await close(); await page.evaluate(() => window.__work.remove());
  await page.evaluate(() => {
    window.__work.store.put(90001, 'draft:message:lookInto:reader:work:103', { text: 'Legacy ordinary text', reply: null, files: [] }); window.__work.open('reader', '103');
  });
  await input.waitFor(); await input.fill('Canonical draft');
  assert(await view.getByRole('button', { name: 'Restore earlier draft', exact: true }).isDisabled(), 'Legacy restoration overwrites unrelated draft');
  await input.fill(''); await view.getByRole('button', { name: 'Restore earlier draft', exact: true }).click();
  await view.getByRole('button', { name: 'Restore earlier draft', exact: true }).waitFor({ state: 'detached' });
  assert(await input.inputValue() === 'Legacy ordinary text', 'Legacy ordinary draft not restored');
  await close(); await open('reader', '103'); assert(await input.inputValue() === 'Legacy ordinary text', 'Restored draft not durable');
  cases.push({ legacyConflictProtected: true, explicitDurableTransfer: true });
  await close(); await page.evaluate(() => { window.__work.remove(); window.__work.store.put(90001, 'draft:message:lookInto:reader:work:104', { text: 'Legacy outcome unknown', reply: { messageId: '151', rootId: '151' } }); window.__work.open('reader', '104'); });
  await view.getByText('An earlier Look Into reply is saved here.', { exact: true }).waitFor();
  assert(await footer.getByRole('button', { name: 'Cancel reply', exact: true }).count() === 0, 'Legacy reply silently became current mode');
  await close();
  assert(await page.evaluate(() => window.__work.store.get(90001, 'draft:message:lookInto:reader:work:104')?.text) === 'Legacy outcome unknown', 'Unreceipted legacy evidence erased');
  cases.push({ legacyReplyNotReplayedOrErased: true });
  assert(!errors.length && !external.length, 'Page errors or unexpected external requests');
  return { cases, errors, external, proof: await page.evaluate(() => ({ requests: window.__work.requests, journal: window.__work.journal() })) };
}
