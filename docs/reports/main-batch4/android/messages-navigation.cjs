async (page) => {
  /* EXISTING_API_FIXTURES */
  page.setDefaultTimeout(10000);
  page.setDefaultNavigationTimeout(30000);
  const errors = [], writes = [], external = [];
  const check = (condition, message) => { if (!condition) throw Error(message); };
  const cases = [];
  const tab = expected => page.waitForFunction(value => document.querySelector('.main-message-rail-tabs')?.dataset.activeTab === value, expected);
  const frames = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const swipe = async (dx, { selector = '.main-messages-left', x = dx < 0 ? 300 : 80, dy = 0, cancel = false, multi = false } = {}) => {
    await page.locator(selector).first().evaluate((node, { dx, x, dy, cancel, multi }) => {
      const fire = (type, touches) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'touches', { value: touches });
        Object.defineProperty(event, 'changedTouches', { value: [{ clientX: x + dx, clientY: 350 + dy }] });
        node.dispatchEvent(event);
      };
      fire('touchstart', [{ clientX: x, clientY: 350 }]);
      fire('touchmove', [{ clientX: x + dx / 2, clientY: 350 + dy / 2 }]);
      if (multi) fire('touchmove', [{ clientX: x + dx, clientY: 350 }, { clientX: x + dx, clientY: 360 }]);
      else fire('touchmove', [{ clientX: x + dx, clientY: 350 + dy }]);
      fire(cancel ? 'touchcancel' : 'touchend', []);
    }, { dx, x, dy, cancel, multi });
    await frames();
  };
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    external.push(`${url.protocol}//${url.hostname}`);
    return route.abort();
  });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  // Everything beneath this origin is fixture traffic. Mutations are recorded
  // and fulfilled locally; unexpected real network destinations are blocked.
  await page.route('https://b4-navigation.invalid/**', route => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(route.request().method())) writes.push({ method: route.request().method(), path: new URL(route.request().url()).pathname });
    return route.fallback();
  });
  const longRows = Array.from({ length: 40 }, (_, i) => ({ id: 8000 + i, threadId: 'thread-main-2', senderId: i % 2 ? 2002 : 1001, body: `Navigation fixture row ${i} with enough words to wrap onto two lines.`, attachments: [], createdAt: new Date(Date.UTC(2026, 9, 1, 8, i)).toISOString() }));
  await page.route('**/rora/main/messages/threads/thread-main-2?**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ messages: longRows, pagination: { hasMore: false, nextBefore: null, nextSince: null, limit: 40 } }) }));
  await page.route('**/rora/main/messages/look-into/thread?**', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ selfSubaccountId: 9001, thread: { title: 'Late night boards' }, messages: longRows.map(row => ({ messageId: row.id, threadId: 'look-aesthetic-1', senderSubaccountId: 9101, senderDisplayName: 'Fixture persona', text: row.body, attachments: [], createdAt: row.createdAt })), pagination: { nextCursor: null } }) }));
  // Start in a new browser document, before any Main page history exists.
  await page.goto('http://127.0.0.1:4195/main/messages', { waitUntil: 'domcontentloaded' });
  await page.locator('.main-messages-left').waitFor({ state: 'visible' });
  await swipe(180); await page.waitForURL('**/main/verses');
  cases.push('fresh-document fallback is /main/verses');
  await page.locator('.main-mobile-dock').waitFor({ state: 'visible' });
  await page.locator('.main-mobile-dock').getByRole('button', { name: 'Feed', exact: true }).click();
  await page.waitForURL('**/main/feed');
  await page.locator('.main-mobile-dock').getByRole('button', { name: 'Messages', exact: true }).click();
  await page.locator('.main-thread-row').first().waitFor({ state: 'visible' });
  await swipe(-180); await tab('lookInto');
  await swipe(-180); await tab('lookInto'); // no wrap
  await swipe(180); await tab('dms');
  check(page.url().endsWith('/main/messages'), 'one right swipe switched tab and page');
  await swipe(180);
  await page.waitForURL('**/main/feed');
  cases.push('left DMs -> Look Into; right -> DMs; right again -> actual Feed; no wrap/double action');
  await page.locator('.main-mobile-dock').getByRole('button', { name: 'Messages', exact: true }).click();
  await tab('dms');
  for (const options of [{ x: 12 }, { x: 380 }, { dy: 240 }, { cancel: true }, { multi: true }, { selector: 'input[aria-label="Search contacts"]' }, { selector: '.main-message-rail-tabs button' }]) {
    await swipe(-180, options); await tab('dms');
  }
  await page.evaluate(() => {
    const text = document.querySelector('.main-dm-title');
    const range = document.createRange(); range.selectNodeContents(text);
    getSelection().removeAllRanges(); getSelection().addRange(range);
  });
  await swipe(-180); await tab('dms');
  await page.evaluate(() => getSelection().removeAllRanges());
  await page.evaluate(() => {
    const media = document.createElement('div'); media.id = 'sideways-fixture';
    media.style.cssText = 'width:80px;overflow-x:auto'; media.innerHTML = '<div style="width:300px">sideways</div>';
    document.querySelector('.main-messages-left').append(media);
    const modal = document.createElement('div'); modal.id = 'modal-fixture'; modal.setAttribute('aria-modal', 'true'); modal.textContent = 'isolated guard'; document.body.append(modal);
  });
  await swipe(-180); await tab('dms');
  await page.evaluate(() => document.querySelector('#modal-fixture').remove());
  await swipe(-180, { selector: '#sideways-fixture div' }); await tab('dms');
  await page.evaluate(() => document.querySelector('#sideways-fixture').remove());
  cases.push('edge/vertical/cancel/multitouch/input/button/selection/modal/horizontal overflow vetoes');

  await page.locator('.main-thread-row').nth(1).locator('p').click();
  await page.locator('.main-chat-body [data-message-id]').nth(39).waitFor({ state: 'attached' });
  const composer = page.locator('.main-chat-compose textarea');
  await composer.fill('ordinary DM navigation draft');
  await composer.blur();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'navigation.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=', 'base64') });
  await page.getByRole('button', { name: 'Remove navigation.png' }).waitFor({ state: 'visible' });
  // Real wheel input ends the initial follow-latest settling window.
  await page.locator('.main-chat-body').hover();
  await page.mouse.wheel(0, -1000);
  await page.waitForFunction(() => { const n = document.querySelector('.main-chat-body'); return n.scrollHeight - n.scrollTop - n.clientHeight > 200; });
  const before = await page.locator('.main-chat-body').evaluate(n => ({ top: n.scrollTop, height: n.scrollHeight, client: n.clientHeight }));
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  await swipe(-180); await tab('lookInto');
  await swipe(180); await tab('dms');
  check(await page.locator('.main-thread-row.is-selected').innerText().then(t => t.includes('titsikisimps4y0u')), 'tab reset selected conversation');
  await page.locator('.main-thread-row').nth(1).locator('p').click();
  await page.waitForFunction(() => document.querySelector('.main-messaging-core')?.dataset.phoneView === 'thread');
  await frames();
  check(await composer.inputValue() === 'ordinary DM navigation draft', 'ordinary draft lost on list switch');
  check(await page.getByRole('button', { name: 'Remove navigation.png' }).isVisible(), 'local file lost on list switch');
  const after = await page.locator('.main-chat-body').evaluate(n => ({ top: n.scrollTop, height: n.scrollHeight, client: n.clientHeight }));
  check(Math.abs(after.top - before.top) < 4, `reading position changed ${JSON.stringify({ before, after })}`);
  cases.push({ name: 'same conversation, ordinary draft, selected local file and reading position across tab round trip', before, after });
  // Thread right swipe remains its own Back, not a Main-page transition.
  await swipe(180, { selector: '.main-chat-body' });
  await page.waitForFunction(() => document.querySelector('.main-messaging-core')?.dataset.phoneView === 'list');
  check(page.url().endsWith('/main/messages'), 'thread swipe also left Messages');
  cases.push('thread right swipe closes only the thread');

  await swipe(-180); await tab('lookInto');
  const openLook = async () => {
    if (await page.locator('.main-look-into-row').first().getAttribute('aria-expanded') !== 'true') await page.locator('.main-look-into-row').first().click();
    await page.getByRole('listbox').getByRole('button', { name: 'Everyone', exact: true }).click();
    await composer.waitFor({ state: 'visible' });
    await page.locator('.main-chat-body [data-message-id]').nth(39).waitFor({ state: 'attached' });
  };
  await openLook();
  await composer.fill('separate Look Into draft'); await composer.blur();
  await page.locator('.main-chat-body').hover(); await page.mouse.wheel(0, -900);
  await page.waitForFunction(() => { const n = document.querySelector('.main-chat-body'); return n.scrollHeight - n.scrollTop - n.clientHeight > 200; });
  const lookBefore = await page.locator('.main-chat-body').evaluate(n => n.scrollTop);
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  await swipe(180); await tab('dms');
  check(await page.locator('.main-thread-row.is-selected').innerText().then(t => t.includes('titsikisimps4y0u')), 'Look Into erased selected DM');
  await swipe(-180); await tab('lookInto');
  await openLook();
  check(await composer.inputValue() === 'separate Look Into draft', 'Look Into draft lost');
  const lookAfter = await page.locator('.main-chat-body').evaluate(n => n.scrollTop);
  check(Math.abs(lookBefore - lookAfter) < 4, `Look Into reading position changed ${lookBefore} -> ${lookAfter}`);
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  await swipe(180); await tab('dms');
  await page.locator('.main-thread-row').nth(1).locator('p').click();
  await composer.waitFor({ state: 'visible' });
  check(await composer.inputValue() === 'ordinary DM navigation draft', 'Look Into overwrote unrelated DM draft');
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  cases.push({ name: 'Look Into selection/draft/reading and separate DM text on return', lookBefore, lookAfter });

  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.waitForURL('**/settings');
  await page.goBack({ waitUntil: 'domcontentloaded' });
  await page.locator('.main-messages-left').waitFor({ state: 'visible' });
  await page.waitForFunction(() => ![...document.querySelectorAll('[aria-modal="true"], .main-mobile-sheet-layer, .main-mobile-drawer-layer, .rora-device-overlay')].some(n => n.getClientRects().length));
  await frames();
  await swipe(180);
  await page.waitForURL('**/main/feed', { waitUntil: 'domcontentloaded', timeout: 5000 }).catch(async error => {
    throw Error(`${error.message}; Settings return: ${page.url()}; ${await page.locator('body').innerText()}`);
  });
  cases.push('actual Settings route/remount/browser Back excluded from Main history');

  check(errors.length === 0, `page errors ${errors.join('; ')}`);
  check(writes.every(row => /presence\/heartbeat|\/read$/.test(row.path)), `unexpected fixture mutation ${JSON.stringify(writes)}`);
  check(external.length === 0, `unexpected network destinations ${external}`);
  return { cases, url: page.url(), errors, fixtureWrites: writes, external, evidenceKind: 'desktop browser with synthetic touch events and real wheel; no phone proof' };
}
