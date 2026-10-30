async page => {
  const origin = 'http://127.0.0.1:4230', base = origin + '/tests/fixtures/platform-sweep-showcase.html';
  const results = []; let external = 0, realApi = 0;
  const check = (ok, label) => { if (!ok) throw Error(label); results.push(label); };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const snap = () => page.locator('body').ariaSnapshot();
  const draft = () => page.evaluate(() => window.fixtureDraft());
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const discard = () => page.getByRole('button', { name: 'Discard draft', exact: true });
  const publish = () => page.getByRole('button', { name: 'Publish work', exact: true });
  const open = async mode => {
    await page.evaluate(() => localStorage.removeItem('rora.recovery.v1'));
    await page.goto(base + '?case=' + mode);
    await page.getByRole('heading', { name: 'Hang a new work' }).waitFor(); await snap();
  };
  const checkImage = async message => {
    await snap(); await page.getByRole('button', { name: 'Check image', exact: true }).click();
    await page.getByText(message, { exact: true }).waitFor();
    await page.waitForFunction(() => !document.querySelector('[aria-label="Close editor and keep draft"]')?.disabled);
  };
  const removeDraft = async () => {
    await snap(); await discard().click();
    await page.getByRole('dialog', { name: 'Discard draft?' }).waitFor(); await snap();
    await page.getByRole('button', { name: 'Discard draft permanently' }).click();
    await page.getByText('Fixture wall', { exact: true }).waitFor();
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await open('statusAbsent');
  check(await discard().isDisabled() && await publish().isDisabled(), 'legacy starts protected');
  await checkImage('No uploaded image remains. You can discard this draft or choose another image.');
  check(await discard().isEnabled() && await publish().isDisabled(), 'absence unlocks explicit discard, not publish');
  check((await calls()).length === 1 && (await calls())[0].url === '/verses/999/showcase/media/uploads/fixture-upload' && (await calls())[0].localOutcome === true, 'actual runtime makes exact opted-in GET');
  check((await draft()).uploadId === 'fixture-upload', 'status never rotates original identity');
  await page.screenshot({ path: '../output/playwright/sweep717-status-absent.png' });
  await removeDraft();
  check(await draft() === null && (await calls()).every(c => c.action === 'status'), 'confirmed absent clears locally only after confirmation');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.some(r => r.key === 'unrelated')), 'other draft survives');

  await open('statusStaged');
  await checkImage('Image recovered and awaiting review. Review your draft before publishing.');
  check(await publish().isEnabled() && await discard().isEnabled(), 'recovered resource enables explicit actions');
  check((await calls()).length === 1 && (await calls())[0].action === 'status', 'recovery sends no upload or work mutation');
  check((await draft()).stagedMedia.resourceId === 'fixture-resource', 'status resource persisted');
  await page.reload(); await page.getByRole('heading', { name: 'Hang a new work' }).waitFor();
  check(await publish().isEnabled() && (await calls()).length === 0, 'recovered receipt survives reload without another request');

  for (const [mode, notice] of [
    ['statusInFlight', 'The image upload is still processing. Keep this draft and check again.'],
    ['statusBound', 'This image belongs to a saved work. Close this draft and check the gallery. Nothing was published again.'],
    ['statusError', 'Fixture status unavailable'],
    ['statusMismatch', 'The image status could not be confirmed. Your draft and original request are kept.'],
    ['statusRetryUnknown', 'The image status could not be confirmed. Your draft and original request are kept.'],
  ]) {
    await open(mode); await checkImage(notice);
    check(await discard().isDisabled() && await publish().isDisabled() && await page.locator('#sw-compose-file').isDisabled(), mode + ' prevents mutation');
    check((await calls()).length === 1 && (await draft()).uploadId === 'fixture-upload', mode + ' keeps original row');
    if (mode === 'statusBound') await page.screenshot({ path: '../output/playwright/sweep717-status-bound.png' });
    await page.reload(); await page.getByRole('heading', { name: 'Hang a new work' }).waitFor();
    check(await discard().isDisabled() && await publish().isDisabled() && (await calls()).length === 0, mode + ' remains protected after reload');
  }

  for (const [mode, notice, mutations] of [
    ['statusDiscarded', 'Image removal confirmed. Discard draft to finish the saved removal.', 0],
    ['statusRetry', 'Image cleanup is unfinished. Retry Discard draft to finish removal.', 1],
    ['statusRetryRecovered', 'Image cleanup is unfinished. Retry Discard draft to finish removal.', 1],
    ['statusStagedRemoval', 'The image is still staged. Retry Discard draft to finish removal.', 1],
  ]) {
    await open(mode); check(await discard().isDisabled(), mode + ' starts with pending removal locked');
    await checkImage(notice); check(await discard().isEnabled(), mode + ' enables explicit completion');
    check((await calls()).filter(c => c.action === 'discard').length === 0, mode + ' read never deletes');
    await removeDraft();
    check(await draft() === null && (await calls()).filter(c => c.action === 'discard').length === mutations, mode + ' exact removal count');
    check((await calls()).filter(c => c.action === 'discard').every(c => c.id === 'fixture-resource'), mode + ' preserves removal resource');
  }

  for (const mode of ['statusExpiredPending', 'statusExpiredComplete']) {
    await open(mode);
    await checkImage(mode === 'statusExpiredPending'
      ? 'This image upload expired. Rora is removing its temporary copy. Choose the image again to start a new upload, or discard this draft.'
      : 'This image upload expired and its temporary copy was removed. Choose the image again to start a new upload, or discard this draft.');
    check(await discard().isEnabled() && await publish().isDisabled(), mode + ' permits local removal without replay');
    check((await draft()).uploadState === 'retired' && (await draft()).uploadId === 'fixture-upload', mode + ' retains retired coordinate');
    await page.reload(); await page.getByRole('heading', { name: 'Hang a new work' }).waitFor();
    check(await discard().isEnabled() && (await calls()).length === 0, mode + ' does not replay after restart');
    await removeDraft(); check(await draft() === null && (await calls()).length === 0, mode + ' cleans up locally without DELETE');
  }

  await open('statusLate'); await snap(); await page.getByRole('button', { name: 'Check image', exact: true }).click();
  await page.waitForFunction(() => window.fixtureCalls.length === 1);
  await snap(); await page.getByRole('button', { name: 'Fixture leave editor' }).click();
  await snap(); await page.getByRole('button', { name: 'Fixture reopen editor' }).click();
  await snap(); await page.getByRole('textbox', { name: 'Title required' }).fill('[sweep-test] newer status text');
  await page.evaluate(() => window.fixtureReleaseUpload());
  await page.waitForFunction(() => window.fixtureDraft().stagedMedia);
  await checkImage('Image upload recovered. Review the draft before publishing.');
  check((await draft()).draft.title === '[sweep-test] newer status text', 'late status preserves newer editor text');
  check((await calls()).length === 1 && await publish().isEnabled(), 'late receipt recovery never auto-publishes or re-reads');
  await page.setViewportSize({ width: 320, height: 740 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'new recovery notice fits 320px');
  check(external === 0 && realApi === 0, 'no external or real API requests');
  return { checks: results.length, external, realApi, results };
}
