async page => {
  const out = 'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-preflight-evidence/';
  const checks = [], errors = [], external = [];
  const check = (condition, label) => { if (!condition) throw new Error(label); };
  await page.setViewportSize({ width: 384, height: 832 });
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (!route.request().url().startsWith('http://127.0.0.1:4197/') && !route.request().url().startsWith('data:')) {
      external.push(route.request().url()); return route.abort();
    }
    return route.continue();
  });
  for (const recipe of ['reader', 'hub', 'showcase']) {
    for (const variant of ['normal', 'large200']) {
      await page.goto(`http://127.0.0.1:4197/verse/71?page=role&recipe=${recipe}&variant=${variant}`);
      await page.getByRole('textbox', { name: 'Role name', exact: true }).fill('HelperX');
      await page.getByRole('button', { name: 'Back to previous page' }).click();
      const sheet = page.getByRole('dialog', { name: 'Keep editing?', exact: true });
      await sheet.waitFor();
      const geometry = await sheet.evaluate(node => {
        const box = node.getBoundingClientRect();
        const primary = getComputedStyle(node.querySelector('.cp-leave-primary'));
        const secondary = getComputedStyle(node.querySelector('.cp-leave-actions button:last-child'));
        return { top: box.top, bottom: box.bottom, width: box.width, outer: window.scrollY,
          primaryBackground: primary.backgroundColor, secondaryBackground: secondary.backgroundColor,
          focusedInside: node.contains(document.activeElement), scrim: getComputedStyle(node.parentElement.querySelector('.main-mobile-scrim')).backgroundColor };
      });
      check(Math.abs(geometry.bottom - 832) < 2 && geometry.width <= 384, 'sheet must sit at the bottom within the viewport');
      check(geometry.focusedInside && geometry.outer === 0, 'sheet owns focus without outer scroll');
      check(geometry.primaryBackground !== geometry.secondaryBackground, 'Keep editing must be primary');
      check(geometry.scrim !== 'rgba(0, 0, 0, 0)', 'page must be dimmed');
      await page.screenshot({ path: `${out}${recipe}-${variant}-leave-sheet.png` });
      await sheet.getByRole('button', { name: 'Keep editing', exact: true }).click();
      await sheet.waitFor({ state: 'hidden' });
      check(await page.getByRole('textbox', { name: 'Role name', exact: true }).inputValue() === 'HelperX', 'keep draft');
      await page.getByRole('button', { name: 'Back to previous page' }).click();
      await sheet.waitFor();
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'hidden' });
      check(await page.getByRole('textbox', { name: 'Role name', exact: true }).inputValue() === 'HelperX', 'Escape keeps draft and page');
      await page.getByRole('button', { name: 'Back to previous page' }).click();
      await sheet.getByRole('button', { name: 'Discard changes', exact: true }).click();
      await page.getByRole('heading', { name: 'Overview', exact: true }).waitFor();
      const proof = await page.evaluate(() => window.__CP02_FIXTURE__.requests);
      check(proof.every(item => item.method === 'get'), 'leave guard never writes');
      checks.push({ recipe, variant, kind: 'leave-sheet-keep-escape-discard', geometry, writes: 0 });
    }
  }
  for (const [variant, expected] of [['grantsUnavailable', 'Current access is unknown.'], ['grantsCapped', 'Older grants may not appear here.'], ['empty', 'No individual channel grants.']]) {
    await page.goto(`http://127.0.0.1:4197/verse/71?page=accessProduction&recipe=hub&variant=${variant}`);
    await page.getByText(expected, { exact: false }).waitFor();
    const text = await page.locator('[data-role="channel-access-page"]').innerText();
    if (variant === 'grantsUnavailable') check(!text.includes('No individual channel grants.'), 'unknown must not mean empty');
    await page.screenshot({ path: `${out}hub-${variant}.png` });
    checks.push({ variant, kind: 'actual-access-page', text });
  }
  await page.goto('http://127.0.0.1:4197/verse/71?page=report&recipe=reader&variant=ownerConflict');
  await page.getByRole('button', { name: 'Resolve report', exact: true }).click();
  await page.getByText('Already resolved by the owner.', { exact: true }).waitFor();
  await page.screenshot({ path: `${out}reader-owner-conflict.png` });
  const reportProof = await page.evaluate(() => window.__CP02_FIXTURE__.requests);
  check(reportProof.filter(item => item.method === 'patch').length === 1, 'conflict is one PATCH, never resend');
  checks.push({ kind: 'owner-conflict', requests: reportProof });
  await page.goto('http://127.0.0.1:4197/verse/71?page=health&recipe=showcase');
  await page.getByText(/Newest check: 26 Sep 2026/).waitFor();
  await page.screenshot({ path: `${out}showcase-health-sep.png` });
  checks.push({ kind: 'health-date', text: await page.locator('[data-role="health-verdict"]').innerText() });
  check(errors.length === 0, JSON.stringify(errors)); check(external.length === 0, JSON.stringify(external));
  return { checks, errors, external };
}
