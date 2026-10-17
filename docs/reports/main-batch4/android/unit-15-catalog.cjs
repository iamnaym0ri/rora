async page => {
  page.setDefaultTimeout(10000);
  page.setDefaultNavigationTimeout(30000);
  /* EXISTING_API_FIXTURES */
  const cases = [], requests = [], external = [], errors = [], writes = [];
  const check = (ok, message) => { if (!ok) throw Error(message); };
  await page.addInitScript(() => localStorage.clear());
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    external.push(url.origin); return route.abort();
  });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  const joined = [
    { verseId: 2, title: 'alpha legacy', isFavourite: true },
    { verseId: 3, title: 'Duplicate' }, { verseId: 20, title: 'duplicate' },
    { verseId: 4, title: 'Zulu default', isDefault: true, isFavourite: true },
    { verseId: 5, title: 'Zulu dated', isFavourite: true, favouritedAt: '2026-01-01T00:00:00Z' },
    { verseId: 6, title: 'Beta dated', isFavourite: true, favouritedAt: '2026-02-01T00:00:00Z' },
  ].map(row => ({ verseType: 'reader', name: row.title, slug: `fixture-${row.verseId}`, isFavourite: false, isDefault: false, favouritedAt: null, ...row }));
  let owned = [{ ...joined[0], verseId: 7, title: 'Aardvark owned', name: 'Aardvark owned', favouritedAt: '2025-01-01T00:00:00Z' }, ...joined];
  let releaseFavourite, favouriteIntent;
  const catalog = Array.from({ length: 25 }, (_, i) => ({ verse_id: 1000 + i, name: i < 2 ? 'Duplicate Library' : `Reader ${i}`, slug: `reader-${i}`, recipe_key: 'reader', template_key: 'blank', visibility: 'invite_only', catalog_generation: 'recipe', catalog_section: 'invite_only', join_mode: 'invite_only' }));
  catalog.push({ verse_id: 1, name: 'Legacy Public', slug: 'legacy-public', visibility: 'public', catalog_generation: 'first_generation', catalog_section: 'invite_only', join_mode: 'invite_only' });
  catalog.push({ verse_id: 139, name: 'Legacy Unlisted', slug: 'legacy-unlisted', visibility: 'unlisted', catalog_generation: 'first_generation', catalog_section: 'invite_only', join_mode: 'invite_only' });
  catalog.push(...[153,219,228,231,234].map(id => ({ verse_id: id, name: `Unlisted ${id}`, slug: `unlisted-${id}`, visibility: 'unlisted', recipe_key: 'showcase', catalog_generation: 'recipe', catalog_section: 'public', join_mode: 'link' })));
  let failLater = true, mode = 'normal', previewCta = 'invite_required';
  await page.route('https://b4-list.invalid/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method())) writes.push({ path, method: req.method() });
    if (path === '/rora/main/verses/hub') return route.fulfill({ json: { joined, subaccounts: [], recommended: [], directory: [], trending: [], hiddenRecommendations: [], buckets: {}, settingsContext: { defaultVerseId: 4, favouriteVerseIds: [2,4,5,6] } } });
    if (path === '/rora/main/verses/joined-list') return route.fulfill({ json: { joined } });
    if (path === '/verses/mine') return route.fulfill({ json: { owned: owned.map(row => ({ ...row, verse_id: row.verseId, status: 'published', recipe_key: 'reader', template_key: 'blank' })) } });
    if (path === '/rora/main/verses/favourite') {
      favouriteIntent = req.postDataJSON();
      await new Promise(resolve => { releaseFavourite = resolve; });
      owned = owned.map(row => row.verseId === favouriteIntent.verseId ? { ...row, isFavourite: favouriteIntent.favourited, favouritedAt: null } : row);
      return route.fulfill({ json: { favourited: favouriteIntent.favourited, favouriteVerseTimestamps: {} } });
    }
    if (path === '/verses/preview/legacy-public') return route.fulfill({ json: { verse: { verse_id: 1, slug: 'legacy-public', name: 'Legacy Public', visibility: 'invite_only' }, viewer: { authenticated: true, cta: previewCta }, identity: {}, product: {} } });
    if (path !== '/verses/discover') return route.fallback();
    const params = Object.fromEntries(url.searchParams); requests.push(params);
    const offset = Number(params.offset || 0);
    if (mode === 'old') return route.fulfill({ json: { verses: [] } });
    if (!params.q && !params.recipe_key && !params.section && offset === 10 && failLater) return route.fulfill({ status: 503, json: { message: 'Fixture later page unavailable' } });
    let rows = catalog;
    if (params.q) rows = rows.filter(row => row.slug.includes(params.q));
    if (params.recipe_key) rows = rows.filter(row => row.recipe_key === params.recipe_key);
    if (params.section) rows = rows.filter(row => params.section === 'first_generation' ? row.catalog_generation === params.section : row.catalog_section === params.section);
    const pageRows = rows.slice(offset, offset + 10);
    // A live catalog page can repeat an identity; continuation still progresses.
    if (offset === 10) pageRows.unshift(rows[9]);
    return route.fulfill({ json: { verses: pageRows, catalogVersion: 1, total: rows.length, offset, limit: 10, nextOffset: offset + 10 < rows.length ? offset + 10 : null } });
  });
  await page.goto('http://127.0.0.1:4198/main/verses', { waitUntil: 'domcontentloaded' });
  const stage = page.locator('.main-verses-mobile-stage');
  const ids = () => stage.locator('.main-verses-mobile-card').evaluateAll(rows => rows.map(row => Number(row.dataset.verseId)));
  await stage.locator('.main-verses-mobile-card').nth(5).waitFor();
  check(JSON.stringify(await ids()) === '[4,5,6,2,3,20]', `Joined order ${await ids()}`);
  cases.push({ joinedDefaultDatedLegacyNumeric: await ids() });
  await page.getByRole('tab', { name: 'Owned', exact: true }).click();
  await stage.locator('.main-verses-mobile-card').nth(6).waitFor();
  check(JSON.stringify(await ids()) === '[7,5,6,2,4,3,20]', `Owned order ${await ids()}`);
  cases.push({ ownedIgnoresDefault: await ids() });
  await stage.locator('[data-verse-id="7"]').getByRole('button', { name: 'Unfavourite verse', exact: true }).click();
  check(favouriteIntent?.verseId === 7 && favouriteIntent.favourited === false, 'Owned favourite absent from Hub settings sent wrong intent');
  check((await ids())[0] === 7, 'Unconfirmed favourite reordered the collection');
  releaseFavourite();
  await stage.locator('[data-verse-id="7"]').getByRole('button', { name: 'Favourite verse', exact: true }).waitFor();
  check(JSON.stringify(await ids()) === '[5,6,2,4,7,3,20]', `Confirmed owned order ${await ids()}`);
  cases.push({ favouriteConfirmedIdentity: favouriteIntent, ownedOrder: await ids() });
  await page.getByRole('tab', { name: 'Library', exact: true }).click();
  await page.locator('.main-catalog-read-state').getByRole('alert').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  const reader = () => page.locator('.main-verses-mobile-shelf').filter({ has: page.getByRole('heading', { name: 'Reader Verses', exact: true }) });
  check(await reader().locator('article').count() === 10, 'First page lost on later error');
  const strip = reader().locator('.main-verses-mobile-list');
  await strip.evaluate(node => { node.scrollLeft = node.children[2].offsetLeft - node.children[0].offsetLeft; });
  await page.waitForFunction(() => document.querySelector('.main-verses-mobile-shelf .main-verses-mobile-shelf-status')?.textContent === 'Slide 3 of 10');
  await page.waitForFunction(() => { const list = document.querySelector('.main-verses-mobile-shelf .main-verses-mobile-list'); return Math.abs(list.children[2].getBoundingClientRect().left - list.children[0].getBoundingClientRect().left - list.scrollLeft) < 1; });
  const beforeAppend = await strip.evaluate(node => node.scrollLeft);
  failLater = false;
  await page.locator('.main-catalog-read-state').getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByRole('button', { name: 'Refresh library', exact: true }).waitFor();
  check(await reader().locator('article').count() === 25, 'Recipe capped or duplicated pages');
  await page.waitForFunction(before => Math.abs(document.querySelector('.main-verses-mobile-shelf .main-verses-mobile-list').scrollLeft - before) < 3, beforeAppend);
  check(await reader().getByText('reader-0 · #1000', { exact: false }).count() === 1 && await reader().getByText('reader-1 · #1001', { exact: false }).count() === 1, 'Duplicate names not disambiguated');
  check(await page.getByRole('heading', { name: 'Invite-only Verses', exact: true }).isVisible(), 'Invite shelf missing');
  check(await page.getByRole('heading', { name: 'First generation verses', exact: true }).isVisible(), 'Legacy shelf missing');
  const pub = page.locator('.main-verses-mobile-shelf').filter({ has: page.getByRole('heading', { name: 'Public Verses', exact: true }) });
  check(await pub.locator('article').count() === 5, 'Unlisted entries missing from Public or legacy still public');
  check(await pub.getByText('Link access', { exact: true }).count() === 5, 'Public shelf confused link access with self-join');
  cases.push({ unlistedCatalogEntries: 6, publicLinkEntries: 5, firstGenerationUnlisted: 139 });
  cases.push({ pagedRecoveryAndDedupe: requests.slice(), readerCount: 25 });
  await page.getByRole('button', { name: 'Open Search the Verse Library', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search the Verse Library', exact: true }).fill('reader-');
  await page.waitForFunction(() => document.querySelectorAll('.main-mobile-search-verse-card').length === 25);
  check(requests.some(row => row.q === 'reader-' && row.offset === '20'), 'Search sheet stopped at first page');
  cases.push({ searchSheetAllPages: 25 });
  await page.getByRole('textbox', { name: 'Search the Verse Library', exact: true }).fill('reader-24');
  await page.waitForFunction(() => document.querySelectorAll('.main-verses-mobile-shelf article').length === 2);
  check(requests.at(-1).q === 'reader-24' && requests.at(-1).offset === '0', 'Search did not restart server query');
  await page.locator('.main-mobile-search-verse-card').getByText('reader-24 · #1024', { exact: true }).waitFor();
  cases.push({ fullCatalogSearch: requests.at(-1) });
  await page.getByRole('textbox', { name: 'Search the Verse Library', exact: true }).fill('');
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByLabel('Filter the Verse Library', { exact: true }).selectOption('section:first_generation');
  await page.waitForFunction(() => document.querySelector('.main-catalog-read-state button')?.textContent === 'Refresh library' && document.querySelectorAll('.main-verses-mobile-shelf article').length === 4);
  check(requests.at(-1).section === 'first_generation' && requests.at(-1).offset === '0', 'Filter is not server-wide');
  cases.push({ generationFilter: requests.at(-1) });
  mode = 'old'; await page.getByRole('button', { name: 'Refresh library', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'could not be loaded completely' }).waitFor();
  check(await page.getByRole('button', { name: 'Try again', exact: true }).isVisible(), 'Unversioned success hid error');
  cases.push({ oldServerTruthfulFailure: true });
  mode = 'normal'; await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await page.getByRole('button', { name: 'Refresh library', exact: true }).waitFor();
  const legacy = page.locator('.main-verses-mobile-shelf').filter({ has: page.getByRole('heading', { name: 'First generation verses', exact: true }) });
  check(await legacy.getByText('Invite only', { exact: true }).count() === 2, 'Legacy card must be invite only');
  await legacy.getByRole('button', { name: 'Preview', exact: true }).first().click();
  await page.getByRole('button', { name: 'Request access', exact: true }).waitFor();
  check(await page.getByRole('button', { name: 'Join Verse', exact: true }).count() === 0, 'Legacy self-join exposed');
  cases.push({ firstGenerationInviteOnly: true, serverCta: previewCta });
  const previewUrl = page.url();
  previewCta = 'enter'; await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Enter Verse', exact: true }).waitFor();
  check(await page.getByRole('button', { name: 'Request access', exact: true }).count() === 0, 'Existing member lost server Enter');
  cases.push({ firstGenerationExistingMemberEnter: true });
  previewCta = 'invite_required';
  await page.goto(`${previewUrl}?invite=isolated-invite-token`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Accept invite', exact: true }).waitFor();
  check(await page.getByRole('button', { name: 'Join Verse', exact: true }).count() === 0, 'Invite flow exposed self-join');
  cases.push({ firstGenerationInviteAcceptancePreserved: true });
  check(external.length === 0 && errors.length === 0, JSON.stringify({ external, errors }));
  check(writes.every(row => row.path.endsWith('/presence/heartbeat') || row.path === '/rora/main/verses/favourite'), `Unexpected mutations ${JSON.stringify(writes)}`);
  return { cases, requests, productionRequests: 0, writes };
}
