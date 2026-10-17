async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:4194' ? route.continue() : route.abort());
  await page.goto('http://127.0.0.1:4194/output/playwright/main-batch4-share-search/index.html'); await page.waitForFunction(() => window.__fb3?.openShare);
  const card = page.locator('.main-share-sheet-card'), list = card.locator('.main-share-recipient-list');
  await page.evaluate(() => window.__fb3.openShare()); await list.getByRole('button').first().waitFor();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; document.querySelector('.main-shell-root').style.setProperty('--mobile-visible-height', '568px'); });
  await list.getByRole('button').last().scrollIntoViewIfNeeded();
  const geometry = await list.getByRole('button').last().evaluate(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
  assert(geometry.left >= 0 && geometry.right <= 321 && geometry.bottom <= 569 && geometry.top >= 0, 'Enlarged layout clips recipient ' + JSON.stringify(geometry));
  await page.evaluate(() => { window.__fb3.shareMode = 'hold'; });
  await list.getByRole('button').first().click(); await page.waitForFunction(() => window.__fb3.releaseShare);
  await card.locator('.main-share-sheet-close').click(); await card.waitFor({ state: 'detached' });
  await page.evaluate(() => window.__fb3.openShare()); await list.getByRole('button').first().waitFor();
  assert(await list.getByRole('button').first().isDisabled(), 'Reopen while in flight unlocked another send');
  await page.evaluate(() => window.__fb3.releaseShare());
  // The reopened active chooser owns receipt reconciliation. Do not dismiss
  // that chooser while its matched read is completing and then expect its
  // deliberately suppressed UI callback to run in a subsequent visit.
  try { await page.waitForFunction(() => window.__fb3.acknowledgments.length === 1, null, { timeout: 5000 }); }
  catch (error) { throw Error(String(error) + ' ' + JSON.stringify(await page.evaluate(() => ({ acks: window.__fb3.acknowledgments, journal: window.__fb3.journal(), committed: window.__fb3.committed, requests: window.__fb3.requests })))); }
  await card.waitFor({ state: 'detached' });
  const data = await page.evaluate(() => ({ posts: window.__fb3.requests.filter(r => r.path.endsWith('/feed/share') && r.method === 'post'), acknowledgments: window.__fb3.acknowledgments, journal: window.__fb3.journal() }));
  assert(data.posts.length === 1 && data.acknowledgments.length === 1 && data.journal.every(row => !row.key.startsWith('action:share:')), 'Close/reopen flight was duplicated or lost ' + JSON.stringify(data));
  return { enlargedTextAccess: geometry, closeReopenFlightDeduplicated: true };
}
