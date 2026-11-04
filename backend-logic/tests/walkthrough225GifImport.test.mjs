import { describe, it, expect, vi } from 'vitest';
import { fetchVerifiedProviderGif } from '../shared/externalMediaImport.js';

const input = { provider: 'giphy', providerId: 'fixture225', url: 'https://media.giphy.com/media/fixture225/giphy.gif?client=ignored' };
const canonical = 'https://media.giphy.com/media/fixture225/giphy.gif?provider=canonical';
const bytes = Buffer.from('GIF89a'); // signature fixture; full decode is still enforced at admission
function ports() {
  return { resolveGif: vi.fn(async () => ({ id: input.providerId, url: canonical })),
    fetchAsset: vi.fn(async () => new Response(bytes, { status: 200 })) };
}
describe('W-10 configured-provider identity before fetching GIF bytes', () => {
  it('fetches only the provider answer, never caller query parameters', async () => {
    const p = ports();
    expect((await fetchVerifiedProviderGif(input, p)).buffer).toEqual(bytes);
    expect(p.resolveGif).toHaveBeenCalledExactlyOnceWith({ provider: 'giphy', providerId: input.providerId });
    expect(p.fetchAsset.mock.calls[0][0]).toBe(canonical);
    expect(p.fetchAsset.mock.calls[0][1]).toMatchObject({ maxBytes: 12 * 1024 * 1024, timeoutMs: 10000 });
  });
  it('accepts a provider CDN alias while fetching only the canonical API answer', async () => {
    const p = ports();
    await fetchVerifiedProviderGif({ ...input, url: input.url.replace('media.giphy.com', 'media2.giphy.com') }, p);
    expect(p.fetchAsset.mock.calls[0][0]).toBe(canonical);
  });
  it.each([
    { provider: 'tenor', url: 'https://media.tenor.com/fixture.gif' },
    { providerId: '' }, { providerId: '../fixture' },
    { url: 'https://elsewhere.test/fixture.gif' }, { url: 'http://media.giphy.com/fixture.gif' },
    { url: 'https://media.giphy.com/media/fixture225/giphy.gif#fragment' },
  ])('refuses unconfigured or invalid input without contacting any provider: %j', async patch => {
    const p = ports();
    await expect(fetchVerifiedProviderGif({ ...input, ...patch }, p)).rejects.toMatchObject({ code: 'external_media_unverified' });
    expect(p.resolveGif).not.toHaveBeenCalled(); expect(p.fetchAsset).not.toHaveBeenCalled();
  });
  it.each([
    { id: 'another', url: canonical },
    { id: input.providerId, url: 'https://media.giphy.com/media/another/giphy.gif' },
    { id: input.providerId, url: 'https://elsewhere.test/media/fixture225/giphy.gif' },
    { id: input.providerId, url: 'https://media.giphy.com:8443/media/fixture225/giphy.gif' },
  ])('provider mismatch is refused before bytes: %j', async item => {
    const p = ports(); p.resolveGif.mockResolvedValue(item);
    await expect(fetchVerifiedProviderGif(input, p)).rejects.toMatchObject({ code: 'external_media_unverified' });
    expect(p.fetchAsset).not.toHaveBeenCalled();
  });
  it.each(['https://media.giphy.com/media/another/giphy.gif', 'https://elsewhere.test/media/fixture225/giphy.gif'])
    ('refuses a redirect to unverified bytes: %s', async url => {
      const p = ports(); p.fetchAsset.mockImplementation(async (_, { request }) => request(new URL(url), {}, () => {}));
      await expect(fetchVerifiedProviderGif(input, p)).rejects.toMatchObject({ code: 'external_media_unverified' });
    });
  it.each([408, 429, 500])('provider HTTP %s stays transient', async status => {
    const p = ports(); p.fetchAsset.mockResolvedValue(new Response('', { status }));
    await expect(fetchVerifiedProviderGif(input, p)).rejects.toMatchObject({ code: 'media_upload_transient' });
  });
  it('identity service outage cannot fall back to the client URL', async () => {
    const p = ports(); p.resolveGif.mockRejectedValue(Object.assign(Error('Unavailable'), { code: 'media_upload_transient' }));
    await expect(fetchVerifiedProviderGif(input, p)).rejects.toMatchObject({ code: 'media_upload_transient' });
    expect(p.fetchAsset).not.toHaveBeenCalled();
  });
  it('non-image bytes and provider size limit remain refused', async () => {
    const p = ports(); p.fetchAsset.mockResolvedValue(new Response('<html>'));
    await expect(fetchVerifiedProviderGif(input, p)).rejects.toMatchObject({ code: 'invalid_media_bytes' });
    p.fetchAsset.mockRejectedValue(Error('external_asset_size_limit'));
    await expect(fetchVerifiedProviderGif(input, p)).rejects.toMatchObject({ code: 'file_too_large' });
  });
});
