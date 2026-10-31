async page => {
  const origin = 'http://127.0.0.1:4246', checks = [], external = [], realApi = [], errors = [];
  const check = (ok, label) => { if (!ok) throw Error(label); checks.push(label); };
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw Error('Real media is forbidden in fixture'); };
    window.RTCPeerConnection = class { constructor() { throw Error('No peer connections in fixture'); } };
  });
  const click = async target => { await page.locator('body').ariaSnapshot(); await target.click(); };
  const voice = () => page.getByRole('button', { name: /^(Start|Join) voice call$/ });
  const video = () => page.getByRole('button', { name: /^(Start|Join) video call$/ });
  const requests = () => page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'post' && c.url.includes('/calls/')));
  const go = async (scenario, verse = false, control = false) => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-call-admission.html?threadId=991&scenario=${scenario}${control ? '&control=1' : ''}`);
    await voice().waitFor();
    if (['join', 'late-join', 'retry'].includes(scenario)) await page.getByRole('button', { name: 'Join voice call' }).waitFor();
    if (verse) {
      await click(page.getByRole('button', { name: 'Look Into', exact: true }));
      await click(page.getByRole('button', { name: /^F Fixture DM Fixture peer/ }));
      if (page.viewportSize().width < 600) await click(page.getByRole('option', { name: 'Fixture peer', exact: true }));
      await voice().waitFor();
    }
  };
  const refused = async () => {
    await page.locator('.main-chat-banner').getByText("This call isn't available.", { exact: true }).waitFor();
    check(await voice().isDisabled() && await video().isDisabled(), 'policy refusal disables both call actions');
    check(await page.locator('.main-vc-room-overlay').count() === 0, 'policy refusal closes the room overlay');
    check(await page.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'no retry after policy refusal');
    check(await page.getByText('UNTRUSTED POLICY DETAILS', { exact: true }).count() === 0, 'safe copy hides policy details');
  };
  await page.setViewportSize({ width: 1280, height: 915 });
  await go('token', false, true); await click(voice());
  await page.locator('.main-chat-banner').getByText("This call isn't available.", { exact: true }).waitFor();
  check(await voice().isEnabled(), 'negative control: exact base leaves denied session callable');
  const before = (await requests()).length; await click(voice());
  await page.waitForFunction(n => window.fixtureCalls.filter(c => c.method === 'post' && c.url.includes('/calls/')).length > n, before);
  check((await requests()).length > before, 'negative control: exact base resends join/token after policy refusal');

  for (const width of [1280, 412]) for (const verse of [false]) for (const scenario of ['create', 'start-join', 'join', 'token', 'retry']) {
    await page.setViewportSize({ width, height: 915 }); await go(scenario, verse);
    const draft = '[sweep-test] untouched draft';
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill(draft);
    if (scenario === 'join' || scenario === 'retry') await page.getByRole('button', { name: 'Join voice call' }).waitFor();
    await click(voice());
    if (scenario === 'retry') {
      await page.getByRole('button', { name: 'Retry', exact: true }).waitFor();
      await click(page.getByRole('button', { name: 'Retry', exact: true }));
    }
    await refused();
    const sent = await requests(), expected = { create: 1, 'start-join': 2, join: 1, token: 3, retry: 3 }[scenario];
    check(sent.length === expected, `${width}/${verse}/${scenario}: request chain stops at refusal`);
    check(sent.every(c => c.body.scope === (verse ? 'verse' : 'main')), 'call scope preserved');
    if (verse) check(sent.every(c => c.body.verseKey === 'aesthetic_club'), 'Verse key preserved');
    check(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === draft, 'unrelated composer draft preserved');
    check(await page.evaluate(() => window.fixtureMedia === 0 && window.fixtureRooms.every(r => r.disconnected)), 'no media started and every attempted room released');
    check(await page.evaluate(() => window.fixtureUnexpected.length === 0), 'no extra mutation or unknown endpoint');
    if (width === 412 && !verse && scenario === 'retry') await page.screenshot({ path: '../output/playwright/cs2-call-refused-phone.png' });
  }
  await page.setViewportSize({ width: 1280, height: 915 });
  for (const scenario of ['late-create', 'late-join', 'late-token', 'late-refusal']) for (const boundary of ['account', 'thread', 'background']) {
    await go(scenario); await click(voice()); await page.waitForFunction(() => Boolean(window.fixtureFinish));
    const count = (await requests()).length;
    if (boundary === 'thread') await click(page.locator('[data-message-list-id="992"]'));
    else await page.evaluate(which => which === 'account' ? window.fixtureResetAccount() : window.fixtureBackground(), boundary);
    await page.evaluate(() => window.fixtureFinish());
    check((await requests()).length === count, `${scenario}/${boundary}: late response never continues admission`);
    check(await page.evaluate(() => window.fixtureConnects === 0 && window.fixtureMedia === 0), 'late response never starts a room or media');
    check(await page.locator('.main-vc-room-overlay').count() === 0, 'late response never opens room');
    check(await page.locator('.main-chat-banner').getByText("This call isn't available.", { exact: true }).count() === 0, 'late refusal does not overwrite new context');
    if (boundary === 'thread') check(await voice().isEnabled(), 'new conversation does not inherit refusal');
  }
  await go('late-token-refusal');
  await page.evaluate(() => { window.fixtureDelayPoll = true; });
  await click(voice()); await page.waitForFunction(() => Boolean(window.fixtureFinish));
  await page.waitForFunction(() => window.fixturePoll.length > 0, null, { timeout: 20000 });
  await page.evaluate(() => window.fixtureFinish()); await refused();
  await page.evaluate(() => window.fixturePoll.splice(0).forEach(finish => finish()));
  check(await voice().isDisabled() && await page.locator('.main-vc-room-overlay').count() === 0, 'delayed active-call poll cannot resurrect a refused room');
  check((await requests()).length === 3, 'poll does not retry create/join/token');

  await go('late-create'); await click(voice()); await page.waitForFunction(() => Boolean(window.fixtureFinish));
  check(await voice().isDisabled() && await video().isDisabled() && (await requests()).length === 1, 'pending create has one flight across voice and video');
  await page.evaluate(() => window.fixtureFinish());
  await page.getByRole('dialog', { name: /Voice Call/ }).waitFor();
  check(await page.evaluate(() => window.fixtureConnects === 1 && window.fixtureMedia === 1), 'ordinary accepted response connects once through mocked SDK');
  await page.evaluate(() => window.fixtureBackground());
  await page.waitForFunction(() => window.fixtureRooms.every(r => r.disconnected));
  check(await page.evaluate(() => window.fixtureStops === 1), 'existing lifetime stops mock track when app backgrounds');

  await go('provider'); await click(voice());
  await page.locator('.main-chat-banner').getByText('Call service is unavailable right now.', { exact: true }).waitFor();
  check(await voice().isEnabled(), 'provider failure is distinct from terminal policy refusal');
  await click(page.getByRole('button', { name: 'Look Into', exact: true }));
  await click(page.getByRole('button', { name: /^F Fixture DM Fixture peer/ }));
  check(await voice().count() === 0 && await video().count() === 0, 'inherited Look Into has no callable controls; no Verse phone proof claimed');
  check(external.length === 0 && realApi.length === 0 && errors.length === 0, 'zero external/real API/runtime errors');
  return { checks: checks.length, assertions: checks, external, realApi, errors, proof: 'actual shared client and call lifetime with synthetic HTTP/SDK seams; no real calls, phone or live evidence' };
}
