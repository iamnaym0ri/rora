// Offline payload/attestation checks. --website additionally checks Android's
// integrated files (or pass --website=/absolute/path/to/rora-frontend).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { androidAssetLinks } from '../../../../../../rora-frontend/scripts/mobile/associations.mjs';
const root = fileURLToPath(new URL('../../../../../../', import.meta.url));
const read = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));
const request = read('docs/reports/platform-sweep-2026-10/server/contracts/website-association-request.json');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
let checks = 0;
const check = (name, fn) => { fn(); checks++; process.stdout.write(`PASS ${name}\n`); };
const android = request.facts.android;
const ios = request.facts.ios;
const asset = read(request.payloads[0].source);
const apple = read(request.payloads[1].source);
check('payload hashes and exactly one intended Android target', () => {
  for (const p of request.payloads) assert.equal(sha(readFileSync(resolve(root, p.source))), p.sha256);
  assert.deepEqual(asset, androidAssetLinks([android.retainedLegacySha256, android.devSha256, android.uploadSha256], 'com.rorasocial.app'));
  assert.equal(new Set(asset[0].target.sha256_cert_fingerprints).size, 3);
});
check('dev/upload attestations are present in the exact fetched Android report', () => {
  const report = execFileSync('git', ['show', `${android.commit}:${android.report}`], { cwd: root, encoding: 'utf8' });
  for (const value of [android.devSha256, android.uploadSha256, android.package]) assert.ok(report.includes(value));
  assert.equal(android.playAppSigningSha256, null);
});
check('iOS team/bundle match exact fetched native report', () => {
  const report = execFileSync('git', ['show', `${ios.commit}:${ios.report}`], { cwd: root, encoding: 'utf8' });
  assert.ok(report.includes(ios.team)); assert.ok(report.includes(ios.bundle));
  assert.deepEqual(apple.applinks.details.map(x => x.appIDs), [[`${ios.team}.${ios.bundle}`]]);
});
check('AASA remains byte-identical to base; app paths and web escape retained', () => {
  const original = execFileSync('git', ['show', '80bbb62441617940252de2aad5a422ecb11ae782:rora-frontend/public/.well-known/apple-app-site-association'], { cwd: root });
  assert.equal(sha(original), request.payloads[1].sha256);
  const components = apple.applinks.details[0].components;
  assert.deepEqual(components.filter(x => !x.exclude).map(x => x['/']), ['/app', '/s/*', '/verse/*', '/join/*', '/profile/*', '/main/*', '/showcase/*', '/p/*']);
  const exclusion = components.findIndex(x => x.exclude && x['/'] === '/s/*' && x['?']?.rora_web === '1');
  assert.ok(exclusion >= 0 && exclusion < components.findIndex(x => x['/'] === '/s/*' && !x.exclude));
});
check('all three exact hosts require direct anonymous JSON, not redirect completion', () => {
  assert.deepEqual(request.hosts, ['rorasocial.com', 'app.rorasocial.com', 'www.rorasocial.com']);
  assert.deepEqual(request.delivery, { method: 'GET', status: 200, contentType: 'application/json', redirect: false, authentication: false, spaFallback: false });
});
const websiteArg = process.argv.find(a => a === '--website' || a.startsWith('--website='));
if (websiteArg) {
  const websiteRoot = websiteArg.includes('=') ? websiteArg.slice('--website='.length) : resolve(root, 'rora-frontend');
  check('integrated website files have the reviewed exact bytes', () => {
    for (const p of request.payloads) assert.equal(sha(readFileSync(resolve(websiteRoot, 'public/.well-known', p.destination.split('/').at(-1)))), p.sha256, p.destination);
  });
}
process.stdout.write(`${checks}/${checks} offline checks; no build, hosting-setting or installed claim.\n`);
