async page => {
  const results = [], base = 'http://127.0.0.1:4195/tests/fixtures/platform-sweep-showcase.html';
  const check = (ok, name) => { if (!ok) throw Error(name); results.push(name); };
  const draft = () => page.evaluate(() => window.fixtureDraft());
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const snap = () => page.locator('body').ariaSnapshot();
  const open = async mode => {
    await page.evaluate(() => localStorage.removeItem('rora.recovery.v1'));
    await page.goto(`${base}?case=${mode}`);
    await page.getByRole('heading', { name: 'Hang a new work' }).waitFor();
    await snap();
  };
  const pick = async () => page.locator('#sw-compose-file').setInputFiles({ name: 'shapes.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64') });
  const discard = () => page.getByRole('button', { name: 'Discard draft', exact: true });
  const publish = () => page.getByRole('button', { name: 'Publish work', exact: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await open('fresh');
  await page.getByRole('textbox', { name: 'Title required' }).fill('[sweep-test] Keep this draft');
  await page.getByRole('button', { name: 'Close editor and keep draft' }).click();
  await snap(); await page.getByRole('button', { name: 'Fixture reopen editor' }).click();
  check((await draft()).draft.title === '[sweep-test] Keep this draft', 'close/reopen keeps text');
  await snap(); await discard().click(); await page.getByRole('dialog', { name: 'Discard draft?' }).waitFor();
  check(await page.getByRole('button', { name: 'Keep draft', exact: true }).evaluate(n => n === document.activeElement), 'confirmation focuses Keep draft');
  await page.evaluate(() => window.fixtureNativeBack());
  check(await page.getByRole('dialog').count() === 0 && Boolean(await draft()), 'Back dismisses confirmation and keeps draft');
  await snap(); await discard().click(); await snap();
  await page.screenshot({ path: '../output/playwright/sweep717-confirm.png' });
  await page.getByRole('button', { name: 'Discard draft permanently' }).click();
  await page.getByText('Fixture wall', { exact: true }).waitFor();
  check(await draft() === null && (await calls()).length === 0, 'text-only discard acknowledges local removal without network');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.some(r => r.key === 'unrelated' && r.value.text === 'preserve')), 'unrelated row preserved');

  await open('legacy');
  check(await discard().isDisabled() && await publish().isDisabled() && await page.locator('#sw-compose-file').isDisabled(), 'legacy unknown prevents discard replacement and publish');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.find(r => r.key.endsWith(':new')).type === 'mutation'), 'legacy row retained beyond draft TTL');
  await page.getByRole('button', { name: 'Check image', exact: true }).click();
  check((await calls()).length === 0 && (await draft()).uploadId === 'fixture-upload', 'legacy check is read-only and keeps upload id');
  await page.setViewportSize({ width: 320, height: 740 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pending controls fit 320px');
  await page.screenshot({ path: '../output/playwright/sweep717-legacy.png' });
  await page.setViewportSize({ width: 390, height: 844 });

  await open('uploadLost');
  await page.getByRole('textbox', { name: 'Title required' }).fill('[sweep-test] Unknown upload');
  await pick(); await publish().click();
  await page.getByText('Mocked lost upload response', { exact: true }).waitFor();
  const upload = (await calls())[0];
  check((await calls()).length === 1 && upload.action === 'upload', 'lost upload never creates a work');
  check((await draft()).uploadAttempt.idempotencyKey === upload.id && await discard().isDisabled(), 'lost upload durable intent locks discard');
  await page.getByRole('button', { name: 'Close editor and keep draft' }).click(); await page.reload(); await snap();
  await page.getByRole('button', { name: 'Check image', exact: true }).click();
  check((await calls()).length === 0 && (await draft()).uploadId === upload.id, 'reload/check does not upload again');

  await open('discardLost'); await discard().click(); await snap();
  await page.getByRole('button', { name: 'Discard draft permanently' }).click();
  await page.getByText('Mocked lost discard response', { exact: true }).waitFor();
  check((await calls()).length === 1 && (await draft()).discardAttempt.state === 'pending', 'lost discard retains receipt and intent');
  await page.reload(); await snap(); await page.getByRole('button', { name: 'Check image', exact: true }).click();
  check(await discard().isDisabled() && (await calls()).length === 0, 'reload never repeats ambiguous DELETE');

  await open('staged'); await discard().click(); await snap();
  await page.getByRole('button', { name: 'Discard draft permanently' }).click();
  await page.getByText('Fixture wall', { exact: true }).waitFor();
  check(await draft() === null && (await calls()).length === 1 && (await calls())[0].action === 'discard', 'staged draft discards exactly acknowledged resource');

  await open('late');
  await page.getByRole('textbox', { name: 'Title required' }).fill('[sweep-test] Before response');
  await pick(); await publish().click();
  await page.waitForFunction(() => window.fixtureCalls.length === 1);
  await snap(); await page.getByRole('button', { name: 'Fixture leave editor' }).click();
  await snap(); await page.getByRole('button', { name: 'Fixture reopen editor' }).click();
  await page.getByRole('textbox', { name: 'Title required' }).fill('[sweep-test] Newer text');
  await page.evaluate(() => window.fixtureReleaseUpload());
  await page.waitForFunction(() => Boolean(window.fixtureDraft().stagedMedia));
  await snap(); await page.getByRole('button', { name: 'Check image', exact: true }).click();
  check((await draft()).draft.title === '[sweep-test] Newer text' && (await calls()).length === 1, 'late response retains newer text and never publishes after leaving');
  check(await publish().isEnabled(), 'recovered image enables explicit publish');
  await publish().click(); await page.getByRole('button', { name: 'Check saved work' }).waitFor();
  check((await calls()).filter(c => c.action === 'upload').length === 1 && (await calls()).filter(c => c.action === 'create').length === 1, 'explicit publish reuses recovered resource');
  check(await discard().isDisabled(), 'unknown work save cannot be discarded');
  await page.screenshot({ path: '../output/playwright/sweep717-save-pending.png' });

  await open('staged'); await pick();
  check((await calls()).length === 1 && (await calls())[0].action === 'discard' && (await draft()).uploadState === 'selected', 'replacement awaits staged image discard');
  await publish().click(); await page.getByRole('button', { name: 'Check saved work' }).waitFor();
  check((await calls()).map(c => c.action).join(',') === 'discard,upload,create', 'replacement sends new bytes only after cleanup acknowledgement');
  await open('replaceLate'); await pick();
  await page.waitForFunction(() => window.fixtureCalls.length === 1);
  await snap(); await page.getByRole('button', { name: 'Fixture leave editor' }).click();
  await snap(); await page.getByRole('button', { name: 'Fixture reopen editor' }).click();
  check(await page.getByRole('textbox', { name: 'Title required' }).isDisabled(), 'reopened editor locks during replacement discard');
  await page.evaluate(() => window.fixtureReleaseUpload());
  await page.waitForFunction(() => window.fixtureDraft().uploadState === 'selected');
  await snap(); await page.getByRole('button', { name: 'Check image', exact: true }).click();
  check(await page.locator('#sw-compose-file').isEnabled() && await discard().isEnabled() && (await calls()).length === 1, 'late replacement receipt restores editor without another mutation');
  return { passed: results.length, results, mode: 'isolated Chromium at 390px and 320px; no real API' };
}
