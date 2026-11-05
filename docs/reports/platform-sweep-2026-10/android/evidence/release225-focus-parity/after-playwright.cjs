async page => {
  await page.goto('http://127.0.0.1:5253/tests/fixtures/focus-parity.html');
  await page.goto('http://127.0.0.1:5253/verse/fixture-grunge/feed?focusPostId=9001');
  const remove = page.getByRole('button', { name: 'Remove post', exact: true });
  await remove.waitFor();
  await page.addStyleTag({ content: 'html {font-size:32px !important}' });
  await remove.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/playwright/focus225/after390-large.png' });
  return page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('Remove post'));
    const r = b.getBoundingClientRect();
    return { panels: [...document.querySelectorAll('.v-postFocus-grid > *')].map(x => ({ name: x.className, rect: x.getBoundingClientRect().toJSON() })),
      canBack: window.focusFixture.goesBack(), remove: { rect: r.toJSON(), hit: b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) } };
  });
}
