async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:4194' ? route.continue() : route.abort());
  await page.goto('http://127.0.0.1:4194/output/playwright/main-batch4-share-search/index.html');
  await page.waitForFunction(() => window.__fb3?.openShare);
  const card = page.locator('.main-share-sheet-card'), list = card.locator('.main-share-recipient-list'), input = card.getByRole('searchbox');
  const close = async () => { await card.locator('.main-share-sheet-close').click(); await card.waitFor({ state: 'detached' }); };
  const open = async count => {
    await page.evaluate(count => { window.__fb3.friends = Array.from({ length: count }, (_, i) => ({ userId: i + 100, username: `friend${String(i + 1).padStart(2, '0')}`, shareCount: count - i })); window.__fb3.openShare(); }, count);
    await card.waitFor(); await card.getByText(`${Math.min(20, count)} friends shown${count > 20 ? ', more available' : ''}`, { exact: true }).waitFor();
    await page.waitForFunction(() => document.querySelector('.main-share-sheet-card')?.getAnimations().every(a => a.playState === 'finished'));
  };
  const sizes = [];
  for (const count of [0, 1, 4, 5, 27]) {
    await open(count);
    const geometry = await list.evaluate(el => ({ client: el.clientHeight, scroll: el.scrollHeight, height: el.getBoundingClientRect().height,
      rows: [...el.children].map(row => ({ top: row.getBoundingClientRect().top - el.getBoundingClientRect().top, bottom: row.getBoundingClientRect().bottom - el.getBoundingClientRect().top })) }));
    if (count <= 4) assert(geometry.scroll <= geometry.client + 1, `Unnecessary overflow for ${count}: ${JSON.stringify(geometry)}`);
    else assert(geometry.rows[3].bottom <= geometry.client + 1 && geometry.rows[4].top >= geometry.client - 1 && geometry.scroll > geometry.client, 'Four rows not complete ' + JSON.stringify(geometry));
    sizes.push({ count, ...geometry });
    if (count === 27) {
      await card.getByRole('button', { name: 'More friends', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('.main-share-recipient-list > button').length === 27);
      assert(await list.locator('button').count() === 27, 'Continuation missing');
      await input.fill('@FrIeNd27');
      await list.getByRole('button', { name: /friend27/ }).waitFor();
      assert(await list.locator('button').count() === 1, 'Search only filters the first page or is case sensitive');
      await page.evaluate(() => { window.__fb3.queryHold = 'friend01'; });
      await input.fill('friend01'); await page.waitForFunction(() => window.__fb3.releaseQuery);
      await input.fill('friend26'); await list.getByRole('button', { name: /friend26/ }).waitFor();
      await page.evaluate(() => window.__fb3.releaseQuery());
      await page.waitForFunction(() => window.__fb3.requests.at(-1)?.params?.q === 'friend26');
      assert((await list.innerText()).includes('friend26') && !(await list.innerText()).includes('friend01'), 'Stale query overwrote results');
      await input.fill('none'); await card.getByText('No matching friends.', { exact: true }).waitFor();
      await page.evaluate(() => { window.__fb3.recipientFailure = 503; }); await input.fill('friend');
      await card.locator('.main-share-recipient-error').waitFor();
      assert(await list.locator('button').count() === 0, 'Failure silently falls back to unrelated recipients');
      await page.evaluate(() => { window.__fb3.recipientFailure = 0; }); await card.getByRole('button', { name: 'Try again', exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll('.main-share-recipient-list > button').length === 20);
      await page.evaluate(() => { const shell = document.querySelector('.main-shell-root'); shell.dataset.mobileKeyboard = 'open'; shell.style.setProperty('--mobile-visible-height', '475px'); shell.style.setProperty('--mobile-keyboard-inset', '369px'); });
      await input.focus();
      const keyboard = await input.evaluate(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: innerHeight }; });
      assert(keyboard.bottom <= 475 && keyboard.top >= 0, 'Picker search obscured by keyboard ' + JSON.stringify(keyboard));
      await list.evaluate(el => { el.scrollTop = el.scrollHeight; });
      const last = await list.locator('button').last().boundingBox(), bounds = await list.boundingBox();
      assert(last.y + last.height <= bounds.y + bounds.height + 1, 'Short keyboard view clips last loaded recipient');
    }
    await close();
  }
  assert(await page.evaluate(() => window.__fb3.requests.filter(r => r.method !== 'get').length) === 0, 'Picker emitted mutation');
  return { sizes, pagination: true, serverSearchBeyondFirstPage: true, staleQueryIsolation: true, keyboard: true, noMutation: true };
}
