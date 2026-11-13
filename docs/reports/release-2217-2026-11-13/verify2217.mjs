// Release 2.2.17 website verification (read-only; the 2.2.16 tool with the 2.2.17 markers). Adapted from the 11 Nov website release's verify-website.mjs
// (6807e5e1…): provider state, unchanged production environment, all three hosts on the new deployment, CSP and the
// six app-association files unchanged, the main routes 200; plus the 2.2.17 markers in the served entry bundle.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.dirname(fileURLToPath(import.meta.url));
const source = process.argv[2];
assert.match(String(source), /^[0-9a-f]{40}$/, 'usage: node verify2217.mjs <40-hex release sha>');
const deployed = JSON.parse(fs.readFileSync(out + '/deployment.json'));
const token = JSON.parse(fs.readFileSync('/home/iamnaym0ri/.local/share/com.vercel.cli/auth.json')).token;
const team = 'team_oBTjV6MZEopkqZ9Bl3BlwVtJ', project = 'prj_po9DOI1n9vzgEDSFRXvxtwuGH2W0';
const get = async (resource) => {
  const r = await fetch('https://api.vercel.com' + resource + (resource.includes('?') ? '&' : '?') + 'teamId=' + team, { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(30000) });
  assert(r.ok, 'Provider read ' + r.status); return r.json();
};
const p = await get('/v9/projects/' + project), d = await get('/v13/deployments/' + deployed.id);
assert.equal(p.targets?.production?.id, deployed.id); assert.equal(d.readyState, 'READY'); assert.equal(d.gitSource?.sha, source); assert.equal(d.target, 'production');
const env = await get('/v10/projects/' + project + '/env');
const fields = env.envs.filter((e) => e.target?.includes('production')).map(({ id, key, value, target, type, updatedAt }) => ({ id, key, value, target, type, updatedAt })).sort((a, b) => a.key.localeCompare(b.key));
assert.equal(crypto.createHash('sha256').update(JSON.stringify(fields)).digest('hex'), JSON.parse(fs.readFileSync(out + '/vercel-env-before.json')).sha256, 'Production environment changed');
const before = JSON.parse(fs.readFileSync(out + '/live-before.json'));
const priorAssociations = JSON.parse(fs.readFileSync(out + '/associations-before.json'));
const result = { at: new Date().toISOString(), sha: source, deploymentId: deployed.id, state: d.readyState, environmentUnchanged: true, hosts: [], associations: [], pages: [], markers: {} };
for (const host of ['rorasocial.com', 'www.rorasocial.com', 'app.rorasocial.com']) {
  const a = await get('/v4/aliases/' + host); assert.equal(a.projectId, project); assert.equal(a.deploymentId, deployed.id);
  const r = await fetch(`https://${host}/login`, { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(30000) }), html = await r.text();
  const entry = html.match(/src="([^" ]*assets\/index-[^" ]+\.js)"/)?.[1];
  assert.equal(r.status, 200); assert(entry); assert.notEqual(entry, before.find((x) => x.host === host)?.entry);
  assert.equal(r.headers.get('content-security-policy'), before.find((x) => x.host === host)?.csp, 'CSP changed');
  result.hosts.push({ host, status: r.status, entry, deploymentId: a.deploymentId });
  for (const file of ['apple-app-site-association', 'assetlinks.json']) {
    const r2 = await fetch(`https://${host}/.well-known/${file}`, { signal: AbortSignal.timeout(30000) }), body = await r2.text();
    assert.equal(r2.status, 200); JSON.parse(body);
    assert.equal(crypto.createHash('sha256').update(body).digest('hex'), priorAssociations.find((x) => x.host === host && x.file === file)?.sha256);
    result.associations.push({ host, file, status: r2.status, unchanged: true });
  }
}
assert.equal(new Set(result.hosts.map((h) => h.entry)).size, 1, 'Hosts serve different entry bundles');
for (const route of ['/main/feed', '/main/verses', '/privacy', '/terms', '/legal/upcoming', '/login']) {
  const r = await fetch('https://rorasocial.com' + route, { signal: AbortSignal.timeout(30000) }); assert.equal(r.status, 200, route); result.pages.push({ route, status: r.status });
}
const entry = await (await fetch('https://rorasocial.com' + result.hosts[0].entry, { signal: AbortSignal.timeout(30000) })).text();
result.markers = {
  // 2.2.17 (strings found in the entry bundle of a local build of R): item 1 sign-in after a reset, item 12 the
  // forming tracker, item 14 the tracker inbox item, item 26 the remembered provider answer, item 10 editing a comment
  // in the composer. Unchanged since 2.2.16: profile setup's status route, Privacy r12 bundled, the settled signal, the slogan.
  resetSignedIn: entry.includes("Password reset. You're signed in."),
  trackerLeaning: entry.includes('Leaning towards'),
  trackerInboxItem: entry.includes('aesthetic_tracker_update'),
  providersRemembered: entry.includes('rora:auth:providers:v1'),
  commentEditInComposer: entry.includes('Editing your comment'),
  pendingSignupStatusStill: entry.includes('/auth/oauth/pending-signup'),
  privacyR12Still: entry.includes('f93cf4653bf70133'),
  settledSignalStill: entry.includes('rora:oauth-settled'),
  sloganStill: entry.includes('Create a world for your world!'),
};
assert(Object.values(result.markers).every(Boolean), 'A 2.2.17 marker is missing: ' + JSON.stringify(result.markers));
fs.writeFileSync(out + '/website-verification.json', JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 1));
