import { test, expect } from '@playwright/test';
import { mockB6Channel, hubLayouts } from './verse-b6-channel.fixture';
import { CHANNEL_HUB_CONTEXT_SCENES as scenes } from '../../src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));

for (const layout of hubLayouts) for (const [pane, label, text] of [
  ['people', 'People', 'Member 41-2'], ['material', 'Material', 'Resource 41-1'], ['references', 'References', 'Reference 41-2'],
]) test(`${layout} ${pane} drops loaded private context after denial`, async ({ page }) => {
  const fixture = await mockB6Channel(page, layout);
  const channel = fixture.wall.rooms[0].channels[0];
  const remap = value => {
    if (Array.isArray(value)) return value.map(remap);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'verseId' ? fixture.id : key === 'roomId' ? channel.roomId : key === 'channelId' ? channel.id : remap(item)]));
  };
  const body = remap(scenes[{ people: 'peoplePages', material: 'materialPages', references: 'referencePages' }[pane]][41][0]);
  let denied = false, reads = 0;
  await page.route(`**/verses/${fixture.id}/channel-hub/context/${pane}**`, route => {
    reads++;
    return route.fulfill(denied ? { status: 403, json: { code: 'FORBIDDEN', message: 'private reason must not render' } } : { json: body });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click();
  await page.getByRole('button', { name: label, exact: true }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  denied = true;
  // Existing opaque continuation triggers a real controller read with retained rows.
  await page.locator('.sbw-ctx-more-btn').click();
  await expect(page.getByText('Not available to you', { exact: true })).toBeVisible();
  await expect(page.getByText(text, { exact: true })).toHaveCount(0);
  await expect(page.getByText('private reason must not render', { exact: true })).toHaveCount(0);
  await expect(page.locator('.sbw-ctx-retry,.sbw-ctx-more-btn')).toHaveCount(0);
  expect(reads).toBe(2);
  await page.getByRole('button', { name: /Close (People|Material|References?|context)/i }).click();
  await expect(page.locator('.sbw-composer-input')).toBeVisible();
});
