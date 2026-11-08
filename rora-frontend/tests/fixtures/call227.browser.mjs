async page => {
  const checks = [], errors = [], external = [];
  const check = (name, pass) => { checks.push({ name, pass: !!pass }); if (!pass) throw Error(name); };
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    if (route.request().url().startsWith('http://127.0.0.1:5246/')) return route.continue();
    external.push(route.request().url()); return route.abort();
  });
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => { throw Error('Real capture forbidden'); };
    window.RTCPeerConnection = class { constructor() { throw Error('Real RTC forbidden'); } };
  });
  await page.setViewportSize({ width: 390, height: 844 });
  const open = async () => {
    await page.goto('http://127.0.0.1:5246/tests/fixtures/call-adapters.html?nativePermissions');
    await page.getByRole('button', { name: 'Start fixture video', exact: true }).waitFor();
  };
  const connected = () => page.waitForFunction(() => window.fixture.state.status === 'connected' && window.fixture.state.media.camEnabled);
  await open();
  await page.evaluate(() => { window.fixture.deferCapture = true; });
  await page.getByRole('button', { name: 'Start fixture video', exact: true }).click();
  await page.waitForFunction(() => !!window.fixture.finishCapture);
  await page.evaluate(() => { window.fixture.inactivePrompt(); window.fixture.finishCapture(); });
  await page.waitForFunction(() => window.fixture.stoppedTracks === 1);
  check('video intent reaches preflight with both permissions; no admission while inactive', await page.evaluate(() => {
    const f = window.fixture; return f.captureRequests[0].audio && f.captureRequests[0].video && !f.calls.some(c => c.method === 'post');
  }));
  await page.evaluate(() => window.fixture.foreground()); await connected();
  check('owned iOS prompt survives: video create, unmuted mic and enabled camera', await page.evaluate(() => window.fixture.calls.find(c => c.url.endsWith('/create'))?.body.video === true && window.fixture.state.media.micEnabled));
  await page.waitForFunction(() => [...document.querySelectorAll('.call-person-media video')].filter(v => v.videoWidth > 0).length >= 2);
  check('actual local and remote video tiles render benign generated tracks', true);
  await page.evaluate(async () => { window.fixture.deferCapture = false; await window.fixture.call.toggleMic(); await window.fixture.call.retryCallConnection(); });
  await connected();
  check('fresh-token reconnect keeps video and explicit microphone mute', await page.evaluate(() => !window.fixture.state.media.micEnabled && window.fixture.state.media.camEnabled));

  await open();
  await page.getByRole('button', { name: 'Start fixture call', exact: true }).click();
  await page.waitForFunction(() => window.fixture.state.status === 'connected');
  await page.evaluate(() => window.fixture.call.handleVideoCallClick()); await connected();
  check('Video in an existing voice call requests camera and enables capture', await page.evaluate(() => window.fixture.captureRequests.at(-1).video === true && window.fixture.captureRequests.at(-1).audio === false));

  await open();
  await page.getByRole('button', { name: 'Feed', exact: true }).click();
  await page.evaluate(() => { window.fixture.deferState = true; });
  await page.getByRole('button', { name: 'Answer fixture video', exact: true }).click();
  await page.locator('.call-scene').waitFor();
  check('pickup renders full call scene over original Feed while canonical read is pending', await page.evaluate(() => window.fixture.state.route === '/main/feed' && window.fixture.state.admission && !window.fixture.state.session));
  await page.evaluate(() => { window.fixture.deferState = false; window.fixture.finishState(); }); await connected();
  check('direct pickup keeps video and never navigates through DM', await page.evaluate(() => window.fixture.state.route === '/main/feed' && window.fixture.captureRequests[0].video));
  await page.getByRole('button', { name: 'End call', exact: true }).click();
  await page.waitForFunction(() => !window.fixture.state.session && !window.fixture.state.admission);
  check('hang-up leaves original Feed in place and sends authoritative leave', await page.evaluate(() => window.fixture.state.route === '/main/feed' && window.fixture.calls.some(c => c.url.endsWith('/leave'))));

  await open();
  await page.evaluate(() => { window.fixture.wrongThread = true; });
  await page.getByRole('button', { name: 'Answer fixture video', exact: true }).click();
  await page.waitForFunction(() => window.fixture.calls.some(c => c.url.endsWith('/state')) && !window.fixture.call.callBusy);
  check('mismatched canonical authority refuses before permission or join', await page.evaluate(() => !window.fixture.captureRequests.length && !window.fixture.calls.some(c => c.method === 'post')));

  for (const departure of ['trueBackground', 'reset', 'navigation']) {
    await open();
    await page.evaluate(() => { window.fixture.deferCapture = true; });
    await page.getByRole('button', { name: 'Start fixture video', exact: true }).click();
    await page.waitForFunction(() => !!window.fixture.finishCapture);
    await page.evaluate(() => window.fixture.inactivePrompt());
    if (departure === 'navigation') await page.getByRole('button', { name: 'Feed', exact: true }).click();
    else await page.evaluate(kind => window.fixture[kind](), departure);
    await page.evaluate(() => window.fixture.finishCapture());
    await page.waitForFunction(() => window.fixture.stoppedTracks === 1);
    check(`${departure} during permission prevents all admission and releases late capture`, await page.evaluate(() => !window.fixture.calls.some(c => c.method === 'post') && !window.fixture.rooms.length));
  }
  check('no page errors', errors.length === 0); check('no external requests', external.length === 0);
  return { checks, errors, external, proof: 'actual React controller, SDK hook and video tiles; mocked HTTP/SDK/permissions; generated canvas only, no real camera/microphone/RTC' };
}
