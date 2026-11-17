async page => {
  const origin = 'http://127.0.0.1:4246', checks = [], external = [], realApi = [], errors = [], prompts = [];
  const check = (ok, label) => { if (!ok) throw Error(label); checks.push(label); };
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', async dialog => { prompts.push(dialog.message()); await dialog.dismiss(); });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|auth)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw Error('Real media forbidden'); };
    window.RTCPeerConnection = class { constructor() { throw Error('No peer connections'); } };
  });
  const click = async target => { await page.locator('body').ariaSnapshot(); await target.click(); };
  const reportButton = verse => page.getByRole('button', { name: verse ? 'Report Verse peer' : 'Report Fixture 991', exact: true });
  const report = () => page.getByRole('dialog', { name: 'Report', exact: true });
  const requests = () => page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/moderation/report'));
  const start = async (scenario, verse = false, control = false) => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-call-report.html?threadId=991&scenario=report-${scenario}${verse ? '&verse=1' : ''}${control ? '&control=report' : ''}`);
    if (!verse) {
      await page.getByRole('textbox', { name: 'Message', exact: true }).fill('[sweep-test] preserve call report draft');
      await click(page.getByRole('button', { name: 'Start voice call', exact: true }));
      await page.waitForFunction(() => window.fixtureConnects === 1 && window.fixtureMedia === 1);
    }
    await page.locator('.main-vc-room-overlay').waitFor();
    if (!control) await reportButton(verse).waitFor();
  };
  const open = async verse => {
    check(await page.getByRole('button', { name: /^Report / }).count() === 1, 'only valid remote identity is reportable, not self/wrong scope/unknown');
    const bounds = await reportButton(verse).boundingBox();
    check(bounds.height >= 48 && bounds.width >= 48, 'report target at least 48 CSS px');
    await click(reportButton(verse)); await report().waitFor();
    check(await page.locator('[role="dialog"]').evaluateAll(els => els.filter(el => !el.closest('[inert]')).length) === 1, 'only report dialog is outside the inert layer');
    check(await page.locator('.main-vc-room-overlay').evaluate(el => Boolean(el.closest('[inert]'))), 'underlying call controls isolated');
    check(await report().getByText('Calls are encrypted in transit and not recorded. Reports can include participant and call details.', { exact: true }).count() === 1, 'truthful call-report copy');
    check(await report().getByText(verse ? 'Verse peer' : 'Fixture 991', { exact: true }).count() === 1, 'dialog names participant, not enclosing Verse');
    await report().getByRole('button', { name: 'Close report' }).focus();
    await page.keyboard.press('Shift+Tab');
    check(await report().evaluate(el => el.contains(document.activeElement)), 'focus stays in report');
  };
  const send = async (verse, other = false) => {
    await click(report().getByRole('radio', { name: other ? 'Other' : 'Spam', exact: true }));
    const submit = report().getByRole('button', { name: 'Report', exact: true });
    if (other) {
      check(await submit.isDisabled(), 'Other requires details');
      await report().getByRole('textbox').fill('[sweep-test] synthetic call report');
    }
    await click(submit); await page.waitForFunction(() => Boolean(window.fixtureFinishReport));
    check((await requests()).length === 1, 'one POST for report');
    const sent = (await requests())[0].body;
    check(sent.subject_type === (verse ? 'verse_profile' : 'user_profile') && sent.subject_id === (verse ? '9002' : '998'), 'canonical participant subject sent');
    check(sent.call_session_id === (verse ? '902' : '901'), 'positive decimal call ID reaches existing endpoint');
    check(sent.origin_architecture === (verse ? 'verse' : 'main') && sent.subaccount_id === (verse ? 9001 : null), 'scope and reporter persona preserved');
    check(sent.verse_type === (verse ? 'aesthetic_club' : null), 'Verse key preserved');
    check(sent.reason_code === (other ? 'other' : 'spam'), 'neutral fixture reason only');
    check(await report().getByRole('button', { name: 'Sending…' }).isDisabled(), 'pending send cannot be repeated');
    check(await report().getByRole('button', { name: 'Close report' }).isDisabled(), 'pending report stays owned');
    await page.keyboard.press('Escape');
    check(await report().isVisible() && (await requests()).length === 1, 'Escape cannot cancel or duplicate pending report');
  };
  await page.setViewportSize({ width: 1280, height: 915 });
  await start('attached', false, true);
  check(await page.getByRole('button', { name: /^Report / }).count() === 0, 'exact-base negative control: no in-call report entry');
  for (const width of [1280, 412]) for (const scenario of ['attached', 'not_attached', 'unavailable', 'duplicate', 'failure']) {
    await page.setViewportSize({ width, height: 915 }); await start(scenario);
    if (width === 412 && scenario === 'attached') await page.screenshot({ path: '../output/playwright/cs2-report-call-phone.png' });
    await open(false); await send(false, scenario === 'failure');
    if (width === 412 && scenario === 'attached') await page.screenshot({ path: '../output/playwright/cs2-report-dialog-phone.png' });
    await page.evaluate(() => window.fixtureFinishReport());
    if (scenario === 'failure') {
      // Release 2.2.19h: the failure is a 5-second error toast (AppNoticeHost); the dialog stays open with the details.
      await page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: 'Report not confirmed. Please try again.' }).first().waitFor();
      check(await report().getByRole('alert').count() === 0, 'no static error line in the report dialog');
      check(await report().getByRole('textbox').inputValue() === '[sweep-test] synthetic call report', 'failure keeps details');
      check(!await report().innerText().then(t => t.includes('UNTRUSTED REPORT DETAILS')), 'failure hides server details');
      await click(report().getByRole('button', { name: 'Close report' }));
    }
    await report().waitFor({ state: 'detached' });
    if (scenario !== 'failure') check(await page.getByText(scenario === 'duplicate' ? 'Already reported' : 'Report sent', { exact: true }).count() > 0, 'receipt/duplicate shows final outcome');
    await page.waitForFunction(() => document.activeElement?.classList.contains('main-vc-participant-report'));
    check((await requests()).length === 1, 'no resend due to optional enrichment or failure');
    check(await page.locator('.main-vc-room-overlay').isVisible(), 'same call view remains');
    check(await page.evaluate(() => window.fixtureConnects === 1 && window.fixtureDisconnects === 0 && window.fixtureStops === 0), 'report never reconnects or tears down media');
    check(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === '[sweep-test] preserve call report draft', 'message draft retained');
    check(await page.evaluate(() => window.fixtureUnexpected.length === 0), 'no unrelated API action');
  }
  for (const width of [1280, 412]) {
    await page.setViewportSize({ width, height: 915 }); await start('attached', true);
    await open(true); await send(true, true); await page.evaluate(() => window.fixtureFinishReport());
    await report().waitFor({ state: 'detached' });
    check((await requests()).length === 1, 'Verse component reports once without new call entry');
  }
  await start('attached'); await open(false); await page.keyboard.press('Escape');
  await report().waitFor({ state: 'detached' });
  check((await requests()).length === 0, 'cancel before sending makes no request');
  check(await page.locator('.main-vc-room-overlay').isVisible(), 'Escape closes report only');
  await open(false); await send(false); await page.evaluate(() => window.fixtureResetAccount());
  await report().waitFor({ state: 'detached' }); await page.evaluate(() => window.fixtureFinishReport());
  check(await page.getByText('Report sent', { exact: true }).count() === 0, 'late receipt cannot notify replacement session');
  check((await requests()).length === 1, 'session reset does not resend');
  check(prompts.length === 0, 'report Escape never invokes call leave prompt');
  check(errors.length === 0 && external.length === 0 && realApi.length === 0, 'no runtime errors or external/real API traffic');
  return { assertions: checks.length, checks, errors, external, realApi, prompts };
}
