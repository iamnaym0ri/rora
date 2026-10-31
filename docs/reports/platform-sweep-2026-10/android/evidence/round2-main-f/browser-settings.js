async page => {
  await page.goto('http://127.0.0.1:4195/tests/fixtures/platform-sweep-f.html?view=settings');
  await page.getByRole('button', { name: 'Account ›', exact: true }).waitFor();
  const out = [];
  const read = () => page.evaluate(() => {
    const body = document.querySelector('.main-settings-body');
    const wrap = document.querySelector('.main-settings-rail-wrap');
    const bounds = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { width: r.width, height: r.height }; };
    return { bodyTop: body.scrollTop, bodyHeight: body.clientHeight, bodyContent: body.scrollHeight,
      wrapTop: wrap.scrollTop, wrapHeight: wrap.clientHeight, wrapContent: wrap.scrollHeight, wrapOverflow: getComputedStyle(wrap).overflowY,
      back: bounds('.main-settings-back-btn'), logout: bounds('.main-settings-head-logout'),
      overflow: document.documentElement.scrollWidth > innerWidth };
  });
  for (const [width, height, scale] of [[390,844,1], [320,568,1], [390,844,2]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(scale => { document.documentElement.style.fontSize = `${scale * 16}px`; document.querySelector('.main-settings-body').scrollTop = 0; }, scale);
    const before = await read();
    await page.getByRole('button', { name: 'Account ›', exact: true }).hover();
    await page.mouse.wheel(0, 1500);
    await page.waitForTimeout(450);
    const after = await read();
    if (after.bodyTop <= 0 || after.wrapTop !== 0 || after.overflow) throw Error(`Settings scrolling failed: ${JSON.stringify(after)}`);
    if (after.back.width < 48 || after.back.height < 48 || after.logout.height < 48) throw Error('Settings targets too small');
    out.push({ width, height, scale, before, after });
  }
  // Restore normal font, then open the real deletion walk without submission.
  await page.evaluate(() => { document.documentElement.style.fontSize = '16px'; });
  await page.getByRole('button', { name: 'Account Lifecycle ›', exact: true }).click();
  console.log(await page.locator('body').ariaSnapshot());
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  await page.waitForTimeout(350);
  console.log(await page.locator('body').ariaSnapshot());
  const close = [];
  for (const scale of [1,2]) {
    await page.evaluate(scale => { document.documentElement.style.fontSize = `${scale * 16}px`; }, scale);
    await page.waitForTimeout(100);
    const geometry = await page.locator('.main-settings-lifecycle-close').evaluate(button => {
      const b = button.getBoundingClientRect(), icon = button.querySelector('svg').getBoundingClientRect();
      return { button: { width: b.width, height: b.height }, icon: { width: icon.width, height: icon.height }, padding: getComputedStyle(button).padding };
    });
    if (geometry.icon.width !== 17 || geometry.icon.height !== 17 || geometry.button.width < 48) throw Error('Lifecycle close collapsed');
    close.push({ scale, ...geometry });
  }
  await page.screenshot({ path: 'docs/reports/platform-sweep-2026-10/android/evidence/round2-main-f/lifecycle-large.png' });
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  if (await page.getByRole('dialog').count()) throw Error('Lifecycle close failed');
  const mutations = await page.evaluate(() => window.fixtureCalls.filter(c => c.method !== 'GET'));
  if (mutations.length) throw Error('Unexpected settings write');
  return { settings: out, lifecycle: close, mutations };
}
