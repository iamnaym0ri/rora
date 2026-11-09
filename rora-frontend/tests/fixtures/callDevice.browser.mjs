async page => {
  const results = [], errors = [], external = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith('http://127.0.0.1:5246/') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    external.push(url); return route.abort();
  });
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw Error('Real capture prohibited'); };
    window.RTCPeerConnection = class { constructor() { throw Error('Real RTC prohibited'); } };
  });
  const check = (name, ok) => { if (!ok) throw Error(name); results.push({ name, pass: true }); };
  const open = async () => {
    await page.goto('http://127.0.0.1:5246/tests/fixtures/call-adapters.html?nativePermissions');
    await page.getByRole('button', { name: 'Start fixture call', exact: true }).waitFor();
  };
  await open();
  await page.evaluate(() => { window.fixture.denyCapture = true; });
  await page.getByRole('button', { name: 'Start fixture call', exact: true }).click();
  await page.getByTestId('call-notice').filter({ hasText: 'Microphone access is off' }).waitFor();
  check('denied voice: no create/join/token/provider', await page.evaluate(() => !window.fixture.calls.some(c => c.method === 'post') && !window.fixture.rooms.length));
  await page.getByRole('button', { name: 'Start fixture video', exact: true }).click();
  await page.waitForFunction(() => window.fixture.captureRequests.length === 2);
  await page.getByTestId('call-notice').filter({ hasText: 'Microphone access is off' }).waitFor();
  // Owner, 9 Nov 2026 (2.2.11): the preflight never opens the camera; turning the camera on is its own request.
  check('video preflight asks for the microphone only', await page.evaluate(() => window.fixture.captureRequests.at(-1).audio && !window.fixture.captureRequests.at(-1).video));
  // 2.2.12: a call problem off the call screen shows in the call's island (it stays: Settings is offered). A person
  // swipes it up to get to the controls under it; so does this fixture.
  const island = page.locator('[data-role="call-notice-island"]');
  await island.waitFor();
  await page.waitForTimeout(900); // let it finish dropping in (the message island's entrance)
  const box = await island.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 70, { steps: 6 }); await page.mouse.up();
  await island.waitFor({ state: 'detached' });
  check('call island off the call screen: swiped up, it goes', true);
  await page.evaluate(() => { window.fixture.denyCapture = false; });
  await page.getByRole('button', { name: 'Start fixture call', exact: true }).click();
  await page.getByRole('button', { name: 'Turn on camera', exact: true }).waitFor();
  await page.waitForFunction(() => window.fixture.state.status === 'connected');
  check('voice preflight stops tracks before normal provider connection', await page.evaluate(() => window.fixture.stoppedTracks === 1 && window.fixture.rooms.length === 1 && window.fixture.state.status === 'connected'));
  // 2.2.11: turning the camera on is its own capture (no preflight to defer); a capture interrupted by the background
  // is released by the owned-capture gate (callPermissionActivity.test.mjs). Here: the call itself survives.
  await page.evaluate(() => window.fixture.background());
  await page.waitForTimeout(300);
  check('background never turns the camera on', await page.evaluate(() => window.fixture.rooms.every(r => !r.localParticipant.isCameraEnabled)));
  // Owner, 9 Nov 2026 (2.2.11): a connected call keeps running in the background.
  check('background keeps the connected call', await page.evaluate(() => window.fixture.state.status === 'connected' && !!window.fixture.state.session && window.fixture.disconnects === 0));
  await open();
  await page.evaluate(() => { window.fixture.deferCapture = true; });
  await page.getByRole('button', { name: 'Start fixture video', exact: true }).click();
  await page.waitForFunction(() => !!window.fixture.finishCapture);
  await page.evaluate(() => { window.fixture.reset(); window.fixture.finishCapture(); });
  await page.waitForFunction(() => window.fixture.stoppedTracks === 1);
  check('account departure during permission cannot create a call', await page.evaluate(() => !window.fixture.calls.some(c => c.method === 'post') && !window.fixture.rooms.length));
  check('no page errors', errors.length === 0); check('no external requests', external.length === 0);
  return { results, errors, external, proof: 'actual controller + LiveKit hook; mocked native permissions/provider/HTTP, no real capture or calls' };
}
