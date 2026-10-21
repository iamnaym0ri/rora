import { test, expect } from '@playwright/test';
import { commandTextContrast } from '../fixtures/verse-b6-contrast.mjs';
import { mockB6Channel, hubLayouts } from './verse-b6-channel.fixture';
import { CHANNEL_HUB_CONTEXT_SCENES as scenes } from '../../src/blocks/features/channel-hub/contracts/fixtures/contextScenes.js';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));

for (const layout of hubLayouts) {
  for (const palette of ['foundry', 'porcelain']) test(`${layout} ${palette} successful People, Material and References context loads`, async ({ page }) => {
    const fixture = await mockB6Channel(page, layout, palette);
    const channel = fixture.wall.rooms[0].channels[0];
    const remap = value => {
      if (Array.isArray(value)) return value.map(remap);
      if (!value || typeof value !== 'object') return value;
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'verseId' ? fixture.id : key === 'roomId' ? channel.roomId : key === 'channelId' ? channel.id : remap(item)]));
    };
    const bodies = { people: remap(scenes.peoplePages[41][0]), material: remap(scenes.materialPages[41][0]), references: remap(scenes.referencePages[41][0]) };
    const reads = [];
    await page.route(`**/verses/${fixture.id}/channel-hub/context/**`, route => {
      const url = new URL(route.request().url()), pane = url.pathname.split('/').at(-1);
      reads.push(pane);
      return route.fulfill({ json: bodies[pane] });
    });
    await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click();
    for (const [label, text] of [['People', 'Member 41-2'], ['Material', 'Resource 41-1'], ['References', 'Reference 41-2']]) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.getByText(text, { exact: true })).toBeVisible();
      const contrast = await page.locator('.ch-phone').evaluate(commandTextContrast);
      expect(contrast.failures.filter(row => !row.disabled && row.chain.every(c => Number(c.opacity) > 0)).map(r => ({ text: r.text, ratio: r.ratio }))).toEqual([]);
      await page.getByRole('button', { name: /Close (People|Material|References?|context)/i }).click();
    }
    expect(reads).toEqual(['people', 'material', 'references']);
  });

  test(`${layout} composer draft survives direct root exit and re-entry`, async ({ page }) => {
    const fixture = await mockB6Channel(page, layout);
    await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click();
    await page.locator('.sbw-composer-input').fill(`Unsent ${layout} draft`);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Exit Verse', exact: true }).click();
    await expect(page).toHaveURL(/\/main/);
    await page.goto(`/verse/${fixture.slug}/messages`);
    await expect(page.locator('.ch-phone')).toBeVisible();
    // Re-entry asynchronously restores the selected channel; wait for that live owner.
    await expect(page.locator('.sbw-composer-input')).toHaveValue(`Unsent ${layout} draft`);
  });
}
