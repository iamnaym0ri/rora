import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_SLUG } from './showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
import { commandTextContrast } from '../fixtures/verse-b6-contrast.mjs';

for (const layout of ['homeRail', 'promenade', 'cabinet']) for (const palette of ['whiteCube', 'mossAtelier']) {
  test(`${layout} ${palette} every composer input stays contained and retains its draft`, async ({ page }, info) => {
    const surfaces = {};
    for (const entry of SHOWCASE_PRESETS.find(p => p.presetKey.includes(`.${palette}.`)).entries) (surfaces[entry.surfaceKey] ||= {})[entry.propertyKey] = entry.value;
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await mockAuthenticatedApi(page); await mockFixtureArt(page);
    await mockShowcaseApi(page, { role: 'owner', onboarding: false, layoutKey: `showcase.layout.${layout}.v1`, presentationSurfaces: surfaces });
    await page.goto(`/verse/${SHOWCASE_SLUG}/feed`);
    await page.getByRole('button', { name: 'Open Verse menu' }).click();
    await page.getByPlaceholder('Search commands').fill('Add a new work');
    await page.getByRole('button', { name: /^Add a new work/ }).click();
    await page.getByRole('button', { name: 'Advanced details' }).click();
    const editor = page.locator('[data-role="showcase-composer"]');
    const inputs = editor.locator('input:not([type=file]):not([type=checkbox]), textarea');
    expect(await inputs.count()).toBe(11);
    const readings = [];
    for (const scale of [1, 2]) {
      if (scale === 2) await editor.evaluate(el => {
        const sizes = [...el.querySelectorAll('*')].map(node => [node, parseFloat(getComputedStyle(node).fontSize)]);
        for (const [node, size] of sizes) node.style.setProperty('font-size', `${size * 2}px`, 'important');
      });
      await page.setViewportSize({ width: 384, height: 474 });
      for (let i = 0; i < await inputs.count(); i++) {
        const input = inputs.nth(i);
        await input.fill(i === 10 ? 'A retained process note.' : i === 9 ? '1' : `Field ${i}`);
        await expect.poll(() => input.evaluate(el => {
          let parent = el.parentElement;
          while (parent && !/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) parent = parent.parentElement;
          if (!parent) return false;
          const field = el.getBoundingClientRect(), box = parent.getBoundingClientRect();
          return field.left >= box.left - 1 && field.right <= box.right + 1 && field.top >= box.top - 1 && (field.bottom <= box.bottom + 1 || field.height > box.height - 16);
        })).toBe(true);
        readings.push({ scale, id: await input.getAttribute('id'), outerScroll: await page.evaluate(() => window.scrollY) });
      }
      const contrast = await editor.evaluate(commandTextContrast);
      expect(contrast.failures.filter(row => !row.disabled).map(row => ({ text: row.text, ratio: row.ratio }))).toEqual([]);
      await page.screenshot({ path: info.outputPath(`editor-${scale * 100}.png`) });
      await page.setViewportSize({ width: 384, height: 832 });
    }
    expect(readings.every(row => row.outerScroll === 0)).toBe(true);
    await info.attach('input-containment', { body: JSON.stringify(readings, null, 2), contentType: 'application/json' });
    await page.getByRole('button', { name: 'Close editor and keep draft' }).click();
    await page.getByRole('button', { name: 'Open Verse menu' }).click();
    await page.getByPlaceholder('Search commands').fill('Add a new work');
    await page.getByRole('button', { name: /^Add a new work/ }).click();
    await expect(page.locator('#sw-compose-title')).toHaveValue('Field 0');
    await page.getByRole('button', { name: 'Advanced details' }).click();
    await expect(page.locator('#sw-compose-process')).toHaveValue('A retained process note.');
  });
}
