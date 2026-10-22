import { test, expect } from '@playwright/test';
import { mockAuthenticatedApi, waitForAppReady } from './helpers';
import { mockShowcaseApi, mockFixtureArt, SHOWCASE_VERSE_ID as VERSE_ID, SHOWCASE_SLUG as SLUG } from './showcase-polish.fixture';
for (const [layout, label] of [['homeRail', 'Home Rail'], ['promenade', 'Promenade'], ['cabinet', 'Cabinet']]) {
  test(`current Creator returns ${label} and enters its locked projection`, async ({ page }) => {
    await page.setViewportSize({ width: 384, height: 832 });
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await mockAuthenticatedApi(page);
    await mockFixtureArt(page); await mockShowcaseApi(page, { role: 'owner', layoutKey: `showcase.layout.${layout}.v1`, onboarding: false });
    let created = false; const requests: any[] = [];
    await page.route('**/verses/resolve/**', route => created ? route.fallback() : route.fulfill({ status: 404, json: {} }));
    await page.route('**/verses/mine**', route => route.fulfill({ json: { owned: [] } }));
    await page.route('**/rora/main/verses/hub', route => route.fulfill({ json: { joined: [], directory: [], recommended: [], settingsContext: {}, buckets: {} } }));
    await page.route('**/verses/generate', route => {
      requests.push(route.request().postDataJSON()); created = true;
      return route.fulfill({ json: { verseId: VERSE_ID, slug: SLUG, navigateTo: `/verse/${SLUG}/feed`, recipeId: 'gallery_showcase.showcase_wall', recipeKey: 'showcase_wall', recipeLabel: 'Showcase',
        choices: { recipe: { label: 'Showcase' }, layout: { label }, preset: { label: 'Fixture preset' } }, summary: { name: 'Showcase fixture', scaffold: [] } } });
    });
    await page.goto('/main/verses'); await waitForAppReady(page, '.main-verses-section');
    await page.getByRole('tab', { name: 'Create', exact: true }).click();
    const panel = page.getByTestId('verse-generate');
    await panel.locator('.vg-row input').first().fill('Showcase fixture');
    await panel.locator('textarea').fill(`A Showcase gallery for paintings and media, arranged as ${label}.`);
    await expect(panel.locator('.vg-hint .is-ok')).toHaveText('Available');
    await panel.getByRole('button', { name: 'Assemble my Verse', exact: true }).click();
    await expect(panel.getByRole('heading', { name: 'Your Verse is assembled!' })).toBeVisible();
    await expect(panel.getByText(label, { exact: true }).first()).toBeVisible();
    expect(requests).toHaveLength(1);
    // Creation stays describe-first: no client override can unlock the layout.
    expect(requests[0].recipeLayout).toBeUndefined();
    await panel.getByRole('button', { name: 'Enter Verse', exact: true }).click();
    const root = page.locator(`[data-showcase-layout="showcase.layout.${layout}.v1"]`);
    await expect(root).toBeVisible(); await page.reload(); await expect(root).toBeVisible();
  });
}
