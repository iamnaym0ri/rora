// Executed by playwright-cli run-code --filename; synthetic accounts and API stubs only.
async (page) => {
  const origin = 'http://127.0.0.1:4217';
  let checks = 0, external = 0, unexpectedNetwork = 0;
  const check = (ok, name) => { if (!ok) throw Error(name); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api)\//.test(url.pathname)) { unexpectedNetwork++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const open = async (view, extra = '') => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-birthday.html?view=${view}${extra}`);
    await page.waitForFunction(() => Array.isArray(window.fixtureCalls));
  };
  const snap = async () => page.locator('body').ariaSnapshot();
  const mutations = () => page.evaluate(() => window.fixtureCalls.filter(call => call.method !== 'GET'));
  const birth = async () => {
    await snap();
    for (const [label, value] of [['Birth year', '1995'], ['Birth month', '01'], ['Birth day', '01']]) {
      await page.getByLabel(label, { exact: true }).selectOption(value);
    }
  };
  const contact = async link => {
    await snap(); await link.click();
    await page.getByRole('heading', { name: 'Contact us', exact: true }).waitFor();
    check(new URL(page.url()).hash === '#privacy-requests', 'contact opens the birthday instructions');
    check(await page.locator('#privacy-requests').textContent().then(text => text.includes('You cannot edit a saved birthday yourself.')), 'contact explains lock');
    check(await page.locator('#privacy-requests').textContent().then(text => text.includes('do not send identity documents without being asked')), 'correction instructions retain privacy guard');
    await snap(); await page.locator('.info-header').getByRole('button', { name: 'Back', exact: true }).click();
  };

  for (const width of [1280, 412]) {
    await page.setViewportSize({ width, height: 915 }); await open('settings');
    await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
    if (width === 412) { await snap(); await page.getByRole('button', { name: 'Account ›', exact: true }).click(); }
    await page.getByRole('textbox', { name: 'Display Name', exact: true }).waitFor(); await snap();
    await page.getByRole('textbox', { name: 'Display Name', exact: true }).fill('[sweep-test] unsaved name');
    const row = page.locator('.main-settings-row').filter({ has: page.locator('.main-settings-row-label').getByText('Birthday', { exact: true }) });
    check(await row.count() === 1 && await row.locator('input,select,textarea').count() === 0, 'birthday row has no editor');
    const link = page.getByRole('link', { name: 'Request a birthday correction', exact: true });
    check(await link.getAttribute('href') === '/contact#privacy-requests', 'no birthday/account value in support URL');
    await link.scrollIntoViewIfNeeded();
    const box = await link.boundingBox(); check(box.width >= 48 && box.height >= (width === 412 ? 48 : 24), 'support target meets desktop/phone size');
    await contact(link);
    await page.getByRole('textbox', { name: 'Display Name', exact: true }).waitFor();
    check(await page.getByRole('textbox', { name: 'Display Name', exact: true }).inputValue() === '[sweep-test] unsaved name', 'settings draft survives contact roundtrip');
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Request a birthday correction');
    check((await mutations()).length === 0, 'correction navigation does not submit settings or birthday');
    await page.screenshot({ path: `../output/playwright/sweep902-settings-${width}.png` });
  }

  for (const view of ['signup', 'oauth']) {
    await open(view, view === 'oauth' ? '&token=fixture-setup-only&via=google' : '');
    await page.getByLabel('Birth year', { exact: true }).waitFor();
    check(await page.getByText('After sign-up, you cannot edit your birthday yourself.', { exact: false }).count() === 1, `${view} explains final lock`);
    await birth(); await contact(page.getByRole('link', { name: 'Contact support to correct a mistake', exact: true }));
    await page.getByLabel('Birth year', { exact: true }).waitFor();
    check(await page.getByLabel('Birth year', { exact: true }).inputValue() === '1995', `${view} birthday draft preserved`);
    check((await mutations()).length === 0, `${view} contact does not start signup or a provider`);
    check(await page.evaluate(() => ![location.href, ...Object.values(localStorage), ...Object.values(sessionStorage)].some(value => String(value).includes('1995-01-01'))), `${view} birthday not persisted or put into URL`);
  }

  for (const required of ['', '&required=false']) {
    await open('completion', required);
    await page.getByRole('heading', { name: 'Birthday corrections', exact: true }).waitFor();
    check(await page.locator('input,select,form').count() === 0, 'unknown/saved birthday has no completion editor');
    await contact(page.getByRole('link', { name: 'Request a birthday correction', exact: true }));
    check((await mutations()).length === 0, 'locked completion never posts');
  }

  await open('completion', '&required=true');
  await page.getByRole('heading', { name: 'When’s your birthday?', exact: true }).waitFor();
  check(await page.getByText('Once saved, you cannot edit your birthday yourself.', { exact: false }).count() === 1, 'missing-birthday completion explains save lock');
  await birth(); await contact(page.getByRole('link', { name: 'Contact support to correct a mistake', exact: true }));
  check(await page.getByLabel('Birth year', { exact: true }).inputValue() === '1995', 'missing-date draft survives contact');
  await snap(); await page.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await page.waitForFunction(() => window.fixturePending);
  check((await mutations()).length === 1, 'only explicit missing-date submit posts once');
  check((await mutations())[0].body.birthDate === '1995-01-01', 'existing completion payload preserved');
  await page.evaluate(() => window.fixturePending.resolve({ data: { birthdayRequired: false } }));
  await page.getByRole('heading', { name: 'Birthday corrections', exact: true }).waitFor();
  check(await page.locator('form,select').count() === 0, 'save acknowledgment removes editor');
  check((await mutations()).length === 1, 'locked state cannot resend a different birthday');

  await open('completion', '&required=true'); await page.getByLabel('Birth year').waitFor(); await birth();
  await snap(); await page.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await page.waitForFunction(() => window.fixturePending);
  await page.evaluate(() => window.fixtureChangeAccount());
  await page.evaluate(() => window.fixturePending.resolve({ data: { birthdayRequired: false } }));
  await page.waitForFunction(() => !document.querySelector('button.auth-entry-submit')?.disabled);
  check(await page.evaluate(() => window.fixtureApplied.length) === 0, 'late completion cannot replace the new account');
  check(await page.getByLabel('Birth year', { exact: true }).inputValue() === '', 'birthday draft does not cross accounts');

  await open('completion', '&required=true'); await page.getByLabel('Birth year').waitFor(); await birth();
  await snap(); await page.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await page.waitForFunction(() => window.fixturePending);
  await page.evaluate(() => window.fixturePending.reject({ response: { data: { code: 'eligibility_review_required', message: 'Fixture review required' } } }));
  await page.getByRole('heading', { name: 'Let’s review your birthday', exact: true }).waitFor();
  check(await page.locator('form,select').count() === 0, 'server review refusal stays locked');
  check(await page.getByRole('link', { name: 'Contact us about your birthday', exact: true }).count() === 1, 'review refusal keeps support available');
  check(external === 0 && unexpectedNetwork === 0, 'zero external or real API requests');
  return { checks, external, unexpectedNetwork, proof: 'actual shared components with local fixture accounts; no native, live or store verification' };
}
