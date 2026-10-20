async (page) => {
  const results = [];
  const check = (ok, label, value) => { if (!ok) throw Error(label + ': ' + JSON.stringify(value)); results.push({ label, value }); };
  await page.route('**/*', route => /^(?:http:\/\/127\.0\.0\.1:5194\/|data:|blob:)/.test(route.request().url()) ? route.continue() : route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  const url = 'http://127.0.0.1:5194/tests/fixtures/batch5-round2-labels.html';
  await page.goto(url);
  await page.locator('#hub').click();
  const actions = page.locator('.main-verse-engagement').first();
  await actions.waitFor();
  const names = await actions.locator('button').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
  check(JSON.stringify(names) === JSON.stringify(['Like Verse, \u2013 likes', '\u2013 comments, open Verse comments', 'Share Verse, \u2013 shares']), 'Delayed engagement labels use an en dash', names);
  check(await actions.locator('button').first().isDisabled(), 'Like remains disabled during the delayed read');
  await page.screenshot({ path: 'output/playwright/b5r2-c1-dash.png' });
  await page.evaluate(() => window.labelFixture.release('engagement'));
  await actions.getByRole('button', { name: 'Like Verse, 2 likes', exact: true }).waitFor();
  check(true, 'Resolved engagement replaces the dash with the count');

  await page.locator('#saved').click();
  await page.locator('.main-profile-saved-native-library [role="button"]').first().click();
  const opening = page.getByRole('dialog', { name: 'Shared post', exact: true }).getByRole('status');
  await opening.waitFor();
  check(await opening.textContent() === 'Opening post\u2026', 'Delayed Saved/DM centre shows the intended ellipsis', await opening.textContent());
  await page.screenshot({ path: 'output/playwright/b5r2-c1-opening.png' });
  await page.evaluate(() => window.labelFixture.release('packet'));
  await page.getByRole('dialog', { name: 'Shared post', exact: true }).locator('.main-recipe-card.is-reader').waitFor();
  check(await opening.count() === 0, 'Opening label disappears once the packet arrives');
  await page.getByRole('dialog', { name: 'Shared post', exact: true }).getByRole('button', { name: 'Close', exact: true }).click();

  for (const action of ['save', 'archive', 'remove']) {
    await page.goto(url);
    await page.getByRole('button', { name: 'Manage Fixture Reader profile post', exact: true }).click();
    if (action === 'save') await page.getByRole('button', { name: 'Save visibility', exact: true }).click();
    else {
      await page.getByRole('button', { name: action === 'archive' ? 'Archive post Hide it from Main for now.' : 'Remove from Main Unpublish this profile card.', exact: true }).click();
      await page.getByRole('button', { name: action === 'archive' ? 'Archive post' : 'Remove from Main', exact: true }).click();
    }
    const label = action === 'save' ? 'Saving\u2026' : 'Updating\u2026';
    const pending = page.getByRole('button', { name: label, exact: true });
    await pending.waitFor();
    check(await pending.isDisabled(), action + ' pending label uses an ellipsis and remains disabled', await pending.textContent());
    check(await page.evaluate(() => window.calls.filter(call => call.method === 'patch').length) === 0, action + ' fixture holds the write before completion');
    await page.screenshot({ path: 'output/playwright/b5r2-c1-' + action + '.png' });
    await page.evaluate(() => window.labelFixture.release('publication'));
    await pending.waitFor({ state: 'detached' });
    check(await page.evaluate(() => window.calls.filter(call => call.method === 'patch').length) === 1, action + ' release completes exactly one fixture write');
  }
  return { pass: true, assertions: results.length, results };
}
