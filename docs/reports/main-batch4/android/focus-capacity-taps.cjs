async initialPage => {
  const assert = (ok, message) => { if (!ok) throw Error(message); };
  const context = await initialPage.context().browser().newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  const cases = [];
  try {
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.addInitScript(() => {
      window.__focusEvents = [];
      const focus = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function (options) {
        if (this.matches('textarea, input[type="text"]')) window.__focusEvents.push({ type: 'focus-call', preventScroll: options?.preventScroll, activeBefore: this === document.activeElement });
        return focus.call(this, options);
      };
      document.addEventListener('focusin', event => {
        if (event.target.matches('textarea, input[type="text"]')) window.__focusEvents.push({ type: 'focusin' });
      });
      document.addEventListener('mousedown', event => window.__focusEvents.push({ type: 'mousedown-bubble', trusted: event.isTrusted, prevented: event.defaultPrevented }));
    });
    const reset = () => page.evaluate(() => { window.__focusEvents = []; });
    const events = () => page.evaluate(() => window.__focusEvents);
    const checkFocus = async (target, expected = true) => {
      await reset(); await target.tap();
      const log = await events();
      const calls = log.filter(e => e.type === 'focus-call');
      assert(calls.length === (expected ? 1 : 0), `Focus calls ${JSON.stringify(log)}`);
      if (expected) {
        assert(calls[0].preventScroll === true && !calls[0].activeBefore, 'New editable focus uses preventScroll once');
        assert(log.findIndex(e => e.type === 'focus-call') < log.findIndex(e => e.type === 'focusin'), 'PreventScroll supplied before focusin');
        assert(log.filter(e => e.type === 'focusin').length === 1, 'Default activation must not blur then focus a second time');
      }
      assert(log.some(e => e.type === 'mousedown-bubble' && e.trusted && !e.prevented), 'Trusted tap mousedown default remains available');
      return log;
    };
    for (const platform of ['ios', 'android']) {
      await page.goto(`http://127.0.0.1:4194/output/playwright/main-batch4-comments/caret.html?native=${platform}`);
      await page.waitForFunction(() => !!window.__fb3?.open);
      await page.evaluate(() => { window.__fb3.rows = [{ id: 'r1', text: 'Original comment', userId: 90001, canManage: true, author: { displayName: 'Fixture persona' } }]; window.__fb3.open('reader'); });
      const field = page.locator('.main-comments-sheet textarea');
      await page.getByText('Original comment', { exact: true }).waitFor();
      const firstTap = await checkFocus(field, platform === 'ios');
      await field.selectText(); // Replace the isolated draft carried across platform reloads.
      await page.keyboard.type('ordinary draft');
      await checkFocus(field, false);
      // Mouse selection is actual default browser editing, separate from native touch selection proof.
      await field.selectText();
      assert(await field.evaluate(n => n.selectionStart === 0 && n.selectionEnd === n.value.length), 'Default selection is intact');
      await reset();
      await field.dispatchEvent('compositionstart');
      await field.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true, keyCode: 229 });
      await field.dispatchEvent('compositionend');
      assert(await page.evaluate(() => window.__fb3.requests.every(r => r.method === 'get')), 'IME Enter creates no mutation');
      await page.getByRole('button', { name: 'Reply', exact: true }).tap();
      await page.getByRole('button', { name: 'Cancel reply', exact: true }).waitFor();
      assert(await field.evaluate(n => n === document.activeElement), 'Reply retains existing focus');
      await checkFocus(field, false);
      await page.getByRole('button', { name: 'Cancel reply', exact: true }).tap();
      assert(await field.inputValue() === 'ordinary draft', 'Reply cancellation restores ordinary draft');
      await page.getByRole('button', { name: 'Edit', exact: true }).tap();
      await page.getByRole('button', { name: 'Cancel edit', exact: true }).waitFor();
      assert(await field.inputValue() === 'Original comment', 'Edit loads canonical text');
      await checkFocus(field, false);
      await page.getByRole('button', { name: 'Cancel edit', exact: true }).tap();
      await page.locator('.main-comments-sheet').getByRole('button', { name: 'Close', exact: true }).tap();
      await page.waitForFunction(() => !document.querySelector('.main-comments-sheet') && !document.querySelector('#background').inert);
      assert(await page.evaluate(() => document.scrollingElement.scrollTop === 0), 'No browser root scroll');
      cases.push({ surface: 'comments', platform, firstTap, activeTapNoRefocus: true, selectionAndIme: true, replyEditDraft: true, closeRestored: true });
    }
    await page.goto('http://127.0.0.1:4194/output/playwright/main-batch4-create/index.html?native=ios');
    await page.locator('#open-create').tap();
    const name = page.getByPlaceholder('The Salt Line', { exact: true });
    const slug = page.getByPlaceholder('the-salt-line', { exact: true });
    const description = page.locator('.vg-descriptionField textarea');
    await name.waitFor();
    await checkFocus(name, false); // Existing initial focus is already preventScroll.
    const direct = await checkFocus(slug);
    const label = await checkFocus(page.locator('.vg-label').filter({ hasText: /^Verse title \/ name$/ }));
    await page.keyboard.type('Focus fixture');
    const lower = await checkFocus(description);
    await page.keyboard.type('Multiline\nfixture');
    await checkFocus(description, false);
    assert(await description.inputValue() === 'Multiline\nfixture', 'Multiline editing retained');
    const body = page.locator('.vg-body');
    assert(await body.evaluate(n => n.scrollTop > 0), 'Lower field uses form scroller');
    // User scrolling retires automatic reveal; resize must not snap it back.
    const userScroll = await body.evaluate(n => { n.dispatchEvent(new Event('touchmove', { bubbles: true })); n.scrollTop -= 60; n.style.height = `${n.clientHeight - 20}px`; return n.scrollTop; });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert(Math.abs(await body.evaluate(n => n.scrollTop) - userScroll) < 2, 'Later user scroll remains owned by user');
    assert(await page.evaluate(() => document.scrollingElement.scrollTop === 0), 'Create outer document static in browser');
    await page.getByRole('button', { name: 'Back', exact: true }).tap();
    await page.waitForFunction(() => !document.querySelector('.vg-root') && !document.querySelector('[inert]'));
    assert(await page.evaluate(() => window.__create.requests.every(r => r.method === 'get')), 'Create fixture made no mutations');
    cases.push({ surface: 'create', platform: 'ios', direct, label, lower, activeNoRefocus: true, multiline: true, userScroll, rootScroll: 0, cleanup: true });
    return { cases, limits: 'Desktop engines with native-platform predicate mocked. No iPhone keyboard, caret painting or native focus-pan closure.' };
  } finally { await context.close(); }
}
