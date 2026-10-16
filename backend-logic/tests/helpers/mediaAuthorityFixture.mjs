import { vi } from 'vitest';

// Mock only the database/session boundary. Routes, delivery decisions and
// Storage streaming are the real implementation in both route test suites.
const state = vi.hoisted(() => ({}));
export { state };
vi.mock('../../shared/db.js', () => ({ supabase: {
  from: () => {
    const query = { select: () => query, eq: () => query, order: () => query,
      maybeSingle: async () => ({ data: state.registered ? { id: state.id } : null, error: null }),
      // media_content_restrictions (restrictionForObject ends its query with limit).
      limit: async () => ({ data: state.restriction ? [{ classification: state.restriction }] : [], error: null }) };
    return query;
  },
  rpc: async (name, args) => {
    state.calls.push({ name, ...args });
    if (state.rpcError === name) return { data: null, error: { code: 'synthetic_unavailable_rpc' } };
    if (name === 'authorize_public_resource_media') return { data: state.allowed && state.publicAllowed, error: null };
    if (name === 'media_public_cache_window_v2') return { data: state.cacheUntil, error: null };
    if (name !== 'authorize_owned_media') throw new Error('Unexpected fixture RPC');
    const permitted = state.allowed && args.p_id === state.id &&
      (args.p_viewer === null ? state.publicAllowed : state.viewerAllowed && args.p_viewer === 77);
    return { data: permitted ? [{ id: state.id, bucket: 'rora-media', object_key: state.objectKey, audience: state.audience }] : [], error: null };
  },
} }));
vi.mock('../../roraArch/contracts/sessionGuard.js', () => ({
  validateSessionUser: async req => {
    state.sessionChecks++;
    if (!state.sessionValid) return { ok: false };
    req.user = req.session.user;
    return { ok: true };
  },
}));
vi.mock('../../shared/logger.js', () => ({ logger: { warn() {}, error() {}, info() {} } }));

export const bytes = 'synthetic-fixture-bytes';
export function resetAuthorityFixture(objectKey = 'fixture.jpg') {
  Object.assign(state, { id: '11000000-0000-4000-8000-000000000001', objectKey, allowed: true,
    publicAllowed: true, viewerAllowed: true, registered: true, audience: 'owner', cacheUntil: null,
    calls: [], storageCalls: 0, sessionChecks: 0, sessionValid: true, session: false, rpcError: null, duringFetch: null, restriction: null });
  process.env.SUPABASE_URL = 'https://storage.example.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-only';
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
  process.env.RORA_MEDIA_REFERENCE_SECRET = 'synthetic-reference';
  vi.stubGlobal('fetch', async (_url, options) => {
    state.storageCalls++;
    state.duringFetch?.();
    const h = new Headers(options.headers);
    const headers = { 'content-type': 'text/plain', etag: '"fixture"', 'accept-ranges': 'bytes' };
    if (h.get('if-none-match') === '"fixture"') return new Response(null, { status: 304, headers });
    if (h.get('range')) return new Response(options.method === 'HEAD' ? null : bytes.slice(0, 4), {
      status: 206, headers: { ...headers, 'content-range': `bytes 0-3/${bytes.length}`, 'content-length': '4' },
    });
    return new Response(options.method === 'HEAD' ? null : bytes, { status: 200,
      headers: { ...headers, 'content-length': String(bytes.length) } });
  });
}
