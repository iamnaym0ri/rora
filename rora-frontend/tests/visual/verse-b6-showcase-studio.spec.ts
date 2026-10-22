import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_PAYLOAD, SHOWCASE_VERSE_ID, SHOWCASE_SLUG } from './showcase-polish.fixture';
import { SHOWCASE_CANONICAL_BASE } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
import { SHOWCASE_PRESETS } from '../../src/designStudio/core/recipes/showcase/showcasePresetCatalog.mjs';
const showcaseLayouts = ['homeRail', 'promenade', 'cabinet'];
async function mockB6Showcase(page, layout) {
  await mockAuthenticatedApi(page); await mockFixtureArt(page);
  await mockShowcaseApi(page, { role: 'owner', onboarding: false, layoutKey: `showcase.layout.${layout}.v1` });
  const verse = { ...structuredClone(SHOWCASE_PAYLOAD), id: SHOWCASE_VERSE_ID, verse_id: SHOWCASE_VERSE_ID, slug: SHOWCASE_SLUG,
    name: 'Atelier North', owner_user_id: 1001, member_count: 3, rooms: [], members: [], template_key: 'aesthetic_club', builder_config: {} };
  const recipeState = { layoutKey: `showcase.layout.${layout}.v1`, presentation: { surfaces: structuredClone(SHOWCASE_CANONICAL_BASE) }, setup_tasks: [] };
  await page.route(`**/verses/enter/${SHOWCASE_SLUG}`, route => route.fulfill({ json: { verse, manifest: verse.manifest, verseType: 'aesthetic_club',
    subAcc: { id: 9601, user_id: 1001, verse_id: SHOWCASE_VERSE_ID, versetype: 'self_verse', username: 'mara_vale', membership: { role: 'owner', status: 'active' }, profiledata: { name: 'Mara Vale' } } } }));
  await page.route(`**/verses/${SHOWCASE_VERSE_ID}/recipeState`, route => route.fulfill({ json: { recipe_state: recipeState } }));
  return { id: SHOWCASE_VERSE_ID, slug: SHOWCASE_SLUG, recipeState, verse };
}

import { makeShowcaseContractSnapshot } from '../../src/designStudio/core/recipes/showcase/showcaseShapeContract.mjs';
import { makeShowcaseContractV2Snapshot } from '../../src/designStudio/core/recipes/showcase/showcaseShapeContractV2.mjs';
import { createEmptyPresentationOverrides, applyPresentationOverrideOperations } from '../../src/designStudio/core/logic/presentationOverridesSchema.mjs';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
async function menuTask(page, label) {
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.getByPlaceholder('Search commands').fill(label);
  await page.locator('[data-role="command-panel-item"]').filter({ hasText: label }).first().click();
}

async function selectSurface(page) {
  await page.getByRole('button', { name: 'Open design map', exact: true }).click();
  await page.locator('button[data-section="wall_canvas"]').click();
  await page.getByRole('tab', { name: 'Edit', exact: true }).click();
}

