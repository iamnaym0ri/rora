async page => {
  page.setDefaultTimeout(8000);
  page.removeAllListeners('dialog');
  page.on('dialog', dialog => dialog.accept());
  const origin = 'http://127.0.0.1:4252';
  let checks = 0, external = 0, realApi = 0;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const open = async (surface, code) => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1-reader-visuals.html?surface=${surface}&code=${code}`);
    await page.locator('body').ariaSnapshot();
  };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(call => ['post', 'patch'].includes(call.method)));
  const pdf = { name: 'benign-shapes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n[sweep-test] mock only') };
  const image = { name: 'benign-shapes.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/RZkAAAAASUVORK5CYII=', 'base64') };
  await open('group-create', 'file_too_large_to_check');
  await page.evaluate(() => window.fixtureRecovery.clearAccount(997));
  for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes']) {
    const copy = code === 'file_too_large_to_check' ? 'This file is too large to check.' : "this file can't be used";
    await open('reader', code);
    await click(page.getByRole('button', { name: 'New work', exact: true }));
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('[sweep-test] retained work');
    await page.getByRole('textbox', { name: /^Body/ }).fill('[sweep-test] retained body');
    await page.locator('[data-role="reader-work-file-input"]').setInputFiles(pdf);
    await click(page.getByRole('button', { name: 'Publish work', exact: true }));
    await page.getByText(copy, { exact: true }).first().waitFor();
    check((await writes()).length === 1, `${code}: one resource upload, no publication`);
    check(await page.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === '[sweep-test] retained work', 'Reader title retained');
    check(await page.getByRole('textbox', { name: /^Body/ }).inputValue() === '[sweep-test] retained body', 'Reader body retained');
    check(await page.getByRole('button', { name: 'Publish work', exact: true }).isDisabled(), 'Reader cannot silently publish without rejected attachment');
    check(await page.evaluate(() => window.fixtureModel.presentation.draft.workFile === null), 'Reader bytes cleared');
    await page.evaluate(() => window.fixtureModel.actions.saveDraft());
    check((await writes()).length === 1, 'Reader handler also refuses repeat submit');
    await page.evaluate(() => window.fixtureRecovery.flush());
    await page.reload();
    await page.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    check(await page.getByRole('button', { name: 'Publish work', exact: true }).isDisabled(), 'Reader refusal survives reload');
    await click(page.getByRole('button', { name: 'Remove refused file', exact: true }));
    check(await page.getByRole('button', { name: 'Publish work', exact: true }).isEnabled(), 'Explicit remove unlocks text-only publication');
    await page.locator('[data-role="reader-work-file-input"]').setInputFiles(pdf);
    await page.evaluate(() => { window.fixtureMode = 'success'; });
    await click(page.getByRole('button', { name: 'Publish work', exact: true }));
    await page.getByRole('button', { name: 'Check publication', exact: true }).waitFor();
    const attempt = await page.evaluate(() => window.fixtureModel.presentation.draft.publishAttempt);
    check(Boolean(attempt?.meta?.idempotencyKey), 'uncertain publication coordinate retained');
    await click(page.getByRole('button', { name: 'Check publication', exact: true }));
    check((await writes()).length === 2, 'Reader check never reuploads or republishes');
    check(await page.evaluate(() => window.fixtureModel.presentation.draft.resourceIds.includes('fixture-resource')), 'Reader keeps cleared resource after uncertain publication');
    await page.evaluate(() => window.fixtureRecovery.clearAccount(997));

    await open('reader', code);
    await click(page.getByRole('button', { name: 'Open curator', exact: true }));
    await page.getByRole('textbox', { name: 'Display name', exact: true }).fill('[sweep-test] curator draft');
    await page.locator('#rd-curator-avatar').setInputFiles(image);
    await page.getByText(copy, { exact: true }).waitFor();
    check(await page.getByRole('textbox', { name: 'Display name', exact: true }).inputValue() === '[sweep-test] curator draft', 'curator text retained');
    check((await writes()).length === 1, 'curator refuses once without mutation retry');
    check(await page.evaluate(() => !window.fixtureModel.presentation.curatorEditor.stagedAvatarResourceId), 'refusal creates no staged avatar');

    await open('design', code);
    await click(page.getByRole('button', { name: /Hero image/ }));
    await page.locator('section[data-slot="hero"] input[type="file"]').setInputFiles(image);
    await click(page.getByRole('button', { name: 'Apply replacement', exact: true }));
    await page.getByText(copy, { exact: true }).waitFor();
    check((await writes()).length === 1, 'design refuses once');
    check(await page.getByRole('button', { name: 'Save position', exact: true }).isDisabled(), 'design rejected file cannot be reapplied');
    check(await page.getByRole('img', { name: /Verse hero preview/ }).evaluate(el => el.style.backgroundImage.includes('cs1-shape.svg')), 'design keeps canonical visual');
    check(await page.evaluate(() => !window.fixtureRecovery.get(997, 'command:verse:9999:visuals')), 'design definite first refusal settled');

    for (const surface of ['group-create', 'group-edit']) {
      await open(surface, code);
      if (surface === 'group-edit') await click(page.getByRole('button', { name: /Edit group/ }));
      await page.getByRole('textbox', { name: 'Group name', exact: true }).fill('[sweep-test] group stays');
      await page.getByRole('textbox', { name: /Description/ }).fill('[sweep-test] description stays');
      if (surface === 'group-create') await click(page.getByRole('button', { name: /Synthetic friend/ }));
      await page.locator('input[type="file"]').setInputFiles(image);
      await click(page.getByRole('button', { name: surface === 'group-create' ? 'Create group' : 'Save changes', exact: true }));
      await page.getByText(copy, { exact: true }).waitFor();
      check(await page.getByRole('textbox', { name: 'Group name', exact: true }).inputValue() === '[sweep-test] group stays', `${surface} text retained`);
      check(await page.getByRole('textbox', { name: /Description/ }).inputValue() === '[sweep-test] description stays', `${surface} description retained`);
      check((await writes()).length === 1, `${surface} one write`);
      await page.evaluate(() => { window.fixtureMode = 'success'; });
      await click(page.getByRole('button', { name: surface === 'group-create' ? 'Create group' : 'Save changes', exact: true }));
      await page.waitForFunction(() => window.fixtureCalls.filter(c => ['post', 'patch'].includes(c.method)).length === 2);
      check(!(await writes())[1].body.avatar, `${surface} second save contains no refused bytes`);
      check(!(await page.locator('body').innerText()).includes('private scanner'), `${surface} no scanner detail`);
    }
    for (const surface of ['generic-settings', 'phone-settings']) {
      await open(surface, code);
      await page.getByRole('textbox', { name: 'Display name', exact: true }).fill('[sweep-test] settings draft');
      await page.locator('input[type="file"]').first().setInputFiles(image);
      await page.getByText(copy, { exact: true }).waitFor();
      check(await page.getByRole('textbox', { name: 'Display name', exact: true }).inputValue() === '[sweep-test] settings draft', `${surface} retains text`);
      check((await writes()).length === 1, `${surface} refuses once with no automatic retry`);
      check(await page.locator('input[type="file"]').first().evaluate(el => el.files.length) === 0, `${surface} no selected refused bytes`);
      check(!(await page.locator('body').innerText()).includes('private scanner'), `${surface} no scanner detail`);
    }
  }
  await open('reader', 'media_upload_transient');
  await click(page.getByRole('button', { name: 'New work', exact: true }));
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('[sweep-test] transient');
  await page.locator('[data-role="reader-work-file-input"]').setInputFiles(pdf);
  await click(page.getByRole('button', { name: 'Publish work', exact: true }));
  await page.waitForFunction(() => !window.fixtureModel.presentation.pending.save && window.fixtureCalls.some(c => c.method === 'post'));
  check(await page.evaluate(() => window.fixtureModel.presentation.draft.workFile instanceof File), '503 keeps Reader selection');
  check(await page.evaluate(() => !window.fixtureModel.presentation.draft.workFileRefusal), '503 is not a definite refusal');
  check((await writes()).length === 1, '503 does not trigger automatic resend');
  await open('design', 'network_unknown');
  await click(page.getByRole('button', { name: /Hero image/ }));
  await page.locator('section[data-slot="hero"] input[type="file"]').setInputFiles(image);
  await click(page.getByRole('button', { name: 'Apply replacement', exact: true }));
  await page.getByText(/The image update could not be confirmed/).waitFor();
  check(Boolean(await page.evaluate(() => window.fixtureRecovery.get(997, 'command:verse:9999:visuals')?.operationId)), 'unknown visual operation retained');
  check((await writes()).length === 1, 'unknown visual write not resent');
  check(await page.locator('section[data-slot="hero"] input[type="file"]').isDisabled(), 'unknown visual prevents replacing original payload');
  check(errors.length === 0, `runtime errors: ${errors}`);
  check(external === 0 && realApi === 0, 'zero external and real API requests');
  const result = { checks, errors, external, realApi };
  await page.evaluate(value => { window.fixtureResult = value; }, result);
  return result;
}
