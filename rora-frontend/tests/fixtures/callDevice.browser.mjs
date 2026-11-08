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
  await page.getByTestId('call-notice').filter({ hasText: 'Camera or microphone access is off' }).waitFor();
  check('video checks camera plus microphone', await page.evaluate(() => window.fixture.captureRequests.at(-1).audio && window.fixture.captureRequests.at(-1).video));
  await page.evaluate(() => { window.fixture.denyCapture = false; });
  await page.getByRole('button', { name: 'Start fixture call', exact: true }).click();
  await page.getByRole('button', { name: 'Turn on camera', exact: true }).waitFor();
  await page.waitForFunction(() => window.fixture.state.status === 'connected');
  check('voice preflight stops tracks before normal provider connection', await page.evaluate(() => window.fixture.stoppedTracks === 1 && window.fixture.rooms.length === 1 && window.fixture.state.status === 'connected'));
  await page.evaluate(() => { window.fixture.deferCapture = true; });
  await page.getByRole('button', { name: 'Turn on camera', exact: true }).click();
  await page.waitForFunction(() => !!window.fixture.finishCapture);
  await page.evaluate(() => { window.fixture.background(); window.fixture.finishCapture(); });
  await page.waitForFunction(() => !window.fixture.state.session);
  check('late camera permission after background never enables camera', await page.evaluate(() => window.fixture.stoppedTracks === 2 && window.fixture.rooms.every(r => !r.localParticipant.isCameraEnabled)));
  check('background detaches provider and overlay', await page.evaluate(() => window.fixture.disconnects > 0 && !document.querySelector('.call-scene')));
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
