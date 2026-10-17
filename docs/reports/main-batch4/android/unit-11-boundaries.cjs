async page => {
  const assert = (value, message) => { if (!value) throw Error(message); };
  const origin = 'http://127.0.0.1:4197', cases = [], errors = [], external = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    external.push(route.request().url()); return route.abort('blockedbyclient');
  });
  await page.goto(`${origin}/output/playwright/main-batch4-look-discussion/index.html`);
  await page.waitForFunction(() => typeof window.__work?.open === 'function');
  const view = page.locator('.main-look-work-discussion'), footer = page.locator('.main-look-work-compose');
  await page.evaluate(() => {
    const root = { id: '151', text: 'Root with hidden pages', createdAt: '2026-10-16T00:00:00Z', canManage: false, author: { subaccountId: 318, displayName: 'Other persona' }, replyCount: 3, repliesComplete: false, repliesNextCursor: 'reply-A' };
    Object.assign(window.__work, { rows: [root], cursor: 'root-A', rootPages: { 'root-A': { threads: [{ id: '160', text: 'Older root', replies: [] }], capabilities: { canComment: false, canReply: true }, nextCursor: null } },
      caps: { canComment: false, canReply: true }, replyPages: {
        'reply-A': { ok: true, parentId: '151', replies: [], repliesComplete: false, repliesNextCursor: 'reply-B' },
        'reply-B': { ok: true, parentId: '151', replies: [{ id: '153', parentId: '151', text: 'Authorized later reply', canManage: false }], repliesComplete: true, repliesNextCursor: null },
      } }); window.__work.open('reader');
  });
  const root = page.locator('[data-message-id="151"]'); await root.waitFor();
  const group = view.getByRole('button', { name: 'View 3 replies', exact: true });
  assert(await group.getAttribute('aria-expanded') === 'false', 'Unloaded replies not collapsed');
  await group.click(); await view.getByRole('button', { name: 'Load more replies', exact: true }).click();
  await page.waitForFunction(() => window.__work.requests.some(r => r.params?.cursor === 'reply-A'));
  await view.getByRole('button', { name: 'Load more replies', exact: true }).waitFor();
  assert(await view.getByRole('button', { name: 'Hide replies', exact: true }).isVisible(), 'Empty page collapsed group');
  const beforePoll = await page.evaluate(async () => { const n = window.__work.requests.length; await window.__work.refresh(); return [n, window.__work.requests.length]; });
  assert(beforePoll[0] === beforePoll[1], 'Idle poll erased expanded/paginated discussion');
  await page.evaluate(() => { window.__work.replyFailure = 503; });
  await view.getByRole('button', { name: 'Load more replies', exact: true }).click(); await view.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  await page.evaluate(() => { window.__work.replyFailure = 0; }); await view.getByRole('button', { name: 'Try again', exact: true }).click();
  await view.getByText('Authorized later reply', { exact: true }).waitFor();
  await view.getByRole('button', { name: 'Load earlier discussion', exact: true }).click(); await view.getByText('Older root', { exact: true }).waitFor();
  assert(await view.getByText('Authorized later reply', { exact: true }).isVisible(), 'Root continuation erased reply pages');
  assert(await footer.getByRole('button', { name: 'Send discussion entry', exact: true }).isDisabled(), 'Root creation ignores current capability');
  await root.locator('.main-chat-text').click(); await root.locator('summary').click();
  assert(await root.getByRole('menuitem', { name: 'Edit message', exact: true }).count() === 0, 'Non-owner management offered');
  await root.getByRole('menuitem', { name: 'Reply', exact: true }).click(); await footer.locator('textarea').fill('Reply-only permission');
  assert(await footer.getByRole('button', { name: 'Send discussion entry', exact: true }).isEnabled(), 'Reply-only capability collapsed into create permission');
  const reads = await page.evaluate(() => window.__work.requests.filter(r => r.method === 'get' && /discussion/.test(r.path)));
  assert(reads.filter(r => /\/replies$/.test(r.path)).map(r => r.params.cursor).join() === 'reply-A,reply-B,reply-B', 'Reply continuation replay/progress wrong');
  assert(reads.some(r => /discussion$/.test(r.path) && r.params?.cursor === 'root-A'), 'Root cursor not separate');
  cases.push({ boundedEmptyReplyPage: true, sameReplyReadRetry: true, rootCursorSeparate: true, authority: true });
  await page.getByRole('button', { name: 'Back to conversations' }).click();
  await page.evaluate(() => { window.__work.remove(); window.__work.failure = 503; window.__work.cursor = null; window.__work.open('reader', '102'); });
  await view.locator('.main-comments-error').waitFor(); await view.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  const bounds = await view.locator('.main-comments-error').evaluate(n => ({ h: n.getBoundingClientRect().height, align: getComputedStyle(n).alignItems, justify: getComputedStyle(n).justifyContent }));
  assert(bounds.align === 'center' && bounds.justify === 'center' && bounds.h >= 180, 'Empty error not centered');
  await page.evaluate(() => { window.__work.failure = 0; }); await view.getByRole('button', { name: 'Try again', exact: true }).click(); await root.waitFor();
  await page.evaluate(() => { window.__work.failure = 403; }); await view.getByRole('button', { name: 'Refresh discussion', exact: true }).click();
  await view.locator('.main-comments-error').waitFor(); assert(await view.getByRole('button', { name: 'Try again', exact: true }).count() === 0, 'Access denial offers repeat');
  assert(await root.count() === 0, 'Denied read retains private rows');
  cases.push({ centeredError: bounds, safeGetRetry: true, definitiveDenial: true });
  await page.getByRole('button', { name: 'Back to conversations' }).click();
  await page.evaluate(() => { Object.assign(window.__work, { failure: 0, holdRead: true, rows: [{ id: '171', text: 'Stale work content' }] }); window.__work.open('reader', '103'); });
  await page.waitForFunction(() => typeof window.__work.releaseRead === 'function');
  await page.evaluate(() => { window.__work.rows = [{ id: '181', text: 'Current work content' }]; window.__work.open('reader', '104'); });
  await view.getByText('Current work content', { exact: true }).waitFor(); await page.evaluate(() => window.__work.releaseRead());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert(await view.getByText('Stale work content', { exact: true }).count() === 0, 'Stale work read escaped resource boundary');
  const idleRead = await page.evaluate(async () => { const n = window.__work.requests.length; await window.__work.refresh(); return window.__work.requests.length - n; });
  assert(idleRead === 1, 'Idle native polling no longer reaches the canonical controller');
  await page.evaluate(() => window.__work.boundary.reset(null, { reason: 'fixture_logout' }));
  await page.getByText('This discussion is unavailable.', { exact: true }).waitFor();
  assert(await footer.locator('textarea').count() === 0 && await page.getByText('Current work content', { exact: true }).count() === 0, 'Session reset retains work/composer');
  cases.push({ staleWorkReadDiscarded: true, sessionReset: true, idleRefresh: true, expandedPaginationPollGuard: true });
  assert(await page.evaluate(() => window.__work.requests.every(r => r.method === 'get')), 'Read/permission probes dispatched mutation');
  assert(!errors.length && !external.length, 'Page errors or unexpected external request');
  return { cases, reads, errors, external };
}
