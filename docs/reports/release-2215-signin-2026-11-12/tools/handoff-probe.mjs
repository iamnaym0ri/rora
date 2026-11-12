// API release 2.2.13b grant: public probe of the app sign-in handoff. Anonymous; no account, no sign-in, no state change:
// an EMPTY cancel is refused before anything is read or written (no attempt id), and push-proof/remove is the trial-only
// route. Flag off: both 404 (today). Production mode: cancel 400 (reachable), push-proof 404 (stays closed).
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
console.log(JSON.stringify({ at: new Date().toISOString(), csrf: csrfRes.status, results: [await post('/rora/main/mobile-trial/cancel'), await post('/rora/main/mobile-trial/push-proof/remove')] }));
