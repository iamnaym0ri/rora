import { test, expect } from '@playwright/test';
import { mockB6Channel, hubLayouts } from './verse-b6-channel.fixture';

const messageId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const attachmentId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
test.beforeEach(async ({ page }) => page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()));

for (const layout of hubLayouts) for (const outcome of ['authorized', 'denied', 'withheld']) {
  test(`${layout} image ${outcome}: scoped receipt and bytes`, async ({ page }) => {
    const fixture = await mockB6Channel(page, layout);
    const channel = fixture.wall.rooms[0].channels[0];
    let accessReads = 0, byteReads = 0;
    await page.route('**/verses/chat/messages**', route => route.fulfill({ json: {
      messages: [{ id: messageId, room_id: channel.roomId, channel_id: channel.id, sender_subaccount_id: 9002,
        content: 'An authorized image study', created_at: '2026-10-21T12:00:00.000Z',
        sender: { id: 9002, verse_id: fixture.id, profiledata: { name: 'Lena', username: 'lena' } },
        attachments: [{ id: attachmentId, name: 'study.png', mediaClass: 'image', mimeType: 'image/png', sizeBytes: png.length,
          access: { available: outcome !== 'withheld' } }],
      }], nextCursor: null, hasMore: false,
    } }));
    const bytesPath = `/verses/${fixture.id}/channel-hub/messages/${messageId}/attachments/${attachmentId}/bytes`;
    await page.route(`**/verses/${fixture.id}/channel-hub/messages/${messageId}/attachments/${attachmentId}/access`, route => {
      accessReads++;
      return route.fulfill(outcome === 'denied'
        ? { status: 403, json: { message: 'private moderation reason' } }
        : { json: { version: 1, access: { url: `http://127.0.0.1:4197${bytesPath}`, expiresAt: '2026-10-21T23:00:00.000Z' } } });
    });
    await page.route(`**${bytesPath}`, route => { byteReads++; return route.fulfill({ contentType: 'image/png', body: png }); });
    await page.goto(`/verse/${fixture.slug}/messages`); await page.locator('.ch-phone-channel').first().click();
    await expect(page.getByText('An authorized image study', { exact: true })).toBeVisible();
    if (outcome === 'authorized') {
      const image = page.locator('.sbw-msg-media-image img');
      await expect(image).toHaveAttribute('src', /^blob:/);
      await expect.poll(() => image.evaluate(el => el.naturalWidth)).toBe(1);
      expect(byteReads).toBe(1); expect(accessReads).toBe(1);
      const blobUrl = await image.getAttribute('src');
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await expect(image).toHaveCount(0);
      expect(await page.evaluate(async url => { try { await fetch(url); return false; } catch { return true; } }, blobUrl)).toBe(true);
    } else {
      if (outcome === 'denied') await expect(page.getByText('Image preview unavailable', { exact: true })).toBeVisible();
      else await expect(page.locator('.sbw-msg-media')).toHaveCount(0);
      await expect(page.locator('.sbw-msg-media-image img')).toHaveCount(0);
      await expect(page.getByText('private moderation reason', { exact: true })).toHaveCount(0);
      expect(byteReads).toBe(0); expect(accessReads).toBe(outcome === 'denied' ? 1 : 0);
    }
  });
}
