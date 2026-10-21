import { expect, test } from '@playwright/test';
import { openReader, work } from './reader-stabilization.fixture';
import { READER_PRESETS_V2, resolveReaderPresentationV2 } from '../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs';
import { resolveReaderPresentation, READER_PRESETS } from '../../src/designStudio/core/recipes/reader/readerPresetCatalog.mjs';

const phone = { width: 384, height: 832 };
const prose = Array.from({ length: 55 }, (_, i) => `Paragraph ${i + 1}. A library holds the questions of the people who read it. The margins give each thought room to grow, and each return offers a different way to see what came before.`).join('\n\n');
const works = Array.from({ length: 16 }, (_, i) => work(9001 + i, `A place for thought ${i + 1}`, 'Essays', { body: prose }));

test.beforeEach(async ({ page }) => {
  // There are no live identities or API calls. The existing fixture handlers
  // sit above this deny-by-default network boundary.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
});

async function insets(page) {
  await page.addStyleTag({ content: '.rora-verse-runtime { --verse-safe-top: 36px !important; --verse-safe-bottom: 48px !important; }' });
}

test('continuous reading, fitted Focus and return to the same live list', async ({ page }) => {
  await openReader(page, phone, 'owner', { worksOverride: works });
  await insets(page);
  const scroll = page.locator('.rd-ink .rd-scroll');
  const row = page.locator('[data-role="worklist"] .rd-work-open').nth(6);
  await row.scrollIntoViewIfNeeded();
  const listTop = await scroll.evaluate(e => e.scrollTop);
  expect(listTop).toBeGreaterThan(500);
  await row.click();
  await expect(page.locator('.rd-continuous')).toBeVisible();
  await expect.poll(() => scroll.evaluate(e => e.scrollTop)).toBe(0);
  expect(await page.locator('.rd-continuous').evaluate(e => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
  const start = await page.locator('.rd-rv-head').boundingBox();
  expect(start!.y).toBeGreaterThan(36);
  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  const body = page.locator('.rd-paged');
  await expect(body).toBeVisible();
  const bounds = await body.boundingBox();
  expect(bounds!.height).toBeGreaterThan(150);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(phone.height - 48);
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.locator('.rd-page-turner')).toContainText('Page 2 of');
  await page.keyboard.press('Escape');
  await expect(page.locator('.rd-continuous')).toBeVisible();
  const more = page.getByRole('button', { name: 'More', exact: true });
  await more.click();
  await expect(page.getByRole('dialog', { name: 'Reading options', exact: true })).toBeVisible();
  expect(await page.locator('.rd-phone-menu').evaluate(e => Boolean(e.closest('[inert]')))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(more).toBeFocused();
  expect(await page.locator('.rd-phone-menu').evaluate(e => Boolean(e.closest('[inert]')))).toBe(false);
  await page.locator('[data-role="reader-back"]').click();
  await expect.poll(() => scroll.evaluate(e => e.scrollTop)).toBeCloseTo(listTop, 0);
  await page.getByRole('button', { name: 'Exit Verse to Rora', exact: true }).click();
  await expect(page).toHaveURL(/\/main(?:\/|$|\?)/);
});

test('late Hub content restores its element and then yields to new movement', async ({ page }) => {
  await openReader(page, phone, 'member');
  const values = await page.evaluate(async () => {
    // Exercise browser Resize/MutationObserver delivery with a replaced
    // loading placeholder; this does not claim a physical Main journey.
    const { restoreElementScroll } = await import('/src/platform/restoreElementScroll.js');
    const port = document.createElement('div');
    port.style.cssText = 'position:fixed;inset:0;height:200px;overflow:auto';
    port.innerHTML = '<div>Loading</div>';
    document.body.append(port);
    const cancel = restoreElementScroll(port, 418);
    const wait = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await wait();
    port.innerHTML = '<div style="height:1200px">Loaded collection</div>';
    await wait();
    const restored = port.scrollTop;
    port.dispatchEvent(new Event('pointerdown'));
    port.scrollTop = 61;
    port.innerHTML = '<div style="height:1500px">Refreshed collection</div>';
    await wait();
    const retained = port.scrollTop;
    cancel(); port.remove();
    return { restored, retained };
  });
  expect(values).toEqual({ restored: 418, retained: 61 });
});

test('phone menu is an isolated index, nested Back and simulated IME fit', async ({ page }) => {
  await openReader(page, phone, 'owner', { worksOverride: works });
  await insets(page);
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  const menu = page.locator('[data-phone-page="true"]');
  await expect(menu).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('INPUT');
  await expect(page.locator('.verse-surface')).toHaveAttribute('inert', '');
  await expect(menu.locator('.v-command-panel-section-content')).toBeHidden();
  await menu.locator('[data-section="members"][data-role="command-panel-section-button"]').click();
  await expect(menu).toHaveAttribute('data-phone-section', 'true');
  await expect(menu.getByRole('button', { name: /Invite/ })).toHaveCount(0);
  await page.addStyleTag({ content: '.rora-verse-runtime { --mobile-keyboard-inset: 358px !important; }' });
  const bounds = await menu.boundingBox();
  expect(bounds!.y).toBeGreaterThanOrEqual(36);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(474);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('data-phone-section', 'false');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(page.locator('.verse-surface')).not.toHaveAttribute('inert', '');
});

for (const [index, preset] of [READER_PRESETS_V2[0], READER_PRESETS_V2.find(p => p.polarity === 'light') || READER_PRESETS_V2[3]].entries()) {
  test(`D5 configuration ${index + 1}: home, work and menu retain projected tokens`, async ({ page }, info) => {
    const surfaces = resolveReaderPresentationV2(preset);
    await openReader(page, phone, 'owner', { worksOverride: works, verseTitle: index ? 'Daylight Letters' : 'Night Margins', presentationSurfaces: surfaces });
    await insets(page);
    const canvas = await page.locator('.rd-ink').evaluate(e => getComputedStyle(e).backgroundColor);
    await page.screenshot({ path: info.outputPath(`configuration-${index}-home.png`) });
    await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
    const menuCanvas = await page.locator('.rd-command-page').evaluate(e => getComputedStyle(e).backgroundColor);
    expect(menuCanvas).toBe(canvas);
    expect(await page.locator('.rd-command-page .v-command-panel').evaluate(e => getComputedStyle(e).backgroundColor)).toBe(canvas);
    await page.screenshot({ path: info.outputPath(`configuration-${index}-menu.png`) });
    await page.getByRole('button', { name: 'Back to Verse', exact: true }).click();
    await page.locator('[data-role="worklist"] .rd-work-open').first().click();
    await expect(page.locator('.rd-continuous')).toBeVisible();
    expect(await page.locator('.rd-ink').evaluate(e => getComputedStyle(e).backgroundColor)).toBe(canvas);
    await page.screenshot({ path: info.outputPath(`configuration-${index}-work.png`) });
  });
}

test('legacy and V1 presentation survive, desktop keeps its paging and floating entry', async ({ page }) => {
  for (const presentationSurfaces of [undefined, resolveReaderPresentation(READER_PRESETS[0])]) {
    await openReader(page, { width: 1280, height: 900 }, 'owner', { worksOverride: works, presentationSurfaces });
    await expect(page.locator('.rd-ink')).toHaveAttribute('data-reader-layout', 'ink_archive');
    await expect(page.locator('.rora-cmd-launcher')).toBeVisible();
    await expect(page.locator('.rd-phone-menu')).toHaveCount(0);
    await page.locator('[data-role="worklist"] .rd-work-open').first().click();
    await expect(page.locator('.rd-paged')).toBeVisible();
    await expect(page.locator('.rd-continuous')).toHaveCount(0);
  }
});
