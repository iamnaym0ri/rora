async page => {
  const origin = 'http://127.0.0.1:4246', checks = [], errors = [], external = [];
  const check = (label, ok) => { if (!ok) throw Error(label); checks.push(label); };
  page.on('pageerror', error => errors.push(error.message));
  await page.unroute('**/*');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || /^\/(rora|api|verses)\//.test(url.pathname)) { external.push(url.origin + url.pathname); return route.abort(); }
    return route.continue();
  });
  await page.addInitScript(() => {
    localStorage.removeItem("rora.recovery.v1");
    navigator.mediaDevices.getUserMedia = async () => { throw Error('No real capture'); };
    window.RTCPeerConnection = class { constructor() { throw Error('No RTC'); } };
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const voice = () => page.getByRole('button', { name: /^(Start|Join) voice call$/ });
  const go = async scenario => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-call-admission.html?threadId=991&scenario=${scenario}`);
    await voice().waitFor();
    if (['join', 'retry', 'late-join'].includes(scenario)) await page.getByRole('button', { name: 'Join voice call' }).waitFor();
  };
  for (const scenario of ['create', 'start-join', 'join', 'token', 'retry']) {
    await go(scenario); await page.locator('body').ariaSnapshot();
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill('[sweep-test] fixture draft');
    await voice().click();
    if (scenario === 'retry') await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await page.getByText("This call isn't available.", { exact: true }).first().waitFor();
    check(`${scenario}: terminal refusal disables admission`, await voice().isDisabled());
    check(`${scenario}: no room/media/extra request`, await page.evaluate(() => window.fixtureConnects <= 1 && window.fixtureMedia === 0 && window.fixtureUnexpected.length === 0 && window.fixtureRooms.every(room => room.disconnected)));
    check(`${scenario}: draft preserved`, await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === '[sweep-test] fixture draft');
  }
  for (const scenario of ['late-create', 'late-join', 'late-token']) for (const boundary of ['account', 'background']) {
    await go(scenario); await page.locator('body').ariaSnapshot(); await voice().click();
    await page.waitForFunction(() => Boolean(window.fixtureFinish));
    const before = await page.evaluate(() => window.fixtureCalls.filter(row => row.method === 'post' && row.url.includes('/calls/')).length);
    await page.evaluate(which => which === 'account' ? window.fixtureResetAccount() : window.fixtureBackground(), boundary);
    await page.evaluate(() => window.fixtureFinish());
    check(`${scenario}/${boundary}: late response cannot connect`, await page.evaluate(n => window.fixtureConnects === 0 && window.fixtureMedia === 0 && window.fixtureCalls.filter(row => row.method === 'post' && row.url.includes('/calls/')).length === n, before));
  }
  await go('late-create'); await voice().click(); await page.waitForFunction(() => Boolean(window.fixtureFinish));
  await page.evaluate(() => window.fixtureFinish());
  await page.getByRole('dialog').waitFor();
  check('actual MessagesSection configures one accepted room', await page.evaluate(() => window.fixtureConnects === 1 && window.fixtureMedia === 1));
  await page.evaluate(() => window.fixtureBackground());
  await page.waitForFunction(() => window.fixtureRooms.every(room => room.disconnected));
  check('background closes admitted local media', await page.evaluate(() => window.fixtureStops === 1));
  check('no page errors or external HTTP', errors.length === 0 && external.length === 0);
  return { checks, errors, external, proof: 'actual MessagesSection/provider admission with mock HTTP/SDK; no capture or RTC' };
}
