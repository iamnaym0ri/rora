import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi, mockUnauthenticatedApi } from './helpers';
import { mockShowcaseApi, mockFixtureArt, UNFEATURED_WORKS, SHOWCASE_SLUG, SHOWCASE_VERSE_ID } from './showcase-polish.fixture';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));

async function open(page, options = {}) {
  const surfaces = {};
  for (const entry of SHOWCASE_PRESETS.find(p => p.presetKey.includes('.whiteCube.')).entries) (surfaces[entry.surfaceKey] ||= {})[entry.propertyKey] = entry.value;
  if (options.anonymous) await mockUnauthenticatedApi(page);
  else await mockAuthenticatedApi(page);
  await mockFixtureArt(page);
  await page.route('**/rora/main/actions/main_post/*', route => route.fulfill({status:404,json:{code:'operation_not_found'}}));
  await mockShowcaseApi(page, { role: 'owner', onboarding: false, works: UNFEATURED_WORKS, layoutKey: 'showcase.layout.homeRail.v1', presentationSurfaces: surfaces, ...options });
  await page.goto(options.anonymous ? `/showcase/${SHOWCASE_SLUG}` : `/verse/${SHOWCASE_SLUG}/feed`);
  await expect(page.locator('.sw-phone-home')).toBeVisible();
}
async function command(page, label) {
  await page.getByRole('button', { name: 'Open Verse menu' }).click();
  await page.getByPlaceholder('Search commands').fill(label);
  await page.getByRole('button', { name: new RegExp(`^${label}`) }).click();
}
async function newWork(page) {
  await command(page, 'Add a new work');
  await expect(page.locator('[data-role="showcase-composer"]')).toBeVisible();
  await page.locator('#sw-compose-title').fill('Isolated operation');
  await page.route('**/showcase/media', route => route.fulfill({ json: { media: { resourceId: 'synthetic-image' } } }));
  await page.locator('#sw-compose-file').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64') });
}

test('SC-3 statement uses only tagline, keeps a dirty draft, retries the exact keyed request', async ({ page }, info) => {
  await open(page);
  const writes = []; let fail = true;
  await page.route('**/admin/config', route => {
    writes.push(route.request().postDataJSON());
    return route.fulfill(fail ? { status: 503, json: { error: 'Uncertain statement fixture' } } : { json: { ok: true } });
  });
  await command(page, 'Edit wall statement');
  const field = page.getByLabel('Statement', { exact: true });
  await expect(field).toHaveValue('Paintings and works on paper from a coastal studio.');
  await field.fill('A different point of view.');
  await page.getByRole('button', { name: 'Close statement and keep draft' }).click();
  await command(page, 'Edit wall statement');
  await expect(field).toHaveValue('A different point of view.');
  await page.getByRole('button', { name: 'Save statement', exact: true }).click();
  await expect(field).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Check and retry statement' })).toBeEnabled();
  await page.screenshot({ path: info.outputPath('statement-pending.png') });
  fail = false;
  await page.getByRole('button', { name: 'Check and retry statement' }).click();
  await expect(page.locator('[data-role="showcase-statement-editor"]')).toHaveCount(0);
  expect(writes).toHaveLength(2); expect(writes[1]).toEqual(writes[0]);
  expect(writes[0].builder_config).toEqual({ tagline: 'A different point of view.' });
  expect(writes[0].idempotencyKey).toMatch(/^[\da-f-]{36}$/);
});

