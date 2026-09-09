import { expect, test } from '@playwright/test';
import { mockUnauthenticatedApi } from './helpers';

test('cache progress and retries stay quiet and duplicate receipts share one poller', async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let polls = 0;
  let complete = false;
  await page.route('**/rora/main/fixture-media-change', route => route.fulfill({
    json: { saved: true }, headers: { 'X-Rora-Media-Delivery': 'synthetic-receipt', 'Access-Control-Expose-Headers': 'X-Rora-Media-Delivery' },
  }));
  await page.route('**/media/delivery-status/synthetic-receipt', route => {
    polls++;
    return route.fulfill({ json: { complete, state: complete ? 'complete' : 'retrying' } });
  });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in', exact: true })).toBeVisible();
  await page.clock.install();
  const requestChange = () => page.evaluate(async () => {
    const modulePath = '/src/axios.jsx';
    const { default: api } = await import(/* @vite-ignore */ modulePath);
    await api.post('/rora/main/fixture-media-change');
  });
  await requestChange();
  await requestChange();
  await expect(page.getByText(/cached media|media updates/i)).toHaveCount(0);
  await page.clock.runFor(1000);
  await expect.poll(() => polls).toBe(1);
  await page.clock.runFor(5000);
  await expect.poll(() => polls).toBe(2);
  await expect(page.getByText(/cached media|media updates/i)).toHaveCount(0);
  complete = true;
  await page.clock.runFor(5000);
  await expect.poll(() => polls).toBe(3);
  await requestChange();
  await page.clock.runFor(6000);
  expect(polls).toBe(3);
  await expect(page.getByText(/cached media|media updates/i)).toHaveCount(0);
});
