import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import { fetchVerifiedProviderGif, verifiedProviderGifSource } from '../shared/externalMediaImport.js';
const captured = JSON.parse(fs.readFileSync(new URL('./fixtures/giphyTrackingPaths-2026-11-06.json', import.meta.url), 'utf8'));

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

describe('GIPHY tracking prefix, with the actual production search and by-ID URL shapes', () => {
  const descriptor = { provider: 'giphy', providerId: captured.providerId, url: captured.searchUrl };
  const resource = `/media/${captured.providerId}/giphy.gif`;
  const removePrefix = url => url.replace(/\/media\/v1\.[A-Za-z0-9_-]+\//, '/media/');
  function capturedPorts(item = { id: captured.providerId, url: captured.byIdUrl }) {
    return { resolveGif: vi.fn(async () => item), fetchAsset: vi.fn(async () => new Response(bytes, { status: 200 })) };
  }

  it.each([
    ['captured prefixes on both paths', captured.searchUrl, captured.byIdUrl],
    ['prefix only in search', captured.searchUrl, removePrefix(captured.byIdUrl)],
    ['prefix only in by-ID', removePrefix(captured.searchUrl), captured.byIdUrl],
    ['no prefix', removePrefix(captured.searchUrl), removePrefix(captured.byIdUrl)],
  ])('matches item and original rendition/file: %s', async (_, selected, resolved) => {
    const p = capturedPorts({ id: captured.providerId, url: resolved });
    const file = await fetchVerifiedProviderGif({ ...descriptor, url: selected }, p);
    expect(new URL(removePrefix(selected)).pathname).toBe(resource);
    expect(p.resolveGif).toHaveBeenCalledExactlyOnceWith({ provider: 'giphy', providerId: captured.providerId });
    expect(p.fetchAsset).toHaveBeenCalledOnce();
    expect(p.fetchAsset.mock.calls[0][0]).toBe(resolved); // fetch the unmodified trusted answer
    expect(p.fetchAsset.mock.calls[0][1]).toMatchObject({ maxBytes: 12 * 1024 * 1024, timeoutMs: 10000 });
    expect(verifiedProviderGifSource(file)).toMatchObject({ provider: 'giphy', providerId: captured.providerId, mime: 'image/gif' });
    expect(verifiedProviderGifSource({ ...file })).toBeNull(); // provenance remains internal
    file.buffer = Buffer.from('GIF89a changed');
    expect(verifiedProviderGifSource(file)).toBeNull(); // provenance still binds the exact bytes
  });

  it.each([
    ['different item', captured.searchUrl.replace(`/${captured.providerId}/`, '/differentItem/')],
    ['different rendition', captured.searchUrl.replace('/giphy.gif', '/200w.gif')],
    ['different rendition directory', captured.searchUrl.replace('/giphy.gif', '/downsized/giphy.gif')],
    ['different file', captured.searchUrl.replace('/giphy.gif', '/giphy.webp')],
    ['external host', captured.searchUrl.replace('media0.giphy.com', 'example.invalid')],
    ['deceptive host', captured.searchUrl.replace('media0.giphy.com', 'media0.giphy.com.example.invalid')],
    ['GIPHY page host', captured.searchUrl.replace('media0.giphy.com', 'giphy.com')],
    ['non-GIPHY provider host', captured.searchUrl.replace('media0.giphy.com', 'media.tenor.com')],
    ['unknown prefix version', captured.searchUrl.replace('/media/v1.', '/media/v2.')],
    ['empty prefix', captured.searchUrl.replace(/\/media\/v1\.[A-Za-z0-9_-]+\//, '/media/v1./')],
    ['malformed prefix', captured.searchUrl.replace(/\/media\/v1\.[A-Za-z0-9_-]+\//, '/media/v1.bad.prefix/')],
    ['encoded prefix', captured.searchUrl.replace('/media/v1.', '/media/%76%31.')],
    ['two prefix segments', captured.searchUrl.replace('/media/v1.', '/media/v1.Y2lkPXg/v1.')],
    ['prefix in the rendition path', removePrefix(captured.searchUrl).replace('/giphy.gif', '/v1.Y2lkPXg/giphy.gif')],
    ['arbitrary leading directory', captured.searchUrl.replace('/media/', '/other/')],
  ])('refuses %s before fetching bytes', async (_, url) => {
    const p = capturedPorts();
    await expect(fetchVerifiedProviderGif({ ...descriptor, url }, p)).rejects.toMatchObject({ code: 'external_media_unverified' });
    expect(p.fetchAsset).not.toHaveBeenCalled();
  });

  it.each([
    { id: 'differentItem', url: captured.byIdUrl },
    { id: captured.providerId, url: captured.byIdUrl.replace(`/${captured.providerId}/`, '/differentItem/') },
    { id: captured.providerId, url: captured.byIdUrl.replace('/giphy.gif', '/200w.gif') },
    { id: captured.providerId, url: captured.byIdUrl.replace('media0.giphy.com', 'example.invalid') },
  ])('refuses a mismatched by-ID answer: %j', async item => {
    const p = capturedPorts(item);
    await expect(fetchVerifiedProviderGif(descriptor, p)).rejects.toMatchObject({ code: 'external_media_unverified' });
    expect(p.fetchAsset).not.toHaveBeenCalled();
  });

  it('requires the path item ID to match the provider item ID even when both paths agree', async () => {
    const selected = captured.searchUrl.replace(`/${captured.providerId}/`, '/differentItem/');
    const p = capturedPorts({ id: captured.providerId, url: captured.byIdUrl.replace(`/${captured.providerId}/`, '/differentItem/') });
    await expect(fetchVerifiedProviderGif({ ...descriptor, url: selected }, p)).rejects.toMatchObject({ code: 'external_media_unverified' });
    expect(p.fetchAsset).not.toHaveBeenCalled();
  });

  it('does not relax the byte-fetch redirect guard, even to the equivalent search path', async () => {
    const p = capturedPorts();
    p.fetchAsset.mockImplementation(async (_, { request }) => request(new URL(captured.searchUrl), {}, () => {}));
    await expect(fetchVerifiedProviderGif(descriptor, p)).rejects.toMatchObject({ code: 'external_media_unverified' });
  });
});
