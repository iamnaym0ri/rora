async page => {
  const checks = [];
  for (const width of [412, 1280]) {
    await page.goto('http://127.0.0.1:41607/tests/fixtures/platform-sweep-native-retry.html');
    await page.waitForFunction(() => Boolean(window.fixtureState));
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 }); await page.reload();
    const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await click(page.getByRole('button', { name: /^F Fixture DM Fixture peer/ }));
    if (width === 412) await click(page.getByRole('option', { name: 'Fixture peer', exact: true }));
    for (const size of ['16px', '32px']) {
      await page.evaluate(size => { document.documentElement.style.fontSize = size; }, size);
      const row = page.locator('[data-message-id="33333333-3333-4333-8333-333333333333"]');
      for (const name of ['Retry', 'Remove']) {
        const box = await row.getByRole('button', { name, exact: true }).boundingBox();
        if (!box || box.width < 48 || box.height < 48 || box.x < 0 || box.x + box.width > width) throw Error(`${width}/${size}/${name}: target clipped or small`);
        checks.push(`${width}/${size}/${name}: at least 48px and inside viewport`);
      }
      if (await row.locator('img,video').count()) throw Error('failed media exposed');
      checks.push(`${width}/${size}: failed media hidden`);
      await page.screenshot({ path: `output/playwright/native-retry-target-${width}-${size}.png` });
    }
  }
  await page.evaluate(result => { window.targetResult = result; }, { assertions: checks.length, checks });
}
