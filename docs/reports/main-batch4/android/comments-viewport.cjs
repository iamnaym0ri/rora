async page => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const origin = 'http://127.0.0.1:4194';
  const errors = []; page.on('pageerror', error => errors.push(String(error)));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort('blockedbyclient'));
  await page.setViewportSize({ width: 414, height: 896 });
  await page.addInitScript(() => {
    const vv = new EventTarget();
    Object.assign(vv, { height: 896, offsetTop: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: vv });
    window.__viewport = (height, top) => { Object.assign(vv, { height, offsetTop: top }); vv.dispatchEvent(new Event('resize')); };
  });
  await page.goto(`${origin}/output/playwright/main-batch4-comments/caret.html`);
  await page.waitForFunction(() => !!window.__fb3?.open);
  await page.evaluate(() => {
    window.__fb3.rows = Array.from({ length: 14 }, (_, n) => ({ id: `row${n}`, text: `Row ${n}`, userId: 90001, canManage: true, author: { displayName: 'Fixture persona' } }));
    document.querySelector('#background').scrollTop = 120;
    window.__clicks = 0;
    document.querySelector('#share').addEventListener('click', () => window.__clicks++);
  });
  await page.locator('#open').evaluate(node => node.focus({ preventScroll: true }));
  await page.evaluate(() => window.__fb3.open('reader'));
  const sheet = page.locator('.main-comments-sheet');
  const input = sheet.locator('textarea');
  await sheet.getByText('Row 0', { exact: true }).waitFor();
  const read = () => page.evaluate(() => {
    const s = document.querySelector('.main-comments-sheet'), v = s.parentElement, l = v.parentElement;
    const rect = n => { const r = n.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; };
    const f = s.querySelector('textarea');
    return { sheet: rect(s), viewport: rect(v), layer: rect(l), scrim: rect(l.querySelector('.main-mobile-scrim')),
      keyboard: s.closest('main').dataset.mobileKeyboard, transition: getComputedStyle(s).transitionProperty,
      transform: getComputedStyle(s).transform, bodyTouchAction: getComputedStyle(document.body).touchAction,
      active: document.activeElement === f, selection: [f.selectionStart, f.selectionEnd], text: f.value,
      backgroundInert: document.querySelector('#background').inert, backgroundScroll: document.querySelector('#background').scrollTop,
      rootScroll: document.scrollingElement.scrollTop, after: getComputedStyle(v, '::after').backgroundColor };
  });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.main-comments-sheet')).transform === 'none');
  const closed = await read();
  assert(Math.abs(closed.sheet.height - 424) < 1, 'Initial half detent');
  assert(closed.backgroundInert, 'Outer layer must own background isolation');
  assert(!closed.transition.includes('height'), 'Passive layout must not animate height');
  await input.fill('Selection remains');
  await input.evaluate(node => { node.setSelectionRange(2, 9); node.focus({ preventScroll: true }); });
  await page.evaluate(() => window.__viewport(508, 0));
  await page.waitForFunction(() => document.querySelector('main').dataset.mobileKeyboard === 'open');
  await page.waitForFunction(() => Math.abs(document.querySelector('.main-comments-sheet').getBoundingClientRect().bottom - 508) < 1);
  const typing = await read();
  assert(typing.layer.height === 896 && typing.scrim.height === 896, 'Full layer/scrim must survive keyboard shrink');
  assert(typing.active && typing.selection.join() === '2,9' && typing.text === 'Selection remains', 'Viewport changed selection/focus/text');
  assert(typing.bodyTouchAction !== 'none', 'Main lock globally disabled native touch gestures');
  assert(typing.sheet.height <= 460 && typing.sheet.height > 380, 'Bounded typing detent');
  assert(typing.after !== 'rgba(0, 0, 0, 0)', 'Opaque accessory backing');
  assert(await page.locator('#background').evaluate(n => { n.querySelector('#share').focus(); return document.activeElement.id !== 'share'; }), 'Inert focus escape');
  await page.evaluate(() => window.scrollTo(0, 300));
  assert((await read()).rootScroll === 0, 'Root document scrolled');
  // The comments body is an intentional scroller. No global touch prevention.
  await sheet.locator('.main-mobile-sheet-body').hover();
  await page.mouse.wheel(0, 450);
  await page.waitForFunction(() => document.querySelector('.main-comments-sheet .main-mobile-sheet-body').scrollTop > 0);
  assert((await read()).backgroundScroll === 120, 'Scroll chained to background');
  await input.focus();
  await input.evaluate(n => n.setSelectionRange(2, 9));
  await page.setViewportSize({ width: 414, height: 508 });
  await page.evaluate(() => window.__viewport(508, 388));
  await page.waitForFunction(() => document.querySelector('main').style.getPropertyValue('--mobile-keyboard-inset') === '0px');
  const panned = await read();
  assert(panned.sheet.bottom === 508 && panned.active && panned.selection.join() === '2,9', 'Reported iOS panned coordinates');
  // Pointer drag is still handle-only and neither ends editing nor dismisses.
  const handle = sheet.locator('.main-mobile-sheet-handle');
  await handle.evaluate(n => n.addEventListener('pointerdown', event => { n.dataset.probePointer = event.pointerId; }, { once: true }));
  const bounds = await handle.boundingBox();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down(); await page.mouse.move(bounds.x + bounds.width / 2, bounds.y - 50, { steps: 3 });
  await handle.evaluate(n => n.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: Number(n.dataset.probePointer) })));
  await page.mouse.up();
  assert(await sheet.evaluate(n => !n.style.height && !n.style.transform), 'Cancelled handle drag retained inline geometry');
  await handle.focus(); await handle.press('Enter');
  assert(await sheet.getAttribute('data-sheet-expanded') === 'true', 'Full detent failed');
  await page.evaluate(() => window.__fb3.openShare());
  const child = page.locator('.main-share-sheet-overlay'); await child.waitFor();
  assert(await sheet.evaluate(n => !!n.closest('[inert]')), 'Child must isolate whole comments layer');
  await child.locator('.main-share-sheet-close').click(); await child.waitFor({ state: 'detached' });
  assert(await sheet.evaluate(n => !n.closest('[inert]')), 'Child close did not restore comments');
  assert(await input.inputValue() === 'Selection remains', 'Child erased draft');
  await page.setViewportSize({ width: 414, height: 896 });
  await page.evaluate(() => window.__viewport(896, 0));
  await page.waitForFunction(() => document.querySelector('main').dataset.mobileKeyboard === 'closed');
  await input.evaluate(n => n.blur());
  await handle.focus(); await handle.press('Enter');
  assert(await sheet.getAttribute('data-sheet-expanded') === 'false', 'Half detent failed');
  await sheet.getByRole('button', { name: 'Close', exact: true }).click(); await sheet.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.activeElement.id === 'open');
  const cleanup = await page.evaluate(() => ({ inert: document.querySelectorAll('[inert]').length, dialogs: document.querySelectorAll('[role=dialog]').length, touch: document.body.style.touchAction, overflow: document.body.style.overflow, root: document.scrollingElement.scrollTop, scroll: document.querySelector('#background').scrollTop, clicks: window.__clicks }));
  assert(!cleanup.inert && !cleanup.dialogs && !cleanup.touch && !cleanup.overflow && !cleanup.root && !cleanup.clicks && cleanup.scroll === 120, 'Close cleanup/isolation failed');
  await page.locator('#open').click(); await sheet.waitFor();
  assert(await input.inputValue() === 'Selection remains', 'Ordinary draft lost');
  assert(await sheet.getAttribute('data-sheet-expanded') === 'false', 'Reopen detent wrong');
  await page.evaluate(() => window.__viewport(508, 0));
  await page.waitForFunction(() => document.querySelector('.main-comments-sheet').getBoundingClientRect().bottom === 508);
  // Space below the resized panel still belongs to the outer modal scrim.
  const hit = await page.evaluate(() => document.elementFromPoint(20, 650)?.className);
  assert(String(hit).includes('main-mobile-scrim'), 'Keyboard accessory area escaped modal hit coverage');
  await page.mouse.click(20, 650); await sheet.waitFor({ state: 'detached' });
  assert(await page.evaluate(() => window.__clicks === 0 && !document.querySelector('[inert]')), 'Scrim tap activated underlying content or left lock');
  const requestMethods = await page.evaluate(() => [...new Set(window.__fb3.requests.map(r => r.method))]);
  assert(requestMethods.every(m => m === 'get'), 'Unexpected mutation');
  assert(!errors.length, `Unexpected page errors: ${errors}`);
  return { closed, typing, panned, cleanup, accessoryHit: hit, requestMethods, errors, nativeCaretCertified: false, syntheticViewport: true };
}
