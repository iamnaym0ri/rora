async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  const origin = 'http://127.0.0.1:4194';
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const results = [];
  for (const surface of ['sheet', 'native']) for (const recipe of ['reader', 'showcase_wall']) {
    await page.goto(`${origin}/output/playwright/main-batch4-replies/${surface}.html`);
    await page.waitForFunction(() => window.__fb3?.open);
    await page.evaluate(recipe => {
      const row = (id, text, parentId = null) => ({ id, text, parentId, createdAt: '2026-10-16T01:00:00Z', author: { displayName: 'Verse persona' }, canManage: true });
      const replyPage = (parentId, replies, next = null) => ({ ok: true, parentId, replies, repliesComplete: !next, repliesNextCursor: next });
      Object.assign(window.__fb3, { workId: '3444', rootCursor: 'root-older',
        packetOverride: { verse: { verseId: 20, recipeKey: recipe, verseName: 'Fixture' }, content: { contentId: '3444' } },
        rows: [ { ...row('100', 'Root one'), repliesComplete: false, repliesNextCursor: 'a/one+opaque' }, row('101', 'First reply', '100'),
          { ...row('200', 'Starved root'), repliesComplete: false, repliesNextCursor: 'b-start' },
          row('300', 'Legacy root'), row('301', 'Legacy reply', '300') ],
        earlierRows: [{ ...row('50', 'Earlier root'), repliesComplete: true, repliesNextCursor: null }],
        replyAnswers: { 'a/one+opaque': replyPage('100', [], 'a-two'),
          'a-two': { status: 503, code: 'service_unavailable', message: 'Temporary reply failure' },
          'b-start': replyPage('200', [row('201', 'Previously starved reply', '200')]) },
      }); window.__fb3.open(recipe);
    }, recipe);
    const view = page.locator(surface === 'sheet' ? '.main-comments-sheet' : '.rora-native-discussion');
    await view.getByText('Root one', { exact: true }).waitFor();
    const groupFor = text => view.getByText(text, { exact: true }).locator('xpath=ancestor::div[contains(concat(" ",@class," ")," rd-thread ") or contains(concat(" ",@class," ")," sw-thread ") or contains(concat(" ",@class," ")," main-comments-thread ")][1]').locator('.rora-reply-group').first();
    const group = groupFor('Root one'), starved = groupFor('Starved root');
    assert(await view.locator('.rora-replies-toggle[aria-expanded="true"]').count() === 0, 'groups start collapsed');
    assert(await view.getByRole('button', { name: 'Load more replies', exact: true }).count() === 0, 'continuation does not expand by itself');
    await group.getByRole('button', { name: 'View 1 reply', exact: true }).click();
    await group.getByRole('button', { name: 'Load more replies', exact: true }).click();
    await page.waitForFunction(() => window.__fb3.requests.filter(r => r.path.endsWith('/replies')).length === 1);
    await group.getByRole('button', { name: 'Load more replies', exact: true }).waitFor();
    assert(await group.getByText('First reply', { exact: true }).count() === 1, 'empty filtered page preserves rows');
    await group.getByRole('button', { name: 'Load more replies', exact: true }).click();
    await group.getByRole('button', { name: 'Try again', exact: true }).waitFor();
    assert(await group.getByText('First reply', { exact: true }).count() === 1, 'failure preserves rows');
    await page.evaluate(() => { window.__fb3.replyAnswers['a-two'] = { ok: true, parentId: '100', repliesComplete: true, repliesNextCursor: null,
      replies: [{ id: '101', parentId: '100', text: 'First reply edited', createdAt: '2026-10-16T01:00:00Z', editedAt: '2026-10-16T02:00:00Z', author: { displayName: 'Verse persona' }, canManage: true }, { id: '102', parentId: '100', text: 'Last reply', author: { displayName: 'Verse persona' } }] }; });
    await group.getByRole('button', { name: 'Try again', exact: true }).click();
    await group.getByText('Last reply', { exact: true }).waitFor();
    assert(await group.getByText('First reply edited', { exact: true }).count() === 1, 'canonical deduplication');
    assert(await group.getByText('edited', { exact: false }).count() >= 1, 'canonical edited tag');
    assert(await group.getByRole('button', { name: 'Load more replies', exact: true }).count() === 0, 'complete group has no cursor control');
    await starved.getByRole('button', { name: 'View replies', exact: true }).click();
    await starved.getByRole('button', { name: 'Load more replies', exact: true }).click();
    await starved.getByText('Previously starved reply', { exact: true }).waitFor();
    const legacy = groupFor('Legacy root');
    await legacy.getByRole('button', { name: 'View 1 reply', exact: true }).click();
    assert(await legacy.getByRole('button', { name: 'Load more replies', exact: true }).count() === 0, 'old server cannot invent continuation');
    await view.getByRole('button', { name: /Load earlier (discussion|comments)/ }).click();
    await view.getByText('Earlier root', { exact: true }).waitFor();
    assert(await group.getByText('Last reply', { exact: true }).count() === 1, 'root pagination preserves continued replies');
    const reads = await page.evaluate(() => window.__fb3.requests.filter(r => /discussion/.test(r.path)));
    const endpoint = `/verses/20/${recipe === 'reader' ? 'reader' : 'showcase'}/works/3444/discussion`;
    assert(reads.every(r => r.method === 'get'), 'no mutation');
    assert(reads.filter(r => r.path === endpoint).at(-1).params.cursor === 'root-older', 'separate root cursor');
    const replyReads = reads.filter(r => r.path.endsWith('/replies'));
    assert(JSON.stringify(replyReads.map(r => r.params.cursor)) === JSON.stringify(['a/one+opaque','a-two','a-two','b-start']), 'exact cursor preservation and safe retry');
    assert(replyReads.every(r => r.params.limit === 20 && [endpoint+'/100/replies',endpoint+'/200/replies'].includes(r.path)), 'canonical root/work endpoint');
    await page.evaluate(() => window.__fb3.close());
    await view.waitFor({ state: 'detached' });
    await page.evaluate(recipe => window.__fb3.open(recipe), recipe);
    await view.getByText('Root one', { exact: true }).waitFor();
    assert(await view.locator('.rora-replies-toggle[aria-expanded="true"]').count() === 0, 'reopen resets disclosure');
    results.push({ surface, recipe, zeroRowContinuation: true, legacyUnknown: true, readOnlyRetry: true, replyReads });
  }
  return { isolatedBrowserOnly: true, results };
}
