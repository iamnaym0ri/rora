import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const root = 'docs/reports/platform-sweep-2026-10/android';
const evidence = `${root}/evidence/round228`;
const server = '7aff4fd2d266b57e9ccf953d9ac18d20fe514174';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { maxBuffer: 32 * 1024 * 1024 });
const release = JSON.parse(git('show', `${server}:shared/legal/release.json`));
const local = JSON.parse(readFileSync('shared/legal/release.json'));
const files = {};
for (const [file, current] of Object.entries(release.sourceBindings)) {
  const required = sha(readFileSync(file));
  if (current !== required) files[file] = { current, required, localBinding: local.sourceBindings[file] };
}
const request = {
  base: '1813399ec330a78223034c69073ac228effcea32', mergedServer: server,
  activationAllowed: false, boundFilesFinal: true, files,
  supersedes: 'Earlier round227 requests are fulfilled. These are the cumulative four differences from the current server source.',
  imported497: { patch: 'C:/rw/fix227-out/PS-FUNC-WEB-497.patch', sha256: sha(readFileSync('C:/rw/fix227-out/PS-FUNC-WEB-497.patch')),
    originalCommit: '2da7a2c2fe3c40bb354ac66e2ed07ad789b33e31', importedCommit: 'b4989150b249f035a8d727f6a6a6678a938792d7',
    note: 'git am applied the authorized seven-path patch cleanly; message amended only for skip-ci. Original commit object is not in this checkout; no whole-tree equality is claimed.' },
  requestedAction: 'Fold these four hashes without changing activationAllowed, plus the single intent bodyHash in round228-final-fold-request.json. No API or contract addition is requested.',
};
writeFileSync(`${root}/legal-binding-request.json`, JSON.stringify(request, null, 2) + '\n');
const freeze = JSON.parse(readFileSync('output/pexels228/freeze-delta.json'));
writeFileSync(`${root}/round228-final-fold-request.json`, JSON.stringify({
  id: 'R228-499-CURATED-POST-ACTIONS', finding: 'PS-FUNC-WEB-499', server,
  path: freeze.path, originalSha256: sha(readFileSync(freeze.path)), jsonPointer: freeze.jsonPointer,
  current: freeze.current, required: freeze.required,
  reason: 'Owner-approved Pexels feed comment/save/more controls carry the allowed initialSheet through the Aesthetic phone OPEN_POST_FOCUS branch only. No Main or desktop navigation, authority, return path, stack or scroll behavior changed. Four actual navigation callback cases pass. Mobile prebuild: 9812/9813, only this bodyHash differs.',
  oldArm: freeze.oldArm, newArm: freeze.newArm,
  instruction: 'Update only /arms/102/bodyHash (identify by OPEN_POST_FOCUS + OPEN_POST); do not regenerate unrelated entries or relax the guard. Return with the four cumulative bindings in ONE server-source.',
}, null, 2) + '\n');
for (const file of ['browser.json', 'focused-node.txt', 'parent-negative.txt', 'mobile-build.txt', 'legal-guard.txt', 'freeze-delta.json']) {
  if (file.endsWith('.txt')) writeFileSync(`${evidence}/${file}`, readFileSync(`output/pexels228/${file}`, 'utf8').replace(/[\t ]+$/gm, ''));
  else copyFileSync(`output/pexels228/${file}`, `${evidence}/${file}`);
}
const node = JSON.parse(readFileSync(`${evidence}/node.json`));
const count = key => node.batches.reduce((sum, batch) => sum + Number(batch.summary.find(line => line.startsWith(`ℹ ${key} `))?.split(' ').at(-1) || 0), 0);
const browser = JSON.parse(readFileSync(`${evidence}/browser.json`));
const lint = JSON.parse(readFileSync('output/pexels228/lint-tracked.json'));
const summary = {
  server, mergedOnce: '5799636e1502dd280e3eca4d8fafe259a1c91718', patch: request.imported497,
  contract: 'pexels-as-posts-2026-11-09.1', fixtureSha256: sha(readFileSync('docs/reports/platform-sweep-2026-10/server/contracts/pexels-as-posts-2026-11-09.fixtures.json')),
  node: { files: node.files, pass: count('pass'), fail: count('fail'), skipped: count('skipped'), allBatchesExitZero: node.batches.every(b => b.exit === 0) },
  browser: { scenarios: browser.results.map(({ scenario, pass }) => ({ scenario, pass })), errors: browser.errors.length, external: browser.external.length, networkApi: browser.networkApi.length },
  lint: { files: lint.length, errors: lint.reduce((n, r) => n + r.errorCount, 0), warnings: lint.reduce((n, r) => n + r.warningCount, 0) },
  checkGo: { 'client-build-check': 'denied: action name not allowed for task; no build attempted under it', 'android-build': 'go: true; ordinary mobile build attempted' },
  build: { status: 'stopped at unchanged Command Panel freeze: 9812/9813', operations: '18/18', isolation: '17 files clean', staleLocalBindings: Object.keys(files).filter(f => files[f].localBinding !== files[f].required), androidArtifact: null, install: false },
  sourceBoundaries: { serverPathsChanged: git('diff', '--name-only', server, '--', 'backend-logic', 'rora-admin-portal', 'rora-frontend/ios').toString().trim(),
    lockfilesChanged: git('diff', '--name-only', server, '--', 'rora-frontend/package-lock.json', 'backend-logic/package-lock.json').toString().trim(), activationAllowed: local.activationAllowed,
    vercelDeployGuard: JSON.parse(readFileSync('rora-frontend/vercel.json')).git.deploymentEnabled },
  hostedCI: 'Not requested for this intermediate skip-ci contract request. All10 required on later client-source; no exception.',
};
writeFileSync(`${evidence}/verification.json`, JSON.stringify(summary, null, 2) + '\n');
process.stdout.write(JSON.stringify({ files: Object.keys(files), node: summary.node, browser: summary.browser, lint: summary.lint, boundaries: summary.sourceBoundaries }, null, 2) + '\n');
