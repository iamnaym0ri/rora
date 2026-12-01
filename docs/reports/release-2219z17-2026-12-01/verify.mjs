// #2944 read-only (asset paths must end in the real file, not the SPA's HTML fallback): host 308s (deep paths + query) ending in 200, domain on rora, Vercel domain config, old project state.
// Usage: node verify.mjs landing|join|both <label>
import fs from 'node:fs';
const [which, label] = process.argv.slice(2);
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const api = async (r) => { const x = await fetch(`https://api.vercel.com${r}${r.includes('?') ? '&' : '?'}teamId=${team}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30000) }); return { status: x.status, body: await x.json().catch(() => ({})) }; };
const get = (u) => fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { 'cache-control': 'no-cache' } });
const sets = {
  landing: { domain: 'landing.rorasocial.com', old: ['rora-landing-page', 'prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5'], cases: [
    ['https://landing.rorasocial.com/', 'https://rorasocial.com/landing/'],
    ['https://landing.rorasocial.com/favicon-32.png', 'https://rorasocial.com/landing/favicon-32.png'],
    ['https://landing.rorasocial.com/fonts/pacifico-subset.woff2?v=1', 'https://rorasocial.com/landing/fonts/pacifico-subset.woff2?v=1'],
    ['https://landing.rorasocial.com/?utm_source=x', 'https://rorasocial.com/landing/?utm_source=x'],
    ['https://landing.rorasocial.com/no-such-page?x=1', 'https://rorasocial.com/landing/no-such-page?x=1'],
    ['http://landing.rorasocial.com/?utm_source=x', null] ] },
  join: { domain: 'join.rorasocial.com', old: ['rora-waitlist', 'prj_IGIU03GjYxdsStlsnzaRfM8A6x1N'], cases: [
    ['https://join.rorasocial.com/', 'https://rorasocial.com/waitlist/'],
    ['https://join.rorasocial.com/rora-iconn.png?v=20260322-1', 'https://rorasocial.com/waitlist/rora-iconn.png?v=20260322-1'],
    ['https://join.rorasocial.com/fonts/domine-latin.woff2', 'https://rorasocial.com/waitlist/fonts/domine-latin.woff2'],
    ['https://join.rorasocial.com/?ref=y', 'https://rorasocial.com/waitlist/?ref=y'],
    ['https://join.rorasocial.com/no-such-page?x=1', 'https://rorasocial.com/waitlist/no-such-page?x=1'],
    ['http://join.rorasocial.com/?ref=y', null] ] },
};
const out = { at: new Date().toISOString(), label, hosts: {} };
let allOk = true;
for (const k of which === 'both' ? ['landing', 'join'] : [which]) {
  const s = sets[k]; const h = { redirects: [] };
  for (const [from, want] of s.cases) {
    // follow up to 4 hops manually; the first hop must be 308 to `want` (https cases), the chain must end in 200
    let u = from; const hops = []; let r;
    for (let i = 0; i < 4; i++) { r = await get(u); const loc = r.headers.get('location'); hops.push(`${r.status}${loc ? ' -> ' + loc : ''}`); if (!loc || r.status < 300 || r.status >= 400) break; u = new URL(loc, u).href; }
    const first = hops[0]; const asset = /\.(png|woff2)(\?|$)/.test(from); const ok = (want ? first === `308 -> ${want}` : /^30[178] /.test(first)) && r.status === 200 && (!asset || !/text\/html/.test(r.headers.get('content-type') || ''));
    if (!ok) allOk = false;
    const type = r.headers.get('content-type') || ''; const title = /text\/html/.test(type) ? (await r.text()).match(/<title>([^<]*)<\/title>/)?.[1] || null : null;
    h.redirects.push({ from, ok, hops, final: `${r.status} ${type}${title ? ` "${title}"` : ''}` });
  }
  const d = await api(`/v9/projects/prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0/domains/${s.domain}`);
  h.onRora = d.status === 200 ? { verified: d.body.verified, redirect: d.body.redirect ?? null, gitBranch: d.body.gitBranch ?? null } : d.status;
  const c = await api(`/v6/domains/${s.domain}/config?projectIdOrName=prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0`);
  h.config = { configuredBy: c.body.configuredBy ?? null, misconfigured: c.body.misconfigured, cnames: c.body.cnames, aValues: c.body.aValues, recommendedCNAME: (c.body.recommendedCNAME || [])[0]?.value };
  const o = await api(`/v9/projects/${s.old[1]}/domains/${s.domain}`);
  h.onOld = o.status;
  h.oldProject = (await api(`/v9/projects/${s.old[1]}`)).status;
  if (!(h.onRora?.verified === true && h.onRora.redirect === null && h.config.misconfigured === false && h.onOld === 404)) allOk = false;
  out.hosts[k] = h;
}
out.allOk = allOk;
fs.writeFileSync(`verify-${label}.json`, JSON.stringify(out, null, 1) + '\n');
for (const [k, h] of Object.entries(out.hosts)) {
  for (const x of h.redirects) console.log(x.ok ? 'OK ' : 'NO ', x.from, '|', x.hops.join(' | '), '|', x.final);
  console.log(k, 'onRora', JSON.stringify(h.onRora), 'config', JSON.stringify(h.config), 'onOld', h.onOld, 'oldProject', h.oldProject);
}
console.log('ALL OK:', allOk);
