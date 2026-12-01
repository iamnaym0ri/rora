// #2944 rollback: move landing.rorasocial.com from rora BACK to rora-landing-page (its state before this turn),
// because rora's z.16 rule `/:path*` does not match "/" (root served rora's SPA instead of 308). One POST.
import fs from 'node:fs';
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ';
const rora = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const old = 'prj_8S4ELbZqjsTkOpL9S1gDLmtrMkA5';
const domain = 'landing.rorasocial.com';
const { token } = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json'));
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const call = async (method, r, body) => { const res = await fetch(`https://api.vercel.com${r}${r.includes('?') ? '&' : '?'}teamId=${team}`, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(30000) }); return { status: res.status, body: await res.json().catch(() => ({})) }; };
const onRora = await call('GET', `/v9/projects/${rora}/domains/${domain}`);
const onOld = await call('GET', `/v9/projects/${old}/domains/${domain}`);
if (onRora.status !== 200 || onOld.status !== 404) throw Error(`refusing: onRora ${onRora.status} onOld ${onOld.status}`);
const moved = await call('POST', `/v1/projects/${rora}/domains/${encodeURIComponent(domain)}/move`, { projectId: old });
const row = { at: new Date().toISOString(), domain, from: rora, to: old, move: { status: moved.status, projectId: moved.body.projectId, verified: moved.body.verified, redirect: moved.body.redirect ?? null, error: moved.body.error?.code, message: moved.body.error?.message } };
row.onOldAfter = (await call('GET', `/v9/projects/${old}/domains/${domain}`)).status;
row.onRoraAfter = (await call('GET', `/v9/projects/${rora}/domains/${domain}`)).status;
const p = await call('GET', `/v9/projects/${old}`);
row.oldProdAlias = p.body.targets?.production?.alias;
fs.writeFileSync('moveback-landing.json', JSON.stringify(row, null, 1) + '\n');
console.log(JSON.stringify(row, null, 1));
