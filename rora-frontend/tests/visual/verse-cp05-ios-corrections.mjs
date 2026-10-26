async page => {
  const output = 'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp05-installed-evidence', results = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  for (const scale of ['100','200']) for (const variant of ['role-refused','role-in-use','revision-conflict']) {
    await page.goto(`http://127.0.0.1:4197/?reset=1&family=cp04&variant=${variant}&scale=${scale}&recipe=channel_hub`);
    await page.getByRole('button', { name: 'Roles Choose what each role can do' }).click();
    await page.getByRole('button', { name: 'Helper 1 members', exact: true }).click();
    await page.getByLabel('Role name', { exact: true }).fill('Helper retained draft');
    await page.getByRole('button', { name: 'Save role', exact: true }).click();
    const notice = page.locator('.cp-task-page p[role=status]').filter({ hasText: /role limit|still assigned|changed since|role is in use|New volunteers/ }).first();
    await notice.waitFor();
    // Two frames permit the settlement effect's reveal, with no focus call.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const bounds = await notice.boundingBox();
    if (!bounds || bounds.y + bounds.height < 50 || bounds.y > 820) throw new Error('refusal is offscreen');
    if (await page.getByLabel('Role name', { exact: true }).inputValue() !== 'Helper retained draft') throw new Error('draft lost');
    const requests = await page.evaluate(() => window.__CP04_FIXTURE__.requests);
    if (requests.filter(r => r.method === 'put').length !== 1) throw new Error('automatic role resend');
    await page.screenshot({ path: `${output}/roles-${variant}-${scale}.png` });
    await page.getByLabel('Role name', { exact: true }).fill('Still typing');
    if (!await page.getByLabel('Role name', { exact: true }).evaluate(e => e === document.activeElement)) throw new Error('typing focus moved');
    results.push({ variant, scale, notice: await notice.innerText(), bounds, requests, retained: true, typingFocus: true });
  }
  await page.goto('http://127.0.0.1:4197/?reset=1&family=cp04&page=reports&recipe=showcase_wall');
  await page.locator('.cp-task-row').first().click();
  await page.getByRole('button', { name: 'Remove resource', exact: true }).click();
  await page.getByRole('textbox', { name: 'Report decision note', exact: true }).fill('The saved decision note');
  await page.getByRole('button', { name: 'Confirm content change', exact: true }).click();
  await page.getByRole('button', { name: 'Restore resource', exact: true }).click();
  if (await page.getByRole('textbox', { name: 'Report decision note', exact: true }).count()) throw new Error('unsupported note still offered');
  await page.getByText('The previous report decision and its note stay unchanged.', { exact: true }).waitFor();
  await page.screenshot({ path: `${output}/final-report-no-note.png` });
  await page.getByRole('button', { name: 'Confirm content change', exact: true }).click();
  await page.getByText('Resource restoration confirmed.', { exact: true }).waitFor();
  const report = await page.evaluate(() => ({ requests: window.__CP04_FIXTURE__.requests.filter(r => r.method === 'patch'), reports: window.__CP04_FIXTURE__.data.reports }));
  if (JSON.stringify(report.requests.at(-1).body) !== JSON.stringify({ resolution_action: 'restore_target' })) throw new Error('action-only payload changed');
  if (!report.reports.some(r => r.resolution_note === 'The saved decision note')) throw new Error('previous decision note changed');
  if (errors.length) throw new Error(JSON.stringify(errors));
  return { results, report, errors };
}
