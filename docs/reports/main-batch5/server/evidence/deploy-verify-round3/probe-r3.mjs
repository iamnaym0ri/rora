// MAIN-B5 round 3 deploy verification (server, read-only), §5 signed-in reads without a session:
// R's own handlers from R's checkout (backend-logic tree f294d256 = R's) with the backend's service role.
// WRITE GUARD installed before any R module loads: every HTTP request is logged (method + path); anything
// other than GET/HEAD is refused before it leaves the process, except POST /rest/v1/rpc/<fn> where <fn> has
// only non-volatile (STABLE/IMMUTABLE) definitions in the LIVE catalog (read-only list, stable-functions.txt).
// Prints ids, counts, states and key names only, never message content.
import { readFileSync } from 'node:fs';
const W = process.argv[2];
const allowed = new Set(readFileSync(new URL('./stable-functions.txt', import.meta.url), 'utf8').trim().split(','));
const requests = []; const refused = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url);
  const method = String(init.method || (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
  const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([A-Za-z0-9_]+)$/)?.[1] || null;
  requests.push(`${method} ${rpc ? `/rest/v1/rpc/${rpc}` : url.pathname}`);
  if (method === 'GET' || method === 'HEAD' || (method === 'POST' && rpc && allowed.has(rpc))) return realFetch(input, init);
  refused.push(`${method} ${url.pathname}`);
  throw new Error(`write guard refused ${method} ${url.pathname}`);
};
const at = () => new Date().toISOString();
const out = (o) => console.log(JSON.stringify({ at: at(), ...o }));
const response = () => { const r = { statusCode: 200, headers: {}, body: undefined, locals: {},
  status(c) { this.statusCode = c; return this; }, set(k, v) { if (typeof k === 'object') Object.assign(this.headers, k); else this.headers[k] = v; return this; },
  setHeader(k, v) { this.headers[k] = v; }, vary() { return this; }, json(b) { this.body = b; return this; }, send(b) { this.body = b; return this; } }; return r; };
const request = (id, extra = {}) => ({ user: { id }, session: { user: { id } }, headers: {}, query: {}, params: {}, body: {}, get: () => '', ...extra });

const { getVersePreview } = await import(`${W}/verseArch/verseService.js`);
const { getMyJoinRequest } = await import(`${W}/roraArch/services/verseJoinRequestService.js`);
const { getVerseEngagement } = await import(`${W}/roraArch/services/verseEngagementService.js`);
const { listInboxV2 } = await import(`${W}/roraArch/services/inboxConversationService.js`);

{ const res = response(); await getVersePreview(request(30, { params: { slug: 'anime' } }), res); const b = res.body || {};
  out({ read: 'GET /verses/preview/anime, account 30', status: res.statusCode, cacheControl: res.headers['Cache-Control'] || null, access: b.access ?? null,
    verse: b.verse ? { id: b.verse.verse_id, slug: b.verse.slug, name: b.verse.name, visibility: b.verse.visibility, is_predefined: b.verse.is_predefined } : null,
    identityKeys: b.identity ? Object.keys(b.identity) : null, viewer: b.viewer ?? null, hasStats: 'stats' in b }); }
{ const res = response(); await getMyJoinRequest(request(28, { params: { verseId: '2' } }), res);
  out({ read: 'GET /rora/main/verses/2/join-request, account 28', status: res.statusCode, body: res.body }); }
{ const res = response(); await getVerseEngagement(request(78, { query: { ids: '303' } }), res); const items = res.body?.items || [];
  out({ read: 'GET /rora/main/verses/engagement?ids=303, test account 78', status: res.statusCode, items: items.length,
    identity: items[0]?.identity ? { name: items[0].identity.name, descriptionState: items[0].identity.descriptionState, descriptionLength: (items[0].identity.description || '').length,
      fontClass: items[0].identity.fontClass, hasNativeFontFamily: Boolean(items[0].identity.nativeFontFamily) } : null }); }
for (const account of [78, 64, 50, 28, 30]) { const r = await listInboxV2(account, {});
  const hits = []; const walk = (o, p) => { if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) { if (/idempotency/i.test(k)) hits.push(`${p}.${k}`); walk(v, `${p}.${k}`); } };
  walk(r, 'response');
  const verseEvents = (r.events || []).filter((e) => e.itemKind === 'event' && ['verse', 'verse_post'].includes(e.target_type));
  out({ read: `inbox v2 projection, account ${account}`, items: (r.events || []).length, verseEvents: verseEvents.length,
    verseEventTypes: [...new Set(verseEvents.map((e) => e.event_type))], withVerseIdentity: verseEvents.filter((e) => e.verse_identity
      && ['verseId', 'name', 'fontClass', 'nativeFontFamily'].every((k) => k in e.verse_identity)).length, idempotencyFields: hits.length }); }
out({ guard: { requests: requests.length, byKind: requests.reduce((m, r) => ((m[r] = (m[r] || 0) + 1), m), {}), refused } });
process.exit(refused.length ? 2 : 0);
