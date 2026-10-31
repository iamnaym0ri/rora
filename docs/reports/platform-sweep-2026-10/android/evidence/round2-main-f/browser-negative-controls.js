async page => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4195/tests/fixtures/platform-sweep-f.html?view=settings');
  await page.getByRole('button', { name: 'Account ›', exact: true }).waitFor();
  // Reapply the old containment to the current component, without editing code.
  await page.evaluate(() => {
    document.querySelector('.main-settings-body').scrollTop = 0;
    document.querySelector('.main-settings-rail-wrap').style.cssText = 'overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain';
    document.querySelector('.main-settings-rail').style.cssText = 'overflow:hidden;overscroll-behavior:contain';
  });
  await page.getByRole('button', { name: 'Account ›', exact: true }).hover();
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(450);
  const oldScroll = await page.locator('.main-settings-body').evaluate(node => node.scrollTop);
  if (oldScroll !== 0) throw Error('Old scroll failure not reproduced');
  await page.evaluate(() => {
    document.querySelector('.main-settings-rail-wrap').removeAttribute('style');
    document.querySelector('.main-settings-rail').removeAttribute('style');
  });
  await page.mouse.wheel(0, 1500);
  await page.waitForTimeout(450);
  const fixedScroll = await page.locator('.main-settings-body').evaluate(node => node.scrollTop);
  if (fixedScroll <= 0) throw Error('Fixed scroll did not recover');
  await page.getByRole('button', { name: 'Account Lifecycle ›', exact: true }).click();
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await page.waitForTimeout(350);
  const oldIcon = await page.locator('.main-settings-lifecycle-close').evaluate(button => {
    button.style.cssText = 'width:34px;min-width:0;height:34px;flex:0 1 auto;padding:.6em 1.2em';
    const svg = button.querySelector('svg'); svg.style.flexShrink = '1';
    const result = { width: svg.getBoundingClientRect().width, height: svg.getBoundingClientRect().height };
    button.removeAttribute('style'); svg.removeAttribute('style'); return result;
  });
  if (oldIcon.width > 1) throw Error('Old close collapse not reproduced');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.goto('about:blank');
  await page.goto('http://127.0.0.1:4195/tests/fixtures/platform-sweep-f.html');
  await page.getByRole('button', { name: 'Open global Block' }).click();
  await page.waitForTimeout(400);
  const unstyled = await page.locator('.rora-mod-phone-layer').evaluate(layer => {
    layer.classList.remove('rora-mod-phone-layer');
    const r = layer.querySelector('[role=dialog]').getBoundingClientRect();
    const result = { position: getComputedStyle(layer).position, top: r.top, bottom: r.bottom, viewport: innerHeight };
    layer.classList.add('rora-mod-phone-layer'); return result;
  });
  if (unstyled.position !== 'static' || unstyled.top < unstyled.viewport) throw Error('Missing scope failure not reproduced');
  await page.keyboard.press('Escape');
  await page.locator('.rora-mod-phone-layer').waitFor({ state: 'detached' });
  return { proof: 'CSS fault injection only, not an old-source build', settings: { oldScroll, fixedScroll }, lifecycle: { oldIcon }, blockWithoutScopedStyle: unstyled };
}
