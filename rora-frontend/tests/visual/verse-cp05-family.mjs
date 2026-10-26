async page => {
  const out = 'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-family-evidence';
  const results = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const snap = async name => {
    await page.screenshot({ path: `${out}/${name}.png` });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (overflow) throw new Error(`${name}: page overflow`);
    results.push(name);
  };
  await page.goto('http://127.0.0.1:4197/?reset=1&before=1');
  await page.getByRole('button', { name: /^Field guide 1 / }).click();
  await page.locator('[data-role=resource-detail]').waitFor();
  await snap('before-stacked-detail');
  await page.goto('http://127.0.0.1:4197/?reset=1');
  await page.getByRole('heading', { name: 'Resources', exact: true }).waitFor();
  await snap('reader-list');
  await page.getByRole('button', { name: 'Load more', exact: true }).click();
  await page.getByRole('button', { name: /^Beyond fifty / }).waitFor();
  await page.getByRole('textbox', { name: 'Search resources' }).fill('buried');
  await page.getByRole('button', { name: /^Field guide 62 / }).waitFor();
  if (await page.locator('[data-role=resource-row]').count() !== 1) throw new Error('server search did not narrow');
  await page.getByRole('button', { name: /^Field guide 62 / }).click();
  await page.getByRole('button', { name: 'Edit resource', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Revised reference');
  await snap('reader-edit');
  await page.getByRole('button', { name: 'Save resource', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Resource saved.' }).waitFor();
  await page.locator('.cp-task-heading').getByRole('button', { name: 'Back' }).click();
  if (await page.getByText('Keep editing?', { exact: true }).isVisible()) throw new Error('confirmed save stayed dirty');
  await page.getByRole('textbox', { name: 'Search resources' }).fill('');
  await page.getByRole('combobox', { name: 'Resource status' }).selectOption('archived');
  await page.getByRole('button', { name: /^Field guide 4 / }).click();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Restored to the library and its placements.' }).waitFor();
  await snap('reader-restored');
  for (const recipe of ['hub','showcase']) {
    await page.goto(`http://127.0.0.1:4197/?reset=1&recipe=${recipe}&variant=long`);
    await page.locator('[data-role=resource-row]').first().click();
    await page.getByRole('button', { name: 'Edit resource', exact: true }).waitFor();
    await snap(`${recipe}-detail`);
  }
  await page.goto('http://127.0.0.1:4197/?reset=1&page=appearance&recipe=showcase');
  await page.getByRole('button', { name: /^Hero image/ }).click();
  await page.getByRole('slider', { name: 'Horizontal position' }).fill('30');
  await page.getByRole('button', { name: 'Save position', exact: true }).click();
  await page.getByText('Image position saved.', { exact: true }).waitFor();
  await snap('showcase-position');
  await page.locator('.cp-task-heading').getByRole('button', { name: 'Back' }).click();
  await page.getByRole('heading', { name: 'Appearance', exact: true }).waitFor();
  await page.goto('http://127.0.0.1:4197/?reset=1&page=appearance&variant=refused&recipe=hub&scale=200');
  await page.getByRole('heading', { name: 'Appearance', exact: true }).waitFor();
  await snap('hub-refused-200');
  await page.goto('http://127.0.0.1:4197/?reset=1&page=lifecycle');
  await page.getByRole('button', { name: /^Danger zone/ }).click();
  await page.getByRole('button', { name: 'Archive Fixture community', exact: true }).click();
  await page.getByRole('alertdialog').waitFor();
  await snap('archive-confirmation');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archive Verse', exact: true }).click();
  await page.getByRole('button', { name: /^Fixture community Archived/ }).waitFor();
  await snap('archived-restore');
  await page.getByRole('button', { name: /^Fixture community Archived/ }).click();
  await page.getByText('Fixture community is restored.', { exact: true }).waitFor();
  await snap('restored-verse');
  for (const variant of ['pending','denied','unavailable','empty']) {
    await page.goto(`http://127.0.0.1:4197/?reset=1&variant=${variant}`);
    await page.getByRole('heading', { name: 'Resources', exact: true }).waitFor();
    await page.waitForTimeout(150);
    await snap(`resources-${variant}`);
  }
  if(errors.length) throw new Error(errors.join('\n'));
  return { results, errors };
}
