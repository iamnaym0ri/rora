import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const root=fileURLToPath(new URL('../../../../../../',import.meta.url)),here=fileURLToPath(new URL('.',import.meta.url));
const read=p=>readFileSync(resolve(root,p)),json=p=>JSON.parse(read(p));
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
const base='53a074b122ff378bf5b7cd6ab0c5b6b0e87e0c1f';
const inputs={
  'docs/reports/platform-sweep-2026-10/android/r3-cs1-showcase.md':'bb99dd8aab2f409b991dd07677edae32e0d75d8a00868359676168d87ee35f9e',
  'docs/reports/platform-sweep-2026-10/android/evidence/cs1-showcase/verification.json':'0f0d8c0d233fe98104102294bed27ea5573e5dbfe756c3719346dd8641a253f7',
  'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json':'b4c604d89ac59781dc4b11716806678785c46506b1602ed6d6738ca26e22d3cc',
};
for(const[p,h]of Object.entries(inputs))assert.equal(hash(execFileSync('git',['show',`${base}:${p}`],{cwd:root})),h);
const fixtureSource='60111dd39aab49edb06d8af276060040253514cf',fixturePath='docs/reports/platform-sweep-2026-10/server/contracts/cs1-scan-contract.json',fixtureHash='a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa';
assert.equal(hash(execFileSync('git',['show',`${fixtureSource}:${fixturePath}`],{cwd:root})),fixtureHash);
assert.equal(hash(read('docs/reports/platform-sweep-2026-10/android/evidence/cs1-refusals/cs1-scan-contract.json')),fixtureHash);
const legal=json('shared/legal/release.json');assert.equal(legal.activationAllowed,false);
const pending=Object.entries(legal.sourceBindings).filter(([p,h])=>hash(read(p))!==h).map(([p])=>p).sort();
assert.deepEqual(pending,['rora-frontend/src/blocks/features/settingsBlock.jsx','rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx']);
const request=json('docs/reports/platform-sweep-2026-10/android/legal-binding-request.json');
for(const[p,v]of Object.entries(request.files)){assert.equal(hash(read(p)),v.required);assert.equal(v.current,legal.sourceBindings[p]);}
for(const dir of ['rora-frontend','rora-landing','rora-waitlist'])assert.equal(json(dir+'/vercel.json').git.deploymentEnabled,false);
for(const p of ['backend-logic','shared','rora-admin-portal'])assert.equal(git('rev-parse',`HEAD:${p}`),git('rev-parse',`1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318:${p}`));
assert.equal(git('diff','--name-only',base,'--','backend-logic','shared','rora-admin-portal','rora-frontend/ios','rora-frontend/android','rora-frontend/package.json','rora-frontend/package-lock.json','docs/reports/platform-sweep-2026-10/android/findings.json','docs/reports/platform-sweep-2026-10/android/social-ledger.md'),'');
const browser=JSON.parse(readFileSync(resolve(here,'browser.txt'),'utf8').match(/### Result\s+(\{[^\n]+\})/)[1]);assert.deepEqual(browser,{checks:61,external:0,realApi:0,errors:[]});
writeFileSync(resolve(here,'browser-results.json'),JSON.stringify(browser,null,2)+'\n');
const tests=readFileSync(resolve(here,'node-tests.txt'),'utf8');assert.match(tests,/pass 112/);assert.match(tests,/fail 0/);
const before=readFileSync(resolve(here,'before.txt'),'utf8');assert.match(before,/pass 2/);assert.match(before,/fail 2/);
assert.equal(readFileSync(resolve(here,'lint.txt'),'utf8').trim(),'');
const paths=git('diff','--name-only',base,'--','rora-frontend/src').split('\n').filter(Boolean);
assert(paths.every(p=>!Object.hasOwn(legal.sourceBindings,p)));
const screenshot='cs1-main-composer-refusal.png';copyFileSync(resolve(root,'output/playwright',screenshot),resolve(here,screenshot));
const result={status:'Main composer and shared typed-file-refusal recovery fixed-unverified on source/fixtures; CS-1 overall partial',base,inputHashes:inputs,
  fixture:{version:'cs1-scan-2026-10-30.1',source:fixtureSource,path:fixturePath,sha256:fixtureHash,use:'fixture only; no incorporation'},
  before:{pass:2,fail:2},nodeTests:{pass:112,fail:0},browser,lint:{files:6,errors:0,warnings:0},
  inheritedTestCorrection:'heldTextV5 expected .6 despite incorporated contract .7; same test/contract/helper as base reproduced before the one-line pin correction; namespace and ACK assertions unchanged',
  browserLimit:'Page runtime errors zero; inherited React key-spread console warning remains. First run blocked a local CSRF fetch; fixture added synthetic CSRF meta then full pass. Isolated component styles are not physical parity.',
  screenshots:{[screenshot]:hash(readFileSync(resolve(here,screenshot)))},
  legal:{total:349,matching:347,pending,activationAllowed:false,cumulativeRequestFiles:8,newBindingChangesThisTurn:0,refresh:'server folds latest request at CS server-source, directive243; no intermediate refresh'},
  changedFiles:Object.fromEntries(paths.map(p=>[p,hash(read(p))])),lockSha256:hash(read('rora-frontend/package-lock.json')),
  deployGuards:'three git.deploymentEnabled=false',build:'not run; final candidate waits for CS server-source and server binding refresh',serverIncorporation:'none; backend/shared/admin still1bc24f8a',
  mainUiTouched:'CS-1 Main composer safe refusal/removal; shared recovery omits refused-file reselection instruction',phone:'untouched; no physical evidence',socialLedgerDelta:0};
writeFileSync(resolve(here,'verification.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({nodeTests:result.nodeTests,browser,legal:result.legal})+'\n');
