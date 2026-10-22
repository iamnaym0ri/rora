import { test, expect } from '@playwright/test';
import { mockB6Channel } from './verse-b6-channel.fixture';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
async function open(page, name) {
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await task(page, name);
}
async function task(page, name) {
  await page.getByPlaceholder('Search commands').fill(name);
  await page.locator('[data-role="command-panel-item"]').filter({ hasText: name }).first().click();
}
async function refresh(page) {
  await page.clock.fastForward(6000);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
}
const request = { id: 7, channel_id: 9101, user_id: 424242, status: 'pending', member: { subaccountId: 9002, displayName: 'Lena in Kiln' } };
const report = { id: 17, status: 'open', reason: 'Fixture report', details: 'Private moderation detail', target_type: 'message' };
const actions = page => page.evaluate(() => JSON.parse(localStorage.getItem('rora.recovery.v1') || '{"rows":[]}').rows.filter(row => row.key.startsWith('command:')));
async function closeFailure(page) {
  const dialog = page.getByRole('dialog', { name: /Rora/ });
  if (await dialog.isVisible()) {
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
}

test('access lists use only Verse persona names, neutral null and Verse font', async ({ page }) => {
  const fixture = await mockB6Channel(page);
  fixture.recipeState.access_requests = [request, { ...request, id: 8, user_id: 777777, username: 'Forbidden Main fallback', member: null }];
  fixture.recipeState.channel_grants = [{ id: 'g1', channelId: 9101, userId: 424242, member: request.member }, { id: 'g2', channelId: 9101, userId: 777777, member: null }];
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open access requests');
  const names = page.locator('.ch-task-member');
  await expect(names).toHaveText(['Lena in Kiln', 'Former member', 'Lena in Kiln', 'Former member']);
  await expect(page.locator('[data-role="channel-access-page"]')).not.toContainText(/424242|777777|Forbidden Main/);
  await expect(page.getByRole('button', { name: 'Refresh channel access' })).toHaveCount(0);
  const fonts = await names.first().evaluate(el => ({ used: getComputedStyle(el).fontFamily, verse: getComputedStyle(el).getPropertyValue('--chdz-verse-title-font').trim() }));
  expect(fonts.verse).toBeTruthy(); expect(fonts.used).toContain(fonts.verse.split(',')[0].replaceAll('"', '').replaceAll("'", ''));
});

test('access decision survives ambiguous response and reopen, with no repeat PATCH', async ({ page }) => {
  const fixture = await mockB6Channel(page); fixture.recipeState.access_requests = [request];
  let writes = 0, readsFail = false;
  await page.route(`**/verses/${fixture.id}/recipeState`, route => readsFail ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: { recipe_state: fixture.recipeState } }));
  await page.route(`**/verses/${fixture.id}/accessRequests/7`, route => {
    writes++; readsFail = true;
    fixture.recipeState.access_requests = [{ ...request, status: 'approved' }];
    fixture.recipeState.channel_grants = [{ id: 'g1', channelId: 9101, userId: 424242, accessRequestId: 7, member: request.member }];
    return route.abort();
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open access requests');
  await page.getByRole('button', { name: 'Approve request 7' }).click(); await page.getByRole('button', { name: 'Approve access', exact: true }).click();
  await expect(page.getByText('A previous decision is awaiting confirmation.', { exact: false })).toBeVisible();
  await expect(page.locator('[data-role="channel-access-page"]')).toContainText('The update could not be confirmed.');
  expect(await actions(page)).toHaveLength(1);
  await expect(page.getByRole('button', { name: 'Retry channel access' })).toBeEnabled();
  await closeFailure(page);
  await page.getByRole('button', { name: 'Back to Verse menu' }).click();
  readsFail = false; await task(page, 'Open access requests');
  await expect(page.getByRole('button', { name: 'Withdraw channel access for Lena in Kiln' })).toBeEnabled();
  await expect.poll(() => actions(page)).toHaveLength(0); expect(writes).toBe(1);
});

test('pending access remains unresolved after a read that does not prove the requested grant', async ({ page }) => {
  const fixture = await mockB6Channel(page); fixture.recipeState.access_requests = [request]; let writes = 0;
  await page.route(`**/verses/${fixture.id}/accessRequests/7`, route => { writes++; return route.abort(); });
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open access requests');
  await page.getByRole('button', { name: 'Approve request 7' }).click(); await page.getByRole('button', { name: 'Approve access', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Approve request 7' })).toBeDisabled();
  await expect(page.locator('[data-role="channel-access-page"]')).toContainText('The update could not be confirmed.');
  await expect(page.getByRole('button', { name: 'Retry channel access' })).toBeEnabled();
  await closeFailure(page);
  await page.getByRole('button', { name: 'Back to Verse menu' }).click(); await task(page, 'Open access requests');
  await expect(page.getByRole('button', { name: 'Approve request 7' })).toBeDisabled();
  await page.getByRole('button', { name: 'Retry channel access' }).click();
  expect(writes).toBe(1); expect(await actions(page)).toHaveLength(1);
});

test('access warm error retains names, Retry recovers and definitive denial removes rows', async ({ page }) => {
  await page.clock.install();
  const fixture = await mockB6Channel(page); fixture.recipeState.access_requests = [request]; let status = 200;
  await page.route(`**/verses/${fixture.id}/recipeState`, route => route.fulfill({ status, json: status === 200 ? { recipe_state: fixture.recipeState } : {} }));
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open access requests');
  await expect(page.getByText('Lena in Kiln', { exact: true })).toBeVisible();
  status = 503; await refresh(page);
  await expect(page.getByRole('button', { name: 'Retry channel access' })).toBeVisible();
  await expect(page.getByText('Lena in Kiln', { exact: true })).toBeVisible();
  status = 200; await page.getByRole('button', { name: 'Retry channel access' }).click();
  await expect(page.getByRole('button', { name: 'Retry channel access' })).toHaveCount(0);
  status = 403; await refresh(page);
  await expect(page.getByText('Lena in Kiln', { exact: true })).toHaveCount(0);
});

test('report note survives nested Back and leave/reopen; background is isolated', async ({ page }) => {
  const fixture = await mockB6Channel(page);
  await page.route(`**/verses/${fixture.id}/moderation/reports**`, route => route.fulfill({ json: { available: true, reports: [report], nextCursor: null } }));
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open moderation queue');
  await page.getByRole('button', { name: 'Resolve report 17', exact: true }).click();
  await page.getByRole('textbox', { name: 'Report decision note' }).fill('Keep this review draft');
  expect(await page.locator('.ch-task-nav').evaluate(el => Boolean(el.closest('[inert]')))).toBe(true);
  await page.getByRole('button', { name: 'Back to Verse menu' }).click();
  await expect(page.getByRole('textbox', { name: 'Report decision note' })).toHaveCount(0);
  await expect(page.getByText('Private moderation detail')).toBeVisible();
  await page.getByRole('button', { name: 'Back to Verse menu' }).click(); await task(page, 'Open moderation queue');
  await page.getByRole('button', { name: 'Resolve report 17', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Report decision note' })).toHaveValue('Keep this review draft');
  await page.getByRole('button', { name: 'Cancel report decision' }).click();
  await expect(page.getByRole('button', { name: 'Refresh moderation' })).toHaveCount(0);
});

for (const outcome of ['confirmed', 'unchanged', 'different-note', 'missing', 'not-ready']) test(`report by-id recovery ${outcome} never replays a write`, async ({ page }) => {
  const fixture = await mockB6Channel(page); let phase = 'initial', writes = 0, statusReads = 0;
  await page.route(`**/verses/${fixture.id}/moderation/reports**`, route => {
    if (route.request().method() === 'PATCH') { writes++; phase = 'failed-read'; return route.abort(); }
    if (new URL(route.request().url()).pathname.endsWith('/17')) {
      statusReads++;
      if (phase === 'failed-read') return route.fulfill({ status: 503, json: { code: 'REPORT_READ_FAILED' } });
      if (outcome === 'missing' || outcome === 'not-ready') return route.fulfill({ status: 404, json: { code: 'REPORT_NOT_FOUND', available: outcome !== 'not-ready' } });
      return route.fulfill({ json: { available: true, report: outcome === 'unchanged' ? report : { ...report, status: 'reviewing', resolution_note: outcome === 'confirmed' ? 'Exact pending note' : 'Another decision' } } });
    }
    // Older report leaves the current queue entirely after the ambiguous write.
    return route.fulfill({ json: { available: true, reports: phase === 'initial' ? [report] : [], nextCursor: null } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open moderation queue');
  await page.getByRole('button', { name: 'Review report 17', exact: true }).click();
  await page.getByRole('textbox', { name: 'Report decision note' }).fill('Exact pending note');
  await page.getByRole('button', { name: 'Review report', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Retry moderation' })).toBeEnabled();
  await expect.poll(() => actions(page)).toHaveLength(1);
  await closeFailure(page);
  // The by-id failed read is handled locally and never misreported as absence.
  const failures = await page.evaluate(async () => (await import('/src/api/serviceNoticeStore.js')).serviceNotices.getSnapshot().failures.map(row => row.ticket));
  expect(failures.filter(ticket => ticket.path.endsWith('/17') && ticket.method.toLowerCase() === 'get')).toEqual([]);
  await page.getByRole('button', { name: 'Back to Verse menu' }).click(); phase = 'recovered'; await task(page, 'Open moderation queue');
  if (outcome === 'not-ready') {
    await expect(page.getByRole('button', { name: 'Retry moderation' })).toBeEnabled();
    expect(await actions(page)).toHaveLength(1);
  } else {
    await expect.poll(() => actions(page)).toHaveLength(0);
    await expect(page.getByText(outcome === 'confirmed' ? 'The report’s current decision is confirmed.'
      : outcome === 'unchanged' ? 'The decision was not applied. Review the report before trying again.'
        : outcome === 'missing' ? 'This report is no longer available. Your note has been kept.'
          : 'The report is now reviewing. Your note has been kept.', { exact: true })).toBeVisible();
  }
  const drafts = await page.evaluate(() => JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.filter(row => row.type === 'draft'));
  expect(drafts.some(row => row.value?.['17'] === 'Exact pending note')).toBe(outcome !== 'confirmed');
  expect(writes).toBe(1); expect(statusReads).toBeGreaterThanOrEqual(2);
});

test('activity quiet warm refresh preserves metrics during failure then removes them on denial', async ({ page }) => {
  await page.clock.install();
  const fixture = await mockB6Channel(page); let status = 200;
  await page.route(`**/verses/${fixture.id}/channels/*/analytics**`, route => route.fulfill({ status, json: { available: true, metrics: { messages: { state: 'ok', value: 123 } } } }));
  await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click(); await open(page, 'View channel activity');
  await expect(page.getByText('123', { exact: true })).toBeVisible();
  status = 503; await refresh(page);
  await expect(page.getByRole('button', { name: 'Retry channel activity' })).toBeVisible();
  await expect(page.getByText('123', { exact: true })).toBeVisible();
  status = 403; await page.getByRole('button', { name: 'Retry channel activity' }).click();
  await expect(page.getByText('123', { exact: true })).toHaveCount(0);
  await expect(page.getByText('You no longer have access to this page.')).toBeVisible();
});

test('journal storage refusal prevents an access write', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'rora.recovery.v1') throw new DOMException('Fixture quota', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  });
  const fixture = await mockB6Channel(page); fixture.recipeState.access_requests = [request]; let writes = 0;
  await page.route(`**/verses/${fixture.id}/accessRequests/7`, route => { writes++; return route.fulfill({ json: {} }); });
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open access requests');
  await page.getByRole('button', { name: 'Approve request 7' }).click(); await page.getByRole('button', { name: 'Approve access', exact: true }).click();
  await expect(page.locator('[data-role="channel-access-page"]')).toContainText('No request was sent.');
  expect(writes).toBe(0);
});

test('report read denial clears detail and closes an unsent decision while preserving its draft', async ({ page }) => {
  await page.clock.install();
  const fixture = await mockB6Channel(page); let denied = false;
  await page.route(`**/verses/${fixture.id}/moderation/reports**`, route => route.fulfill({ status: denied ? 403 : 200, json: { available: true, reports: [report], nextCursor: null } }));
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open moderation queue');
  await page.getByRole('button', { name: 'Review report 17', exact: true }).click();
  await page.getByRole('textbox', { name: 'Report decision note' }).fill('Unsent private note');
  denied = true; await refresh(page);
  await expect(page.getByRole('textbox', { name: 'Report decision note' })).toHaveCount(0);
  await expect(page.getByText('Private moderation detail')).toHaveCount(0);
  await expect(page.getByText('You no longer have access to this page.')).toBeVisible();
  const drafts = await page.evaluate(() => JSON.parse(localStorage.getItem('rora.recovery.v1')).rows.filter(row => row.type === 'draft'));
  expect(drafts.some(row => row.value?.['17'] === 'Unsent private note')).toBe(true);
});

test('moderation pagination and scroll survive a quiet refresh', async ({ page }) => {
  await page.clock.install();
  const fixture = await mockB6Channel(page); let reads = 0;
  await page.route(`**/verses/${fixture.id}/moderation/reports**`, route => {
    reads++;
    const older = new URL(route.request().url()).searchParams.has('cursor');
    return route.fulfill({ json: { available: true, reports: Array.from({ length: 25 }, (_, i) => ({ ...report, id: i + (older ? 26 : 1), details: `Fixture detail ${i + (older ? 26 : 1)}` })), nextCursor: older ? null : 'opaque-next' } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await open(page, 'Open moderation queue');
  await page.getByRole('button', { name: 'Load more reports' }).click();
  await expect(page.locator('[data-report-id]')).toHaveCount(50);
  const scroller = page.locator('.v-command-panel-content');
  await scroller.evaluate(el => { el.scrollTop = 240; });
  const before = await scroller.evaluate(el => el.scrollTop); expect(before).toBeGreaterThan(0);
  const priorReads = reads; await refresh(page);
  await expect.poll(() => reads).toBe(priorReads + 2);
  await expect(page.locator('[data-report-id]')).toHaveCount(50);
  expect(await scroller.evaluate(el => el.scrollTop)).toBe(before);
});


test('Verse task read failure stays local; the opt-out cannot suppress a Main failure', async ({ page }) => {
  await page.clock.install();
  const fixture = await mockB6Channel(page); let failed = false;
  await page.route(`**/verses/${fixture.id}/channels/*/analytics**`, route => route.fulfill({ status: failed ? 503 : 200, json: { available: true, metrics: { messages: { state: 'ok', value: 99 } } } }));
  await page.route('**/rora/main/b6-fixture-no-service', route => route.fulfill({ status: 503, json: {} }));
  await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click(); await open(page, 'View channel activity');
  await expect(page.getByText('99', { exact: true })).toBeVisible(); failed = true; await refresh(page);
  await expect(page.getByRole('button', { name: 'Retry channel activity' })).toBeVisible();
  const failures = () => page.evaluate(async () => (await import('/src/api/serviceNoticeStore.js')).serviceNotices.getSnapshot().failures.map(row => row.ticket.path));
  expect(await failures()).toEqual([]);
  await page.evaluate(async () => {
    const { default: client } = await import('/src/axios.jsx');
    await client.get('/rora/main/b6-fixture-no-service', { roraLocalVerseRead: true }).catch(() => {});
  });
  expect(await failures()).toEqual(['/rora/main/b6-fixture-no-service']);
});
