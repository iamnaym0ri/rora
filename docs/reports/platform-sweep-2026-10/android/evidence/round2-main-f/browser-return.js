async page => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('about:blank');
  await page.goto('http://127.0.0.1:4195/tests/fixtures/platform-sweep-f.html');
  await page.locator('.main-thread-row').first().click();
  await page.waitForTimeout(500);
  const read = () => page.evaluate(() => {
    const scroller = document.querySelector('.main-chat-body'), top = scroller.getBoundingClientRect().top;
    const rows = [...scroller.querySelectorAll('article.main-chat-row')];
    const row = rows.find(node => node.getBoundingClientRect().bottom > top);
    return { view: document.querySelector('.main-messaging-core').dataset.phoneView, count: rows.length,
      top: scroller.scrollTop, anchor: row?.closest('[data-message-id]')?.getAttribute('data-message-id'), offset: row?.getBoundingClientRect().top - top };
  });
  const results = [];
  for (const back of ['origin', 'history']) {
    await page.locator('.main-chat-body').hover();
    await page.mouse.wheel(0, -800);
    await page.getByRole('button', { name: 'Open shared post', exact: true }).waitFor();
    // Stop at the shared card, after its lazy read has settled.
    await page.getByRole('button', { name: 'Open shared post', exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const before = await read();
    await page.getByRole('button', { name: 'Open shared post', exact: true }).click();
    await page.getByRole('dialog', { name: 'Post', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Enter Verse', exact: true }).click();
    await page.getByRole('heading', { name: 'Isolated Verse destination' }).waitFor();
    const origin = await page.evaluate(() => window.fixtureLocation.state.roraDeepLinkReturn);
    if (origin.state.messageThreadReturn.threadId !== '991' || !origin.state.messageThreadReturn.phoneThreadOpen
      || !origin.state.messageThreadReturn.scrollAnchor) throw Error('Missing conversation snapshot');
    if (back === 'origin') await page.getByRole('button', { name: 'Return through Verse origin', exact: true }).click();
    else await page.goBack();
    await page.locator('.main-chat-body').waitFor();
    await page.waitForTimeout(800);
    const after = await read();
    if (!before.anchor || after.view !== 'thread' || after.count !== before.count || after.anchor !== before.anchor || Math.abs(after.offset - before.offset) > 1) throw Error(`Return failed: ${JSON.stringify({ before, after })}`);
    results.push({ back, before, origin, after });
  }
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  const finalView = await page.locator('.main-messaging-core').getAttribute('data-phone-view');
  if (finalView !== 'list') throw Error('Next Back did not close conversation');
  const unexpected = await page.evaluate(() => window.fixtureCalls.filter(c => c.method !== 'GET' && !c.url.endsWith('/read')));
  if (unexpected.length) throw Error('Unexpected social write');
  return { proof: 'Actual MessagesSection + SharedVersePostDialog; fixture Verse destination uses existing origin restoration helper', results, nextBack: finalView, unexpected };
}