test('unconfirmed create locks exact payload and staged image across close and reload; Check never resends', async ({ page }) => {
  await open(page); await newWork(page);
  let writes = 0, discards = 0;
  await page.route('**/showcase/works', route => {
    if (route.request().method() === 'POST') { writes++; return route.fulfill({ status: 503, json: { code: 'SHOWCASE_CREATE_STATE_UNKNOWN' } }); }
    return route.fallback();
  });
  await page.route('**/showcase/media/*', route => { discards++; return route.fulfill({ json: { ok: true } }); });
  await page.getByRole('button', { name: 'Publish work', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check saved work' })).toBeEnabled();
  await expect(page.locator('#sw-compose-title')).toBeDisabled();
  await page.getByRole('button', { name: 'Close editor and keep draft' }).click();
  await page.reload(); await expect(page.locator('.sw-phone-home')).toBeVisible();
  await command(page, 'Add a new work');
  await expect(page.locator('#sw-compose-title')).toHaveValue('Isolated operation');
  await page.getByRole('button', { name: 'Check saved work' }).click();
  await expect(page.getByText('Publication is still unconfirmed.', { exact: false })).toBeVisible();
  expect(writes).toBe(1); expect(discards).toBe(0);
});

test('leaving during staging preserves newer draft text and never starts publication', async ({ page }) => {
  await open(page); await newWork(page);
  let release, uploads = 0, creates = 0;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/showcase/media', async route => { uploads++; await gate; return route.fulfill({ json: { media: { resourceId: 'late-image' } } }); });
  await page.route('**/showcase/works', route => { if (route.request().method() === 'POST') creates++; return route.fallback(); });
  await page.getByRole('button', { name: 'Publish work', exact: true }).click();
  await expect.poll(() => uploads).toBe(1);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await command(page, 'Add a new work');
  await page.locator('#sw-compose-title').fill('Newer draft text');
  const response = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/showcase/media'));
  release(); await response;
  await page.getByRole('button', { name: 'Close editor and keep draft' }).click();
  await command(page, 'Add a new work');
  await expect(page.locator('#sw-compose-title')).toHaveValue('Newer draft text');
  expect(creates).toBe(0);
});

test('leaving an in-flight save retains its receipt without stealing the newer route', async ({ page }) => {
  await open(page); await newWork(page);
  let release, writes = 0;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/showcase/works', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    writes++; await gate;
    return route.fulfill({ json: { work: { id: '8102', showcase: route.request().postDataJSON().showcase, visibility: 'public', updatedAt: '2026-10-21T00:00:00Z' }, review: { status: 'in_review' } } });
  });
  await page.getByRole('button', { name: 'Publish work', exact: true }).click();
  await expect.poll(() => writes).toBe(1);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('.sw-phone-home')).toBeVisible();
  const response = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/showcase/works'));
  release(); await response;
  await command(page, 'Add a new work');
  await expect(page.locator('#sw-compose-title')).toHaveValue('Isolated operation');
  await page.getByRole('button', { name: 'Check saved work' }).click();
  await expect(page.getByText('Your work is in review. Only you can see it until it’s checked.', { exact: true })).toBeVisible();
  expect(writes).toBe(1);
});

for (const review of ['in_review', 'unknown']) test(`create ${review} is kept distinct from plain success`, async ({ page }) => {
  await open(page); await newWork(page);
  await page.route('**/showcase/works', route => route.request().method() !== 'POST' ? route.fallback() : route.fulfill({ json: {
    work: { id: '8102', showcase: route.request().postDataJSON().showcase, visibility: 'public', updatedAt: '2026-10-21T00:00:00Z' }, review: { status: review },
  } }));
  await page.getByRole('button', { name: 'Publish work', exact: true }).click();
  await expect(page.getByText(review === 'in_review' ? 'Your work is in review. Only you can see it until it’s checked.' : 'Work saved. Its current review status could not be checked.', { exact: true })).toBeVisible();
});

test('edit with a lost response is confirmed by exact canonical read without another PATCH', async ({ page }) => {
  await open(page);
  await page.locator('.sw-phone-piece').first().click();
  await page.getByRole('button', { name: 'Manage work' }).click();
  await page.getByRole('button', { name: 'Edit work', exact: true }).click();
  await page.locator('#sw-compose-title').fill('Recovered edit');
  let request, writes = 0;
  await page.route('**/showcase/works/*', route => {
    if (route.request().method() === 'PATCH') { request = route.request().postDataJSON(); writes++; return route.fulfill({ status: 503, json: { error: 'Ambiguous edit' } }); }
    if (!request || !/\/works\/\d+$/.test(new URL(route.request().url()).pathname)) return route.fallback();
    return route.fulfill({ json: { work: { id: new URL(route.request().url()).pathname.split('/').pop(), ...request.changes, updatedAt: '2026-10-21T00:00:00Z' } } });
  });
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Check saved work' })).toBeEnabled();
  await page.getByRole('button', { name: 'Check saved work' }).click();
  await expect(page.locator('[data-role="showcase-composer"]')).toHaveCount(0);
  expect(writes).toBe(1);
});

for (const kind of ['feature', 'delete']) test(`${kind} lost response keeps a durable decision and recovers by read`, async ({ page }) => {
  await open(page); await page.locator('.sw-phone-piece').first().click();
  let writes = 0, id = '';
  await page.route('**/showcase/works/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === (kind === 'feature' ? 'POST' : 'DELETE') && (kind === 'delete' || path.endsWith('/feature'))) {
      writes++; id = path.match(/works\/(\d+)/)[1];
      return route.fulfill({ status: 503, json: { error: 'Uncertain work change' } });
    }
    if (writes && route.request().method() === 'GET' && path.endsWith(`/works/${id}`)) return route.fulfill(kind === 'delete'
      ? { status: 404, json: { code: 'SHOWCASE_WORK_NOT_FOUND' } }
      : { json: { work: { id, showcase: { title: 'Featured fixture', featured: true }, updatedAt: '2026-10-21T00:00:00Z' } } });
    return route.fallback();
  });
  await page.getByRole('button', { name: 'Manage work' }).click();
  await page.getByRole('button', { name: kind === 'feature' ? 'Feature work' : 'Delete work', exact: true }).click();
  if (kind === 'delete') {
    await page.getByRole('button', { name: 'Delete permanently' }).click();
    // 2.2.19h: the delete failure is a 5-second Rora toast, not a static line in the dialog.
    await expect(page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error, [role="status"]').filter({ hasText: /Uncertain work change/, visible: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Keep work' }).click();
  }
  await page.getByRole('button', { name: 'Check work change' }).click();
  await expect(page.getByRole('button', { name: 'Check work change' })).toHaveCount(0);
  expect(writes).toBe(1);
});

