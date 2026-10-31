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
const base='a8409961fdc470fa118760862c4e565eb826b4bd';
const inputs={
  'docs/reports/platform-sweep-2026-10/android/r3-cs1-main-composer.md':'8bccf34968783f3881984c929429f4ee5c89fbf97d352742e4d36407644533b9',
  'docs/reports/platform-sweep-2026-10/android/evidence/cs1-main-composer/verification.json':'003d0dad80a9f170c4d10dc2e0267ffe8a82e25c7abb85e4bf375243f43bdc9d',
  'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json':'472835d23978b50a2b0630a7792639d68bc565e6cea49cee80763aa05a492533',
};
for(const[p,h]of Object.entries(inputs))assert.equal(hash(execFileSync('git',['show',`${base}:${p}`],{cwd:root})),h);
const fixtureSource='60111dd39aab49edb06d8af276060040253514cf',fixturePath='docs/reports/platform-sweep-2026-10/server/contracts/cs1-scan-contract.json',fixtureHash='a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa';
assert.equal(hash(execFileSync('git',['show',`${fixtureSource}:${fixturePath}`],{cwd:root})),fixtureHash);
assert.equal(hash(read('docs/reports/platform-sweep-2026-10/android/evidence/cs1-refusals/cs1-scan-contract.json')),fixtureHash);
const legal=json('shared/legal/release.json');assert.equal(legal.activationAllowed,false);
const pending=Object.entries(legal.sourceBindings).filter(([p,h])=>hash(read(p))!==h).map(([p])=>p).sort();
assert.deepEqual(pending,['rora-frontend/src/blocks/features/settingsBlock.jsx','rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx']);
const request=json('docs/reports/platform-sweep-2026-10/android/legal-binding-request.json');
const priorRequest=JSON.parse(execFileSync('git',['show',`${base}:docs/reports/platform-sweep-2026-10/android/legal-binding-request.json`],{cwd:root,encoding:'utf8'}));
assert.deepEqual(request.files,priorRequest.files);
for(const[p,v]of Object.entries(request.files)){assert.equal(hash(read(p)),v.required);assert.equal(v.current,legal.sourceBindings[p]);}
for(const dir of ['rora-frontend','rora-landing','rora-waitlist'])assert.equal(json(dir+'/vercel.json').git.deploymentEnabled,false);
for(const p of ['backend-logic','shared','rora-admin-portal'])assert.equal(git('rev-parse',`HEAD:${p}`),git('rev-parse',`1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318:${p}`));
assert.equal(git('diff','--name-only',base,'--','backend-logic','shared','rora-admin-portal','rora-frontend/ios','rora-frontend/android','rora-frontend/package.json','rora-frontend/package-lock.json','docs/reports/platform-sweep-2026-10/android/findings.json','docs/reports/platform-sweep-2026-10/android/social-ledger.md'),'');
const browser=JSON.parse(readFileSync(resolve(here,'browser.txt'),'utf8').match(/### Result\s+(\{[^\n]+\})/)[1]);assert.deepEqual(browser,{checks:107,external:0,realApi:0,errors:[]});
writeFileSync(resolve(here,'browser-results.json'),JSON.stringify(browser,null,2)+'\n');
const tests=readFileSync(resolve(here,'node-tests.txt'),'utf8');assert.match(tests,/pass 37/);assert.match(tests,/fail 0/);
assert.match(readFileSync(resolve(here,'before.txt'),'utf8'),/Error: safe exact refusal copy/);
assert.equal(readFileSync(resolve(here,'lint.txt'),'utf8').trim(),'');
const paths=git('diff','--name-only',base,'--','rora-frontend/src').split('\n').filter(Boolean);
assert(paths.every(p=>!Object.hasOwn(legal.sourceBindings,p)));
const screenshot='cs1-aesthetic-refusal.png';copyFileSync(resolve(root,'output/playwright',screenshot),resolve(here,screenshot));
const result={status:'Aesthetic phone composer CS-1 subset fixed-unverified on source/fixtures; canonical 906 remains in progress',base,inputHashes:inputs,
  fixture:{version:'cs1-scan-2026-10-30.1',source:fixtureSource,path:fixturePath,sha256:fixtureHash,use:'fixture only; no incorporation'},
  before:'Actual component failed safe exact refusal copy assertion',nodeTests:{pass:37,fail:0},browser,lint:{files:4,errors:0,warnings:0},
  testCorrection:'Existing text-refusal source test reads catch through callback dependency boundary instead of first return; retained no-discard/no-navigation and refusal assertions; runtime text-refusal proof added.',
  screenshots:{[screenshot]:hash(readFileSync(resolve(here,screenshot)))},
  legal:{total:Object.keys(legal.sourceBindings).length,matching:Object.keys(legal.sourceBindings).length-pending.length,pending,activationAllowed:false,cumulativeRequestFiles:8,newBindingChangesThisTurn:0,refresh:'server folds latest request at final CS server-source, directive243; no intermediate refresh'},
  changedSourceFiles:Object.fromEntries(paths.map(p=>[p,hash(read(p))])),lockSha256:hash(read('rora-frontend/package-lock.json')),
  deployGuards:'three git.deploymentEnabled=false',build:'not run; final candidate waits for CS server-source and binding refresh',serverIncorporation:'none; backend/shared/admin still1bc24f8a',
  mainUiTouched:'none',phone:'untouched; no physical evidence',socialLedgerDelta:0,
  limits:['Legacy desktop postCuration and VerseDM/LookInto consumers open','Settings719 approved and queued; native reviewed at2f5ea072','Aesthetic direct multipart unknown-outcome handling unchanged','Late unmounted refusal fixture settles before reopening','Final build, reviews, both-phone parity and live proof pending']};
writeFileSync(resolve(here,'verification.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({nodeTests:result.nodeTests,browser,legal:result.legal})+'\n');
