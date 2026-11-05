async page => {
  await page.goto('http://127.0.0.1:5254/tests/fixtures/focus-parity.html');
  await page.goto('http://127.0.0.1:5254/verse/fixture-grunge/feed');
  await page.getByRole('button', { name: 'Open fixture post' }).click();
  await page.getByRole('button', { name: 'Remove post' }).waitFor();
  const before = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Remove post'));
    const r = b.getBoundingClientRect();
    return {
      panels: [...document.querySelectorAll('.v-postFocus-grid > *')].map(x => ({ name: x.className, rect: x.getBoundingClientRect().toJSON() })),
      canBack: window.focusFixture.goesBack(),
      remove: { rect: r.toJSON(), hit: b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) },
    };
  });
  await page.evaluate(() => window.focusFixture.back());
  before.backClosed = await page.locator('.v-postFocus').count() === 0;
  await page.goto('http://127.0.0.1:5254/verse/fixture-grunge/feed?focusPostId=9001');
  await page.waitForTimeout(1200);
  before.cold = { url: page.url(), focus: await page.locator('.v-postFocus').count(), state: await page.evaluate(() => window.focusFixture.location.state) };
  return before;
}
