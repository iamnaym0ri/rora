async page => {
  const assert = (value, message) => { if (!value) throw Error(message); };
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.setViewportSize({ width: 414, height: 896 });
  await page.addInitScript(() => {
    const vv = new EventTarget();
    Object.assign(vv, { height: 896, width: 414, offsetTop: 0, scale: 1 });
    let height = 896;
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { get: () => height, configurable: true });
    window.setGeometry = (next, inner) => { Object.assign(vv, next); height = inner; vv.dispatchEvent(new Event('resize')); vv.dispatchEvent(new Event('scroll')); };
  });
  await page.goto('http://127.0.0.1:4194/output/playwright/main-batch4-create/index.html');
  await page.locator('#open-create').click();
  await page.waitForFunction(() => document.querySelector('.vg-body') && document.querySelector('.fixture-background').inert);
  const start = await page.evaluate(() => ({ focus: document.activeElement.hasAttribute('data-create-initial-focus'), body: getComputedStyle(document.body).position, rootScroll: document.scrollingElement.scrollTop }));
  assert(start.focus && start.body === 'fixed' && start.rootScroll === 0, 'initial focus/static root');
  await page.evaluate(() => window.setGeometry({ height: 508, offsetTop: 283.5 }, 613));
  await page.waitForFunction(() => document.querySelector('.vg-root').hasAttribute('data-keyboard-open'));
  await page.locator('.vg-slug input').focus();
  await page.waitForFunction(() => {
    const body = document.querySelector('.vg-body').getBoundingClientRect(), input = document.querySelector('.vg-slug input').getBoundingClientRect();
    return input.top >= body.top && input.bottom <= body.bottom;
  });
  const lower = page.locator('.vg-descriptionField textarea');
  await lower.focus();
  await page.waitForFunction(() => {
    const body = document.querySelector('.vg-body').getBoundingClientRect(), input = document.querySelector('.vg-descriptionField textarea').getBoundingClientRect();
    return input.top >= body.top && input.bottom <= body.bottom;
  });
  const measured = await page.evaluate(() => {
    const root = document.querySelector('.vg-root'), panel = document.querySelector('.vg-panel'), body = document.querySelector('.vg-body'), input = document.querySelector('.vg-descriptionField textarea');
    return { root: root.getBoundingClientRect().toJSON(), panel: panel.getBoundingClientRect().toJSON(), input: input.getBoundingClientRect().toJSON(), body: body.getBoundingClientRect().toJSON(), paddingBottom: getComputedStyle(panel).paddingBottom, labelFont: getComputedStyle(document.querySelector('.vg-descriptionField > .vg-label')).fontSize, inputFont: getComputedStyle(input).fontSize, emptyPreviewTouch: [...document.querySelectorAll('.vg-visual-preview,.vg-visual-preview-hero')].map(node => getComputedStyle(node).touchAction), inert: document.querySelector('.fixture-background').inert, rootBackground: getComputedStyle(root).backgroundColor };
  });
  assert(measured.root.height === 896 && measured.panel.height === 508 && measured.panel.top === 284, 'outer coverage vs rounded visual panel');
  assert(measured.paddingBottom === '0px' && measured.inputFont === '16px' && measured.labelFont === '14px', 'keyboard inset and type sizes');
  assert(measured.emptyPreviewTouch.every(value => value === 'pan-y') && measured.inert, 'empty previews scroll / background isolated');
  await lower.fill('zz\nzz\nzz\nzz\nzz');
  await lower.evaluate(node => node.setSelectionRange(3, 5));
  await page.evaluate(() => window.setGeometry({ offsetTop: 214 }, 682));
  await page.waitForFunction(() => document.querySelector('.vg-root').style.getPropertyValue('--mobile-visible-top') === '214px');
  assert(await lower.evaluate(node => node.selectionStart === 3 && node.selectionEnd === 5), 'selection preserved');
  await page.evaluate(() => {
    const body = document.querySelector('.vg-body'); body.dispatchEvent(new WheelEvent('wheel')); body.scrollTop -= 200; window.userPosition = body.scrollTop;
    window.setGeometry({ height: 480 }, 682);
  });
  await page.waitForFunction(() => document.querySelector('.vg-panel').getBoundingClientRect().height === 480);
  // Two paint frames after geometry/ResizeObserver callbacks: no reveal loop.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert(await page.evaluate(() => document.querySelector('.vg-body').scrollTop === window.userPosition), 'user scroll retained across later geometry');
  await page.evaluate(() => window.setGeometry({ height: 896, offsetTop: 0 }, 896));
  await page.waitForFunction(() => !document.querySelector('.vg-root').hasAttribute('data-keyboard-open'));
  await page.evaluate(() => window.setGeometry({ height: 508, offsetTop: 0 }, 896));
  await page.waitForFunction(() => document.querySelector('.vg-root').hasAttribute('data-keyboard-open'));
  await page.waitForFunction(() => {
    const body = document.querySelector('.vg-body').getBoundingClientRect(), input = document.querySelector('.vg-descriptionField textarea').getBoundingClientRect();
    return input.top >= body.top && input.bottom <= body.bottom;
  });
  await lower.fill('');
  await page.evaluate(() => window.setGeometry({ height: 896, offsetTop: 0 }, 896));
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.vg-root') && document.activeElement.id === 'open-create');
  const cleanup = await page.evaluate(() => ({ inert: document.querySelectorAll('[inert]').length, touchAction: document.body.style.touchAction, scroll: document.scrollingElement.scrollTop, requests: window.__create.requests, clicks: window.__create.backgroundClicks }));
  assert(!cleanup.inert && !cleanup.touchAction && !cleanup.scroll && !cleanup.clicks && cleanup.requests.every(r => r.method === 'get'), 'cleanup/no writes');
  await page.evaluate(() => window.__create.leave());
  await page.waitForFunction(() => getComputedStyle(document.body).position !== 'fixed');
  return { simulatedGeometryOnly: true, start, measured, selectionPreserved: true, laterUserScrollPreserved: true, reopenReveal: true, cleanup };
}
