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
  // Owner, 9 Nov 2026 (2.2.11): the preflight asks for the microphone only; the camera's own capture is its request.
  check('video intent reaches the microphone-only preflight; no admission while inactive', await page.evaluate(() => {
    const f = window.fixture; return f.captureRequests[0].audio && !f.captureRequests[0].video && !f.calls.some(c => c.method === 'post');
  }));
  await page.evaluate(() => window.fixture.foreground()); await connected();
  check('owned iOS prompt survives: video create, unmuted mic and enabled camera', await page.evaluate(() => window.fixture.calls.find(c => c.url.endsWith('/create'))?.body.video === true && window.fixture.state.media.micEnabled));
  await page.waitForFunction(() => [...document.querySelectorAll('.call-person-media video')].filter(v => v.videoWidth > 0).length >= 2);
  check('actual local and remote video tiles render benign generated tracks', true);
  // Owner, 10 Nov 2026: a camera flip button, avatar-sized, at the island's right end, while this phone's camera is on.
  const flipButton = page.locator('[data-role="call-flip-camera"]');
  await flipButton.waitFor();
  check('camera flip: avatar-sized at the island right end, offers the back camera', await page.evaluate(() => {
    const b = document.querySelector('[data-role="call-flip-camera"]'), island = b.closest('.call-participant-island');
    const r = b.getBoundingClientRect(), i = island.getBoundingClientRect(), avatar = island.querySelector('.call-mini-person').getBoundingClientRect();
    return Math.round(r.width) === Math.round(avatar.width) && Math.round(r.height) === Math.round(avatar.height) && i.right - r.right <= 7 && r.left > avatar.left
      && b.getAttribute('aria-label') === 'Switch to the back camera';
  }));
  await flipButton.click();
  await page.waitForFunction(() => document.querySelector('[data-role="call-flip-camera"]')?.getAttribute('aria-label') === 'Switch to the front camera');
  check('flip restarts the live camera on the back camera', await page.evaluate(() => window.fixture.restarts?.at(-1)?.facingMode === 'environment' && window.fixture.state.media.camEnabled));
  // PS-FUNC-IOS-782 (iMac #2370): after the switch the own preview must keep playing (no 'Video unavailable').
  await page.waitForTimeout(1500);
  check('own preview keeps playing after the flip', await page.evaluate(() => {
    const own = [...document.querySelectorAll('.call-video-grid video')].filter(v => v.srcObject && v.srcObject.getVideoTracks()[0]?.readyState === 'live');
    return own.length >= 2 && own.every(v => v.classList.contains('is-playing')) && ![...document.querySelectorAll('.call-video-loading')].some(n => /unavailable/i.test(n.textContent));
  }));
  check('flip keeps the capture size (720p ideal, not the browser default)', await page.evaluate(() => window.fixture.restarts?.at(-1)?.resolution?.width === 1280 && window.fixture.restarts.at(-1).resolution.height === 720));
  await flipButton.click();
  await page.waitForFunction(() => document.querySelector('[data-role="call-flip-camera"]')?.getAttribute('aria-label') === 'Switch to the back camera');
  check('flip again returns to the front camera', await page.evaluate(() => window.fixture.restarts?.at(-1)?.facingMode === 'user'));
  await page.evaluate(async () => { window.fixture.deferCapture = false; await window.fixture.call.toggleMic(); await window.fixture.call.retryCallConnection(); });
  await connected();
  check('fresh-token reconnect keeps video and explicit microphone mute', await page.evaluate(() => !window.fixture.state.media.micEnabled && window.fixture.state.media.camEnabled));

  await open();
  await page.getByRole('button', { name: 'Start fixture call', exact: true }).click();
  await page.waitForFunction(() => window.fixture.state.status === 'connected');
  await page.evaluate(() => window.fixture.call.handleVideoCallClick()); await connected();
  check('Video in an existing voice call turns the camera on through its own capture (no camera preflight)', await page.evaluate(() => window.fixture.state.media.camEnabled && window.fixture.captureRequests.every(r => !r.video)));

  await open();
  await page.getByRole('button', { name: 'Feed', exact: true }).click();
  await page.evaluate(() => { window.fixture.deferState = true; });
  await page.getByRole('button', { name: 'Answer fixture video', exact: true }).click();
  await page.locator('.call-scene').waitFor();
  check('pickup renders full call scene over original Feed while canonical read is pending', await page.evaluate(() => window.fixture.state.route === '/main/feed' && window.fixture.state.admission && !window.fixture.state.session));
  await page.evaluate(() => { window.fixture.deferState = false; window.fixture.finishState(); }); await connected();
  check('direct pickup keeps video and never navigates through DM', await page.evaluate(() => window.fixture.state.route === '/main/feed' && window.fixture.state.media.camEnabled && window.fixture.captureRequests.every(r => !r.video)));
  await page.getByRole('button', { name: 'End call', exact: true }).click();
  await page.waitForFunction(() => !window.fixture.state.session && !window.fixture.state.admission);
  check('hang-up leaves original Feed in place and sends authoritative leave', await page.evaluate(() => window.fixture.state.route === '/main/feed' && window.fixture.calls.some(c => c.url.endsWith('/leave'))));

  await open();
  await page.evaluate(() => { window.fixture.wrongThread = true; });
  await page.getByRole('button', { name: 'Answer fixture video', exact: true }).click();
  await page.waitForFunction(() => window.fixture.calls.some(c => c.url.endsWith('/state')) && !window.fixture.call.callBusy);
  check('mismatched canonical authority refuses before permission or join', await page.evaluate(() => !window.fixture.captureRequests.length && !window.fixture.calls.some(c => c.method === 'post')));

  await open();
  await page.evaluate(() => { window.fixture.deferState = true; });
  await page.getByRole('button', { name: 'Answer fixture timeline', exact: true }).click();
  await page.locator('.call-scene').waitFor();
  check('timeline answer opens the full connecting scene before state or permissions resolve', await page.evaluate(() => window.fixture.state.admission && !window.fixture.captureRequests.length));
  await page.evaluate(() => { window.fixture.deferState = false; window.fixture.finishState(); }); await connected();
  check('timeline stale voice card uses canonical video for the camera capture and live tiles', await page.evaluate(() => window.fixture.captureRequests.every(r => !r.video) && window.fixture.state.media.camEnabled && window.fixture.state.media.micEnabled));

  await open();
  await page.evaluate(() => { window.fixture.video = false; });
  await page.getByRole('button', { name: 'Answer fixture video', exact: true }).click();
  await page.waitForFunction(() => window.fixture.state.status === 'connected');
  check('incoming stale video hint cannot override canonical voice intent', await page.evaluate(() => !window.fixture.captureRequests.some(r => r.video) && !window.fixture.state.media.camEnabled));

  await open();
  await page.evaluate(() => { window.fixture.joinError = { status: 503, data: { code: 'call_state_unavailable' } }; });
  await page.getByRole('button', { name: 'Answer fixture timeline', exact: true }).click();
  await page.getByRole('button', { name: 'Try again', exact: true }).waitFor();
  const beforeRetry = await page.evaluate(() => window.fixture.calls.length);
  await page.evaluate(() => { window.fixture.joinError = null; });
  await page.getByRole('button', { name: 'Try again', exact: true }).click(); await connected();
  check('lost join explicit retry reads state before repeating join and token, preserves video', await page.evaluate(start => {
    const calls = window.fixture.calls.slice(start).filter(c => /\/(state|join|token)$/.test(c.url));
    const join = calls.findIndex(c => c.url.endsWith('/join')), token = calls.findIndex(c => c.url.endsWith('/token'));
    return join > 0 && token > join && calls.slice(0, join).some(c => c.url.endsWith('/state'))
      && calls.filter(c => c.url.endsWith('/join')).length === 1
      && window.fixture.state.media.camEnabled && window.fixture.state.media.micEnabled;
  }, beforeRetry));

  for (const [status, code] of [[400, 'call_ended'], [403, 'call_not_allowed'], [404, 'call_unknown']]) {
    await open();
    await page.evaluate(value => { window.fixture.joinError = value; }, { status, data: { code } });
    await page.getByRole('button', { name: 'Answer fixture timeline', exact: true }).click();
    await page.waitForFunction(() => window.fixture.call.callRefused);
    check(`${code} stops admission without a token or retry`, await page.evaluate(() => !window.fixture.calls.some(c => c.url.endsWith('/token')) && window.fixture.calls.filter(c => c.url.endsWith('/join')).length === 1));
  }

  await open(); await page.evaluate(() => window.fixture.reset());
  await page.getByRole('button', { name: 'Answer fixture video', exact: true }).click();
  check('old-account incoming action cannot capture or join', await page.evaluate(() => !window.fixture.captureRequests.length && !window.fixture.calls.some(c => c.method === 'post')));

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
