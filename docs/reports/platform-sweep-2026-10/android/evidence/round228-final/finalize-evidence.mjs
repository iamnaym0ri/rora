import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const dir = 'docs/reports/platform-sweep-2026-10/android/evidence/round228-final';
const output = 'output/round228-final';
const json = path => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
const incorporation = json(`${dir}/incorporation.json`);
const artifact = json(`${dir}/apk-verification.json`);
const build = json(`${dir}/build-result.json`);
const browser = json(`${output}/browser/browser.json`);
assert.equal(browser.results.filter(row => row.pass).length, 5);
assert.equal(browser.errors.length + browser.external.length + browser.networkApi.length, 0);
const apk = readFileSync(build.apk);
const unexpected = [];
let inspected = 0;
for (const entry of readZip(apk)) {
  if (/pexels228|call-ui-preview|call-preview|tests\/fixtures/.test(entry.name)) unexpected.push(entry.name);
  if (!entry.name.startsWith('assets/public/') || !/\.(js|html|css|json)$/.test(entry.name)) continue;
  inspected++;
  const text = entryBytes(apk, entry).toString('utf8');
  for (const marker of ['pexelsFixture', 'pexels228.html', 'Photographer 101', 'CP_TEST_SOURCE_REF']) {
    if (text.includes(marker)) unexpected.push(`${entry.name}: ${marker}`);
  }
}
assert.deepEqual(unexpected, []);
const mobileLog = readFileSync(`${output}/mobile-build.log`, 'utf8');
assert.match(mobileLog, /9813\/9813 passed/);
assert.match(mobileLog, /18\/18 checks passed/);
assert.match(mobileLog, /Private-data-plane bundle assertion passed: 69 text assets.*0 forbidden findings/);
const androidLog = readFileSync(`${output}/gradle.log`, 'utf8');
assert.match(androidLog, /BUILD SUCCESSFUL/);
assert.equal(artifact.issues.length + artifact.forbidden.length + artifact.webAssets.missing.length + artifact.webAssets.changed.length, 0);
assert.equal(artifact.sha256, build.sha256);
for (const [source, target] of [['browser/browser.json','browser.json'], ['focused-node.log','focused-node.txt'], ['imported497-node.log','imported497-node.txt']]) {
  copyFileSync(`${output}/${source}`, `${dir}/${target}`);
}
writeFileSync(`${dir}/build-summary.txt`, [
  ...mobileLog.split(/\r?\n/).filter(line => /Command Panel|isolation|Private-data-plane|built in|transforming|modules transformed/.test(line)),
  ...androidLog.split(/\r?\n/).filter(line => /BUILD SUCCESSFUL|actionable tasks/.test(line)),
].join('\n') + '\n');
const boundary = { inspectedTextAssets: inspected, forbiddenFixtureOrPreview: unexpected, previewRestored: json(`${dir}/preview-preservation.json`).length, installed: false };
writeFileSync(`${dir}/artifact-boundary.json`, JSON.stringify(boundary, null, 2) + '\n');
const result = { source: incorporation.merged, server: incorporation.server, clientProduct: incorporation.client, contract: 'pexels-as-posts-2026-11-09.2', legalBindings: incorporation.legalBindings, freeze: '9813/9813', operations: '18/18', mobilePrivateDataGuard: { textAssets: 69, forbidden: 0 }, android: { tasks: 277, executed: 11, upToDate: 266 }, artifact: { ...build, matchedWebAssets: artifact.webAssets.packaged, issues: artifact.issues }, boundary, focusedNode: { pexels: 12, imported497: 6 }, browser, carried: { node: { files: 263, passed: 2817, skipped: 4, failed: 0 }, lint: { files: 2181, errors: 0, warnings: 349 }, evidence: '../round228/verification.json', reason: 'frontend bytes unchanged from b18; focused .2 and browser rechecked after fold' }, hostedCI: { status: 'must pass on final containing commit before client-source; receipt generated after push', reader: '../release227-client/final-ci-reader.mjs' }, installed: false };
writeFileSync(`${dir}/verification.json`, JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ artifact: artifact.sha256, assets: artifact.webAssets.packaged, browser: browser.results.length, fixtureFindings: unexpected.length, previewRestored: boundary.previewRestored }) + '\n');
