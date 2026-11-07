async page => {
  const origin = 'http://127.0.0.1:4246', checks = [], errors = [], external = [];
  const check = (name, pass) => { checks.push({ name, pass: !!pass }); if (!pass) throw Error(name); };
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.origin !== origin || /^\/(rora|api|verses)\//.test(u.pathname)) { external.push(u.origin + u.pathname); return r.abort(); }
    return r.continue();
  });
  await page.addInitScript(() => {
    localStorage.removeItem("rora.recovery.v1");
    navigator.mediaDevices.getUserMedia = () => { throw Error('Real capture forbidden'); };
    window.RTCPeerConnection = class { constructor() { throw Error('RTC forbidden'); } };
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.fixtureHidden ? 'hidden' : 'visible' });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const settle = async () => { await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 0))); };
  const counts = () => page.evaluate(() => Object.fromEntries(['active', 'history', 'state'].map(k => [k, window.fixtureCalls.filter(r => r.url === '/rora/main/calls/' + k).length])));
  const hidden = value => page.evaluate(v => { window.fixtureHidden = v; document.dispatchEvent(new Event('visibilitychange')); }, value);
  await page.goto(origin + '/tests/fixtures/platform-sweep-call-admission.html?scenario=lifecycle&threadId=991');
  await page.getByRole('button', { name: 'Start voice call', exact: true }).waitFor();
  await settle(); const initial = await counts();
  check('visible conversation reads active and history', initial.active > 0 && initial.history > 0);
  await page.clock.runFor(29000); await settle(); const quiet = await counts();
  check('no repeated idle reads before thirty seconds', quiet.active === initial.active && quiet.history === initial.history);
  await page.clock.runFor(32000); await settle(); const minute = await counts();
  check('serial active refresh and slower settled history', minute.active === initial.active + 2 && minute.history === initial.history + 1);
  await hidden(true); const beforeHidden = await counts(); await page.clock.runFor(120000); await settle();
  check('hidden document issues no call reads', JSON.stringify(await counts()) === JSON.stringify(beforeHidden));
  await hidden(false); await settle(); const resumed = await counts();
  check('foreground revalidates both readers immediately', resumed.active === beforeHidden.active + 1 && resumed.history === beforeHidden.history + 1);
  await page.evaluate(() => window.fixtureBackground()); await settle(); const nativeHidden = await counts();
  await page.clock.runFor(120000); await settle();
  check('native background pauses reads with visible document', JSON.stringify(await counts()) === JSON.stringify(nativeHidden));
  await page.evaluate(() => window.fixtureForeground()); await settle();
  check('native foreground immediately resumes both readers', (await counts()).history === nativeHidden.history + 1 && (await counts()).active === nativeHidden.active + 1);
  await page.evaluate(() => { window.fixtureDelayPoll = true; window.fixtureDelayHistory = true; });
  await hidden(true); await hidden(false); await settle(); const delayed = await counts();
  await page.clock.runFor(120000); await settle();
  check('slow reads cannot overlap another poll', JSON.stringify(await counts()) === JSON.stringify(delayed));
  await page.evaluate(() => window.fixtureConversation.setMounted(false)); await settle();
  check('unmount aborts active and history transports', await page.evaluate(() => ['active', 'history'].every(k => window.fixtureReadSignals.filter(r => r.url.endsWith('/' + k)).at(-1).signal?.aborted)));
  await page.evaluate(() => { window.fixturePoll.splice(0).forEach(fn => fn()); window.fixtureFinish?.(); });
  await page.clock.runFor(120000); await settle();
  check('no polling after Messages unmount', JSON.stringify(await counts()) === JSON.stringify(delayed));
  await page.goto(origin + '/tests/fixtures/platform-sweep-call-admission.html?scenario=lifecycle&threadId=991');
  await page.getByRole('button', { name: 'Start voice call', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Start voice call', exact: true }).click();
  await page.getByRole('dialog').waitFor(); await settle(); const admitted = await counts();
  await page.evaluate(() => window.fixtureConversation.setMounted(false)); await settle();
  await page.clock.runFor(31000); await settle(); const away = await counts();
  check('pinned call survives route unmount', await page.evaluate(() => window.fixtureConnects === 1 && window.fixtureDisconnects === 0));
  check('only session-state reads remain while call is elsewhere', away.active === admitted.active && away.history === admitted.history && away.state > admitted.state);
  await page.evaluate(() => window.fixtureBackground()); await settle();
  check('background still releases media', await page.evaluate(() => window.fixtureRooms.every(r => r.disconnected)));
  check('no page errors, external requests or real capture', errors.length === 0 && external.length === 0);
  return { checks, errors, external, counts: { initial, quiet, minute, resumed, delayed, admitted, away }, proof: 'Actual MessagesSection/provider/history in Chromium; fake clock, HTTP adapter and SDK only' };
}
