async page => {
  const assert = (condition, message) => { if (!condition) throw Error(message); };
  const inspect = () => page.evaluate(() => {
    const rect = selector => document.querySelector(selector)?.getBoundingClientRect().toJSON();
    return { sheet: rect('.main-mobile-sheet'), field: rect('textarea, input'), background: rect('[data-testid=background]'),
      docScroll: document.scrollingElement.scrollTop, pinned: document.querySelectorAll('[data-keyboard-toolbar]').length,
      translate: document.querySelector('.main-mobile-sheet')?.style.translate };
  });
  const cases = [];
  for (const mode of ['main', 'reader', 'showcase', 'gif', 'hub']) {
    await page.goto(`http://127.0.0.1:5187/tests/fixtures/sweep225-keyboard.html?surface=${mode}`);
    await page.getByRole('button', { name: 'Open fixture', exact: true }).click();
    await page.locator('.main-mobile-sheet').waitFor();
    await page.waitForFunction(() => document.querySelector('.main-mobile-sheet').getAnimations().every(a => a.playState === 'finished'));
    if (['gif', 'hub'].includes(mode)) await page.getByRole('button', { name: 'trending rectangle 0', exact: true }).waitFor();
    const before = await inspect();
    const field = page.getByRole('textbox', { name: ['gif', 'hub'].includes(mode) ? 'Search GIFs' : 'Comment', exact: true });
    await field.focus();
    await page.evaluate(() => window.fixtureKeyboard(512));
    await page.waitForFunction(() => Math.abs(document.querySelector('.main-mobile-sheet').getBoundingClientRect().bottom - 512) < 1);
    const keyboard = await inspect();
    assert(Math.abs(keyboard.sheet.height - before.sheet.height) < 1, `${mode}: resting height preserved`);
    assert(keyboard.sheet.top >= 0 && keyboard.field.bottom <= 512 && keyboard.field.top >= keyboard.sheet.top, `${mode}: field inside lifted sheet`);
    assert(keyboard.background.top === before.background.top && keyboard.background.height === before.background.height && keyboard.docScroll === 0, `${mode}: background unchanged`);
    assert(keyboard.pinned === 0, `${mode}: no detached toolbar`);
    const scroll = await page.locator(['gif', 'hub'].includes(mode) ? '.main-gif-grid' : '.main-mobile-sheet-body').evaluate(el => {
      el.scrollTop = 200; return { top: el.scrollTop, height: el.clientHeight, total: el.scrollHeight };
    });
    assert(scroll.top > 0, `${mode}: contents scroll`);
    if (['gif', 'hub'].includes(mode)) {
      await field.fill('slow');
      await page.waitForFunction(() => window.fixturePending.length === 1);
      await field.fill('shapes');
      await page.getByRole('button', { name: 'shapes rectangle 0', exact: true }).waitFor();
      await page.evaluate(() => window.fixturePending.splice(0).forEach(resolve => resolve()));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert(await page.getByRole('button', { name: 'slow rectangle 0', exact: true }).count() === 0, `${mode}: late search ignored`);
      assert(await page.getByRole('button', { name: 'shapes rectangle 0', exact: true }).count() === 1, `${mode}: latest search retained`);
      await page.screenshot({ path: `../output/playwright/sweep225-keyboard-${mode}.png` });
    }
    await page.evaluate(() => window.fixtureKeyboard(492, 20));
    const offset = await inspect();
    assert(Math.abs(offset.sheet.bottom - 512) < 1, `${mode}: visual offset has no double subtraction`);
    await page.evaluate(() => window.fixtureKeyboard(832));
    await page.waitForFunction(() => !document.querySelector('.main-mobile-sheet').classList.contains('is-keyboard-anchored'));
    const restored = await inspect();
    assert(Math.abs(restored.sheet.height - before.sheet.height) < 1 && Math.abs(restored.sheet.bottom - before.sheet.bottom) < 1, `${mode}: close restores sheet`);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('.main-mobile-sheet'));
    const cleanup = await page.evaluate(() => ({ inert: document.querySelectorAll('[inert]').length, overflow: document.body.style.overflow, translate: document.querySelectorAll('.is-keyboard-anchored').length }));
    assert(cleanup.inert === 0 && cleanup.translate === 0, `${mode}: dismissal cleans isolation and geometry`);
    cases.push({ mode, before, keyboard, scroll, restored, cleanup });
  }
  return { evidence: 'isolated Chromium with synthetic visual viewport; not physical keyboard certification', cases };
}
