// REFINEMENT 2.2.19z (#2700): the legal gate follows the server's pair (GET /rora/main/legal/catalog `current`).
// The catalog answers are shaped like the server's getPublicLegalCatalog (server/refine 6a99de077); the accept route
// applies accept_legal_documents_v2's rule (the shown pair must be the database pair) and records nothing else.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';

const catalog = JSON.parse(readFileSync(new URL('../../../shared/legal/catalog.json', import.meta.url), 'utf8'));
const OLD = { terms: catalog.current.terms, privacy: catalog.current.privacy };
const NEW = { terms: catalog.upcoming.terms, privacy: catalog.upcoming.privacy };
type Pair = typeof OLD;
const version = (id: string) => catalog.documents[id].version as string;

async function serve(page: Page, state: { db: Pair }) {
  const accepts: Array<{ status: number, shown: Pair }> = [];
  await mockAuthenticatedApi(page);
  await page.route('**/rora/main/legal/catalog', route => {
    const current = state.db;
    const upcoming = current.terms !== NEW.terms || current.privacy !== NEW.privacy
      ? { ...NEW, path: '/legal/upcoming', noticeIntervalDays: 31, publishedAt: '2026-10-31T15:47:40Z', notifiedAt: '2026-10-31T15:49:18Z', effectiveDate: '2026-12-02' }
      : null;
    return route.fulfill({ json: { ...catalog, current, upcoming } });
  });
  let accepted = false;
  const status = () => ({ acceptedAll: accepted, requiredVersions: { terms: version(state.db.terms), privacy: version(state.db.privacy) },
    acceptedTerms: { isCurrent: accepted, version: accepted ? version(state.db.terms) : null }, acceptedPrivacy: { isCurrent: accepted, version: accepted ? version(state.db.privacy) : null }, history: [] });
  await page.route('**/rora/main/legal/consent-status', route => route.fulfill({ json: status() }));
  await page.route('**/rora/main/legal/accept', route => {
    const shown = route.request().postDataJSON().shownLegal;
    const ok = (['terms', 'privacy'] as const).every(kind => shown[kind]?.id === state.db[kind] && shown[kind]?.sha256 === catalog.documents[state.db[kind]].sha256);
    accepts.push({ status: ok ? 200 : 409, shown: { terms: shown.terms.id, privacy: shown.privacy.id } });
    if (!ok) return route.fulfill({ status: 409, json: { code: 'legal_version_stale', message: 'The legal documents have changed. Reload and review the current versions.' } });
    accepted = true;
    return route.fulfill({ json: status() });
  });
  return accepts;
}
async function openPolicy(page: Page, link: 'Terms' | 'Privacy') {
  await page.locator('.legal-gate-links').getByRole('link', { name: link === 'Terms' ? 'Read Terms of Service' : 'Read Privacy Policy' }).click();
}
async function accept(page: Page) {
  await page.locator('.legal-gate-check input').check();
  await page.getByRole('button', { name: 'Accept and Continue' }).click();
}

test.use({ viewport: { width: 384, height: 832 } });

test('before the switch: the gate shows the old pair with r11/r18 upcoming, and the first Accept records it', async ({ page }) => {
  const accepts = await serve(page, { db: OLD });
  await page.goto('/main/feed');
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toBeVisible();
  await openPolicy(page, 'Privacy');
  await expect(page.locator('.info-updated')).toHaveText(`Last updated ${version(OLD.privacy)}`);
  await expect(page.locator('.info-document-notice')).toContainText('take effect on 2026-12-02');
  await page.screenshot({ path: 'test-results/legal-pair-2219z/before-privacy.png' });
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await accept(page);
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toHaveCount(0);
  expect(accepts).toEqual([{ status: 200, shown: OLD }]);
});

test('after the switch (old bundle): the gate shows r11/r18 in force, nothing upcoming, and the first Accept records it', async ({ page }) => {
  const accepts = await serve(page, { db: NEW });
  await page.clock.setFixedTime(new Date('2026-12-02T00:01:00Z'));
  await page.goto('/main/feed');
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toBeVisible();
  await openPolicy(page, 'Terms');
  await expect(page.locator('.info-document-notice')).toHaveText(`Version ${version(NEW.terms)}. Effective 2026-12-02.`);
  await expect(page.locator('.info-page-links')).not.toContainText('Upcoming');
  await page.screenshot({ path: 'test-results/legal-pair-2219z/after-terms.png' });
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await openPolicy(page, 'Privacy');
  await expect(page.locator('.info-document-notice')).toHaveText(`Version ${version(NEW.privacy)}. Effective 2026-12-02.`);
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await accept(page);
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toHaveCount(0);
  expect(accepts).toEqual([{ status: 200, shown: NEW }]);
});

test('the switch while Rora is open: at most one 409, then the new pair is shown and recorded', async ({ page }) => {
  const state = { db: OLD };
  const accepts = await serve(page, state);
  await page.goto('/main/feed');
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toBeVisible();
  await openPolicy(page, 'Terms');
  await expect(page.locator('.info-updated')).toHaveText(`Last updated ${version(OLD.terms)}`);
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  state.db = NEW; // 00:00 UTC: the scheduled job switched the database selection
  await accept(page);
  await expect(page.locator('.legal-gate-error')).toContainText('The legal documents have changed');
  await openPolicy(page, 'Terms');
  await expect(page.locator('.info-document-notice')).toHaveText(`Version ${version(NEW.terms)}. Effective 2026-12-02.`);
  await page.getByRole('button', { name: 'Back', exact: true }).first().click();
  await accept(page);
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toHaveCount(0);
  expect(accepts).toEqual([{ status: 409, shown: OLD }, { status: 200, shown: NEW }]);
});

test('from 2 Dec, until the catalog answers: /privacy holds instead of showing the bundled (old) pair', async ({ page }) => {
  await serve(page, { db: NEW });
  let release: () => void = () => {};
  const answered = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/rora/main/legal/catalog', async route => { await answered; return route.fallback(); });
  await page.clock.setFixedTime(new Date('2026-12-02T00:01:00Z'));
  await page.goto('/main/feed');
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toBeVisible();
  await openPolicy(page, 'Privacy');
  await expect(page.locator('.info-document-notice')).toHaveText('Loading the version in effect…');
  await expect(page.locator('.legal-section')).toHaveCount(0);
  await expect(page.locator('.info-consent')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/legal-pair-2219z/hold-privacy.png' });
  release();
  await expect(page.locator('.info-document-notice')).toHaveText(`Version ${version(NEW.privacy)}. Effective 2026-12-02.`);
});
