// Release 2.2.16 grant: public, anonymous probe of the routes this release adds or changes. No account, no sign-in,
// no provider round trip, no state change:
//   - POST /rora/main/auth/oauth/pending-signup with an EMPTY body: refused by validation before anything is read
//     (2.2.15: 404, the route does not exist; 2.2.16: 400);
//   - POST /rora/main/mobile-trial/cancel with an empty body: 400 (unchanged since 2.2.13b);
//   - POST /rora/main/mobile-trial/push-proof/remove: 404 (stays closed in production mode).
const API = 'https://api.rorasocial.com';
const UA = { 'User-Agent': 'rora-release-read/1.0', Origin: 'https://rorasocial.com' };
const jar = [];
const keep = (res) => { for (const c of res.headers.getSetCookie?.() || []) jar.push(c.split(';')[0]); };
const csrfRes = await fetch(API + '/rora/main/csrf', { headers: { ...UA, Accept: 'application/json' } });
keep(csrfRes);
const body = await csrfRes.json().catch(() => ({}));
const token = body.csrfToken || body.token || decodeURIComponent((jar.find((c) => c.startsWith('XSRF-TOKEN=')) || '').split('=')[1] || '');
const post = async (path) => {
  const r = await fetch(API + path, { method: 'POST', headers: { ...UA, 'Content-Type': 'application/json', 'X-CSRF-Token': token, Cookie: jar.join('; ') }, body: '{}' });
  const text = await r.text(); let code = null; try { code = JSON.parse(text).code ?? null; } catch {}
  return { path, status: r.status, code };
};
console.log(JSON.stringify({ at: new Date().toISOString(), csrf: csrfRes.status, results: [
  await post('/rora/main/auth/oauth/pending-signup'), await post('/rora/main/mobile-trial/cancel'), await post('/rora/main/mobile-trial/push-proof/remove')] }));
