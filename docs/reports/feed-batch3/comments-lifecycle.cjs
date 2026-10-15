async page => {
  const assert = (ok, why) => { if (!ok) throw Error(why); };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/fixture-avatar.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#aabbee"/></svg>' });
    return url.origin === 'http://127.0.0.1:4187' ? route.continue() : route.abort();
  });
  await page.goto('http://127.0.0.1:4187/output/playwright/feed-batch3/index.html');
  await page.waitForFunction(() => window.__fb3?.open);
  const sheet = page.locator('.main-comments-sheet'), results = [];
  for (const recipe of ['reader', 'showcase_wall', 'aesthetics']) {
    await page.evaluate(recipe => {
      window.__fb3.rows = Array.from({ length: 12 }, (_, i) => ({ id: `root-${i}`, text: `Root ${i}`, userId: 90001, canManage: true, username: 'fixture', author: { displayName: 'Native persona', avatar: { src: '/fixture-avatar.svg' } }, createdAt: `2026-10-14T00:${String(i).padStart(2, '0')}:00Z` }));
      window.__fb3.rows.push({ ...window.__fb3.rows[0], id: 'child', parentId: 'root-0', text: 'Child text' });
      window.__fb3.open(recipe);
    }, recipe);
    await sheet.getByRole('button', { name: 'Edit', exact: true }).first().waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('.main-comments-sheet img')].some(img => img.src.includes('fixture-avatar') && img.complete && img.naturalWidth > 0));
    const avatar = await sheet.locator('img[src*="fixture-avatar"]').first().evaluate(el => ({ width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height, natural: el.naturalWidth }));
    assert(avatar.width >= 39 && avatar.natural > 0, recipe + ' avatar not rendered at larger size ' + JSON.stringify(avatar));
    if (recipe === 'aesthetics') {
      const type = await sheet.locator('.main-media-comment-item').first().evaluate(el => ({ name: getComputedStyle(el.querySelector('.main-media-comment-head p')).fontSize, weight: getComputedStyle(el.querySelector('.main-media-comment-head p')).fontWeight, body: getComputedStyle(el.querySelector('.main-media-comment-text')).fontSize }));
      assert(parseFloat(type.name) > parseFloat(type.body) && Number(type.weight) >= 600, 'Generic phone selector still loses hierarchy ' + JSON.stringify(type));
    }
    const composer = sheet.locator('.main-comments-input-row textarea');
    await composer.focus();
    const initial = await composer.evaluate(el => ({ value: el.value, start: el.selectionStart, end: el.selectionEnd, font: getComputedStyle(el).fontSize, line: getComputedStyle(el).lineHeight, rect: el.getBoundingClientRect().toJSON() }));
    assert(initial.value === '' && initial.start === 0 && initial.end === 0 && parseFloat(initial.font) >= 16, 'Empty initial composer state changed');
    // Caret pixels are not exposed by DOM geometry: record, do not call this
    // a reproduction or certification of the reported pre-typing defect.
    await sheet.getByRole('button', { name: 'Edit', exact: true }).last().evaluate(el => el.click());
    const editor = sheet.locator('.rora-comment-editor'), body = sheet.locator('.main-mobile-sheet-body');
    await editor.waitFor();
    await editor.getByRole('textbox').fill('Unsuccessful edit remains a draft');
    await page.evaluate(() => { window.__fb3.patchMode = 'forbidden'; });
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await sheet.getByRole('alert').waitFor();
    assert(await editor.getByRole('textbox').inputValue() === 'Unsuccessful edit remains a draft', 'Refusal erased edit');
    assert(await page.evaluate(() => window.__fb3.rows.some(row => row.editedAt)) === false, 'Refusal fabricated edited metadata');
    // Explicit scrolling retires reveal work even when keyboard bounds later
    // change. Wait for real geometry to settle, not a product/test delay.
    await body.dispatchEvent('wheel', { deltaY: -30 });
    await body.evaluate(el => { el.scrollTop = 0; });
    await page.evaluate(() => { const shell = document.querySelector('.main-shell-root'); shell.dataset.mobileKeyboard = 'open'; shell.style.setProperty('--mobile-visible-height', '500px'); shell.style.setProperty('--mobile-keyboard-inset', '344px'); });
    await page.waitForFunction(() => document.querySelector('.main-comments-sheet')?.getAnimations().every(a => a.playState === 'finished'));
    assert(await body.evaluate(el => el.scrollTop) <= 1, 'Editor fought later user scrolling');
    await editor.getByRole('button', { name: 'Cancel', exact: true }).evaluate(el => el.click());
    // Collapse retains an active reply edit; expanding must restore its exact
    // local value. No mutation or reparenting is needed for that transition.
    const toggle = sheet.locator('.rora-replies-toggle').first();
    await toggle.evaluate(el => el.click());
    await sheet.locator('.main-comments-reply:visible').getByRole('button', { name: 'Edit', exact: true }).click();
    await editor.getByRole('textbox').fill('Preserved child edit');
    await toggle.evaluate(el => el.click());
    assert(await editor.isVisible() === false, 'Reply group did not collapse');
    await toggle.evaluate(el => el.click());
    assert(await editor.getByRole('textbox').inputValue() === 'Preserved child edit', 'Collapse discarded edit');
    await sheet.getByRole('button', { name: 'Close', exact: true }).click(); await sheet.waitFor({ state: 'detached' });
    await page.evaluate(() => { window.__fb3.patchMode = 'normal'; const shell = document.querySelector('.main-shell-root'); shell.dataset.mobileKeyboard = 'closed'; shell.style.setProperty('--mobile-visible-height', '844px'); shell.style.setProperty('--mobile-keyboard-inset', '0px'); });
    results.push({ recipe, avatar, initialComposer: initial, initialCaretPixels: 'unverified', refusalPreservesEdit: true, userScrollWins: true, collapsePreservesEdit: true });
  }
  return { results };
}
