async page => {
  const output = 'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-installed-evidence';
  const results = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  const snap = async name => { await page.screenshot({ path: `${output}/${name}.png` }); results.push({ name, proof: await page.evaluate(() => ({ requests: window.__CP05_FIXTURE__?.requests, operations: window.__CP05_FIXTURE__?.operations(), overflow: document.documentElement.scrollWidth > innerWidth })) }); };
  const visit = params => page.goto(`http://127.0.0.1:4197/?reset=1&${params}`);
  const check = () => page.getByRole('button', { name: 'Check saved resource', exact: true }).click();
  for (const variant of ['unknown-create', 'missing-create', 'removed-create']) {
    await visit(`variant=${variant}&recipe=hub`);
    await page.getByRole('button', { name: 'Text', exact: true }).click();
    await page.getByLabel('Title', { exact: true }).fill('Recovery note');
    await page.getByLabel('Body', { exact: true }).fill('Exact submitted text.');
    await page.getByRole('button', { name: 'Create resource', exact: true }).click();
    await check();
    if (variant === 'missing-create') await page.getByRole('button', { name: 'Retry same addition', exact: true }).click();
    await page.getByText(variant === 'removed-create' ? 'This addition was saved, then removed from the library. Nothing was resent.' : variant === 'unknown-create' ? 'The saved addition is confirmed.' : 'Saved in the library.', { exact: true }).first().waitFor();
    const proof = await page.evaluate(() => window.__CP05_FIXTURE__.requests);
    const writes = proof.filter(r => r.method === 'post');
    if (writes.length !== (variant === 'missing-create' ? 2 : 1)) throw new Error('create resend count');
    if (writes.length === 2 && (writes[0].operationId !== writes[1].operationId || JSON.stringify(writes[0].body) !== JSON.stringify(writes[1].body))) throw new Error('retry changed identity or body');
    await snap(variant);
  }
  for (const action of ['delete', 'archive', 'restore']) {
    await visit(`variant=unknown-${action}&recipe=showcase`);
    if (action === 'restore') await page.getByRole('combobox', { name: 'Resource status' }).selectOption('archived');
    await page.getByRole('button', { name: action === 'restore' ? /^Field guide 4 / : /^Field guide 1 / }).click();
    await page.locator(`[data-role=resource-${action}]`).click();
    if (action !== 'restore') await page.getByRole('alertdialog').getByRole('button', { name: /^(Confirm|Yes, do it)$/ }).click();
    await check();
    await page.getByText(action === 'delete' ? 'Removal from the library is confirmed. File cleanup could not be confirmed.' : 'The saved resource matches your change.', { exact: true }).first().waitFor();
    await snap(`settled-${action}`);
  }
  await visit('variant=missing-create');
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill('Keep this upload draft');
  await page.locator('input[type=file]').setInputFiles({ name: 'fixture.txt', mimeType: 'text/plain', buffer: Buffer.from('fixture only') });
  await page.getByRole('button', { name: 'Upload resource', exact: true }).click();
  await page.getByRole('button', { name: 'Check saved resource', exact: true }).waitFor();
  await page.goto('http://127.0.0.1:4197/?variant=missing-create');
  await check();
  await page.getByRole('button', { name: 'Keep text as a draft', exact: true }).click();
  await page.getByRole('button', { name: 'Continue saved resource draft', exact: true }).click();
  if (await page.getByLabel('Title', { exact: true }).inputValue() !== 'Keep this upload draft') throw new Error('upload draft text lost');
  if (await page.evaluate(() => window.__CP05_FIXTURE__.requests.some(r => r.method === 'post'))) throw new Error('missing bytes resent');
  await snap('upload-missing-bytes-draft');
  await visit('page=lifecycle&variant=unknown-verse-restore');
  await page.getByRole('button', { name: /^Danger zone/ }).click();
  await page.getByRole('button', { name: /^Fixture community Archived/ }).click();
  await page.getByRole('button', { name: 'Check saved status', exact: true }).click();
  await page.getByRole('button', { name: 'Retry same change', exact: true }).click();
  await page.getByText('Restore confirmed. This Verse is active.', { exact: true }).waitFor(); await snap('verse-restore-retry');
  await visit('page=member&tier=member&variant=unknown-leave');
  await page.getByRole('button', { name: 'Leave this Verse', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: /^(Confirm|Yes, do it|Leave Verse)$/ }).click();
  await page.getByRole('button', { name: 'Retry leaving', exact: true }).click();
  await page.getByText('You have already left this Verse.', { exact: true }).waitFor(); await snap('leave-retry');
  await visit('page=appearance&variant=unknown-visual&recipe=showcase');
  await page.getByRole('button', { name: /^Verse search image/ }).click();
  await page.locator('input[type=file]').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64') });
  await page.getByRole('button', { name: /Apply/ }).click();
  await page.getByRole('button', { name: 'Check image update', exact: true }).filter({ visible: true }).first().click();
  await page.getByText(/Current image status: Checking image/).waitFor(); await snap('visual-upload-settled');
  if (errors.length) throw new Error(JSON.stringify(errors));
  if (results.some(r => r.proof.overflow)) throw new Error('horizontal overflow');
  return { results, errors };
}
