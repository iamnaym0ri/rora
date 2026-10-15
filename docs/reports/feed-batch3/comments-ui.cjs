async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  page.setDefaultTimeout(8000);
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin === 'http://127.0.0.1:4187' && !/^\/(rora|api|verses|media|uploads)\//.test(u.pathname)) return route.continue();
    return route.abort('blockedbyclient');
  });
  await page.goto('http://127.0.0.1:4187/output/playwright/feed-batch3/index.html');
  const sheet = page.locator('.main-comments-sheet');
  const results = [];
  const close = async () => {
    if (await sheet.count()) { await sheet.getByRole('button', { name: 'Close', exact: true }).click(); await sheet.waitFor({ state: 'detached' }); }
    await page.evaluate(() => { const shell = document.querySelector('.main-shell-root'); shell.dataset.mobileKeyboard = 'closed'; shell.style.setProperty('--mobile-visible-height', '844px'); shell.style.setProperty('--mobile-keyboard-inset', '0px'); });
  };
  const centered = async selector => page.locator(selector).evaluate(el => {
    const a = el.getBoundingClientRect(), p = el.closest('.main-mobile-sheet-body'), b = p.getBoundingClientRect(), s = getComputedStyle(p);
    const top = b.top + parseFloat(s.paddingTop), bottom = b.bottom - parseFloat(s.paddingBottom);
    return { x: Math.abs((a.left + a.right - b.left - b.right) / 2), y: Math.abs((a.top + a.bottom - top - bottom) / 2) };
  });
  for (const recipe of ['reader', 'showcase_wall', 'aesthetics']) {
    await close();
    await page.evaluate(recipe => { window.__fb3.rows = []; window.__fb3.hold = true; window.__fb3.open(recipe); }, recipe);
    await sheet.locator('.main-comments-loading svg').waitFor();
    await page.waitForFunction(() => document.querySelector('.main-comments-sheet')?.getAnimations().every(a => a.playState === 'finished'));
    let geometry = await centered('.main-comments-loading svg');
    assert(geometry.x < 2 && geometry.y < 2, recipe + ' spinner not centered ' + JSON.stringify(geometry));
    assert(await sheet.locator('.main-comments-loading').getAttribute('role') === 'status', 'Loading not accessible');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert(await sheet.locator('.main-comments-loading svg').evaluate(el => getComputedStyle(el).animationName) === 'none', 'Spinner ignores reduced motion');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => { window.__fb3.hold = false; window.__fb3.release(); });
    await sheet.locator('.main-comments-empty p').waitFor();
    geometry = await centered('.main-comments-empty p');
    assert(geometry.x < 2 && geometry.y < 2, recipe + ' empty not centered');
    await close();
    await page.evaluate(recipe => {
      const roots = Array.from({ length: 6 }, (_, i) => ({ id: `root-${i}`, text: `Original message ${i}. An identifiable reply excerpt.`, userId: 90001, username: 'fixture', author: { displayName: 'Verse persona' }, canManage: true, createdAt: `2026-10-14T0${i}:00:00Z` }));
      window.__fb3.rows = roots.flatMap(root => [root, ...Array.from({ length: 2 }, (_, i) => ({ ...root, id: `${root.id}-reply-${i}`, parentId: root.id, text: `Reply ${i} to ${root.id}` }))]);
      window.__fb3.open(recipe);
    }, recipe);
    await sheet.getByRole('button', { name: 'Edit', exact: true }).first().waitFor();
    assert(await sheet.locator('.rora-replies-toggle[aria-expanded=false]').count() === 6, 'Replies did not default collapsed');
    const firstGroup = sheet.locator('.rora-reply-group').first();
    await firstGroup.locator('button').first().scrollIntoViewIfNeeded();
    const beforeTop = await firstGroup.locator('button').first().evaluate(el => el.getBoundingClientRect().top);
    await firstGroup.locator('button').first().click();
    assert(await firstGroup.locator('.main-comments-reply:visible').count() === 2, 'Replies not shown');
    const afterTop = await firstGroup.locator('button').first().evaluate(el => el.getBoundingClientRect().top);
    assert(Math.abs(afterTop - beforeTop) < 2, 'Reply expansion moved reading anchor ' + JSON.stringify({ beforeTop, afterTop }));
    await firstGroup.getByRole('button', { name: 'Hide replies' }).click();
    const body = sheet.locator('.main-mobile-sheet-body');
    await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
    await sheet.getByRole('button', { name: 'Edit', exact: true }).last().evaluate(el => el.click());
    const editor = sheet.locator('.rora-comment-editor');
    await editor.waitFor();
    await page.evaluate(() => { const shell = document.querySelector('.main-shell-root'); shell.dataset.mobileKeyboard = 'open'; shell.style.setProperty('--mobile-visible-height', '500px'); shell.style.setProperty('--mobile-keyboard-inset', '344px'); });
    await page.waitForFunction(() => {
      const f = document.querySelector('.rora-comment-editor'), b = f?.closest('.main-mobile-sheet-body');
      if (!f || !b) return false;
      const a = f.getBoundingClientRect(), r = b.getBoundingClientRect(); return a.top >= r.top - 1 && a.bottom <= r.bottom + 1;
    });
    const editing = await editor.evaluate(el => {
      const input = el.querySelector('textarea'), save = el.querySelector('.is-save'), cancel = el.querySelector('.is-cancel');
      return { black: getComputedStyle(input).backgroundColor, save: getComputedStyle(save).color, cancel: getComputedStyle(cancel).color, focus: document.activeElement === input, pageY: scrollY,
        otherActions: [...el.parentElement.querySelectorAll('button')].map(b => b.textContent.trim()) };
    });
    assert(editing.black === 'rgb(0, 0, 0)' && editing.focus && editing.pageY === 0, 'Editor background/focus/page scroll: ' + JSON.stringify(editing));
    assert(editing.save === 'rgb(139, 184, 154)' && editing.cancel === 'rgb(207, 133, 140)', 'Edit action colors');
    assert(!editing.otherActions.some(s => ['Reply', 'Delete', 'Edit'].includes(s)), 'Edited row retains conflicting actions');
    const original = await editor.getByRole('textbox').inputValue();
    await editor.getByRole('textbox').fill('Cancelled local edit');
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert(await sheet.getByText(original, { exact: true }).count() === 1, 'Cancel modified original');
    await sheet.getByRole('button', { name: 'Edit', exact: true }).last().evaluate(el => el.click());
    await editor.getByRole('textbox').fill(`Confirmed ${recipe} edit`);
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await editor.waitFor({ state: 'detached' });
    assert(await sheet.getByText(`Confirmed ${recipe} edit`, { exact: true }).count() === 1, 'Edit acknowledgment missing');
    assert((await sheet.innerText()).includes('edited'), 'Authoritative edited label absent');
    await close(); await page.evaluate(recipe => window.__fb3.open(recipe), recipe);
    await sheet.getByText(`Confirmed ${recipe} edit`, { exact: true }).waitFor();
    assert((await sheet.innerText()).includes('edited'), 'Edited metadata lost on refresh');
    await sheet.getByRole('button', { name: 'Reply', exact: true }).first().click();
    const preview = sheet.locator('.main-comments-reply-preview blockquote');
    await preview.waitFor(); assert((await preview.innerText()).includes('message') || (await preview.innerText()).includes('Confirmed'), 'Reply banner has no message excerpt');
    await sheet.locator('.main-comments-input-row textarea').fill(`Own ${recipe} reply`);
    await sheet.locator('.main-comments-input-row button').click();
    await sheet.locator('.main-comments-threads').getByText(`Own ${recipe} reply`, { exact: true }).waitFor();
    await sheet.locator('.main-pending-comment').waitFor({ state: 'detached' });
    assert(await sheet.locator('.rora-replies-toggle[aria-expanded=true]').count() === 1, 'Acknowledged reply not revealed');
    assert(await sheet.locator('.main-pending-comment').count() === 0, 'Ack left pending duplicate');
    const edits = await page.evaluate(() => window.__fb3.requests.filter(r => r.method === 'patch').length);
    results.push({ recipe, spinnerAndEmptyCentered: true, reducedMotion: true, collapsedAndAnchor: true, editor: editing, editReload: true, replyExcerptAndAck: true, cumulativeEdits: edits });
  }
  await close();
  await page.getByRole('button', { name: 'Open share', exact: true }).click();
  const card = page.locator('.main-share-sheet-card'); await card.waitFor();
  await card.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await page.waitForFunction(() => document.querySelector('.main-share-sheet-card')?.getAnimations().every(a => a.playState === 'finished'));
  const chrome = await page.locator('.main-share-sheet-chrome').evaluate(el => {
    const r = el.getBoundingClientRect(), card = el.parentElement.getBoundingClientRect();
    return { background: getComputedStyle(el).backgroundColor, fullWidth: Math.abs(r.width - el.parentElement.clientWidth) < 2,
      leftCovered: el.contains(document.elementFromPoint(r.left + 4, r.top + 16)), rightCovered: el.contains(document.elementFromPoint(r.right - 4, r.top + 16)) };
  });
  assert(chrome.background === 'rgb(0, 0, 0)' && chrome.fullWidth && chrome.leftCovered && chrome.rightCovered, 'Share chrome leaks scrolled content ' + JSON.stringify(chrome));
  await card.locator('.main-share-sheet-close').click(); await card.waitFor({ state: 'detached' });
  assert(await page.locator('[inert]').count() === 0, 'Isolation not restored');
  return { atUtc: new Date().toISOString(), isolated: true, results, shareHeader: chrome };
}
