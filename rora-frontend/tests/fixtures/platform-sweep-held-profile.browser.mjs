async page => {
  const origin = 'http://127.0.0.1:4232';
  let checks = 0, external = 0, realApi = 0;
  const blocked = [];
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; blocked.push({ origin: url.origin, path: url.pathname }); return route.abort(); }
    if (/^\/(rora|api|verses|uploads)\//.test(url.pathname)) { realApi++; blocked.push({ path: url.pathname }); return route.abort(); }
    if (url.pathname.startsWith('/fixture-')) return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#507090"/></svg>' });
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204 });
    return route.continue();
  });
  const dialog = () => page.getByRole('dialog', { name: 'Edit profile visuals' });
  const review = () => page.getByRole('region', { name: 'Your profile changes waiting for review' });
  // Release 2.2.19h: a failed save or status check is a 5-second error toast (AppNoticeHost), not a line in the review box.
  const errorToasts = text => page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter(text ? { hasText: text } : {});
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const ready = async () => { await dialog().waitFor(); await page.waitForFunction(() => window.fixtureCalls?.some(call => call.url === '/rora/main/held-text')); };
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(call => call.method !== 'get'));
  const open = async () => {
    await page.evaluate(() => { sessionStorage.clear(); localStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-profile.html`); await ready();
  };
  const save = async (value = '/fixture-new.png') => {
    await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).fill(value);
    await click(dialog().getByRole('button', { name: 'Save changes', exact: true }));
  };
  const dismiss = async () => {
    const notice = page.locator('.rora-service-dialog');
    if (await notice.isVisible()) await click(notice.getByRole('button', { name: 'Close', exact: true }));
  };
  await page.setViewportSize({ width: 1280, height: 915 }); await open(); await save();
  await review().getByText('Your profile change is waiting for review', { exact: true }).waitFor();
  check(await review().getByText('Waiting for review: Biography.', { exact: true }).count() === 1, 'heldFields renders fixed field label');
  check(await review().getByText(/Not applied by this review: Profile picture/).count() === 1, 'notApplied is explicit');
  check(await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).inputValue() === '/fixture-new.png', 'held response retains image URL draft');
  check(await dialog().getByRole('button', { name: 'Save changes', exact: true }).isDisabled(), 'pending review prevents another save');
  check(await page.evaluate(() => window.fixtureRefreshes) === 0, 'hold never enters normal saved-user path');
  check(await page.evaluate(() => window.fixtureState.profile.core.profilePicture) === '/fixture-shape.png', 'held save does not apply image changes');
  check((await writes()).length === 1, 'single original POST');
  check((await writes())[0].csrfPresent && (await writes())[0].credentials, 'existing CSRF and credential handling preserved');
  check(!await page.getByText('UNTRUSTED COPY', { exact: true }).count(), 'server-provided copy ignored');
  check(await review().getByRole('link').getAttribute('href') === '/community-guidelines', 'guidelines link fixed');
  await click(review().getByRole('link')); await page.waitForURL('**/community-guidelines');
  await page.goBack(); await dialog().waitFor();
  check(await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).inputValue() === '/fixture-new.png', 'guidelines round trip preserves editor');
  check((await writes()).length === 1, 'guidelines return does not repeat save');
  await click(review().getByRole('button', { name: 'Check review status' }));
  await page.waitForFunction(() => window.fixtureCalls.some(call => /^\/rora\/main\/held-text\/.+/.test(call.url)));
  check((await writes()).length === 1, 'heldId status is read only');
  await page.reload(); await ready(); await review().getByText('Your profile change is waiting for review', { exact: true }).waitFor();
  check((await writes()).length === 0, 'reload discovers own hold without POST');
  check(await page.evaluate(() => window.fixtureCalls.filter(call => call.url === '/rora/main/held-text').every(call => call.params.surface === 'main_profile' && call.params.targetType === 'profile' && call.params.targetId === '999')), 'list constrained to own profile');
  await page.setViewportSize({ width: 412, height: 915 }); await page.reload(); await ready(); await review().waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mobile review has no horizontal overflow');
  const button = await review().getByRole('button').boundingBox(); check(button.height >= 48, 'review status target at least48px');
  await page.screenshot({ path: '../output/playwright/sweep-held-profile.png' });
  // Terminal status never synthesizes profile changes. Keep the editor draft.
  await page.setViewportSize({ width: 1280, height: 915 });
  for (const state of ['released', 'refused', 'expired']) {
    await open(); await save(); await review().getByText('Your profile change is waiting for review', { exact: true }).waitFor();
    await page.evaluate(state => window.fixtureDecide(state), state);
    await click(review().getByRole('button', { name: 'Check review status' })); await review().waitFor({ state: 'hidden' });
    check(await dialog().isVisible(), `${state}: editor stays open`);
    check(await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).inputValue() === '/fixture-new.png', `${state}: notApplied draft preserved`);
    check((await writes()).length === 1, `${state}: no write replay`);
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.url === '/rora/main/profile/999').length) >= 2, `${state}: canonical profile re-read`);
  }
  await open(); await page.evaluate(() => { window.fixtureDelaySave = true; }); await save();
  await page.waitForFunction(() => Boolean(window.fixtureFinishSave));
  await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).fill('/fixture-later.png');
  await page.evaluate(() => window.fixtureFinishSave()); await review().waitFor();
  check(await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).inputValue() === '/fixture-later.png', 'late hold preserves newer typing');
  // .4 metadata defects fail conservatively, including a deliberate URL clear.
  for (const mode of ['malformed', 'wrong-profile']) {
    await open(); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
    await save(mode === 'clear' ? '' : '/fixture-new.png');
    await errorToasts().first().waitFor(); await dismiss();
    check(await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).inputValue() === (mode === 'clear' ? '' : '/fixture-new.png'), `${mode}: draft retained`);
    check(await page.evaluate(() => window.fixtureRefreshes) === 0, `${mode}: no false success`);
    check((await writes()).length === 1, `${mode}: no automatic resend`);
  }
  await open(); await save(''); await review().getByText('Your profile change is waiting for review', { exact: true }).waitFor();
  check(await dialog().getByRole('textbox', { name: 'Profile picture URL', exact: true }).inputValue() === '', '.5 deliberate clear remains in editor');
  check(await review().getByText(/Not applied by this review:.*Profile picture/).count() === 1, '.5 every unkept field including empty clear is named');
  await page.evaluate(() => window.fixtureDecide('unresolved'));
  await click(review().getByRole('button', { name: 'Check review status' }));
  await errorToasts('This profile change could not be confirmed. Check your profile before saving again.').first().waitFor();
  check(await errorToasts('This profile change could not be confirmed. Check your profile before saving again.').count() === 1, 'unresolved profile is not refused or saved');
  check(await review().getByRole('alert').count() === 0, 'the failure is a toast, not a line in the review box');
  check((await writes()).length === 1, 'unresolved profile never resends');
  await open(); await save(); await review().waitFor();
  await page.evaluate(() => { window.fixtureWrongItem = true; }); await click(review().getByRole('button'));
  await errorToasts().first().waitFor();
  check(await review().getByText('Your profile change is waiting for review', { exact: true }).count() === 1, 'wrong heldId cannot remove pending review');
  await page.evaluate(() => { window.fixtureWrongItem = false; window.fixtureItemFailure = 503; }); await click(review().getByRole('button'));
  await errorToasts('Couldn’t confirm the review status').first().waitFor(); check((await writes()).length === 1, 'failed status read never resends'); await dismiss();
  // Existing ordinary save and refusal paths; no real uploads or profiles.
  for (const mode of ['success', 'refused', 'unavailable']) {
    await open(); await page.evaluate(mode => { window.fixtureMode = mode; }, mode); await save();
    if (mode === 'success') {
      await dialog().waitFor({ state: 'hidden' });
      check(await page.evaluate(() => window.fixtureRefreshes) === 1, 'ordinary save refreshes user');
      check(await page.evaluate(() => window.fixtureState.profile.core.profilePicture) === '/fixture-new.png', 'ordinary save follows existing path');
    } else {
      await errorToasts().first().waitFor(); await dismiss();
      check(await dialog().isVisible(), `${mode}: editor retained`);
      check(!await review().getByText('Your profile change is waiting for review', { exact: true }).count(), `${mode}: refusal is not a hold`);
    }
    check((await writes()).length === 1, `${mode}: exactly one write`);
  }
  await open(); await page.evaluate(() => { window.fixtureDelaySave = true; }); await save();
  await page.waitForFunction(() => Boolean(window.fixtureFinishSave));
  await page.evaluate(() => { window.fixtureRetire(); window.fixtureFinishSave(); });
  await page.waitForFunction(() => window.fixtureRefreshes === 0);
  check(!await review().getByText('Your profile change is waiting for review', { exact: true }).count(), 'late save cannot expose held bio after session retirement');
  await open(); await save(); await review().waitFor(); await page.evaluate(() => { window.fixtureDelayItem = true; });
  await click(review().getByRole('button')); await page.waitForFunction(() => Boolean(window.fixtureFinishItem));
  await page.evaluate(() => { window.fixtureRetire(); window.fixtureFinishItem(); });
  check(!await review().getByText('Your profile change is waiting for review', { exact: true }).count(), 'late heldId read cannot repopulate retired session');
  check(external === 0 && realApi === 0, `no external or real API traffic: ${JSON.stringify(blocked)}`);
  return { checks, external, realApi, scope: 'actual Main profile save/list/item-status/metadata/session boundaries' };
}
