// 2.2.19z.10 live probe (#2852): an abandoned app attempt in the system browser must not capture a website sign-in.
// Two cookie jars against production: APP (the app's WebView) and BROWSER (the system browser). Nothing is created:
// the provider leg never runs (a bogus code fails at the token exchange, before any account step), the attempt is
// cancelled at the end, and the only rows are anonymous sessions. Prints statuses and the landing host/path/error
// code only: never a state, attempt id, code, verifier or cookie.
import crypto from 'node:crypto';

const API = 'https://api.rorasocial.com/rora/main';
const b64u = (buf) => Buffer.from(buf).toString('base64url');
const rand = () => b64u(crypto.randomBytes(32));

function jar() {
  const cookies = new Map();
  return {
    header: () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
    take(res) {
      for (const line of res.headers.getSetCookie?.() || []) {
        const [pair] = line.split(';');
        const i = pair.indexOf('=');
        cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
    },
    get: (name) => cookies.get(name),
  };
}
async function call(j, url, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(url, {
    method, redirect: 'manual',
    headers: { cookie: j.header(), ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  j.take(res);
  return res;
}
const where = (res) => {
  const loc = res.headers.get('location') || '';
  try {
    const u = new URL(loc);
    const error = u.searchParams.get('error');
    return `${res.status} -> ${u.protocol === 'roratrial:' ? 'roratrial://' + u.host + u.pathname : u.host + u.pathname}${error ? ` error=${error}` : ''}${u.searchParams.get('provider') ? ` provider=${u.searchParams.get('provider')}` : ''}`;
  } catch { return `${res.status} -> (no location)`; }
};
const stateOf = (res) => new URL(res.headers.get('location')).searchParams.get('state');

async function appAttempt(app, provider) {
  const csrf = await (await call(app, `${API}/csrf`)).json();
  const verifier = rand();
  const state = rand();
  const challenge = b64u(crypto.createHash('sha256').update(verifier).digest());
  const res = await call(app, `${API}/mobile-trial/attempt`, {
    method: 'POST', headers: { 'x-csrf-token': csrf.token },
    body: { challenge, state, provider, intent: 'login', version: 2 },
  });
  const data = await res.json();
  if (res.status !== 200) throw new Error(`attempt ${res.status} ${data?.code || ''}`);
  return { csrf: csrf.token, attempt: data.attempt, state, verifier, browserUrl: data.browserUrl };
}
async function cancel(app, a) {
  const res = await call(app, `${API}/mobile-trial/cancel`, {
    method: 'POST', headers: { 'x-csrf-token': a.csrf }, body: { attempt: a.attempt, state: a.state, verifier: a.verifier },
  });
  return res.status;
}

const out = [];
const log = (line) => { out.push(`${new Date().toISOString().slice(11, 19)}Z ${line}`); console.log(out.at(-1)); };

// A: abandoned app attempt (Google), then a WEB Google start + callback in the same browser.
{
  const app = jar(); const browser = jar();
  const a = await appAttempt(app, 'google');
  log(`A app attempt google: 200`);
  const mobileStart = await call(browser, a.browserUrl);
  log(`A browser: app start (mobile_attempt) ${where(mobileStart)}  <- abandoned here`);
  const webStart = await call(browser, `${API}/auth/google/start?intent=login`);
  log(`A browser: web start ${where(webStart)}`);
  const back = await call(browser, `${API}/auth/google/callback?code=bogus-probe-code&state=${encodeURIComponent(stateOf(webStart))}`);
  log(`A browser: web callback ${where(back)}`);
  log(`A app cancel: ${await cancel(app, a)}`);
}

// B: web Discord start, then an app Google attempt in the same browser, then the Discord callback (no web start in
// between): the Google context must not capture a Discord callback.
{
  const app = jar(); const browser = jar();
  const webStart = await call(browser, `${API}/auth/discord/start?intent=login`);
  log(`B browser: web start discord ${where(webStart)}`);
  const a = await appAttempt(app, 'google');
  const mobileStart = await call(browser, a.browserUrl);
  log(`B browser: app start google (mobile_attempt) ${where(mobileStart)}  <- abandoned here`);
  const back = await call(browser, `${API}/auth/discord/callback?code=bogus-probe-code&state=${encodeURIComponent(stateOf(webStart))}`);
  log(`B browser: discord callback ${where(back)}`);
  log(`B app cancel: ${await cancel(app, a)}`);
}

// C (control, the app path unchanged): an app attempt whose browser leg returns on ITS provider's callback is still
// captured for the app (the bogus code fails at the exchange, so the app return carries that reason).
{
  const app = jar(); const browser = jar();
  const a = await appAttempt(app, 'google');
  const mobileStart = await call(browser, a.browserUrl);
  log(`C browser: app start google (mobile_attempt) ${where(mobileStart)}`);
  const back = await call(browser, `${API}/auth/google/callback?code=bogus-probe-code&state=${encodeURIComponent(stateOf(mobileStart))}`);
  const loc = new URL(back.headers.get('location'));
  log(`C browser: google callback ${where(back)} reason=${loc.searchParams.get('reason') || '-'}`);
  log(`C app cancel: ${await cancel(app, a)}`);
}
