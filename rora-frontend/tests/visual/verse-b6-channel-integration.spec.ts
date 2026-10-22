import { commandTextContrast } from '../fixtures/verse-b6-contrast.mjs';
import { commandContainment } from '../fixtures/verse-b6-containment.mjs';
import { writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { mockB6Channel } from './verse-b6-channel.fixture';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
const scaleText = (page, scale) => page.evaluate(scale => { document.documentElement.style.webkitTextSizeAdjust = `${scale * 100}%`; }, scale);
async function menu(page) { await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click(); await expect(page.locator('.v-command-panel-index-exit')).toBeVisible(); }
async function run(page, name) { await page.getByPlaceholder('Search commands').fill(name); await page.locator('[data-role="command-panel-item"]').filter({ hasText: name }).first().click(); }

for (const preset of ['foundry', 'porcelain']) for (const scale of [1, 2]) {
  test(`${preset} ${scale * 100}% Menu reports, restricted and access pages`, async ({ page }, info) => {
    const fixture = await mockB6Channel(page, 'switchboard', preset);
    const reports = [{ id: 17, status: 'open', reason: 'Needs review', details: 'A fixture report requiring a moderator decision.', target_type: 'message', reporter: { kind: 'member', isYou: false } }];
    await page.route(`**/verses/${fixture.id}/moderation/reports**`, route => route.fulfill({ json: { available: true, reports, nextCursor: null } }));
    await page.route(`**/verses/${fixture.id}/channels/restricted`, route => route.fulfill({ json: { available: true, channels: [{ id: 9102, label: 'Announcements', read_policy: 'members', write_policy: 'owner' }] } }));
    await page.goto(`/verse/${fixture.slug}/messages`); await scaleText(page, scale); await menu(page);
    const floorColor = await page.locator('.ch-phone').evaluate(el => getComputedStyle(el).backgroundColor);
    expect(await page.locator('.rd-command-page').evaluate(el => getComputedStyle(el).backgroundColor)).toBe(floorColor);
    const samples = [];
    const sample = async (name, selector) => {
      const target = page.locator(selector);
      const contrast = await target.evaluate(commandTextContrast);
      const geometry = await target.evaluate(commandContainment);
      samples.push({ name, contrast, geometry });
      writeFileSync(info.outputPath('measurements.json'), JSON.stringify(samples, null, 2));
      expect.soft(contrast.unsupported, name).toEqual([]);
      expect.soft(contrast.failures.map(row => ({ text: row.text, ratio: row.ratio })), name).toEqual([]);
      expect.soft(geometry.failures, name).toEqual([]);
    };
    await sample('menu', '.v-command-panel');
    await page.screenshot({ path: info.outputPath('menu.png') });
    await run(page, 'Open moderation queue');
    await expect(page.getByText('A fixture report requiring a moderator decision.')).toBeVisible();
    await expect(page.getByPlaceholder('Search commands')).toHaveCount(0);
    await expect(page.locator('[data-role="command-panel-item"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Resolve report 17', exact: true }).click();
    await page.getByRole('textbox', { name: 'Report decision note' }).fill('Reviewed in the isolated fixture');
    const root = page.locator('.rd-command-page');
    const boxes = await root.evaluate(el => {
      const outer = el.getBoundingClientRect();
      return [...el.querySelectorAll('.ch-tasks button, .ch-tasks h3, .ch-tasks article, .ch-tasks textarea')].filter(node => node.getClientRects().length).map(node => ({ text: node.textContent, left: node.getBoundingClientRect().left - outer.left, right: node.getBoundingClientRect().right - outer.right }));
    });
    for (const box of boxes) { expect(box.left, JSON.stringify(box)).toBeGreaterThanOrEqual(-1); expect(box.right, JSON.stringify(box)).toBeLessThanOrEqual(1); }
    await sample('report-note', '.ch-tasks');
    await page.screenshot({ path: info.outputPath('report-note.png') });
    await page.getByRole('button', { name: 'Cancel report decision' }).click();
    await page.getByRole('button', { name: 'Restricted channels', exact: true }).click();
    await expect(page.getByText('Reading: members. Posting: owner.')).toBeVisible();
    await sample('restricted', '.ch-tasks');
    await page.screenshot({ path: info.outputPath('restricted.png') });
    await page.getByRole('button', { name: 'Back to Verse menu' }).click();
    await run(page, 'Open access requests');
    await expect(page.locator('[data-role="channel-access-page"]')).toBeVisible();
    await expect(page.getByText('No access requests yet.')).toBeVisible();
    await sample('access', '.ch-tasks');
    await page.screenshot({ path: info.outputPath('access.png') });
  });
}

test('long history: empty filtered page, >100, newest refresh, latest, denial', async ({ page }) => {
  const fixture = await mockB6Channel(page);
  const cursors = []; let deny = false;
  const rows = (first, count) => Array.from({ length: count }, (_, i) => ({ id: `11111111-1111-4111-8111-${String(first + i).padStart(12, '0')}`,
    content: `History row ${first + i}`, created_at: new Date(Date.UTC(2026, 9, 21, 0, first + i)).toISOString(), sender_subaccount_id: 9002,
    sender: { id: 9002, profiledata: { name: 'Lena' } } }));
  await page.route('**/verses/chat/messages**', route => {
    const cursor = new URL(route.request().url()).searchParams.get('cursor'); cursors.push(cursor);
    if (deny) return route.fulfill({ status: 403, json: { code: 'CHAT_ACCESS_DENIED' } });
    const response = !cursor ? { messages: rows(101, 50), hasMore: true, nextCursor: 'opaque-a' }
      : cursor === 'opaque-a' ? { messages: [], hasMore: true, nextCursor: 'opaque-b' }
        : cursor === 'opaque-b' ? { messages: rows(51, 50), hasMore: true, nextCursor: 'opaque-c' }
          : { messages: rows(1, 50), hasMore: false, nextCursor: null };
    return route.fulfill({ json: response });
  });
  await page.goto(`/verse/${fixture.slug}/messages`);
  await page.locator('.ch-phone-channel').first().click();
  await expect(page.locator('.sbw-msg')).toHaveCount(50);
  await page.getByRole('button', { name: 'Earlier messages', exact: true }).click();
  await expect(page.getByText('Earlier messages · up to 100 at a time')).toBeVisible();
  await page.getByRole('button', { name: 'Earlier messages', exact: true }).click();
  await expect(page.locator('.sbw-msg')).toHaveCount(100);
  await page.getByRole('button', { name: 'Earlier messages', exact: true }).click();
  await expect(page.locator('.sbw-msg-text').first()).toHaveText('History row 1');
  await expect(page.locator('.sbw-msg')).toHaveCount(100);
  expect(cursors.filter(Boolean)).toEqual(['opaque-a', 'opaque-b', 'opaque-c']);
  await page.getByRole('button', { name: 'Return to latest messages and composer' }).click();
  await expect(page.locator('.sbw-msg-text').first()).toHaveText('History row 101');
  await expect(page.locator('.sbw-composer-input')).toBeVisible();
  deny = true;
  await page.getByRole('button', { name: 'Earlier messages', exact: true }).click();
  await expect(page.locator('.sbw-msg')).toHaveCount(0);
});

test('grants approve, unavailable, withdrawal and reload are truthful', async ({ page }) => {
  const fixture = await mockB6Channel(page);
  let requests = [{ id: 7, channel_id: 9101, user_id: 42, member: { subaccountId: 9042, displayName: 'Fixture Member' }, status: 'pending' }];
  let grants = []; let unavailable = true; const writes = [];
  fixture.recipeState.access_requests = requests;
  await page.route(`**/verses/${fixture.id}/accessRequests/7`, route => {
    writes.push(route.request().postDataJSON());
    if (unavailable) return route.fulfill({ status: 409, json: { code: 'ACCESS_APPROVAL_UNSUPPORTED' } });
    requests = [{ ...requests[0], status: 'approved' }]; grants = [{ id: 'g7', channelId: 9101, userId: 42, accessRequestId: 7, member: requests[0].member }];
    fixture.recipeState.access_requests = requests; fixture.recipeState.channel_grants = grants;
    return route.fulfill({ json: { request: requests[0], grant: { ...grants[0], status: 'active' } } });
  });
  await page.route(`**/verses/${fixture.id}/channels/9101/grants/42`, route => {
    grants = []; fixture.recipeState.channel_grants = grants; return route.fulfill({ json: { revoked: true, grant: { status: 'revoked' } } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await menu(page); await run(page, 'Open access requests');
  await page.getByRole('button', { name: 'Approve request 7' }).click();
  await page.getByRole('button', { name: 'Approve access', exact: true }).click();
  await expect(page.locator('[data-role="channel-access-page"]')).toContainText('No access was granted.');
  unavailable = false;
  await page.getByRole('button', { name: 'Approve request 7' }).click(); await page.getByRole('button', { name: 'Approve access', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Withdraw channel access for Fixture Member' })).toBeVisible();
  await page.getByRole('button', { name: 'Withdraw channel access for Fixture Member' }).click(); await page.getByRole('button', { name: 'Withdraw access', exact: true }).click();
  await expect(page.getByText('No individual channel grants.')).toBeVisible();
  expect(writes).toEqual([{ status: 'approved' }, { status: 'approved' }]);
});

for (const via of ['root', 'menu']) test(`Channel Hub ${via} exit retains the active Main origin after 28 minutes`, async ({ page }) => {
  const started = new Date('2026-10-21T06:00:00Z');
  await page.clock.setFixedTime(started);
  await page.addInitScript(() => sessionStorage.setItem('rora.main.deepLinkOrigin', JSON.stringify({
    path: '/main/verses?tab=joined', state: { openVerseHub: true }, scrollY: 220, scrollOwner: 'verseHub', accountId: '1001', createdAt: Date.now(),
  })));
  const fixture = await mockB6Channel(page);
  await page.goto(`/verse/${fixture.slug}/messages`);
  await expect(page.locator('.ch-phone')).toBeVisible();
  await page.clock.setFixedTime(new Date(started.getTime() + 28 * 60 * 1000));
  if (via === 'menu') await menu(page);
  await page.getByRole('button', { name: 'Exit Verse', exact: true }).last().click();
  await expect(page).toHaveURL(/\/main\/verses\?tab=joined$/);
  const value = await page.evaluate(() => ({ restore: history.state.usr.roraDeepLinkRestore, pending: sessionStorage.getItem('rora.main.deepLinkOrigin') }));
  expect(value.restore).toMatchObject({ scrollY: 220, scrollOwner: 'verseHub', accountId: '1001' });
  expect(value.pending).toBeNull();
});

for (const role of ['member', 'reviewer', 'owner']) test(`${role} Reports and owner-only destinations match authority`, async ({ page }) => {
  const fixture = await mockB6Channel(page);
  if (role !== 'owner') {
    fixture.verse.owner_user_id = 9999;
    fixture.subAcc.membership.role = 'member';
  }
  if (role === 'reviewer') {
    fixture.verse.governance.roles = [{ id: 'reviewer', label: 'Reviewer', capabilities: ['verse.moderation.review'] }];
    fixture.subAcc.membership.metadata = { custom_role: 'reviewer' };
  }
  let report = { id: 23, status: 'open', reason: 'Fixture report', details: 'Review this fixture.', target_type: 'message' };
  const writes = [];
  await page.route(`**/verses/${fixture.id}/moderation/reports**`, route => {
    if (route.request().method() === 'PATCH') {
      writes.push(route.request().postDataJSON()); report = { ...report, ...route.request().postDataJSON() };
      return route.fulfill({ json: { report } });
    }
    return route.fulfill({ json: { available: true, reports: [report], nextCursor: null } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await menu(page);
  if (role === 'member') {
    await expect(page.getByRole('navigation', { name: 'Verse menu sections' })).toContainText('Your resources');
    await expect(page.getByPlaceholder('Search commands')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Open access requests|Open moderation queue/ })).toHaveCount(0);
    return;
  }
  await page.getByPlaceholder('Search commands').fill('Open access requests');
  expect(await page.locator('[data-role="command-panel-item"]').filter({ hasText: 'Open access requests' }).count()).toBe(role === 'owner' ? 1 : 0);
  await page.getByPlaceholder('Search commands').fill('Open moderation queue');
  const queue = page.locator('[data-role="command-panel-item"]').filter({ hasText: 'Open moderation queue' });
  await queue.click();
  await expect(page.getByText('Review this fixture.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restricted channels', exact: true })).toHaveCount(role === 'owner' ? 1 : 0);
  await page.getByRole('button', { name: 'Review report 23', exact: true }).click();
  await page.getByRole('textbox', { name: 'Report decision note' }).fill('Fixture review');
  await page.getByRole('button', { name: 'Review report', exact: true }).click();
  await expect(page.locator('[data-role="channel-moderation-page"]')).toContainText('Report updated. The reported content has not changed.');
  expect(writes).toEqual([{ status: 'reviewing', resolution_note: 'Fixture review' }]);
});

test('channel activity requests the selected channel and preserves unavailable metrics', async ({ page }) => {
  const fixture = await mockB6Channel(page); const reads = [];
  await page.route(`**/verses/${fixture.id}/channels/*/analytics**`, route => {
    reads.push(new URL(route.request().url()).pathname);
    return route.fulfill({ json: { available: true, metrics: { messages: { state: 'ok', value: 123 }, active_senders: { state: 'unavailable' }, pins: { state: 'ok', value: 2 } } } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click(); await menu(page);
  await run(page, 'View channel activity');
  const section = page.getByRole('region', { name: 'Channel activity', exact: true });
  await expect(section).toContainText('123'); await expect(section).toContainText('Unavailable');
  expect(reads).toEqual([`/verses/${fixture.id}/channels/${fixture.wall.rooms[0].channels[0].id}/analytics`]);
});

test('unbound Channel Hub edits only accent and retains the full stored profile', async ({ page }) => {
  const fixture = await mockB6Channel(page);
  const stored = { accent: '#442211', density: 'compact', palette: 'legacy_kept', channelRowStyle: 'compact' };
  fixture.verse.manifest.recipe.designProfile = stored;
  fixture.verse.manifest.recipe.allowedDesignControls = { accent: { type: 'hex' }, palette: ['legacy_kept'], density: ['compact'] };
  const writes = [];
  await page.route(`**/verses/${fixture.id}/admin/config`, route => {
    const body = route.request().postDataJSON(); writes.push(body);
    fixture.verse.manifest.recipe.designProfile = body.builder_config.designProfile;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await menu(page); await run(page, 'Customize design');
  await expect(page.locator('[data-role="design-palette"]')).toHaveCount(0);
  await expect(page.locator('[data-role="design-density"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Custom accent', exact: true }).click();
  await page.locator('[data-role="design-accent"]').fill('#225577');
  await page.locator('[data-role="sheet-submit"]').click();
  await expect(page.getByText('Design updated.', { exact: true })).toBeVisible();
  expect(writes).toEqual([{ builder_config: { designProfile: { ...stored, accent: '#225577' } } }]);
});
