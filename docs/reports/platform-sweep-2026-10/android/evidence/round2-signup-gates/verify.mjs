import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const read = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
const hash = data => createHash('sha256').update(data).digest('hex');
const git = (...args) => execFileSync('git', args);
const inputs = read('inputs.json');
for (const entry of inputs.hashes) assert.equal(hash(git('show', `${inputs.client}:${entry.path}`)), entry.sha256);
assert.equal(hash(readFileSync(new URL('source-signup-gates-contract.json', import.meta.url))), inputs.contractSha256);
const newerServer = 'c68a7c292b1e7b95224aba797da8d4643062a47f';
const newerBytes = git('show', `${newerServer}:docs/reports/platform-sweep-2026-10/server/contracts/signup-gates-contract.json`);
const newer = JSON.parse(newerBytes), original = read('source-signup-gates-contract.json');
assert.deepEqual(newer.stateGates_901, original.stateGates_901);
assert.deepEqual(newer.birthdayLock_902, original.birthdayLock_902);
for (const key of ['refused', 'probe', 'client', 'where']) assert.deepEqual(newer.countryGate_905[key], original.countryGate_905[key]);
writeFileSync(new URL('source-signup-gates-contract-v2.json', import.meta.url), newerBytes);
const browserOutput = readFileSync(new URL('browser-retry.txt', import.meta.url), 'utf8');
const browser = JSON.parse(browserOutput.match(/### Result\s+(\{[^\r\n]+\})/)[1]);
assert.equal(browser.checks, 71); assert.equal(browser.external, 0); assert.equal(browser.unexpectedNetwork, 0);
const nodeResult = read('node-result.json'), regression = read('birthday-regression-result.json');
assert.equal(nodeResult.failed, 0); assert.equal(nodeResult.passed, 3);
assert.equal(regression.checks, 54); assert.equal(regression.external, 0); assert.equal(regression.unexpectedNetwork, 0);
const lint = read('eslint.json'); assert(lint.every(result => result.errorCount === 0 && result.warningCount === 0));
const bindings = read('legal-binding-request.json');
for (const [path, value] of Object.entries(bindings.files)) assert.equal(hash(readFileSync(path)), value.required);
const serverRelease = JSON.parse(git('show', '35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5:shared/legal/release.json'));
const stillRequired = Object.entries(bindings.files).filter(([path, value]) => serverRelease.sourceBindings[path] !== value.required).map(([path]) => path);
const localRelease = JSON.parse(readFileSync('shared/legal/release.json', 'utf8'));
assert.equal(localRelease.activationAllowed, false); assert.equal(serverRelease.activationAllowed, false);
const localMismatch = Object.entries(localRelease.sourceBindings).filter(([path, expected]) => hash(readFileSync(path)) !== expected).map(([path]) => path);
assert.deepEqual(localMismatch.sort(), Object.keys(bindings.files).sort());
const guards = ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json'].map(path => ({path, disabled:JSON.parse(readFileSync(path, 'utf8')).git?.deploymentEnabled === false}));
assert(guards.every(g => g.disabled));
for (const path of ['docs/reports/platform-sweep-2026-10/android/findings.json','docs/reports/platform-sweep-2026-10/android/social-ledger.md']) assert.equal(hash(readFileSync(path)), hash(git('show', `e1c5351a151ae24a046e288363b5e7b08ca5ee8f:${path}`)));
const files = ['rora-frontend/src/main/utils/oauthErrorCopy.js','rora-frontend/src/pages/Login.jsx','rora-frontend/src/pages/Register.jsx','rora-frontend/src/pages/RegisterComplete.jsx','rora-frontend/src/pages/auth/BirthdayCompletion.jsx','rora-frontend/src/pages/auth/signup-layout.css','rora-frontend/src/pages/auth/signupAvailability.js','rora-frontend/src/pages/auth/signupGates.js','rora-frontend/src/pages/auth/SignupGate.jsx','rora-frontend/tests/signupGates.test.mjs','rora-frontend/tests/fixtures/platform-sweep-signup-gates.html','rora-frontend/tests/fixtures/platform-sweep-signup-gates.jsx','rora-frontend/tests/fixtures/platform-sweep-signup-gates.browser.mjs'];
const sourceHashes = Object.fromEntries(files.map(path => [path, hash(readFileSync(path))]));
for (const suffix of ['country-412','country-1280','region-email','region-oauth']) copyFileSync(`output/playwright/signup-${suffix}.png`, new URL(`signup-${suffix}.png`, import.meta.url));
const result = {
  at:new Date().toISOString(), execution:'android-mvu1z7te-bzmyb.a2', implementationBase:inputs.base,
  completionBase:'e1c5351a151ae24a046e288363b5e7b08ca5ee8f', clientInput:inputs.client, inputArtifactsVerified:inputs.hashes.length,
  verdict:'Source/local fixture implementation; independent, installed and live proof outstanding',
  ids:['PS-GEO-API-905','PS-AGE-LEGAL-901','PS-AGE-API-902'], originalServer:inputs.server, newerServer,
  newerContractVersion:newer.version, newerContractSha256:hash(newerBytes), newerContractWireShapesUnchanged:true,
  browserRetry:browser, nodeTests:{passed:3,failed:0,repeatedInRetry:true}, birthdayRegression:{...regression,carriedFromAttempt1:true},
  focusedLint:{errors:0,warnings:0,repeatedInRetry:true}, sourceHashes,
  legal:{localMismatches:localMismatch,latestServer:'35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5',stillRequired,activationAllowed:false},
  findingsAndSocialLedgerUnchangedFromCompletionBase:true, guards,
  phone:{freshStatus:'2026-10-30T00:07:48.027Z: launcher, no keyboard/keyguard/lock/forward, installed1.0.0/build2 lastUpdate2026-10-28 unchanged',backgroundAppDataRead:'timed out; diagnostic forward removed; no fresh app-data verdict',preservationCarriedFrom:'e1c5351a1 / android-installed #1243; no phone input or social action in this task'},
  limitations:['No ordinary build or install; legal binding refresh pending','No new account/provider/live request','Server 428 pre-mutation semantics need confirmation','Server #1240 source not merged in this fix chunk; separate incorporation/review pending']
};
writeFileSync(new URL('verification.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({verdict:result.verdict,browserChecks:browser.checks,inputArtifactsVerified:inputs.hashes.length,localBindingMismatches:localMismatch.length,latestServerBindingsStillRequired:stillRequired.length}) + '\n');
