async page => {
  const results = [], errors = [], external = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).hostname !== '127.0.0.1') { external.push(route.request().url()); return route.abort(); }
    return route.continue();
  });
  await page.goto('http://127.0.0.1:5223/tests/fixtures/sweep225-sharing.html');
  await page.waitForFunction(() => !!window.shareFixture?.set);
  const set = async options => { await page.evaluate(o => window.shareFixture.set(o), options); await page.waitForTimeout(100); };
  const count = () => page.getByRole('button', { name: /share/i }).count();
  const record = (name, pass, evidence = {}) => { results.push({ name, pass, ...evidence }); };
  await page.setViewportSize({ width: 390, height: 844 });
  for (const surface of ['row', 'reader-view', 'showcase-view']) {
    await set({ surface, cap: true, verseCap: true });
    const positive = await count();
    if (positive) await page.getByRole('button', { name: /share/i }).first().click();
    record(`${surface}: server permission exposes working control`, positive > 0);
    for (const cap of [false, null, 'true', 'invalid']) {
      await set({ cap }); record(`${surface}: ${String(cap)} permission hides Share`, await count() === 0);
    }
  }
  await set({ surface: 'curator', verseCap: true }); record('both curator surfaces show archive share with permission', await count() === 2);
  await set({ verseCap: false }); record('both curator surfaces hide archive share without permission', await count() === 0);
  for (const surface of ['base-row', 'base-reader', 'base-showcase']) {
    await set({ surface, cap: false }); record(`exact-base ${surface} incorrectly exposes Share`, await count() > 0, { baseline: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const layout of ['INK', 'ROOM', 'BROAD']) {
    await set({ surface: 'reader-root', layout, cap: true, verseCap: true });
    record(`Reader ${layout}: public archive and work controls`, await count() > 0);
    await set({ cap: false, verseCap: false }); record(`Reader ${layout}: unavailable controls hidden`, await count() === 0);
  }
  for (const layout of ['HOME_RAIL', 'PROMENADE', 'CABINET']) {
    await set({ surface: 'showcase-root', layout, phone: false, cap: true, verseCap: true });
    record(`Showcase ${layout}: public wall and work controls`, await count() > 0);
    await set({ cap: false, verseCap: false }); record(`Showcase ${layout}: unavailable controls hidden`, await count() === 0);
    await set({ surface: 'showcase-detail', cap: false, verseCap: true }); record(`Showcase ${layout}: parent cannot grant work share`, await page.getByRole('button', { name: /^Share$|^Share work$/ }).count() === 0);
  }
  await set({ surface: 'row', scope: '81' });
  await page.evaluate(() => { window.shareFixture.start(); window.shareFixture.release(); });
  record('live continuation remains available', await page.evaluate(() => window.shareFixture.resumed.at(-1) === true));
  await page.evaluate(() => { window.shareFixture.start(); window.shareFixture.oldStart = window.shareFixture.start; }); await set({ scope: '82' }); await page.evaluate(() => window.shareFixture.release());
  record('late continuation after route change is retired', await page.evaluate(() => window.shareFixture.resumed.at(-1) === false));
  await page.evaluate(() => { window.shareFixture.oldStart(); window.shareFixture.release(); });
  record('departed callback cannot capture the new route owner', await page.evaluate(() => window.shareFixture.resumed.at(-1) === false));
  await page.evaluate(() => { window.shareFixture.start(); window.shareFixture.retire(); window.shareFixture.release(); });
  record('late continuation after account change is retired', await page.evaluate(() => window.shareFixture.resumed.at(-1) === false));
  await page.evaluate(() => window.shareFixture.start()); await set({ mounted: false }); await page.evaluate(() => window.shareFixture.release());
  record('late continuation after unmount is retired', await page.evaluate(() => window.shareFixture.resumed.at(-1) === false));
  record('draft preserved across every permission and layout change', await page.getByRole('textbox', { name: 'Preserved draft' }).inputValue() === 'keep this draft');
  const fixture = await page.evaluate(() => ({ events: window.shareFixture.events, requests: window.shareFixture.requests }));
  return { results, errors, external, fixture };
}
