async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  await page.route('**/*', route => {
    const u = new URL(route.request().url()), path = u.pathname;
    if (u.origin === 'http://127.0.0.1:4187' && !/^\/(rora|api|verses|media|uploads|health)(\/|$)/.test(path)) return route.continue();
    if (/^\/(rora|api|verses|health)(\/|$)/.test(path)) {
      const data = path.endsWith('/me') ? { user: { id: 90001, username: 'fixture', name: 'Fixture owner' } }
        : path.endsWith('/consent-status') ? { acceptedAll: true }
        : path.endsWith('/csrf') ? { token: 'isolated-csrf' }
        : path.endsWith('/joined-verses') ? { packets: [], hasMore: false }
        : path.endsWith('/joined-list') ? { joined: [], pinned: [], favourites: [] }
        : path.endsWith('/joined') ? { subaccounts: [] }
        : path.endsWith('/friends') || path.endsWith('/friends-corner') ? { friends: [] }
        : path.endsWith('/threads') ? { threads: [] }
        : path.includes('/inbox') ? { events: [], unreadCount: 0, hasMore: false }
        : path.includes('/search') ? { users: [], verses: [] } : {};
      return route.fulfill({ json: data });
    }
    return route.abort('blockedbyclient');
  });
  await page.routeWebSocket('**/*', ws => ws.close());
  await page.addInitScript(() => localStorage.setItem('rora.main.recent-searches.v1:90001', JSON.stringify(['One', 'Two', 'Three', 'Four', 'Five'].map(query => ({ query, mode: 'users' })))));
  await page.goto('http://127.0.0.1:4187/main/feed', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.locator('.main-shell-root.is-phone').waitFor();
  await page.evaluate(() => document.querySelector('.main-shell-root').style.setProperty('--mobile-safe-bottom', '48px'));
  const searchOpen = page.getByRole('button', { name: /open search/i });
  await searchOpen.click();
  await page.evaluate(() => { window.__fb3Phase = 'search entry'; });
  const search = page.locator('.main-mobile-search-sheet');
  await search.waitFor();
  await page.waitForFunction(() => document.querySelector('.main-mobile-search-sheet')?.getAnimations().every(a => a.playState === 'finished'));
  const searchGeometry = await search.evaluate(el => {
    const rect = el.getBoundingClientRect(), hit = el.querySelector('.main-mobile-sheet-handle').getBoundingClientRect(), bar = el.querySelector('.main-mobile-sheet-handle span').getBoundingClientRect(), body = el.querySelector('.main-mobile-sheet-body').getBoundingClientRect();
    const rows = [...el.querySelectorAll('.main-recent-search-item')].map(row => row.getBoundingClientRect().toJSON());
    return { bezel: rect.bottom - body.bottom, belowHit: rect.bottom - hit.bottom, hit: [hit.width, hit.height], bar: [bar.width, bar.height], rows, pad: getComputedStyle(el).paddingBottom };
  });
  assert(searchGeometry.rows.length === 4, 'Expected four recent rows');
  assert(searchGeometry.bezel < 38 && searchGeometry.belowHit < 2, 'Search still has blank bottom bezel ' + JSON.stringify(searchGeometry));
  const handle = search.locator('.main-mobile-sheet-handle');
  const hit = await handle.boundingBox();
  await handle.evaluate(el => el.addEventListener('pointerdown', event => { window.__fb3Pointer = event.pointerId; }, { once: true }));
  await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2); await page.mouse.down();
  await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2 - 30, { steps: 3 });
  await handle.dispatchEvent('pointercancel', { pointerId: await page.evaluate(() => window.__fb3Pointer), isPrimary: true, pointerType: 'mouse' });
  await page.mouse.up();
  const clean = await search.evaluate(el => ({ transform: el.style.transform, transition: el.style.transition, animation: el.style.animation }));
  assert(Object.values(clean).every(v => !v), 'Cancelled grip left overrides');
  await search.locator('.main-mobile-sheet-body').dispatchEvent('pointerdown', { pointerId: 8, isPrimary: true, pointerType: 'touch', clientY: 300 });
  await search.locator('.main-mobile-sheet-body').dispatchEvent('pointermove', { pointerId: 8, isPrimary: true, pointerType: 'touch', clientY: 150 });
  await search.locator('.main-mobile-sheet-body').dispatchEvent('pointerup', { pointerId: 8, isPrimary: true, pointerType: 'touch', clientY: 150 });
  assert(await search.count() === 1 && await search.evaluate(el => !el.classList.contains('is-closing')), 'Content gesture dismisses Search');
  await search.getByRole('button', { name: 'Close', exact: true }).click(); await search.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: /inbox/i }).first().click();
  await page.evaluate(() => { window.__fb3Phase = 'inbox entry'; });
  const inbox = page.locator('.main-inbox-overlay'); await inbox.waitFor();
  await page.waitForFunction(() => document.querySelector('.main-inbox-overlay')?.getAnimations().every(a => a.playState === 'finished'));
  const inboxGeometry = await inbox.evaluate(el => {
    const rect = el.getBoundingClientRect(), hit = el.querySelector('.main-inbox-mobile-swipe-handle').getBoundingClientRect(), bar = el.querySelector('.main-inbox-mobile-swipe-handle span').getBoundingClientRect();
    return { bezel: parseFloat(getComputedStyle(el.querySelector('.main-inbox-surface')).paddingBottom), belowHit: rect.bottom - hit.bottom, hit: [hit.width, hit.height], bar: [bar.width, bar.height] };
  });
  assert(JSON.stringify(searchGeometry.hit) === JSON.stringify(inboxGeometry.hit) && JSON.stringify(searchGeometry.bar) === JSON.stringify(inboxGeometry.bar), 'Search/Inbox grips differ');
  assert(Math.abs(searchGeometry.bezel - inboxGeometry.bezel) < 2 && Math.abs(searchGeometry.belowHit - inboxGeometry.belowHit) < 2, 'Entire bezel mismatch');
  await page.keyboard.press('Escape'); await inbox.waitFor({ state: 'detached' });
  await page.evaluate(() => { window.__fb3Phase = 'isolation/focus cleanup'; });
  // DOM removal precedes React's passive modal-effect cleanup. Await its
  // actual isolation/focus postcondition, not a guessed elapsed delay.
  await page.waitForFunction(() => !document.querySelector('[inert]') && document.activeElement?.getAttribute('aria-label') === 'Open inbox', undefined, { timeout: 1000 });
  assert(await page.locator('[inert]').count() === 0, 'Search/Inbox left background inert');
  return { atUtc: new Date().toISOString(), search: searchGeometry, inbox: inboxGeometry, cancelCleanup: clean, contentGestureIsolated: true };
}
