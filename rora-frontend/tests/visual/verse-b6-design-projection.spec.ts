import { test, expect } from '@playwright/test';
import { openReader, SLUG } from './reader-stabilization.fixture';
import { READER_PRESETS, resolveReaderPresentation } from '../../src/designStudio/core/recipes/reader/readerPresetCatalog.mjs';
import { READER_PRESETS_V2, resolveReaderPresentationV2 } from '../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs';

// Persisted server projections, including both frozen contract generations,
// must survive a reload into every phone composition without changing layout.
for (const layout of ['ink_archive', 'reading_room', 'broadsheet']) {
  for (const version of ['unbound', 'V1', 'V2']) test(`${layout} ${version}: persisted phone design and layout`, async ({ page }) => {
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    const surfaces = version === 'unbound' ? null : version === 'V1'
      ? resolveReaderPresentation(READER_PRESETS[0]) : resolveReaderPresentationV2(READER_PRESETS_V2[0]);
    await openReader(page, { width: 384, height: 832 }, 'owner', {
      layoutKey: `reader.layout.${layout}.v1`, presentationSurfaces: surfaces, verseTitle: 'Official fixture name', archiveDisplayName: 'A separate archive',
    });
    const root = page.locator(layout === 'ink_archive' ? '.rd-ink' : `.rd-phone-${layout}`);
    await expect(root).toHaveCount(1);
    const measure = () => root.evaluate(el => ({
      tokens: Object.fromEntries(Array.from((el as HTMLElement).style).filter(k => k.startsWith('--rdz-')).map(k => [k, (el as HTMLElement).style.getPropertyValue(k)])),
      background: getComputedStyle(el).backgroundColor,
      title: el.querySelector('.rd-chrome .nm')?.textContent,
    }));
    const before = await measure();
    expect(before.title).toBe('Official fixture name');
    expect(Object.keys(before.tokens).length > 0).toBe(version !== 'unbound');
    expect('--rdz-discussion-bg' in before.tokens).toBe(version === 'V2');
    await page.reload(); await expect(root).toBeVisible();
    expect(await measure()).toEqual(before);
    expect(page.url()).toContain(`/verse/${SLUG}/feed`);
  });
}
