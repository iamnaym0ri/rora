async page => {
  const origin = 'http://127.0.0.1:4251';
  let checks = 0, external = 0, realApi = 0;
  const errors = [], blocked = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; blocked.push(url.origin + url.pathname); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; blocked.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const posts = () => page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'post').length);
  const file = { name: 'benign-shapes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n[sweep-test] benign mock, no remote scan') };
  for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes']) {
    const copy = code === 'file_too_large_to_check' ? 'This file is too large to check.' : "this file can't be used";
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1.html?code=${code}`);
    await page.locator('[data-role="resource-file-input"]').waitFor();
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('[sweep-test] title stays');
    await page.getByRole('textbox', { name: 'Description', exact: true }).fill('[sweep-test] description stays');
    await page.locator('[data-role="resource-file-input"]').setInputFiles(file);
    await click(page.getByRole('button', { name: 'Upload resource', exact: true }));
    // 2.2.19h: the resource form's refusal and validation errors are 5-second toasts.
    await page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: copy }).first().waitFor();
    check(await posts() === 1, `${code} resource exactly one upload`);
    check(await page.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === '[sweep-test] title stays', 'title kept');
    check(await page.getByRole('textbox', { name: 'Description', exact: true }).inputValue() === '[sweep-test] description stays', 'description kept');
    check(await page.locator('[data-role="resource-file-input"]').evaluate(el => el.files.length) === 0, 'refused file cleared visibly');
    check(await page.evaluate(() => window.fixtureRecovery.get(997, 'command:verse:41:resources')) === null, 'definite first refusal settled');
    check(await page.evaluate(() => window.fixtureRecovery.get(997, 'draft:verse:41:resource-recovered')?.title) === '[sweep-test] title stays', 'draft also kept durably');
    await click(page.getByRole('button', { name: 'Upload resource', exact: true }));
    await page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: 'Choose a file to upload.' }).first().waitFor();
    check(await posts() === 1, 'repeated Save cannot resend refused file');
    check(!(await page.locator('body').innerText()).includes('private provider'), 'no provider detail');
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1.html?hub&code=${code}`);
    await page.getByRole('textbox').fill('[sweep-test] channel draft stays');
    await page.locator('input[type="file"]').setInputFiles(file);
    await page.getByText(copy, { exact: true }).waitFor();
    check(await posts() === 1, 'attachment stage exactly once');
    check(await page.getByRole('textbox').inputValue() === '[sweep-test] channel draft stays', 'channel text kept');
    check(await page.getByRole('button', { name: /Retry uploading/ }).count() === 0, 'terminal chip has no retry');
    check(await page.getByRole('button', { name: 'Send message', exact: true }).isDisabled(), 'uncleared attachment prevents send');
    await page.evaluate(async () => { await window.fixtureController.retryAttachment(); await window.fixtureController.send(); });
    check(await posts() === 1, 'controller also refuses forced retry/send');
    await page.screenshot({ path: `../docs/reports/platform-sweep-2026-10/android/evidence/cs1-refusals/${code}.png` });
  }
  await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1.html?recovery`);
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('[sweep-test] uncertain then refused');
  await page.locator('[data-role="resource-file-input"]').setInputFiles(file);
  await click(page.getByRole('button', { name: 'Upload resource', exact: true }));
  await page.getByRole('button', { name: 'Check saved resource', exact: true }).waitFor();
  check(await posts() === 1, '503 does not send again automatically');
  const pending = await page.evaluate(() => window.fixtureRecovery.get(997, 'command:verse:41:resources'));
  check(Boolean(pending?.operationId), 'uncertain request kept');
  await click(page.getByRole('button', { name: 'Check saved resource', exact: true }));
  check(await posts() === 1, 'status check does not upload');
  await click(page.getByRole('button', { name: 'Retry same addition', exact: true }));
  await page.getByText('This file is too large to check.', { exact: true }).waitFor();
  const after = await page.evaluate(() => window.fixtureRecovery.get(997, 'command:verse:41:resources'));
  check(after.operationId === pending.operationId, 'older uncertain request identity retained');
  check(await page.getByRole('button', { name: 'Retry same addition', exact: true }).count() === 0, 'retry disappears after definite file refusal');
  check(await page.locator('[data-role="resource-file-input"]').evaluate(el => el.files.length) === 0, 'recovery also drops refused file');
  await click(page.getByRole('button', { name: 'Check saved resource', exact: true }));
  await page.getByRole('button', { name: 'Keep text as a draft', exact: true }).waitFor();
  check(await posts() === 2, 'subsequent check cannot resend refused file');
  const ids = await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'post').map(call => call.operationId));
  check(ids[0] === ids[1] && ids[0] === pending.operationId, 'explicit pre-refusal retry used original id');
  check(errors.length === 0, `no runtime errors: ${errors}`);
  check(external === 0 && realApi === 0, `zero external/real API requests: ${JSON.stringify(blocked)}`);
  return { checks, errors, external, realApi };
}
