async page => {
  const css = __CSS__;
  const bridge = __BRIDGE__;
  const normalizedBridge = bridge.replace(/\r\n/g, '\n');
  const marker = normalizedBridge.slice(normalizedBridge.indexOf('if (isNativeTrial()) {\n  document.documentElement'), normalizedBridge.indexOf('\nexport default function NativePlatformBridge'));
  if (!marker.includes('data-rora-platform')) throw new Error('Bootstrap marker not found');
  const cases = [];
  for (const [platform, installed] of [['android', true], ['ios', true], ['web', false], ['android', false]]) {
    await page.setContent('<!doctype html><html><head></head><body><button id="button">Button <svg width="12" height="12"><circle r="5" cx="6" cy="6"/></svg></button><a href="#anchor">Link</a><div role="button" tabindex="0">Custom action</div><details><summary>Details</summary>Body</details><input aria-label="Editable text" value="Text remains selectable"><div id="portal"><button>Portal control</button></div><button id="pressed" class="main-sheet-close">X</button></body></html>');
    await page.addStyleTag({ content: css });
    await page.evaluate(() => { document.body.className = 'main-shell-root'; document.querySelector('#pressed').className = 'main-subtle-close'; });
    await page.evaluate(({ platform, installed, marker }) => {
      document.documentElement.removeAttribute('data-rora-app');
      document.documentElement.removeAttribute('data-rora-platform');
      Function('isNativeTrial', 'Capacitor', marker)(() => installed, { getPlatform: () => platform });
      window.clicks = 0;
      document.querySelector('#button').addEventListener('click', () => { window.clicks += 1; });
    }, { platform, installed, marker });
    const result = await page.evaluate(() => ({ marker: document.documentElement.dataset.roraPlatform || null, highlights: [...document.querySelectorAll('button,a,[role="button"],summary,svg,#portal')].map(node => ({ tag: node.tagName, color: getComputedStyle(node).webkitTapHighlightColor })), selection: getComputedStyle(document.querySelector('input')).userSelect }));
    const android = installed && platform === 'android';
    if (result.highlights.some(item => (item.color === 'rgba(0, 0, 0, 0)') !== android)) throw new Error('Wrong highlight scope ' + JSON.stringify(result));
    await page.locator('#button').click();
    if (await page.evaluate(() => window.clicks) !== 1) throw new Error('Activation changed');
    await page.locator('input').focus();
    await page.keyboard.press('Control+a');
    const selection = await page.locator('input').evaluate(node => node.selectionEnd - node.selectionStart);
    if (!selection) throw new Error('Selection lost');
    await page.locator('a').focus();
    await page.keyboard.press('Shift+Tab');
    const focus = await page.locator('#button').evaluate(node => ({ visible: node.matches(':focus-visible'), outline: getComputedStyle(node).outlineStyle, width: getComputedStyle(node).outlineWidth }));
    if (!focus.visible || focus.outline === 'none' || focus.width === '0px') throw new Error('Keyboard focus lost: ' + JSON.stringify(focus));
    const bounds = await page.locator('#pressed').boundingBox();
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    const active = await page.locator('#pressed').evaluate(node => ({ active: node.matches(':active'), filter: getComputedStyle(node).filter, transform: getComputedStyle(node).transform }));
    await page.mouse.up();
    if (!active.active || active.filter !== 'brightness(0.88)' || active.transform === 'none') throw new Error('Own press feedback lost: ' + JSON.stringify(active));
    cases.push({ platform, installed, ...result, activationCount: 1, selectionLength: selection, focus, active });
  }
  return { passed: true, scope: 'Chromium isolated CSS + exact native marker block; platform predicates supplied, no device installation', cases };
}
