async page => {
  const base = 'http://127.0.0.1:4195/output/playwright/main-batch4-attachments';
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const external = [], errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:4195' || ['blob:', 'data:'].includes(url.protocol)) return route.continue();
    external.push(url.origin); return route.abort();
  });
  await page.goto(`${base}/index.html`);
  await page.waitForFunction(() => typeof window.__attach?.pick === 'function');
  await page.evaluate(async base => {
    const files = await Promise.all([['clip.mov', 'video/quicktime'], ['clip.mp4', 'video/mp4'], ['photo.png', 'image/png']].map(async ([name, type]) =>
      new File([await (await fetch(`${base}/${name}`)).blob()], name, { type })));
    window.__attach.pick(files);
  }, base);
  await page.waitForFunction(() => document.querySelectorAll('.main-chat-compose-file').length === 3);
  await page.waitForFunction(() => [...document.querySelectorAll('video')].every(v => v.readyState >= 2) || document.querySelector('.main-chat-compose-preview-error'));
  const supported = await page.locator('.main-chat-compose-preview-error').count() === 0;
  let frames = null;
  if (supported) {
    await page.waitForFunction(() => [...document.querySelectorAll('.main-chat-compose-preview video')].length === 2 &&
      [...document.querySelectorAll('.main-chat-compose-preview video')].every(v => v.readyState >= 2 && !v.seeking && v.currentTime > 0));
    frames = await page.locator('.main-chat-compose-preview video').evaluateAll(videos => videos.map(v => {
      const canvas = document.createElement('canvas'); canvas.width = 16; canvas.height = 12;
      const c = canvas.getContext('2d'); c.drawImage(v, 0, 0, 16, 12);
      const bytes = c.getImageData(0, 0, 16, 12).data;
      return { name: v.getAttribute('aria-label'), time: v.currentTime, paused: v.paused, dimensions: [v.videoWidth,v.videoHeight],
        visiblePixels: [...bytes].filter((b,i) => i % 4 !== 3 && b > 32).length, autoplay: v.autoplay, preload: v.preload };
    }));
    check(frames.every(f => f.paused && !f.autoplay && f.visiblePixels > 0 && f.time <= 0.0011), 'No bounded initial frame before Play');
    await page.getByRole('button', { name: 'Play preview of clip.mov', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.15);
    await page.getByRole('button', { name: 'Play preview of clip.mp4', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('video')].filter(v => !v.paused).length === 1 && document.querySelector('video').paused);
  } else {
    await page.getByText('Video preview unavailable').first().waitFor();
  }
  const before = await page.evaluate(() => window.__attach.snapshot().files.map(f => f.id));
  await page.evaluate(() => window.__attach.pick([]));
  check(JSON.stringify(before) === JSON.stringify(await page.evaluate(() => window.__attach.snapshot().files.map(f => f.id))), 'Cancel changed selection');
  await page.getByRole('button', { name: 'Remove clip.mov', exact: true }).click();
  await page.evaluate(() => window.__attach.unmount());
  await page.waitForFunction(() => window.__attach.created.every(row => window.__attach.revoked.includes(row.url)));
  const cleanup = await page.evaluate(() => ({ created: window.__attach.created.length, revoked: window.__attach.revoked.length, sends: window.__attach.sends }));
  check(!errors.length && !external.length && cleanup.sends === 0, JSON.stringify({errors,external,cleanup}));
  return { frames, nativeMovStillRequired: true, codecSupported: supported, cancelPreserved: true, cleanup, errors, external };
}
