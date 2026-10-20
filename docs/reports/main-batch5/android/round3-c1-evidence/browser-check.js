// playwright-cli run-code --filename <this file>; isolated fixture, no live API.
async page => {
  const results = [], blocked = [];
  const check = (ok, label, value) => results.push({ pass: !!ok, label, value });
  const base = 'http://127.0.0.1:5799/tests/fixtures/batch5-round3-cards.html';
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    blocked.push(url.origin);
    return route.abort();
  });
  const names = ['Aesthetic', 'Tech', 'Anime', 'Car'];
  const families = ['Playwrite IS', 'IBM Plex Mono', 'Sora', 'Sora'];
  const measure = async (node, label, index) => {
    await node.waitFor();
    const value = await node.evaluate(e => ({
      text: e.textContent, family: getComputedStyle(e).fontFamily,
      inline: e.style.fontFamily,
      nativeAesthetic: getComputedStyle(document.documentElement).getPropertyValue('--rora-aesthetic-identity-font').trim(),
    }));
    const leading = value.family.split(',')[0].replaceAll('"', '').trim();
    check(leading === families[index], label + ' native family', value);
    check(value.text === names[index] && !value.text.includes('✨'), label + ' display name without sparkles', value.text);
    if (index === 0) {
      // CSSOM removes optional quotes around single-word family names.
      const canonical = family => family.split(',').map(name => name.replaceAll('"', '').trim()).join(',');
      check(canonical(value.family) === canonical(value.nativeAesthetic), label + ' exact shared native token', value);
      check(value.inline === '', label + ' null compiled font uses class fallback', value.inline);
    }
  };
  for (const width of [390, 834, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(base + '?predefined=1');
    await page.locator('.main-verse-engagement').first().waitFor();
    await page.evaluate(async () => {
      await Promise.all(['Playwrite IS', 'IBM Plex Mono', 'Sora'].map(name => document.fonts.load(`16px "${name}"`)));
      await document.fonts.ready;
    });
    check(await page.evaluate(() => ['Playwrite IS', 'IBM Plex Mono', 'Sora'].every(name =>
      [...document.fonts].some(face => face.family.replaceAll('"', '').replaceAll("'", '') === name && face.status === 'loaded'))),
    'bundled fonts loaded ' + width);
    if (width < 600) {
      for (let index = 0; index < names.length; index++) {
        const card = page.locator(`article.main-verses-mobile-card[data-verse-id="${index + 1}"]`);
        await measure(card.locator('.main-verses-mobile-card-copy strong'), `Joined card ${names[index]} ${width}`, index);
        await card.getByRole('button', { name: `Open details for ${names[index]}`, exact: true }).click();
        await measure(page.locator('#main-verses-mobile-detail-title [class*="verse-font-"]'), `Detail ${names[index]}`, index);
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
        await card.getByRole('button', { name: /comments, open Verse comments/ }).click();
        await measure(page.locator('#main-comments-title .main-feed-verse-name'), `Comments ${names[index]}`, index);
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
      }
      await page.getByRole('tab', { name: 'Library', exact: true }).click();
    } else {
      await page.evaluate(() => window.fixtureBrowse(true));
    }
    for (let index = 0; index < names.length; index++) {
      const title = page.locator(width < 600
        ? '.main-verses-mobile-card-copy strong'
        : '.main-verse-library-card [class*="verse-font-"]').filter({ hasText: new RegExp(`^${names[index]}$`) }).first();
      await measure(title, `Library card ${names[index]} ${width}`, index);
    }
    check(await page.evaluate(() => window.calls.every(call => call.method === 'get')), 'no fixture writes ' + width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  const custom = page.locator('.main-verses-mobile-card').filter({ hasText: 'My Library' }).locator('strong');
  await custom.waitFor();
  check(await custom.evaluate(e => getComputedStyle(e).fontFamily) === 'Georgia', 'compiled custom font still overrides fallback');
  return { pass: results.every(row => row.pass), assertions: results.length, results, blockedExternalOrigins: [...new Set(blocked)] };
}
