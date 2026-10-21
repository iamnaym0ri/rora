import { test, expect } from '@playwright/test';
import { mockB6Channel, hubLayouts } from './verse-b6-channel.fixture';
import { makeChannelHubContractSnapshot } from '../../src/designStudio/core/recipes/channelHub/channelHubShapeContract.mjs';
import { makeChannelHubContractV2Snapshot } from '../../src/designStudio/core/recipes/channelHub/channelHubShapeContractV2.mjs';
import { createEmptyPresentationOverrides, applyPresentationOverrideOperations } from '../../src/designStudio/core/logic/presentationOverridesSchema.mjs';

test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));
async function menuTask(page, label) {
  await page.getByRole('button', { name: 'Open Verse menu', exact: true }).click();
  await page.getByPlaceholder('Search commands').fill(label);
  await page.locator('[data-role="command-panel-item"]').filter({ hasText: label }).first().click();
}

async function selectSurface(page) {
  await page.getByRole('button', { name: 'Open design map', exact: true }).click();
  await page.locator('button[data-section="context_pane"]').click();
  await page.getByRole('tab', { name: 'Edit', exact: true }).click();
}

for (const layout of hubLayouts) for (const version of ['V1', 'V2']) test(`${layout} ${version} Studio Apply, reload and reopen retain binding and locked layout`, async ({ page }) => {
  const fixture = await mockB6Channel(page, layout);
  const contract = version === 'V1' ? makeChannelHubContractSnapshot() : makeChannelHubContractV2Snapshot();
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
    status: 'ready', dryRun: true, blocking: false, operationCount: 1, affectedSurfaces: ['context_pane'], affectedTargets: ['verse'], diagnostics: [],
  } }));
  await page.route(`**/verses/${fixture.id}/design-studio/apply`, route => {
    const payload = route.request().postDataJSON(); writes.push(payload);
    document = applyPresentationOverrideOperations(document, payload.operations, contract); revision++;
    fixture.recipeState.presentation.surfaces.context_pane.islandBackground = '#1e1e24';
    return route.fulfill({ json: { status: 'accepted', replayed: false, configRevision: revision, overrideDocument: document } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await menuTask(page, 'Design Studio');
  await expect(page.locator('[data-studio-root]')).toBeVisible();
  await selectSurface(page);
  const color = page.locator('.dsx-prop[data-property="islandBackground"] .stc-hex input');
  await color.fill('#1e1e24');
  await page.locator('.dsx-bar .dsx-btn.primary').click();
  const reloaded = page.waitForEvent('framenavigated', { predicate: frame => frame === page.mainFrame() });
  await page.getByRole('button', { name: 'Confirm and apply', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  // The receipt deliberately reloads the document. Waiting on the old DOM
  // races that canonical re-bootstrap, especially on the V2 lazy chunk.
  await reloaded;
  await expect(page.locator('.ch-phone')).toHaveAttribute('data-phone-layout', layout, { timeout: 15000 });
  await expect.poll(() => page.locator('.ch-phone').evaluate(el => (el as HTMLElement).style.getPropertyValue('--chdz-island').toLowerCase())).toBe('#1e1e24');
  await page.reload(); await expect(page.locator('.ch-phone')).toHaveAttribute('data-phone-layout', layout);
  await menuTask(page, 'Design Studio'); await selectSurface(page);
  await expect(color).toHaveValue(/#1e1e24/i);
  expect(document.binding).toEqual(binding);
  expect(writes[0].expectedRevision).toBe(2);
  expect(JSON.stringify(writes[0].operations)).not.toContain('layout');
  expect(writes[0].operations).toHaveLength(1);
});

for (const layout of hubLayouts) test(`${layout} unbound design Apply and reopen preserve stored controls`, async ({ page }) => {
  const fixture = await mockB6Channel(page, layout);
  const stored = { accent: '#442211', density: 'compact', palette: 'legacy_kept' };
  fixture.verse.manifest.recipe.designProfile = stored;
  fixture.verse.manifest.recipe.allowedDesignControls = { accent: { type: 'hex' }, palette: ['legacy_kept'], density: ['compact'] };
  const writes = [];
  await page.route(`**/verses/${fixture.id}/admin/config`, route => {
    const payload = route.request().postDataJSON(); writes.push(payload);
    fixture.verse.manifest.recipe.designProfile = payload.builder_config.designProfile;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto(`/verse/${fixture.slug}/messages`); await menuTask(page, 'Customize design');
  await page.getByRole('button', { name: 'Custom accent', exact: true }).click();
  await page.locator('[data-role="design-accent"]').fill('#225577'); await page.locator('[data-role="sheet-submit"]').click();
  await expect(page.getByText('Design updated.', { exact: true })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload(); await expect(page.locator('.ch-phone')).toHaveAttribute('data-phone-layout', layout);
  await menuTask(page, 'Customize design');
  await page.getByRole('button', { name: 'Custom accent', exact: true }).click();
  await expect(page.locator('[data-role="design-accent"]')).toHaveValue('#225577');
  expect(writes).toEqual([{ builder_config: { designProfile: { ...stored, accent: '#225577' } } }]);
});
