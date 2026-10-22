import { test, expect } from '@playwright/test';
import { mockB6Channel } from './verse-b6-channel.fixture';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
const rows = (first, channelId = 9101) => Array.from({ length: 50 }, (_, i) => ({
  id: `11111111-1111-4111-8111-${String(first + i).padStart(12, '0')}`, channel_id: channelId,
  content: `History row ${first + i}`, created_at: new Date(Date.UTC(2026, 9, 21, 0, first + i)).toISOString(),
  sender_subaccount_id: 9002, sender: { id: 9002, profiledata: { name: 'Lena' } },
}));
async function firstVisible(page) {
  return page.locator('.sbw-stage-scroll').evaluate(root => {
    const edge = root.getBoundingClientRect().top;
    const row = [...root.querySelectorAll('[data-message-id]')].find(el => el.getBoundingClientRect().bottom > edge);
    return { id: row?.getAttribute('data-message-id'), top: row?.getBoundingClientRect().top };
  });
}

for (const moved of [false, true]) test(`history prepend preserves ${moved ? 'new user position during request' : 'the visible reading anchor'}`, async ({ page }) => {
  const fixture = await mockB6Channel(page);
  let release; let waiting = false;
  await page.route('**/verses/chat/messages**', async route => {
    const older = new URL(route.request().url()).searchParams.has('cursor');
    if (older) { waiting = true; await new Promise(resolve => { release = resolve; }); }
    await route.fulfill({ json: { messages: rows(older ? 51 : 101), hasMore: !older, nextCursor: older ? null : 'opaque-older' } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click();
  await expect(page.locator('.sbw-msg')).toHaveCount(50);
  const before = await firstVisible(page);
  await page.getByRole('button', { name: 'Earlier messages', exact: true }).click();
  await expect.poll(() => waiting).toBe(true);
  let anchor = before;
  if (moved) {
    await page.locator('.sbw-stage-scroll').evaluate(el => { el.scrollTop = 420; });
    await expect.poll(async () => (await firstVisible(page)).id).not.toBe(before.id);
    anchor = await firstVisible(page);
  }
  release();
  await expect(page.locator('.sbw-msg')).toHaveCount(100);
  const top = await page.locator(`[data-message-id="${anchor.id}"]`).evaluate(el => el.getBoundingClientRect().top);
  expect(Math.abs(top - anchor.top)).toBeLessThan(3);
});

test('late history response from the prior channel cannot enter the next channel', async ({ page }) => {
  const fixture = await mockB6Channel(page);
  const first = fixture.wall.rooms[0].channels[0].id, second = fixture.wall.rooms[0].channels[1].id;
  let release; let waiting = false;
  await page.route('**/verses/chat/messages**', async route => {
    const url = new URL(route.request().url()), channel = Number(url.searchParams.get('channel_id'));
    if (channel === first && url.searchParams.has('cursor')) {
      waiting = true; await new Promise(resolve => { release = resolve; });
      await route.fulfill({ json: { messages: rows(51, first), hasMore: false, nextCursor: null } }).catch(() => {}); return;
    }
    await route.fulfill({ json: { messages: rows(channel === second ? 201 : 101, channel), hasMore: true, nextCursor: 'opaque-older' } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click();
  await page.getByRole('button', { name: 'Earlier messages', exact: true }).click(); await expect.poll(() => waiting).toBe(true);
  await page.getByRole('button', { name: 'Back', exact: true }).click(); await page.locator('.ch-phone-channel').nth(1).click();
  await expect(page.locator('.sbw-msg-text').first()).toHaveText('History row 201');
  release();
  await expect(page.locator('.sbw-msg')).toHaveCount(50);
  await expect(page.locator('.sbw-msg-text').first()).toHaveText('History row 201');
  await expect(page.locator('.sbw-stage-scroll')).not.toContainText('History row 51');
});