for (const layout of showcaseLayouts) for (const version of ['V1', 'V2']) test(`${layout} ${version} Studio Apply, reload and reopen retain binding and locked layout`, async ({ page }) => {
  const fixture = await mockB6Showcase(page, layout);
  const contract = version === 'V1' ? makeShowcaseContractSnapshot() : makeShowcaseContractV2Snapshot();
  const binding = Object.fromEntries(['archetypeKey','recipeKey','recipeVersion','contractSchemaVersion','presentationCapabilityVersion','contractHash'].map(key => [key, contract.identity[key]]));
  const descriptor = { status: 'available', owner: 'design_studio', intent: { type: 'OPEN_DESIGN_STUDIO', verseId: fixture.id }, binding };
  fixture.recipeState.design_studio = descriptor;
  let document = createEmptyPresentationOverrides(contract), revision = 2;
  const writes = [];
  await page.route(`**/verses/${fixture.id}/design-studio/bootstrap`, route => route.fulfill({ json: {
    version: 'design_studio_bootstrap_v1', status: 'available', verseId: fixture.id, recipeInstanceId: 'fixture-instance-layout',
    configRevision: revision, binding, contract, overrideDocument: document, command: descriptor,
    registryCompatibility: { controlRegistryVersion: '1', previewRegistryVersion: '1' },
    targetAuthority: { version: 'presentation_target_authority_v1', pageLimit: 50 },
    resourceAuthority: { controlKey: 'resource.image.v1', descriptor: 'stable_resource_id_only', listPath: `/verses/${fixture.id}/resources` },
  } }));
  await page.route(`**/verses/${fixture.id}/design-studio/targets**`, route => route.fulfill({ json: { version: 'presentation_target_page_v1', items: [], nextCursor: null } }));
  await page.route(`**/verses/${fixture.id}/design-studio/dry-run`, route => route.fulfill({ json: {
    status: 'ready', dryRun: true, blocking: false, operationCount: 1, affectedSurfaces: ['wall_canvas'], affectedTargets: ['verse'], diagnostics: [],
  } }));
  await page.route(`**/verses/${fixture.id}/design-studio/apply`, route => {
    const payload = route.request().postDataJSON(); writes.push(payload);
    document = applyPresentationOverrideOperations(document, payload.operations, contract); revision++;
    fixture.recipeState.presentation.surfaces.wall_canvas.wallBackground = '#1e1e24';
    return route.fulfill({ json: { status: 'accepted', replayed: false, configRevision: revision, overrideDocument: document } });
  });
  await page.goto(`/verse/${fixture.slug}/feed`); await menuTask(page, 'Design Studio');
  await expect(page.locator('[data-studio-root]')).toBeVisible();
  await selectSurface(page);
  const color = page.locator('.dsx-prop[data-property="wallBackground"] .stc-hex input');
  await color.fill('#1e1e24');
  await page.locator('.dsx-bar .dsx-btn.primary').click();
  const reloaded = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() });
  await page.getByRole('button', { name: 'Confirm and apply', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  // The receipt deliberately reloads the document. Waiting on the old DOM
  // races that canonical re-bootstrap, especially on the V2 lazy chunk.
  await reloaded;
  await expect(page.locator('.sw-phone')).toHaveAttribute('data-showcase-layout', `showcase.layout.${layout}.v1`, { timeout: 15000 });
  await expect.poll(() => page.locator('.sw-phone').evaluate(el => (el as HTMLElement).style.getPropertyValue('--swz-wall-bg').toLowerCase())).toBe('#1e1e24');
  await page.reload(); await expect(page.locator('.sw-phone')).toHaveAttribute('data-showcase-layout', `showcase.layout.${layout}.v1`);
  await menuTask(page, 'Design Studio'); await selectSurface(page);
  await expect(color).toHaveValue(/#1e1e24/i);
  expect(document.binding).toEqual(binding);
  expect(writes[0].expectedRevision).toBe(2);
  expect(JSON.stringify(writes[0].operations)).not.toContain('layout');
  expect(writes[0].operations).toHaveLength(1);
});

for (const layout of showcaseLayouts) test(`${layout} unbound image Apply, reload and reopen preserve the layout and existing configuration`, async ({ page }) => {
  const fixture = await mockB6Showcase(page, layout);
  fixture.recipeState.presentation = null;
  const original = structuredClone(fixture.verse.manifest);
  let imageUrl = '/fixture-art/original.svg', writes = 0;
  await page.route(`**/verses/${fixture.id}/design/visuals`, async route => {
    if (route.request().method() === 'POST') {
      writes++;
      const body = route.request().postData() || '';
      expect(body).toContain('name="slot"'); expect(body).toContain('hero');
      expect(body).toContain('50.0% 50.0%');
      imageUrl = '/fixture-art/legacy-hero.svg';
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: { showcase: { heroImageUrl: imageUrl, heroImagePosition: '50% 50%' }, pending: {} } });
  });
  const openDesign = async () => {
    await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
    await page.getByRole('button', { name: /^Design\b/ }).click();
    await expect(page.locator('[data-role="command-panel-native-design"]')).toBeVisible();
  };
  await page.goto(`/verse/${fixture.slug}/feed`); await openDesign();
  const hero = page.locator('[data-slot="hero"]');
  const preview = page.locator('[data-visual-slot="hero"]');
  await expect(preview).toHaveAttribute('tabindex','-1');
  await expect(preview).not.toHaveAccessibleName(/drag/);
  await expect(preview.locator('.v-command-panel-design-drag')).toHaveCount(0);
  await hero.locator('input[type=file]').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64') });
  await expect(preview).toHaveAttribute('tabindex','0');
  await expect(preview).toHaveAccessibleName(/drag to reposition/);
  await preview.press('ArrowRight'); await expect(preview).toHaveCSS('background-position','52% 50%');
  await preview.press('ArrowLeft');
  await hero.getByRole('button', { name: 'Apply replacement', exact: true }).click();
  await expect(preview).toHaveAttribute('tabindex','-1');
  await expect.poll(() => writes).toBe(1);
  await expect(hero.locator('.v-command-panel-design-state')).toHaveText('Set');
  await page.reload();
  await expect(page.locator('.sw-phone')).toHaveAttribute('data-showcase-layout', `showcase.layout.${layout}.v1`);
  // Menu is a URL-owned page; its index is restored, then Design reopens.
  await page.getByRole('button', { name: /^Design\b/ }).click();
  await expect(page.locator('[data-role="command-panel-native-design"]')).toBeVisible();
  await expect(hero.locator('.v-command-panel-design-state')).toHaveText('Set');
  await expect(page.locator('[data-visual-slot="hero"]')).toHaveCSS('background-image', /legacy-hero/);
  expect(fixture.verse.manifest).toEqual(original);
  expect(fixture.recipeState.layoutKey).toBe(`showcase.layout.${layout}.v1`);
});

