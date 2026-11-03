import { beforeEach, describe, it, expect, vi } from 'vitest';
const h = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('axios', () => ({ default: { create: () => ({ get: h.get }) } }));
vi.mock('../shared/rateLimit.js', () => ({ rateLimitKeyed: vi.fn() }));
vi.mock('../shared/logger.js', () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
beforeEach(() => { vi.resetModules(); h.get.mockReset(); vi.stubEnv('GIPHY_API_KEY', 'fixture-only'); vi.stubEnv('GIPHY_PROXY_ENABLED', '1'); });
const descriptor = { provider: 'giphy', providerId: 'fixture225' };
const response = { data: { data: { id: descriptor.providerId, images: { original: { url: 'https://media.giphy.com/media/fixture225/giphy.gif' } } } } };
describe('W-10 trusted GIPHY by-ID resolution', () => {
  it('uses fixed API origin, bounded nonredirecting request and bounded existing cache', async () => {
    h.get.mockResolvedValue(response);
    const { resolveConfiguredGif } = await import('../roraArch/services/gifProxyService.js');
    expect((await resolveConfiguredGif(descriptor)).id).toBe(descriptor.providerId);
    await resolveConfiguredGif(descriptor);
    expect(h.get).toHaveBeenCalledTimes(1);
    expect(h.get.mock.calls[0]).toEqual(['https://api.giphy.com/v1/gifs/fixture225',
      { params: { api_key: 'fixture-only' }, maxRedirects: 0, maxContentLength: 512 * 1024 }]);
  });
  it.each([404, 429, 503, 401])('sanitizes provider failure %s without leaking Axios config', async status => {
    h.get.mockRejectedValue({ response: { status }, config: { params: { api_key: 'fixture-marker-do-not-propagate' } } });
    const { resolveConfiguredGif } = await import('../roraArch/services/gifProxyService.js');
    const error = await resolveConfiguredGif(descriptor).catch(e => e);
    expect(error.code).toBe(status === 404 ? 'external_media_unverified' : 'media_upload_transient');
    expect(error.cause).toBeUndefined();
    expect(JSON.stringify(error)).not.toContain('fixture-marker-do-not-propagate');
  });
  it('refuses a provider response for another ID', async () => {
    h.get.mockResolvedValue({ data: { data: { ...response.data.data, id: 'other' } } });
    const { resolveConfiguredGif } = await import('../roraArch/services/gifProxyService.js');
    await expect(resolveConfiguredGif(descriptor)).rejects.toMatchObject({ code: 'external_media_unverified' });
  });
  it('does not call an unconfigured provider', async () => {
    vi.stubEnv('GIPHY_API_KEY', '');
    const { resolveConfiguredGif } = await import('../roraArch/services/gifProxyService.js');
    await expect(resolveConfiguredGif(descriptor)).rejects.toMatchObject({ code: 'media_upload_transient' });
    expect(h.get).not.toHaveBeenCalled();
  });
});
