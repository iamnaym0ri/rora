import { expect, test } from '@playwright/test';
import { openReader, work, VERSE_ID } from './reader-stabilization.fixture';
import { READER_PRESETS_V2, resolveReaderPresentationV2 } from '../../src/designStudio/core/recipes/reader/readerPresetCatalogV2.mjs';
import { resolveReaderPresentation, READER_PRESETS } from '../../src/designStudio/core/recipes/reader/readerPresetCatalog.mjs';
import { commandContainment } from '../fixtures/verse-b6-containment.mjs';
import { commandTextContrast } from '../fixtures/verse-b6-contrast.mjs';
import { writeFileSync } from 'node:fs';

const phone = { width: 384, height: 832 };
const prose = Array.from({ length: 55 }, (_, i) => `Paragraph ${i + 1}. A library holds the questions of the people who read it. The margins give each thought room to grow, and each return offers a different way to see what came before.`).join('\n\n');
const works = Array.from({ length: 16 }, (_, i) => work(9001 + i, `A place for thought ${i + 1}`, 'Essays', { body: prose }));

test.describe('Command containment sweep', () => {
  test.use({ isMobile: true, hasTouch: true });
  for (const [palette, preset] of [['night', READER_PRESETS_V2[1]], ['daylight', READER_PRESETS_V2[0]]] as const) {
    for (const scale of [100, 200]) {
      test(`${palette} ${scale}% index, every child and identity editor`, async ({ page }, info) => {
        await openReader(page, phone, 'owner', { presentationSurfaces: resolveReaderPresentationV2(preset) });
        await insets(page);
        await page.evaluate(value => { document.documentElement.style.webkitTextSizeAdjust = `${value}%`; }, scale);
        await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
        await page.evaluate(() => document.fonts.ready);
        const results = [];
        const sample = async (name, selector) => {
          const result = await page.locator(selector).evaluate(commandContainment);
          const contrast = await page.locator(selector).evaluate(commandTextContrast);
          results.push({ name, ...result, contrast });
          expect.soft(contrast.unsupported, `${name} composited backgrounds`).toEqual([]);
          expect.soft(contrast.failures.map(r => ({ text: r.text, class: r.class, ratio: r.ratio })), `${name} every text role >= 4.5`).toEqual([]);
          await page.screenshot({ path: info.outputPath(`${name}.png`) });
          expect.soft(result.failures, `${name} inset containment`).toEqual([]);
          if (name === 'resources') {
            expect(result.resourceContrast.length).toBeGreaterThan(0);
            for (const role of result.resourceContrast) expect.soft(role.contrast, `resource ${role.text}`).toBeGreaterThanOrEqual(4.5);
          }
        };
        await sample('index', '.rd-command-page .v-command-panel');
        const sections = await page.locator('.v-command-panel-section-btn[data-section]').evaluateAll(elements => elements.map(e => e.getAttribute('data-section')));
        for (const section of sections) {
          await page.locator(`.v-command-panel-section-btn[data-section="${section}"]`).click();
          await expect(page.locator('.v-command-panel-content')).toHaveAttribute('data-section', section!);
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
          await sample(section, '.rd-command-page .v-command-panel');
          await page.getByRole('button', { name: 'Back to Verse menu', exact: true }).click();
        }
        await page.evaluate(async () => { const { mountCommandStates } = await import('/tests/fixtures/verse-b6-state-samples.jsx'); mountCommandStates(); });
        await expect(page.locator('[data-b6-state-samples]')).toContainText('No timestamp');
        await sample('state-samples', '[data-b6-state-samples]');
        await page.getByRole('button', { name: 'Close state samples' }).click();
        await page.locator('.v-command-panel-section-btn[data-section="recipe"]').click();
        await page.getByRole('button', { name: /Edit archive identity/ }).click();
        await expect(page.getByLabel('Archive display name', { exact: true })).toBeVisible();
        await sample('identity-editor', '.rd-note');
        writeFileSync(info.outputPath('containment.json'), JSON.stringify({ palette, scale, sections, results }, null, 2));
        await info.attach('containment.json', { body: JSON.stringify({ palette, scale, sections, results }, null, 2), contentType: 'application/json' });
      });
    }
  }
});

