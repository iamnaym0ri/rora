async page => {
  const origin = 'http://127.0.0.1:4194';
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const cases = [];
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.goto(`${origin}/output/playwright/main-batch4-comments/profile.html`);
  for (const mode of ['wrong-status', 'wrong-actor', 'wrong-id', 'mismatch']) {
    // Disposable browser fixture only. Each case starts with a separate journal.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
    await page.evaluate(mode => {
      window.__fb3.rows = [
        { id: 1, verseId: 88, userId: 90001, body: 'Root', createdAt: '2026-10-16T00:00:00Z' },
        { id: 2, verseId: 88, userId: 90002, body: 'Reply', parentCommentId: 1, createdAt: '2026-10-16T00:01:00Z' },
      ];
      window.__fb3.postMode = mode; window.__fb3.open('reader');
    }, mode);
    const card = page.locator('.main-profile-verse-card');
    const toggle = () => card.locator('.main-profile-verse-actions button[aria-expanded]');
    await toggle().click();
    const compact = card.locator('.main-profile-comments-compact');
    const disclosure = compact.getByRole('button', { name: 'View 1 reply', exact: true });
    await disclosure.waitFor();
    check(await disclosure.getAttribute('aria-expanded') === 'false', 'Replies opened by default');
    check(await compact.getByText('Only replies in this view are counted.', { exact: true }).isVisible(), 'Unknown count qualifier hidden before expansion');
    check(Boolean(await disclosure.getAttribute('aria-describedby')), 'Unknown count has no accessible description');
    check(await compact.getByRole('note').isVisible(), 'Publication completeness not disclosed');
    await card.locator('textarea').fill(`Uncertain ${mode}`);
    await card.getByRole('button', { name: 'Send comment', exact: true }).click();
    await page.waitForFunction(() => window.__fb3.journal().some(row => row.key.endsWith(':create') && row.value?.state === 'unknown'));
    const before = await page.evaluate(() => window.__fb3.journal().find(row => row.key.endsWith(':create')).value);
    await toggle().click(); await toggle().click();
    await compact.getByText('Root', { exact: true }).waitFor();
    const after = await page.evaluate(() => ({ journal: window.__fb3.journal().find(row => row.key.endsWith(':create')).value, requests: window.__fb3.requests }));
    check(before.id === after.journal.id && after.journal.snapshot.fields.text === `Uncertain ${mode}`, 'Invalid response discarded intent');
    check(!await card.getByRole('button', { name: 'Send comment', exact: true }).isEnabled(), 'Invalid response permits duplicate');
    check(after.requests.filter(row => row.method === 'post').length === 1, 'Reopened sheet replayed create');
    check(after.requests.every(row => !row.path.includes('/actions/')), 'Invented Main receipt lookup');
    cases.push({ mode, preservedUnknown: true, postCount: 1, unknownCountVisible: true });
  }
  await page.evaluate(() => localStorage.clear());
  await page.goto(`${origin}/output/playwright/main-batch4-comments/index.html`);
  await page.waitForFunction(() => typeof window.__fb3?.open === 'function');
  await page.evaluate(() => {
    window.__fb3.rows = [
      { id: 1, postId: 42, userId: 90002, text: 'Main root', createdAt: '2026-10-16T00:00:00Z' },
      { id: 2, postId: 42, userId: 90002, text: 'Main reply', parentCommentId: 1, createdAt: '2026-10-16T00:01:00Z' },
    ];
    window.__fb3.open('aesthetic');
  });
  const sheet = page.locator('.main-comments-sheet');
  await sheet.getByText('Main root', { exact: true }).waitFor();
  check(await sheet.getByRole('note').isVisible(), 'Generic Main omitted completeness limit');
  check(await sheet.getByText('Only replies in this view are counted.', { exact: true }).isVisible(), 'Generic Main concealed partial count');
  check(await sheet.getByRole('button', { name: 'View 1 reply', exact: true }).getAttribute('aria-expanded') === 'false', 'Generic Main expanded by default');
  cases.push({ genericMainCompleteness: true });
  const beforeRefresh = await page.evaluate(() => window.__fb3.requests.length);
  await sheet.getByRole('button', { name: 'Refresh comments', exact: true }).click();
  await sheet.getByText('Main root', { exact: true }).waitFor();
  const refreshRequests = await page.evaluate(n => window.__fb3.requests.slice(n), beforeRefresh);
  check(refreshRequests.length > 0 && refreshRequests.every(row => row.method === 'get'), 'Continuation refresh replayed a mutation');
  cases.push({ safeReadContinuation: true, refreshRequests });
  await page.evaluate(() => window.__fb3.close());
  await sheet.waitFor({ state: 'detached' });
  await page.evaluate(() => { window.__fb3.rows = []; window.__fb3.open('aesthetic'); });
  await sheet.getByText('No comments available in this view.', { exact: true }).waitFor();
  check(await sheet.getByText('No comments yet.', { exact: true }).count() === 0, 'Partial read claimed global emptiness');
  cases.push({ emptyReadDoesNotClaimComplete: true });
  return { cases, isolated: true, productionRequests: 0 };
}
