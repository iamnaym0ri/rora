async page => {
  const returnCheck = await page.evaluate(() => ({ path: location.pathname + location.search, email: document.querySelector('input[type="email"]')?.value }));
  if (returnCheck.path !== '/register?next=/app' || returnCheck.email !== 'sweep-fixture@example.test') throw new Error('Signup return did not preserve the fixture value');
  const cases = [];
  for (const state of ['birthday', 'consent', 'deletion']) {
    const context = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
    try {
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.hostname !== '127.0.0.1') return route.abort();
        if (url.pathname === '/rora/main/me') return route.fulfill({ json: { user: { id: 900030, username: 'local_fixture', birthdayRequired: state === 'birthday' } } });
        if (url.pathname === '/rora/main/legal/consent-status') return route.fulfill({ json: { acceptedAll: state !== 'consent', pendingDeletion: state === 'deletion' ? { status: 'pending', requestedAt: '2026-10-29T00:00:00Z', purgeAfter: '2026-11-28T00:00:00Z' } : null } });
        if (url.pathname.startsWith('/rora/')) return route.fulfill({ json: {} });
        return route.continue();
      });
      const fixture = await context.newPage();
      await fixture.goto('http://127.0.0.1:4193/community-guidelines');
      await fixture.locator('.info-page h1').waitFor();
      if (await fixture.locator('.main-shell-root, .main-settings-shell').count()) throw new Error(`Protected background mounted during ${state}`);
      const publicTitle = await fixture.locator('.info-page h1').innerText();
      await fixture.goto('http://127.0.0.1:4193/settings');
      await fixture.getByRole('heading').first().waitFor();
      const protectedMounted = await fixture.locator('.main-settings-shell').count();
      if (protectedMounted) throw new Error(`Settings bypassed ${state} gate`);
      cases.push({ state, publicTitle, protectedMounted, gateHeading: await fixture.getByRole('heading').first().innerText() });
    } finally { await context.close(); }
  }
  return { signupReturn: { path: returnCheck.path, fixtureValuePreserved: true }, cases };
}