for (const outcome of ['ambiguous', 'held']) test(`unbound image ${outcome} preserves truthful status and never blindly resends`, async ({ page }) => {
  const fixture = await mockB6Showcase(page, 'homeRail');
  fixture.recipeState.presentation = null;
  let writes = 0, reads = 0;
  await page.route(`**/verses/${fixture.id}/design/visuals`, route => {
    if (route.request().method() === 'POST') {
      writes++;
      return route.fulfill(outcome === 'ambiguous' ? { status: 503, json: {} }
        : { status: 202, json: { review: { status: 'in_review' } } });
    }
    reads++;
    return route.fulfill({ json: { showcase: { heroImageUrl: '/fixture-art/original.svg' }, pending: outcome === 'held' && writes ? { hero: { status: 'in_review' } } : {} } });
  });
  await page.goto(`/verse/${fixture.slug}/feed`);
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.getByRole('button', { name: /^Design\b/ }).click();
  const hero = page.locator('[data-slot="hero"]');
  await hero.locator('input[type=file]').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64') });
  await hero.getByRole('button', { name: 'Apply replacement', exact: true }).click();
  await expect.poll(() => writes).toBe(1);
  const notice = page.locator('.v-command-panel-design-notice');
  if (outcome === 'ambiguous') {
    await expect(notice).toContainText('could not be confirmed');
    const before = reads;
    await hero.getByRole('button', { name: 'Check image update' }).click();
    await expect.poll(() => reads).toBe(before + 1);
    await expect(notice).toContainText('nothing was resent');
    await expect(page.locator('.rora-service-dialog')).toHaveCount(0);
    await expect(hero.locator('.v-command-panel-design-state')).toHaveText('Ready');
  } else {
    await expect(notice).toContainText(/review|check/i);
    await expect(notice).not.toContainText(/saved|updated/i);
    await expect(page.locator('[data-visual-slot="hero"]')).toHaveAttribute('tabindex', '-1');
  }
  expect(writes).toBe(1);
});

for(const palette of ['whiteCube','mossAtelier'])for(const size of [100,200])test(`legacy phone ${palette} ${size} keeps configured chrome and upload controls contained`,async({page},info)=>{
 const fixture=await mockB6Showcase(page,'homeRail');
 const surfaces={};for(const e of SHOWCASE_PRESETS.find(p=>p.presetKey.includes(`.${palette}.`)).entries)(surfaces[e.surfaceKey]||={})[e.propertyKey]=e.value;
 fixture.recipeState.presentation={surfaces};
 await page.route(`**/verses/${fixture.id}/design/visuals`,r=>r.fulfill({json:{showcase:{heroImageUrl:'/fixture-art/original.svg'},pending:{}}}));
 await page.goto(`/verse/${fixture.slug}/feed`);
 await page.getByRole('button',{name:'Open Verse menu',exact:true}).click();await page.getByRole('button',{name:/^Design\b/}).click();
 const root=page.locator('[data-role=command-panel-native-design]');await expect(root).toBeVisible();
 if(size===200)await root.evaluate(el=>{const nodes=[...el.querySelectorAll('*')].filter(n=>!n.closest('svg')).map(n=>[n,parseFloat(getComputedStyle(n).fontSize)]);for(const[n,size]of nodes)n.style.setProperty('font-size',`${size*2}px`,'important');});
 const hero=root.locator('[data-slot=hero]');await hero.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});
 for(const button of await root.locator('button').all()){
   const b=await button.boundingBox();if(!b)continue;expect(b.x).toBeGreaterThanOrEqual(0);expect(b.x+b.width).toBeLessThanOrEqual(414);expect(b.height).toBeGreaterThanOrEqual(44);
 }
 expect(await root.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 const panel=page.locator('.v-command-panel');
 expect(await panel.evaluate(el=>getComputedStyle(el).backgroundColor)).not.toBe('rgb(0, 0, 0)');
 await page.screenshot({path:info.outputPath('legacy.png')});
});
