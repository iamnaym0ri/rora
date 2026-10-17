async page => {
  /* EXISTING_API_FIXTURES */
  await page.setViewportSize({ width: 390, height: 844 });
  page.setDefaultTimeout(10000); page.setDefaultNavigationTimeout(30000);
  const cases = [], errors = [], external = [], writes = [];
  const check = (ok, message) => { if (!ok) throw Error(message); };
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => localStorage.clear());
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    external.push(url.origin); return route.abort();
  });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  const threads = Array.from({ length: 40 }, (_, i) => ({ id: `list-dm-${i}`, title: `List friend ${i}`, kind: 'direct', counterpart: { id: 22000 + i, username: `list_friend_${i}` }, unreadCount: 0, lastMessage: { body: `Fixture conversation ${i}`, createdAt: '2026-10-01T00:00:00Z' } }));
  const summaries = Array.from({ length: 36 }, (_, i) => ({ verseId: 12000 + i, verseKey: 'aesthetics', verseName: 'Duplicate fixture title', threads: [{ threadId: `list-look-${i}`, title: `Discussion ${i}`, otherParties: [{ subaccountId: 23000 + i, displayName: `Fixture persona ${i}` }], lastMessagePreview: `Fixture discussion ${i}`, capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: false } }] }));
  let currentThreads = threads, currentSummaries = summaries;
  await page.route('https://b4-list.invalid/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) writes.push({ method: route.request().method(), path });
    if (path.endsWith('/messages/threads')) return route.fulfill({ json: { threads: currentThreads } });
    if (path.endsWith('/messages/look-into')) return route.fulfill({ json: { summaries: currentSummaries } });
    return route.fallback();
  });
  await page.goto('http://127.0.0.1:4198/main/messages', { waitUntil: 'domcontentloaded' });
  const dm = () => page.locator('.main-thread-list'), look = () => page.locator('.main-look-into-list');
  const switchTab = async tab => {
    await page.locator('.main-message-rail-tabs button').nth(tab === 'dms' ? 0 : 1).click();
    await page.waitForFunction(t => document.querySelector('.main-message-rail-tabs')?.dataset.activeTab === t, tab);
    await (tab === 'dms' ? dm() : look()).waitFor({ state: 'visible' });
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  };
  const position = loc => loc.evaluate(node => {
    const top = node.getBoundingClientRect().top;
    const row = [...node.children].find(child => child.getBoundingClientRect().bottom > top);
    return { scroll: node.scrollTop, height: node.clientHeight, key: row?.getAttribute('data-message-list-id'), text: row?.textContent, offset: row ? row.getBoundingClientRect().top - top : null };
  });
  const scroll = async (loc, delta) => { await loc.hover(); await page.mouse.wheel(0, delta); await page.waitForFunction(selector => document.querySelector(selector)?.scrollTop > 200, await loc.evaluate(n => `.${n.classList[0]}`)); await page.waitForTimeout(180); return position(loc); };
  await page.locator('.main-thread-list .main-thread-row').nth(39).waitFor({ state: 'attached' });
  const dmBefore = await scroll(dm(), 620);
  await switchTab('lookInto');
  await page.locator('.main-look-group').nth(35).waitFor({ state: 'attached' });
  const lookBefore = await scroll(look(), 890);
  await switchTab('dms'); const dmAfter = await position(dm());
  await switchTab('lookInto'); const lookAfter = await position(look());
  check(Math.abs(dmBefore.scroll - dmAfter.scroll) < 3 && Math.abs(lookBefore.scroll - lookAfter.scroll) < 3, `tab positions lost ${JSON.stringify({ dmBefore, dmAfter, lookBefore, lookAfter })}`);
  cases.push({ independentTabs: true, dmBefore, dmAfter, lookBefore, lookAfter });
  // Later user scrolling owns the snapshot; no restoring loop fights it.
  const later = await scroll(look(), 430); await page.waitForTimeout(200);
  check(Math.abs((await position(look())).scroll - later.scroll) < 3, 'user scroll was overridden');
  await switchTab('dms'); await switchTab('lookInto');
  check(Math.abs((await position(look())).scroll - later.scroll) < 3, 'later user position not saved');
  cases.push({ laterUserScroll: later.scroll });
  await page.screenshot({ path: `output/playwright/main-batch4-list-position/look.${page.context().browser().browserType().name()}.png` });
  // A hidden list must not overwrite its saved snapshot with zero geometry.
  const group = look().locator('[data-message-list-id]').filter({ hasText: later.text }).first();
  await group.locator('.main-look-into-row').click();
  const option = page.getByRole('listbox').getByRole('option', { name: 'Everyone', exact: true });
  await option.scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  const beforeOpen = await position(look());
  await option.click();
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  const returned = await position(look());
  check(returned.key === beforeOpen.key && Math.abs(returned.offset - beforeOpen.offset) < 3, `thread return changed anchor ${JSON.stringify({ beforeOpen, returned })}`);
  cases.push({ threadBackAnchor: true, beforeOpen, returned });
  const rowIdentities = await look().locator('[data-message-list-id]').evaluateAll(nodes => nodes.map(node => ({
    id: node.dataset.messageListId,
    title: node.querySelector('.main-look-into-row-title')?.textContent,
    preview: node.querySelector('.main-look-into-row-content > p')?.textContent,
  })));
  check(rowIdentities.every(row => row.title === `Fixture persona ${Number(row.id.split(':').at(-1)) - 12000}`), `persona leaked across groups: ${JSON.stringify(rowIdentities)}`);
  cases.push({ groupPersonaIdentity: true, rowIdentities });

  // Force a fresh list read on a real route remount; preserve canonical row
  // identity when a newer row is inserted above it, despite duplicate names.
  await page.locator('.main-mobile-dock').getByRole('button', { name: 'Feed', exact: true }).click();
  currentSummaries = [{ ...summaries[0], verseId: 11999, threads: [{ ...summaries[0].threads[0], threadId: 'inserted-look' }] }, ...summaries];
  await page.locator('.main-mobile-dock').getByRole('button', { name: 'Messages', exact: true }).click();
  await switchTab('lookInto');
  await page.locator('.main-look-group').nth(36).waitFor({ state: 'attached' });
  const inserted = await position(look());
  check(inserted.key === returned.key && Math.abs(inserted.offset - returned.offset) < 3, `row insertion moved reading anchor ${JSON.stringify({ returned, inserted })}`);
  cases.push({ remountAndInsertedRow: true, inserted });
  // Removed identity falls back to a bounded absolute offset, never an old
  // cached row or a fabricated request.
  await page.locator('.main-mobile-dock').getByRole('button', { name: 'Feed', exact: true }).click();
  currentSummaries = summaries.slice(0, 2);
  await page.locator('.main-mobile-dock').getByRole('button', { name: 'Messages', exact: true }).click();
  await switchTab('lookInto');
  await page.waitForFunction(() => document.querySelectorAll('.main-look-group').length === 2);
  const shortened = await look().evaluate(n => ({ top: n.scrollTop, max: Math.max(0, n.scrollHeight - n.clientHeight) }));
  check(shortened.top >= 0 && shortened.top <= shortened.max, 'removed anchor did not clamp');
  cases.push({ removedAnchor: shortened });
  await page.evaluate(async () => { const { nativeSessionBoundary } = await import('/src/platform/sessionBoundary.js'); nativeSessionBoundary.reset(1001); });
  await switchTab('dms');
  check((await position(dm())).scroll === 0, 'same-account session reset retained DM position');
  await switchTab('lookInto'); await switchTab('dms');
  check((await position(dm())).scroll === 0, 'old mounted callbacks repopulated reset memory');
  cases.push({ sessionResetAndOldCallbacks: true });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.locator('.main-thread-list').waitFor({ state: 'visible' });
  const desktopBefore = await scroll(dm(), 540);
  await switchTab('lookInto'); await switchTab('dms');
  const desktopAfter = await position(dm());
  check(Math.abs(desktopAfter.scroll - desktopBefore.scroll) < 3, `desktop tab position changed ${JSON.stringify({ desktopBefore, desktopAfter })}`);
  cases.push({ desktopTabs: true, desktopBefore, desktopAfter });
  check(errors.length === 0 && external.length === 0, JSON.stringify({ errors, external }));
  check(writes.every(w => w.path.endsWith('/presence/heartbeat') || w.path.endsWith('/read')), `unexpected fixture mutation ${JSON.stringify(writes)}`);
  return { cases, errors, external, writes, documentScroll: await page.evaluate(() => document.scrollingElement.scrollTop) };
}
