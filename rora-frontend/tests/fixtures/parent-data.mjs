import { parentControlLink } from './parent-controls-data.mjs';
export const dataLink = parentControlLink;
export const dataOperationId = '33333333-3333-4333-8333-333333333333';
export function parentData() {
  return { ok: true, version: 'parent-link-2026-10-30.5', linkId: dataLink.linkId, teenUserId: 999, generatedAt: '2026-10-30T12:00:00Z', categories: [
    { category: 'account', fields: { username: 'fixture-teen', email: 'fixture@example.invalid', createdAt: '2026-10-30T00:00:00Z', birthday: 'stored sealed (age band minor)' } },
    { category: 'profile', fields: { displayName: 'Fixture teen', bio: '<img src="https://example.invalid/never-fetch" onerror="alert(1)">', avatar: 'https://example.invalid/never-fetch', banner: null, background: null } },
    { category: 'settings', fields: { privacy: { profileVisibility: 'friends' } } },
    { category: 'age records', fields: { signals: [{ platform: 'android', source: 'sandbox', status: 'supervised', lowerBound: 16, upperBound: 17, observedAt: '2026-10-30T00:00:00Z' }] } },
    { category: 'usage days', fields: { days: [{ day: '2026-10-30', seconds: 120 }] } },
    { category: 'content counts', fields: { posts: 0, comments: 0, messagesSent: 0, note: 'Counts only.' } },
  ] };
}
export const dataEvent = (n = 1, kind = 'data_reviewed') => ({ id: `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`, kind, by: 'parent', at: '2026-10-30T12:00:00Z', detail: { scopes: ['profile_text'], secret: 'must not render' } });
