async page => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.goto('http://127.0.0.1:4196/output/playwright/main-batch4-look/index.html?baseline');
  const row = page.locator('.main-look-into-row').first();
  await row.locator('.main-look-into-row-title').click();
  await page.waitForFunction(() => document.querySelector('.main-look-into-row')?.getAttribute('aria-expanded') === 'true');
  await row.locator('.main-look-into-row-title').click();
  await page.waitForTimeout(400); // bounded observation beyond the 300ms close animation
  const afterSecondTap = await row.getAttribute('aria-expanded');
  const result = { baseline: '17ac23a817a7279118bb66363dc8699edec0b694', afterSecondTap, bugReproduced: afterSecondTap === 'true' };
  if (!result.bugReproduced) throw Error('Expected pre-change reopen not reproduced');
  return result;
}