test('ancillary command telemetry cannot raise a connection dialog over a successful editor handoff', async ({ page }) => {
  await openReader(page, phone, 'owner');
  let calls = 0;
  await page.route(`**/verses/${VERSE_ID}/operational-telemetry/command-results`, route => {
    calls += 1;
    return route.fulfill({ status: 503, json: { message: 'Isolated telemetry failure' } });
  });
  await command(page, 'reader:edit-profile', 'archive');
  await expect(page.getByRole('dialog', { name: 'Edit archive identity', exact: true })).toBeVisible();
  await expect.poll(() => calls).toBe(1);
  await expect.poll(() => page.evaluate(async () => {
    const { serviceNotices } = await import('/src/api/serviceNoticeStore.js');
    return serviceNotices.getSnapshot().failures.filter(row => row.ticket.path.endsWith('/command-results')).length;
  })).toBe(0);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // A copied option must not silence a real foreground operation. This is an
  // isolated denied write; the failure has no automatic resend.
  let writes = 0;
  await page.route(`**/verses/${VERSE_ID}/admin/config`, route => {
    writes += 1;
    return route.fulfill({ status: 503, json: { message: 'Isolated save failure' } });
  });
  const foreground = await page.evaluate(async verseId => {
    const { default: axios } = await import('/src/axios.jsx');
    const { serviceNotices } = await import('/src/api/serviceNoticeStore.js');
    await axios.patch(`/verses/${verseId}/admin/config`, {}, { roraQuietTelemetry: true }).catch(() => {});
    return serviceNotices.getSnapshot().failures.filter(row => row.ticket.path.endsWith('/admin/config')).length;
  }, VERSE_ID);
  expect(foreground).toBe(1);
  expect(writes).toBe(1);
});

test('phone utility icons keep names and targets, with Exit Verse last in each role menu', async ({ page }) => {
  for (const role of ['owner', 'member'] as const) {
    await openReader(page, phone, role);
    await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
    const menu = page.locator('[data-phone-page="true"]');
    const exit = menu.getByRole('button', { name: 'Exit Verse', exact: true });
    await expect(exit).toHaveCount(1);
    await expect(menu.locator('nav > button').last()).toHaveText('Exit Verse');
    await expect(menu.locator('.v-command-panel-head')).not.toContainText('Exit Verse');
    await menu.getByRole('button', { name: 'Back to Verse', exact: true }).click();
    await page.locator('[data-role="worklist"] .rd-work-open').first().click();
    for (const name of ['Back', 'Focus', 'Discuss', 'More']) {
      const button = page.getByRole('button', { name, exact: true });
      await expect(button).toHaveText('');
      const rect = await button.boundingBox();
      expect(rect!.width).toBeGreaterThanOrEqual(44);
      expect(rect!.height).toBeGreaterThanOrEqual(44);
    }
  }
});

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

