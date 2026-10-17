async page => {
  /* EXISTING_API_FIXTURES */
  page.setDefaultNavigationTimeout(30000);
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const requests = [], writes = [], errors = [], external = [], cases = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
    external.push(url.origin); return route.abort();
  });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  await page.route('https://b4-list.invalid/**', async route => {
    const request = route.request(), url = new URL(request.url()), p = url.pathname;
    const json = data => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) writes.push({ path: p, method: request.method(), body: request.postData() });
    if (p.includes('/look-into') && !p.endsWith('/thread')) return json({ summaries: [{ verseId: 920, verseKey: 'reader', recipeKey: 'reader', verseName: 'Fixture Reader', communicationModel: { medium: 'work_discussion' }, capabilities: { canPreview: true, canReply: true, canSendMedia: false },
      targets: [{ targetId: 'work:101', threadId: 'work:101', workId: 101, surfaceKind: 'work_discussion', title: 'Fixture work', selfSubaccountId: 315 }] }] });
    if (/\/verses\/920\/reader\/works\/101/.test(p)) {
      requests.push({ path: p, method: request.method(), query: url.search, body: request.postData() });
      if (p.endsWith('/discussion')) return json({ threads: [{ id: '151', text: 'Original integrated comment', canManage: true, author: { subaccountId: 315, displayName: 'Verse persona' }, replies: [{ id: '152', parentId: '151', text: 'Hidden reply', canManage: false }], replyCount: 1, repliesComplete: true, repliesNextCursor: null, createdAt: '2026-10-16T00:00:00Z' }], capabilities: { canComment: true, canReply: true }, nextCursor: null });
      if (p.endsWith('/discussion/151') && request.method() === 'PATCH') return json({ comment: { id: '151', text: JSON.parse(request.postData()).text, canManage: true, author: { subaccountId: 315, displayName: 'Verse persona' }, editedAt: '2026-10-16T01:00:00Z' } });
      return json({ work: { id: '101', title: 'Fixture work', body: 'Work preview stays compact.' } });
    }
    return route.fallback();
  });
  await page.goto('http://127.0.0.1:4198/main/messages', { waitUntil: 'domcontentloaded' });
  await page.locator('.main-messages-left').waitFor({ state: 'visible' });
  await page.locator('.main-message-rail-tabs').getByRole('button', { name: 'Look Into', exact: true }).click();
  const row = page.locator('.main-look-into-row').filter({ hasText: 'Fixture Reader' }); await row.waitFor();
  await row.click(); await page.getByRole('listbox').getByRole('option').first().click();
  const view = page.locator('.main-look-work-discussion'), input = page.locator('.main-look-work-compose textarea');
  const root = page.locator('[data-message-id="151"]'); await root.waitFor(); await input.waitFor({ state: 'visible' });
  assert(await page.locator('.main-messages-center textarea').count() === 1, 'Competing composer mounted');
  assert(await page.locator('.main-messages-center .main-chat-compose').count() === 0, 'Legacy work composer remains');
  const initialReads = requests.filter(r => r.path.endsWith('/discussion'));
  assert(initialReads.length <= 2 && initialReads.every(r => !r.query), `Unexpected initial read lane: ${JSON.stringify(initialReads)}`);
  assert(await view.getByRole('button', { name: 'View 1 reply' }).getAttribute('aria-expanded') === 'false', 'Integrated replies expanded');
  await input.fill('Work draft retained');
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  await page.locator('.main-message-rail-tabs').getByRole('button', { name: /^Direct messages/ }).click();
  await page.locator('.main-thread-row').first().locator('p').click();
  const dm = page.locator('.main-chat-compose textarea'); await dm.waitFor({state:'visible'});
  assert(await dm.getAttribute('placeholder') === 'start yapping', 'Look Into placeholder leaked into Main');
  await dm.fill('Main draft retained');
  cases.push('Main placeholder belongs to active Main mode with work retained');
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  await page.locator('.main-message-rail-tabs').getByRole('button', { name: 'Look Into', exact: true }).click();
  if (await row.getAttribute('aria-expanded') !== 'true') await row.click();
  await page.getByRole('listbox').getByRole('option').first().click();
  await input.waitFor({state:'visible'});
  assert(await input.inputValue() === 'Work draft retained', 'Lost work draft');
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  await page.locator('.main-message-rail-tabs').getByRole('button', { name: /^Direct messages/ }).click();
  await page.locator('.main-thread-row').first().locator('p').click();
  await dm.waitFor({state:'visible'});
  assert(await dm.inputValue() === 'Main draft retained', 'Lost Main draft');
  assert(await dm.getAttribute('placeholder') === 'start yapping', 'Placeholder leaked on second return');
  assert(requests.every(r => r.method === 'GET'), 'Unexpected discussion mutation');
  assert(!errors.length && !external.length, JSON.stringify({errors,external}));
  return {cases, separateDraftsRetained:true, requests, writes, errors, external};
}
