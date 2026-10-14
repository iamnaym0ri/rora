import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { toProfileMediaDescriptor, toRosterMediaDescriptor } from '../verseArch/channelHub/profile/profileMedia.js';
import { projectMediaUrl } from '../mediaArch/mediaProjection.js';
import { resetMediaReferenceKeys, resolveOwnMediaUrl } from '../mediaArch/mediaReference.js';

const legacy = 'https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/rora-media/personas/fixture/avatar.jpg?v=7';
const options = { verseId: 41, rendition: 'avatar.sq' };
beforeEach(() => {
  vi.stubEnv('SUPABASE_URL', 'https://storage.fixture.invalid');
  vi.stubEnv('RORA_PUBLIC_MEDIA_ORIGIN', 'https://api.fixture.invalid');
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET', 'isolated-persona-media-test-key');
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET_PREVIOUS', '');
  resetMediaReferenceKeys();
});
afterEach(() => { vi.unstubAllEnvs(); resetMediaReferenceKeys(); });

test('historical native persona avatar uses the canonical current gateway, preserving original object and version', () => {
  const avatar = toRosterMediaDescriptor(legacy, options);
  expect(avatar.src).toBe(projectMediaUrl(legacy));
  expect(new URL(avatar.src).origin).toBe('https://api.fixture.invalid');
  expect(new URL(avatar.src).searchParams.get('v')).toBe('7');
  expect(resolveOwnMediaUrl(avatar.src)).toMatchObject({ bucket: 'rora-media', objectKey: 'personas/fixture/avatar.jpg' });
  expect(avatar.rendition).toBe('avatar.sq');
  expect(legacy).toContain('tsghhaohnxlbdsrawsbc.supabase.co');
});

test('media identity is stable across gateway origins; signing is presentation, not stored persona identity', () => {
  const first = toRosterMediaDescriptor(legacy, options);
  vi.stubEnv('RORA_PUBLIC_MEDIA_ORIGIN', 'https://new-api.fixture.invalid');
  const next = toRosterMediaDescriptor(legacy, options);
  expect(next.mediaRef).toBe(first.mediaRef);
  expect(next.src).not.toBe(first.src);
});

test('withheld media stays withheld before any location is projected', () => {
  expect(toProfileMediaDescriptor(legacy, { ...options, withheld: true })).toEqual({ availability: 'unavailable', descriptor: null });
});

test.each([
  'https://external.fixture.invalid/avatar.jpg',
  'https://untrusted.supabase.co/storage/v1/object/public/rora-media/avatar.jpg',
  '/media/owned/12345678-1234-4234-8234-123456789abc',
])('noncanonical or already gated media is not hostname-rewritten: %s', src => {
  expect(toRosterMediaDescriptor(src, options).src).toBe(src);
});

test('Resource Core persona avatar retains its Verse-authorized rendition path', () => {
  const resourceId = '12345678-1234-4234-8234-123456789abc';
  expect(toRosterMediaDescriptor({ resourceId, renditionKey: 'avatar.sq' }, options)).toEqual({
    resourceId, renditionKey: 'avatar.sq', src: `/verses/41/resources/${resourceId}/renditions/avatar.sq`,
  });
});

test('a missing gateway configuration does not misreport a present historical avatar as absent', () => {
  vi.stubEnv('RORA_MEDIA_REFERENCE_SECRET', ''); vi.stubEnv('SESSION_SECRET', ''); resetMediaReferenceKeys();
  expect(toProfileMediaDescriptor(legacy, options)).toMatchObject({ availability: 'available', descriptor: { src: legacy } });
});
