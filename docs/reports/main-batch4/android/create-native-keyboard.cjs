async page => {
  const assert = (value, message) => { if (!value) throw Error(message); };
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.setViewportSize({ width: 414, height: 896 });
  await page.goto('http://127.0.0.1:4194/output/playwright/main-batch4-create/index.html?native=android');
  await page.locator('#open-create').click();
  await page.waitForFunction(() => document.querySelector('.vg-body'));
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('rora:keyboard', { detail: { cover: 388 } })));
  await page.waitForFunction(() => document.querySelector('.vg-panel').getBoundingClientRect().height === 508);
  const description = page.locator('.vg-descriptionField textarea');
  await description.focus();
  await page.waitForFunction(() => {
    const body = document.querySelector('.vg-body').getBoundingClientRect(), field = document.querySelector('.vg-descriptionField textarea').getBoundingClientRect();
    return field.top >= body.top && field.bottom <= body.bottom;
  });
  await description.fill('local only\nsecond line');
  await description.evaluate(node => node.setSelectionRange(2, 5));
  const open = await page.evaluate(() => ({ keyboard: document.querySelector('.vg-root').hasAttribute('data-keyboard-open'), height: document.querySelector('.vg-panel').getBoundingClientRect().height, extraPadding: document.querySelector('.vg-body').style.paddingBottom, rootScroll: document.scrollingElement.scrollTop, selection: [document.activeElement.selectionStart, document.activeElement.selectionEnd] }));
  assert(open.keyboard && open.height === 508 && !open.extraPadding && !open.rootScroll, 'native cover without competing generic reveal');
  assert(open.selection[0] === 2 && open.selection[1] === 5, 'selection retained');
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('rora:keyboard', { detail: { cover: 0 } })));
  await page.waitForFunction(() => !document.querySelector('.vg-root').hasAttribute('data-keyboard-open'));
  await description.fill('');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.vg-root') && !document.querySelector('[inert]'));
  assert(await page.evaluate(() => window.__create.requests.every(r => r.method === 'get')), 'no mutation');
  return { simulatedAndroidBridgeOnly: true, open, keyboardDismissAndCloseCleanup: true };
}