for (const wayOut of ['root arrow', 'Menu Exit Verse']) {
  test(`long active visit preserves the Main handoff through ${wayOut}`, async ({ page }) => {
    const started = new Date('2026-10-21T06:00:00Z');
    await page.clock.setFixedTime(started);
    await page.addInitScript(() => {
      sessionStorage.setItem('rora.main.deepLinkOrigin', JSON.stringify({
        path: '/main/verses?tab=joined', state: { openVerseHub: true },
        scrollY: 220, scrollOwner: 'verseHub', accountId: '30', createdAt: Date.now(),
      }));
    });
    await openReader(page, phone, 'owner');
    // Only wall-clock time changes. This is an isolated elapsed-visit case,
    // not 28 minutes of background refresh or physical phone evidence.
    await page.clock.setFixedTime(new Date(started.getTime() + 28 * 60 * 1000));
    if (wayOut === 'root arrow') {
      await page.getByRole('button', { name: 'Exit Verse to Rora', exact: true }).click();
    } else {
      await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
      await page.getByRole('button', { name: 'Exit Verse', exact: true }).click();
    }
    await expect(page).toHaveURL(/\/main\/verses\?tab=joined$/);
    const restored = await page.evaluate(() => ({ state: history.state.usr, pending: sessionStorage.getItem('rora.main.deepLinkOrigin') }));
    expect(restored.state.roraDeepLinkRestore).toMatchObject({
      scrollY: 220, scrollOwner: 'verseHub', accountId: '30', createdAt: started.getTime() + 28 * 60 * 1000,
    });
    expect(restored.pending).toBeNull();
  });
}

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
  await page.addStyleTag({ content: '.rora-verse-runtime { --mobile-keyboard-inset: 358px !important; --mobile-visible-height: 474px !important; }' });
  const bounds = await menu.boundingBox();
  expect(bounds!.y).toBeGreaterThanOrEqual(36);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(474);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveAttribute('data-phone-section', 'false');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(page.locator('.verse-surface')).not.toHaveAttribute('inert', '');
});

for (const [index, preset] of [READER_PRESETS_V2[1], READER_PRESETS_V2[0]].entries()) {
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
    const contrast = await page.locator('.rd-command-page .v-command-panel-section-btn.is-active').evaluate(e => {
      const luminance = (rgb: string) => rgb.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(v => {
        v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
      const icon = luminance(getComputedStyle(e.querySelector('svg')!).color);
      const background = luminance(getComputedStyle(e.closest('.rd-command-page')!).backgroundColor);
      return (Math.max(icon, background) + 0.05) / (Math.min(icon, background) + 0.05);
    });
    expect(contrast).toBeGreaterThanOrEqual(3);
    await page.screenshot({ path: info.outputPath(`configuration-${index}-menu.png`) });
    await page.locator('button[data-section="recipe"]').click();
    // I6-SLICE-01: measure child-page roles, including alpha compositing, not
    // just the Menu index. Task labels and descriptions are primary content.
    const contrastRoles = (root: Element) => {
      const rgba = (value: string) => value.match(/[\d.]+/g)!.map(Number);
      const over = (a: number[], b: number[]) => a.slice(0, 3).map((v, i) => v * (a[3] ?? 1) + b[i] * (1 - (a[3] ?? 1)));
      const background = (e: Element): number[] => over(rgba(getComputedStyle(e).backgroundColor), e.parentElement ? background(e.parentElement) : [255, 255, 255]);
      const lum = (rgb: number[]) => rgb.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
      return [...root.querySelectorAll('strong, small, h2, label, legend, [role="note"], .v-command-panel-section-headline, .v-command-panel-group-label, .v-command-panel-control-command > span')].filter(e => e.getBoundingClientRect().height && e.textContent?.trim()).map(e => {
        const bg = background(e), fg = over(rgba(getComputedStyle(e).color), bg), a = lum(bg), b = lum(fg);
        return { text: e.textContent, contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
      });
    };
    const roles = await page.locator('.v-command-panel-content').evaluate(contrastRoles);
    expect(roles.length).toBeGreaterThan(3);
    for (const role of roles) expect(role.contrast, role.text!).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: info.outputPath(`configuration-${index}-content.png`) });
    await page.getByRole('button', { name: /Edit archive identity/ }).click();
    await expect(page.getByLabel('Archive display name', { exact: true })).toBeVisible();
    const editorRoles = await page.getByRole('dialog', { name: 'Edit archive identity', exact: true }).evaluate(contrastRoles);
    expect(editorRoles.length).toBeGreaterThan(3);
    for (const role of editorRoles) expect(role.contrast, role.text!).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: info.outputPath(`configuration-${index}-identity.png`) });
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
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

async function command(page, id, search) {
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.getByPlaceholder('Search commands').fill(search);
  await page.locator(`button[data-command-id="${id}"]`).click();
}