for (const available of [true, false]) test(`signed-out Share canonical projection available=${available}`, async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.__copied = text; } }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });
  await open(page, { anonymous: true, role: 'visitor', ...(available ? {} : { publicWallUrl: null }) });
  await page.getByRole('button', { name: 'Share wall', exact: true }).click();
  if (!available) {
    await expect(page.getByText('The gallery link is unavailable.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.__copied)).toBeUndefined(); return;
  }
  await expect.poll(() => page.evaluate(() => window.__copied)).toBe(`https://rorasocial.com/s/verse/${SHOWCASE_VERSE_ID}/${SHOWCASE_SLUG}`);
  await page.locator('.sw-phone-piece').first().click();
  const id = new URL(page.url()).searchParams.get('work');
  // 2.2.19k (B6): the share stat carries its count in its name.
  await page.getByRole('button', { name: /^Share work/ }).click();
  await expect.poll(() => page.evaluate(() => window.__copied)).toBe(`https://rorasocial.com/s/verse-post/${id}`);
});

test('create interrupted response recovers by receipt then native work read without another POST', async ({ page }) => {
  await open(page); await newWork(page);
  let request, writes=0;
  await page.route('**/showcase/works', route => {
    if(route.request().method()!=='POST')return route.fallback();
    request=route.request().postDataJSON();writes++;
    return route.fulfill({status:503,json:{code:'SHOWCASE_CREATE_STATE_UNKNOWN'}});
  });
  await page.getByRole('button',{name:'Publish work',exact:true}).click();
  await expect(page.getByRole('button',{name:'Check saved work'})).toBeEnabled();
  await page.route('**/rora/main/actions/main_post/*',route=>route.fulfill({json:{state:'committed',committed:true,operationId:request.idempotencyKey,result:{id:'8102',caption:'Main projection must never render'}}}));
  await page.getByRole('button',{name:'Check saved work'}).click();
  await expect(page.locator('[data-role=showcase-composer]')).toHaveCount(0);
  await expect(page.getByText('Work saved. Its current review status could not be checked.',{exact:true})).toBeVisible();
  expect(writes).toBe(1);await expect(page.getByText('Main projection must never render')).toHaveCount(0);
});


for (const signal of ['true', 'absent', 'failed']) test(`fresh runtime ${signal} gates exact create replay after missing receipt`, async ({ page }) => {
  await open(page); await newWork(page);
  const writes = [], order = [];
  await page.route('**/showcase/works', route => {
    if (route.request().method() !== 'POST') return route.fallback();
    order.push('create'); writes.push(route.request().postDataJSON());
    return writes.length === 1 ? route.fulfill({status:503,json:{code:'SHOWCASE_CREATE_STATE_UNKNOWN'}})
      : route.fulfill({json:{work:{id:'8102',showcase:writes[0].showcase,visibility:'public',updatedAt:'2026-10-21T00:00:00Z'},review:{status:'in_review'}}});
  });
  await page.route('**/rora/main/actions/main_post/*', route => {order.push('status');return route.fulfill({status:404,json:{code:'operation_not_found'}});});
  await page.route('**/showcase/runtime?recoveryRead=*', route => {
    order.push('fresh runtime');
    expect(route.request().headers()['cache-control']).toBe('no-cache');
    return route.fulfill(signal==='failed'?{status:503,json:{}}:{json:{runtime:signal==='true'?{operations:{keyedCreateReplay:true}}:{}}});
  });
  await page.getByRole('button',{name:'Publish work',exact:true}).click();
  await page.getByRole('button',{name:'Check saved work',exact:true}).click();
  if(signal==='true') {
    await expect(page.getByText('Your work is in review. Only you can see it until it’s checked.',{exact:true})).toBeVisible();
    expect(writes).toHaveLength(2);expect(writes[1]).toEqual(writes[0]);
    expect(order).toEqual(['create','status','fresh runtime','create']);
  }else{
    await expect(page.getByText('Publication is still unconfirmed.',{exact:false})).toBeVisible();
    expect(writes).toHaveLength(1);expect(order).toEqual(['create','status','fresh runtime']);
    await expect(page.locator('#sw-compose-title')).toBeDisabled();
  }
});
