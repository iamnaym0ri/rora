async page => {
  await page.goto('http://127.0.0.1:4195/tests/fixtures/platform-sweep-f.html');
  const results = [];
  for (const [width, height, scale, destination, dismiss] of [
    [390,844,1,'main','escape'], [320,568,1,'main','cancel'], [390,844,2,'verse','native'],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(({ scale, destination }) => {
      document.documentElement.style.fontSize = `${scale * 16}px`;
      if (destination === 'verse') window.fixtureNavigate('/verse/fixture-reader/feed');
    }, { scale, destination });
    await page.getByRole('button', { name: 'Open global Block' }).click();
    await page.waitForTimeout(400);
    const geometry = await page.locator('.rora-mod-phone-layer').evaluate(layer => {
      const dialog = layer.querySelector('[role=dialog]'), r = dialog.getBoundingClientRect();
      const body = layer.querySelector('.rora-mod-body'), footer = layer.querySelector('.rora-mod-foot').getBoundingClientRect();
      return { parent: layer.parentElement.tagName, position: getComputedStyle(layer).position,
        rect: { x: r.x, y: r.y, right: r.right, bottom: r.bottom, height: r.height },
        footer: { top: footer.top, bottom: footer.bottom }, body: { height: body.clientHeight, scrollHeight: body.scrollHeight },
        rootInert: document.querySelector('#root').inert, focusInside: dialog.contains(document.activeElement),
        overflow: document.documentElement.scrollWidth > innerWidth, depth: window.fixtureDismissDepth() };
    });
    if (geometry.rect.y < 0 || geometry.rect.bottom > height + 1 || geometry.rect.right > width + 1
      || geometry.footer.bottom > height || !geometry.rootInert || !geometry.focusInside || geometry.overflow) throw Error(`Block geometry failed: ${JSON.stringify(geometry)}`);
    // Tab wraps to the first focus target, never into the inert application.
    await page.getByRole('button', { name: 'Block Fixture Peer', exact: true }).focus();
    await page.keyboard.press('Tab');
    if (!await page.locator('[role=dialog]').evaluate(node => node.contains(document.activeElement))) throw Error('Focus escaped');
    if (scale === 2) {
      await page.locator('.rora-mod-body').hover();
      await page.mouse.wheel(0, 1000);
      await page.waitForTimeout(150);
      if (!await page.locator('.rora-mod-body').evaluate(node => node.scrollTop > 0)) throw Error('Large text body cannot scroll');
    }
    await page.screenshot({ path: `docs/reports/platform-sweep-2026-10/android/evidence/round2-main-f/block-${width}-${scale}.png` });
    if (dismiss === 'escape') await page.keyboard.press('Escape');
    if (dismiss === 'cancel') await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    if (dismiss === 'native') await page.evaluate(() => window.fixtureNativeBack());
    await page.locator('.rora-mod-phone-layer').waitFor({ state: 'detached' });
    const after = await page.evaluate(() => ({ inert: document.querySelector('#root').inert, depth: window.fixtureDismissDepth(), focused: document.activeElement.textContent }));
    if (after.inert || !after.focused.includes('Open global Block')) throw Error(`Dismiss failed ${JSON.stringify(after)}`);
    results.push({ width, height, scale, destination, dismiss, geometry, after });
  }
  // The provider owns the decision across a route retirement.
  await page.getByRole('button', { name: 'Open global Block' }).click();
  await page.evaluate(() => window.fixtureNavigate('/tests/fixtures/platform-sweep-f.html'));
  await page.waitForTimeout(400);
  const survived = await page.locator('.rora-mod-phone-layer').evaluate(layer => layer.isConnected && layer.parentElement === document.body && document.querySelector('#root').inert);
  if (!survived) throw Error('Route retirement lost the global sheet');
  await page.keyboard.press('Escape');
  await page.locator('.rora-mod-phone-layer').waitFor({ state: 'detached' });
  const mutations = await page.evaluate(() => window.fixtureCalls.filter(c => c.method !== 'GET' && !c.url.endsWith('/read')));
  if (mutations.length) throw Error('Unexpected moderation write');
  return { results, routeRetirementSurvived: survived, mutations };
}