test('archive identity partial save retains notes, dirty Back and exact retry', async ({ page }) => {
  await openReader(page, phone, 'owner');
  const configs: any[] = [];
  let notesFailed = true;
  await page.route(`**/verses/${VERSE_ID}/admin/config`, route => {
    configs.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  await page.route(`**/verses/${VERSE_ID}/reader/notes`, route => notesFailed
    ? route.fulfill({ status: 503, json: { message: 'Notes unavailable' } })
    : route.fulfill({ json: { notes: route.request().postDataJSON().notes } }));
  await command(page, 'reader:edit-profile', 'archive identity');
  await page.getByLabel('Archive display name', { exact: true }).fill('Letters from the coast');
  await expect(page.getByLabel('Archive display name', { exact: true })).toHaveValue('Letters from the coast');
  await page.getByLabel('Archive description', { exact: true }).fill('');
  await expect(page.getByLabel('Archive description', { exact: true })).toHaveValue('');
  await page.getByLabel('Note 1', { exact: true }).fill('An unresolved note.');
  await page.getByRole('button', { name: 'Save identity', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Name and description saved. Notes could not be confirmed');
  expect(configs[0].builder_config).toEqual({ reader: { displayName: 'Letters from the coast', description: '' } });
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('alertdialog', { name: 'Leave archive identity?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Note 1', { exact: true })).toHaveValue('An unresolved note.');
  notesFailed = false;
  await page.getByRole('button', { name: 'Save identity', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Edit archive identity', exact: true })).toHaveCount(0);
  await expect(page.locator('.rd-mast .desc')).toHaveText('');
  expect(configs).toHaveLength(1);
});

test('lost publication response keeps UUID and exact payload; next click only reads', async ({ page }) => {
  await openReader(page, phone, 'owner');
  const requests: string[] = [];
  await page.route('**/verses/aesthetic/posts/create', async route => {
    requests.push(route.request().postData() || '');
    await route.abort('connectionfailed');
  });
  await command(page, 'reader:new-work', 'Publish a new work');
  await page.getByLabel('Title', { exact: true }).fill('The unconfirmed work');
  await page.getByLabel('Body optional with a file', { exact: true }).fill('The original text stays attached to this publication.');
  await page.getByRole('button', { name: 'Publish work', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check publication', exact: true })).toBeEnabled();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatch(/"idempotencyKey":"[a-f0-9-]{36}"/);
  await page.locator('.rora-service-layer').getByRole('button', { name: /Close/i }).click();
  await page.getByRole('button', { name: 'Check publication', exact: true }).click();
  // 2.2.19h: the Reader composer's error is a 5-second Rora toast.
  await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: 'Publication is still unconfirmed', visible: true }).first()).toBeVisible();
  expect(requests).toHaveLength(1);
  await expect(page.getByLabel('Title', { exact: true })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Check publication', exact: true })).toBeVisible();
  expect(requests).toHaveLength(1);
});

test('muted discussion retains readable thread and delete but no composer or edit', async ({ page }) => {
  await openReader(page, phone, 'member');
  await page.route(`**/verses/${VERSE_ID}/reader/works/*/discussion**`, route => route.fulfill({ json: {
    capabilities: { canComment: false, canReply: false }, nextCursor: null,
    threads: [{ id: '7001', text: 'Kept discussion text', canManage: true, createdAt: '2026-10-20T00:00:00Z',
      author: { displayName: 'Member' }, replies: [] }],
  } }));
  await page.locator('[data-role="worklist"] .rd-work-open').first().click();
  await expect(page.getByText('Kept discussion text', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Add to the discussion', { exact: true })).toHaveCount(0);
  await expect(page.locator('.rd-discussion').getByRole('button', { name: 'Edit comment', exact: true })).toHaveCount(0);
  await expect(page.locator('.rd-discussion').getByRole('button', { name: 'Delete comment', exact: true })).toBeVisible();
  await expect(page.getByText('Discussion is read-only for you right now.')).toBeVisible();
});

test('large text preserves reading start, Focus bounds and command access', async ({ page }) => {
  await openReader(page, { width: 320, height: 740 }, 'owner', { worksOverride: works });
  await insets(page);
  await page.addStyleTag({ content: '.rd-rv-body { font-size: 28px !important; } .rd-chrome .nm { font-size: 28px !important; }' });
  await page.locator('[data-role="worklist"] .rd-work-open').first().click();
  await expect.poll(() => page.locator('.rd-scroll').evaluate(e => e.scrollTop)).toBe(0);
  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  const bounds = await page.locator('.rd-paged').boundingBox();
  expect(bounds!.height).toBeGreaterThan(100);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(692);
  expect(await page.locator('.rd-ink').evaluate(e => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
});

test('share uses canonical runtime address; cancellation never completes setup', async ({ page }) => {
  await openReader(page, phone, 'owner', { archiveUrl: `https://rorasocial.com/s/verse/${VERSE_ID}` });
  let completions = 0;
  await page.route(`**/verses/${VERSE_ID}/setupTasks/share-reader/done`, route => {
    completions++;
    return route.fulfill({ json: { ok: true } });
  });
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('Cancelled', 'AbortError'); } }));
  await command(page, 'reader:share-archive', 'Share this archive');
  await expect(page.locator('.rd-command-page')).toHaveCount(0);
  expect(completions).toBe(0);
  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async data => { (window as any).__sharedArchive = data; } }));
  await command(page, 'reader:share-archive', 'Share this archive');
  await expect.poll(() => completions).toBe(1);
  expect(await page.evaluate(() => (window as any).__sharedArchive.url)).toBe(`https://rorasocial.com/s/verse/${VERSE_ID}`);
});

test('setup on an old compiled manifest resolves server command IDs to real work actions', async ({ page }) => {
  await openReader(page, phone, 'owner', {
    setupProgress: [{ key: 'feature-work', done: false, commandId: 'reader:feature-work' }],
    recordedSetup: [{ task_key: 'feature-work', completed_at: '2026-10-18T00:00:00Z' }],
  });
  await command(page, 'reader:view-setup', 'Open setup checklist');
  await expect(page.locator('[data-role="command-panel-setup"]')).toBeVisible();
  const feature = page.locator('.v-command-panel-setup-tasks li').filter({ hasText: 'Feature' });
  await expect(feature.getByRole('button')).toBeEnabled();
  await feature.getByRole('button').click();
  await expect(page.locator('.rd-command-page')).toHaveCount(0);
  await expect(page.locator('[data-role="worklist"]')).toBeVisible();
});

test('unknown setup completion is neutral and cannot be offered as the next task', async ({ page }) => {
  await openReader(page, phone, 'owner', {
    setupProgress: [{ key: 'feature-work', done: null, commandId: 'reader:feature-work' }],
    recordedSetup: [{ task_key: 'feature-work', completed_at: '2026-10-18T00:00:00Z' }],
  });
  await command(page, 'reader:view-setup', 'Open setup checklist');
  const feature = page.locator('.v-command-panel-setup-tasks li').filter({ hasText: 'Feature' });
  await expect(feature).toHaveAttribute('data-task-state', 'unknown');
  await expect(feature).toContainText('Not checked');
  await expect(feature.getByRole('button')).toHaveCount(0);
});

test('phone arrival puts a work ahead of statistics and owner tools', async ({ page }) => {
  await openReader(page, phone, 'owner');
  await insets(page);
  await expect(page.locator('.rd-compact-curator')).toContainText('E. Marchetti');
  await expect(page.locator('[data-role="archive-stats"]')).toHaveCount(0);
  await expect(page.locator('[data-role="reader-setup"]')).toHaveCount(0);
  await expect(page.locator('[data-role="worklist"] button').filter({ hasText: /^Edit/ })).toHaveCount(0);
  expect((await page.locator('.rd-featc').first().boundingBox())!.y).toBeLessThan(500);
  expect(await page.locator('.rd-nav button').allTextContents()).toEqual(['Archive', 'Saved', 'References', 'Curator']);
});

test('confirmed create with unknown review state does not claim visible publication', async ({ page }) => {
  await openReader(page, phone, 'owner');
  await page.route('**/verses/aesthetic/posts/create', route => route.fulfill({ json: { postId: 9001, review: { status: 'unknown' } } }));
  await command(page, 'reader:new-work', 'Publish a new work');
  await page.getByLabel('Title', { exact: true }).fill('A confirmed work');
  await page.getByLabel('Body optional with a file', { exact: true }).fill('Kept by the server.');
  await page.getByRole('button', { name: 'Publish work', exact: true }).click();
  await expect(page.getByText('Work published. Its current review status could not be checked.', { exact: true })).toBeVisible();
});

test('curator split failure retains choices and dirty close keeps the editor', async ({ page }) => {
  await openReader(page, phone, 'owner');
  await page.route(`**/verses/${VERSE_ID}/reader/curator/favourites`, route => route.fulfill({ status: 503, json: { message: 'Unavailable' } }));
  await command(page, 'reader:edit-curator', 'Edit curator profile');
  await page.getByLabel('Display name', { exact: true }).fill('Coastal Curator');
  await page.getByRole('button', { name: 'Save curator profile', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Profile saved. Favourite works could not be confirmed');
  await page.getByLabel('Display name', { exact: true }).fill('Another unsaved name');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('alertdialog', { name: 'Leave curator profile?' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('Another unsaved name');
});

test('initial definitive denial wins over concurrently successful work reads', async ({ page }) => {
  await openReader(page, phone, 'member');
  await page.route(`**/verses/${VERSE_ID}/reader/runtime`, route => route.fulfill({ status: 404, json: { code: 'READER_NOT_FOUND', message: 'Archive unavailable.' } }));
  await page.reload();
  await expect(page.getByText('This archive is not available.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-role="worklist"]')).toHaveCount(0);
  await expect(page.getByText('Loading the archive…', { exact: true })).toHaveCount(0);
});


async function visibleHeight(page, height) {
  await page.evaluate(value => {
    Object.defineProperty(window.visualViewport, 'height', { configurable: true, value });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  }, height);
}

test('native frame contract: discussion and command forms reveal inside visible scrollports', async ({ page }) => {
  await openReader(page, { width: 414, height: 896 }, 'owner');
  await page.route(`**/verses/${VERSE_ID}/reader/works/*/discussion**`, route => route.fulfill({ json: { ok: true, threads: [], nextCursor: null, capabilities: { canComment: true, canReply: true } } }));
  await insets(page);
  await page.locator('[data-role="worklist"] .rd-work-open').first().click();
  const field = page.locator('.rora-native-compose textarea');
  await page.getByRole('button', { name: 'Discuss', exact: true }).click();
  await expect(page.locator('.rd-discussion-destination')).toBeFocused();
  expect(await page.locator('.rd-scroll').evaluate(e => e.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await field.focus();
  await visibleHeight(page, 508);
  await expect.poll(async () => (await page.locator('.rd-scroll').boundingBox())!.y + (await page.locator('.rd-scroll').boundingBox())!.height).toBeLessThanOrEqual(508);
  // ScrollTop rounds to CSS pixels; retain at least seven of the eight-pixel
  // reveal margin while checking the actual keyboard boundary remains clear.
  await expect.poll(async () => (await field.boundingBox())!.y + (await field.boundingBox())!.height).toBeLessThanOrEqual(501);
  const send = page.getByRole('button', { name: 'Send discussion entry', exact: true });
  expect((await send.boundingBox())!.y + (await send.boundingBox())!.height).toBeLessThanOrEqual(501);
  expect(await page.locator('.rd-ink').evaluate(e => getComputedStyle(e).paddingBottom)).toBe('0px');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await visibleHeight(page, 896);
  await command(page, 'reader:edit-profile', 'archive');
  const dialog = page.getByRole('dialog', { name: 'Edit archive identity', exact: true });
  await expect(dialog).toBeVisible();
  const note = dialog.locator('textarea').last();
  await note.focus();
  await visibleHeight(page, 508);
  await expect.poll(async () => (await dialog.boundingBox())!.y + (await dialog.boundingBox())!.height).toBeLessThanOrEqual(508);
  await expect.poll(async () => (await note.boundingBox())!.y + (await note.boundingBox())!.height).toBeLessThanOrEqual(501);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await page.keyboard.press('Escape');
  await visibleHeight(page, 896);
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.getByPlaceholder('Search commands').focus();
  await visibleHeight(page, 508);
  const menu = page.locator('[data-phone-page="true"]');
  await expect.poll(async () => (await menu.boundingBox())!.y + (await menu.boundingBox())!.height).toBeLessThanOrEqual(508);
  const search = await page.getByPlaceholder('Search commands').boundingBox();
  expect(search!.y + search!.height).toBeLessThan(508);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('cold entry consumes authorized resolve name and font only on the name', async ({ page }) => {
  await openReader(page, phone, 'member');
  await page.route('**/verses/resolve/**', route => route.fulfill({ json: { verseId: VERSE_ID, identity: { name: 'Letters from Dawn', nativeFontFamily: 'Georgia' } } }));
  let release;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/verses/enter/**', async route => { await hold; await route.fallback(); });
  try {
    await page.evaluate(() => history.replaceState(null, ''));
    await page.reload({ waitUntil: 'domcontentloaded' });
    const name = page.locator('.verse-nav-loading-native');
    await expect(name).toHaveText('Letters from Dawn');
    expect(await name.evaluate(e => getComputedStyle(e).fontFamily)).toBe('Georgia');
    expect(await name.evaluate(e => getComputedStyle(e.parentElement!).fontFamily)).not.toBe('Georgia');
    await expect(page.locator('.verse-nav-loading-copy')).not.toContainText('reader-stabilization');
  } finally { release(); }
  await expect(page.locator('.rd-ink')).toBeVisible();
});

for (const [status, code, editable, notice] of [
  [400, 'invalid_media_bytes', true, 'upload could not be read'],
  [410, 'media_upload_expired', false, 'upload expired'],
  [409, 'media_upload_key_conflict', false, 'upload no longer matches'],
  [503, 'media_upload_transient', false, 'temporarily unavailable'],
] as const) {
  test(`SR6-06 ${status}: typed upload outcome preserves draft and never auto republishes`, async ({ page }) => {
    await openReader(page, phone, 'owner');
    let writes = 0;
    await page.route('**/verses/aesthetic/posts/create', route => {
      writes++;
      return route.fulfill({ status, headers: { 'Retry-After': '30' }, json: { code, retryable: status === 503, operation: { state: status === 400 ? 'not_committed' : 'not_found' } } });
    });
    await command(page, 'reader:new-work', 'Publish a new work');
    await page.getByLabel('Title', { exact: true }).fill('Typed upload fixture');
    await page.getByLabel('Body optional with a file', { exact: true }).fill('Preserved content');
    await page.getByRole('button', { name: 'Publish work', exact: true }).click();
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: notice, visible: true }).first()).toBeVisible();
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Typed upload fixture');
    if (editable) await expect(page.getByLabel('Title', { exact: true })).toBeEnabled();
    else {
      await expect(page.getByLabel('Title', { exact: true })).toBeDisabled();
      const close = page.locator('.rora-service-layer').getByRole('button', { name: /Close/i });
      if (await close.count()) await close.click();
      await page.getByRole('button', { name: 'Check publication', exact: true }).click();
      await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: status === 503 ? 'seconds before checking' : notice, visible: true }).first()).toBeVisible();
    }
    expect(writes).toBe(1);
  });
}
